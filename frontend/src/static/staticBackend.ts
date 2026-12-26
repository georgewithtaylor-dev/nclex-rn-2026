/**
 * 浏览器端轻量后端（仅在 VITE_STATIC_MODE=true 的 GitHub Pages 公开体验版中启用）。
 * 数据来源：首次访问加载 `${BASE_URL}data/question-bank.json`（与 Python 后端共用同一套 180 题源）。
 * 持久化：账号、题库编辑、考试会话、作答与错题本保存在当前浏览器 localStorage 中。
 */

import {
  CAT_MAX_ITEMS,
  CAT_MIN_ITEMS,
  CAT_PRETEST_TARGET,
  CAT_TIME_LIMIT_SECONDS,
  PASSING_LOGIT,
  TARGET_WEIGHTS,
  computeReadinessLevel,
  estimateAbilityEap,
  evaluateCatStopping,
  selectNextCatQuestion,
} from './staticCat';
import { scoreQuestionStatic } from './staticScoring';
import type { BlueprintMeta, EhrTab, TeacherQuestion, User } from '../types';

const STORE_KEY = 'nclex_rn_2026_static_store_v1';
const BANK_VERSION = '2026-12-26-v2';
const TOKEN_KEY = 'nclex_rn_token';

interface StoredUser extends User {
  password: string;
}

interface StoredCase {
  id: number;
  code: string;
  title: string;
  client_needs_code: string;
  specialty: string;
  scenario_summary: string;
  progressive_ehr_json: Record<string, any>;
  status: 'draft' | 'review' | 'published';
  created_by: number | null;
  created_at: string;
}

interface StoredExamItem {
  id: number;
  session_id: number;
  question_id: number;
  sequence_num: number;
  is_pretest: boolean;
  response_json: Record<string, any> | null;
  earned_score: number | null;
  max_score: number;
  is_fully_correct: boolean | null;
  time_spent_seconds: number;
  theta_after: number | null;
  se_after: number | null;
  answered_at: string | null;
}

interface StoredSession {
  id: number;
  user_id: number;
  mode: 'tutor' | 'readiness' | 'cat';
  status: 'in_progress' | 'completed';
  config_json: Record<string, any>;
  total_answered: number;
  scored_answered: number;
  current_theta: number;
  current_se: number;
  passing_result: string;
  readiness_level: string;
  stop_reason: string | null;
  time_limit_seconds: number;
  elapsed_seconds: number;
  started_at: string;
  completed_at: string | null;
}

interface StoredMistake {
  id: number;
  user_id: number;
  question_id: number;
  wrong_count: number;
  last_earned_score: number;
  max_score: number;
  is_mastered: boolean;
  last_wrong_at: string;
}

interface StaticStore {
  initialized: boolean;
  bankVersion?: string;
  blueprint: BlueprintMeta;
  nextIds: { user: number; case: number; question: number; session: number; examItem: number; mistake: number };
  users: StoredUser[];
  cases: StoredCase[];
  questions: TeacherQuestion[];
  sessions: StoredSession[];
  examItems: StoredExamItem[];
  mistakes: StoredMistake[];
}

const STOP_REASON_ZH: Record<string, string> = {
  confidence_pass: '达到 95% 置信度判定通过（CAT 自动停考）',
  confidence_fail: '达到 95% 置信度判定未通过（CAT 自动停考）',
  max_items_reached: '已完成最大题量 150 题',
  time_expired: '已达到 5 小时考试时限',
  all_items_completed: '已完成本套全部题目',
  pool_exhausted: '当前已发布题库已全部抽完',
  manual_finish: '考生主动提前交卷',
};

const READINESS_ZH: Record<string, string> = {
  very_high: '极高通过把握（Very High）',
  high: '较高通过把握（High）',
  borderline: '临界水平（Borderline）',
  low: '把握偏低（Low）',
  pending: '待评估',
};

function nowIso(): string {
  return new Date().toISOString();
}

function ratingLabel(accuracy: number, count: number): [string, string] {
  if (count === 0) return ['Not Tested', '未测到'];
  if (accuracy >= 0.72) return ['Above Passing Standard', '高于及格标准'];
  if (accuracy >= 0.55) return ['Near Passing Standard', '接近及格标准'];
  return ['Below Passing Standard', '低于及格标准'];
}

function stripPassword(u: StoredUser): User {
  const { password: _p, ...rest } = u;
  return rest;
}

let cachedStore: StaticStore | null = null;
let initPromise: Promise<StaticStore> | null = null;

function saveStore(store: StaticStore): void {
  cachedStore = store;
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch {
    // 浏览器隐私模式或空间不足时保留内存态
  }
}

async function getStore(): Promise<StaticStore> {
  if (cachedStore) return cachedStore;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const baseUrl = import.meta.env.BASE_URL || '/';
    let existingStore: StaticStore | null = null;
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as StaticStore;
        if (parsed?.initialized && Array.isArray(parsed.questions) && parsed.questions.length > 0) {
          if (parsed.bankVersion === BANK_VERSION) {
            cachedStore = parsed;
            return parsed;
          }
          existingStore = parsed;
        }
      }
    } catch {
      // 忽略损坏缓存并重新初始化
    }

    const resp = await fetch(`${baseUrl}data/question-bank.json`);
    if (!resp.ok) {
      if (existingStore) {
        cachedStore = existingStore;
        return existingStore;
      }
      throw new Error(`加载内置题库失败（状态码 ${resp.status}）`);
    }
    const bundle = (await resp.json()) as {
      blueprint: BlueprintMeta;
      case_studies: any[];
      questions: any[];
    };

    const ts = nowIso();
    if (existingStore) {
      const caseByCode = new Map<string, StoredCase>();
      existingStore.cases.forEach((c) => caseByCode.set(c.code, c));
      const caseIdByCode = new Map<string, number>();

      bundle.case_studies.forEach((c) => {
        const prev = caseByCode.get(c.code);
        if (prev) {
          prev.title = c.title;
          prev.client_needs_code = c.client_needs_code;
          prev.specialty = c.specialty || prev.specialty;
          prev.scenario_summary = c.scenario_summary || prev.scenario_summary;
          prev.progressive_ehr_json = c.progressive_ehr_json || prev.progressive_ehr_json;
          caseIdByCode.set(c.code, prev.id);
        } else {
          const id = existingStore!.nextIds.case++;
          const added: StoredCase = {
            id,
            code: c.code,
            title: c.title,
            client_needs_code: c.client_needs_code,
            specialty: c.specialty || 'Med-Surg',
            scenario_summary: c.scenario_summary || '',
            progressive_ehr_json: c.progressive_ehr_json || {},
            status: c.status || 'published',
            created_by: 1,
            created_at: ts,
          };
          existingStore!.cases.push(added);
          caseIdByCode.set(c.code, id);
        }
      });

      const qByCode = new Map<string, TeacherQuestion>();
      existingStore.questions.forEach((q) => qByCode.set(q.code, q));
      bundle.questions.forEach((q) => {
        const prev = qByCode.get(q.code);
        const caseId = q.case_study_code ? (caseIdByCode.get(q.case_study_code) ?? null) : null;
        if (prev) {
          prev.case_study_id = caseId;
          prev.case_step = q.case_step ?? null;
          prev.stem_en = q.stem_en;
          prev.ehr_tabs_json = q.ehr_tabs_json || [];
          prev.content_json = q.content_json || {};
          prev.answer_key_json = q.answer_key_json || {};
          prev.rationale_json = q.rationale_json || {};
          prev.source_style = q.source_style || 'qiyue_original';
          prev.updated_at = ts;
        } else {
          existingStore!.questions.push({
            id: existingStore!.nextIds.question++,
            code: q.code,
            case_study_id: caseId,
            case_step: q.case_step ?? null,
            item_type: q.item_type,
            scoring_rule: q.scoring_rule,
            client_needs_code: q.client_needs_code,
            specialty: q.specialty || 'Med-Surg',
            cjmm_step: q.cjmm_step ?? null,
            tags_2026_json: q.tags_2026_json || [],
            difficulty: Number(q.difficulty ?? 0),
            max_score: Number(q.max_score ?? 1),
            stem_en: q.stem_en,
            ehr_tabs_json: q.ehr_tabs_json || [],
            content_json: q.content_json || {},
            answer_key_json: q.answer_key_json || {},
            rationale_json: q.rationale_json || {},
            source_style: q.source_style || 'qiyue_original',
            status: q.status || 'published',
            created_at: ts,
            updated_at: ts,
          });
        }
      });

      existingStore.blueprint = bundle.blueprint;
      existingStore.bankVersion = BANK_VERSION;
      saveStore(existingStore);
      return existingStore;
    }

    let caseSeq = 1;
    const caseIdByCode = new Map<string, number>();
    const cases: StoredCase[] = bundle.case_studies.map((c) => {
      const id = caseSeq++;
      caseIdByCode.set(c.code, id);
      return {
        id,
        code: c.code,
        title: c.title,
        client_needs_code: c.client_needs_code,
        specialty: c.specialty || 'Med-Surg',
        scenario_summary: c.scenario_summary || '',
        progressive_ehr_json: c.progressive_ehr_json || {},
        status: c.status || 'published',
        created_by: 1,
        created_at: ts,
      };
    });

    let qSeq = 1;
    const questions: TeacherQuestion[] = bundle.questions.map((q) => {
      const id = qSeq++;
      const caseId = q.case_study_code ? (caseIdByCode.get(q.case_study_code) ?? null) : null;
      return {
        id,
        code: q.code,
        case_study_id: caseId,
        case_step: q.case_step ?? null,
        item_type: q.item_type,
        scoring_rule: q.scoring_rule,
        client_needs_code: q.client_needs_code,
        specialty: q.specialty || 'Med-Surg',
        cjmm_step: q.cjmm_step ?? null,
        tags_2026_json: q.tags_2026_json || [],
        difficulty: Number(q.difficulty ?? 0),
        max_score: Number(q.max_score ?? 1),
        stem_en: q.stem_en,
        ehr_tabs_json: q.ehr_tabs_json || [],
        content_json: q.content_json || {},
        answer_key_json: q.answer_key_json || {},
        rationale_json: q.rationale_json || {},
        source_style: q.source_style || 'qiyue_original',
        status: q.status || 'published',
        created_at: ts,
        updated_at: ts,
      };
    });

    const store: StaticStore = {
      initialized: true,
      bankVersion: BANK_VERSION,
      blueprint: bundle.blueprint,
      nextIds: { user: 3, case: caseSeq, question: qSeq, session: 1, examItem: 1, mistake: 1 },
      users: [
        {
          id: 1,
          username: 'teacher',
          display_name: '王老师',
          role: 'teacher',
          cohort: '教研管理组',
          password: 'teacher123',
          is_active: true,
          created_at: ts,
        },
        {
          id: 2,
          username: 'student',
          display_name: '林同学',
          role: 'student',
          cohort: '2026春季冲刺班',
          password: 'student123',
          is_active: true,
          created_at: ts,
        },
      ],
      cases,
      questions,
      sessions: [],
      examItems: [],
      mistakes: [],
    };
    saveStore(store);
    return store;
  })();

  try {
    return await initPromise;
  } finally {
    initPromise = null;
  }
}

function getCurrentUser(store: StaticStore): StoredUser {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token || !token.startsWith('static:')) {
    throw new Error('请先登录');
  }
  const id = Number(token.slice('static:'.length));
  const user = store.users.find((u) => u.id === id);
  if (!user || !user.is_active) {
    throw new Error('账号不存在或已停用');
  }
  return user;
}

function requireTeacher(store: StaticStore): StoredUser {
  const user = getCurrentUser(store);
  if (user.role !== 'teacher') {
    throw new Error('仅老师角色可执行该操作');
  }
  return user;
}

function mergeEhrTabs(store: StaticStore, q: TeacherQuestion): EhrTab[] {
  const tabs: EhrTab[] = [];
  if (q.case_study_id !== null) {
    const cs = store.cases.find((c) => c.id === q.case_study_id);
    if (cs && Array.isArray(cs.progressive_ehr_json?.tabs)) {
      const step = q.case_step ?? 6;
      for (const tabSpec of cs.progressive_ehr_json.tabs) {
        const entries = (tabSpec.entries || []).filter((e: any) => Number(e.step ?? 1) <= step);
        if (entries.length > 0) {
          tabs.push({
            tab_name: String(tabSpec.tab_name ?? 'Chart'),
            content: entries.map((e: any) => String(e.content ?? '')).join('\n\n'),
            entries,
          });
        }
      }
    }
  }
  if (Array.isArray(q.ehr_tabs_json)) {
    tabs.push(...q.ehr_tabs_json);
  }
  return tabs;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function selectBalancedQuestions(pool: TeacherQuestion[], targetCount: number): TeacherQuestion[] {
  if (pool.length <= targetCount) {
    const standalone = shuffle(pool.filter((q) => q.case_study_id === null));
    const casesMap = new Map<number, TeacherQuestion[]>();
    for (const q of pool) {
      if (q.case_study_id !== null) {
        const list = casesMap.get(q.case_study_id) || [];
        list.push(q);
        casesMap.set(q.case_study_id, list);
      }
    }
    const caseLists = [...casesMap.values()].map((cl) =>
      cl.sort((a, b) => (a.case_step ?? 999) - (b.case_step ?? 999) || a.id - b.id)
    );
    const insertPos =
      caseLists.length > 0 ? Math.max(1, Math.floor(standalone.length / (caseLists.length + 1))) : standalone.length;
    return [
      ...standalone.slice(0, insertPos),
      ...caseLists.flat(),
      ...standalone.slice(insertPos),
    ];
  }

  const selected: TeacherQuestion[] = [];
  const usedIds = new Set<number>();
  const catCounts: Record<string, number> = {};

  const casesMap = new Map<number, TeacherQuestion[]>();
  for (const q of pool) {
    if (q.case_study_id !== null) {
      const list = casesMap.get(q.case_study_id) || [];
      list.push(q);
      casesMap.set(q.case_study_id, list);
    }
  }
  const fullCases = shuffle(
    [...casesMap.values()]
      .filter((qs) => qs.length >= 6)
      .map((qs) => qs.sort((a, b) => (a.case_step ?? 999) - (b.case_step ?? 999) || a.id - b.id))
  );
  const maxCases = targetCount >= 18 ? Math.min(3, Math.floor(targetCount / 18)) : targetCount >= 10 ? 1 : 0;
  for (const cl of fullCases.slice(0, maxCases)) {
    if (selected.length + cl.length <= targetCount) {
      for (const q of cl) {
        selected.push(q);
        usedIds.add(q.id);
        catCounts[q.client_needs_code] = (catCounts[q.client_needs_code] ?? 0) + 1;
      }
    }
  }

  const standalone = pool.filter((q) => !usedIds.has(q.id) && q.case_study_id === null);
  while (selected.length < targetCount && standalone.length > 0) {
    const total = Math.max(1, selected.length);
    const availCodes = [...new Set(standalone.map((q) => q.client_needs_code))];
    availCodes.sort((a, b) => {
      const defA = (TARGET_WEIGHTS[a] ?? 0.1) - (catCounts[a] ?? 0) / total;
      const defB = (TARGET_WEIGHTS[b] ?? 0.1) - (catCounts[b] ?? 0) / total;
      return defB - defA;
    });
    const choices = standalone.filter((q) => q.client_needs_code === availCodes[0]);
    const chosen = choices[Math.floor(Math.random() * choices.length)];
    selected.push(chosen);
    usedIds.add(chosen.id);
    catCounts[chosen.client_needs_code] = (catCounts[chosen.client_needs_code] ?? 0) + 1;
    const idx = standalone.indexOf(chosen);
    if (idx >= 0) standalone.splice(idx, 1);
  }

  for (const q of shuffle(pool.filter((x) => !usedIds.has(x.id)))) {
    if (selected.length >= targetCount) break;
    selected.push(q);
  }
  return selected;
}

function finalizeSession(store: StaticStore, session: StoredSession, stopReason: string, passingResult?: string): void {
  const answered = store.examItems.filter((i) => i.session_id === session.id && i.answered_at !== null);
  const scored = answered.filter((i) => !i.is_pretest);
  const earned = scored.reduce((s, i) => s + Number(i.earned_score ?? 0), 0);
  const possible = scored.reduce((s, i) => s + Number(i.max_score ?? 1), 0);
  const acc = possible > 0 ? earned / possible : 0;

  session.status = 'completed';
  session.stop_reason = stopReason;
  session.completed_at = nowIso();
  session.passing_result = passingResult || (session.current_theta >= PASSING_LOGIT ? 'pass' : 'fail');
  session.readiness_level = computeReadinessLevel(session.current_theta, session.current_se, acc);
}

function toSessionSummary(s: StoredSession) {
  return {
    ...s,
    target_count: s.config_json?.target_count ?? null,
  };
}

function updateMistake(
  store: StaticStore,
  userId: number,
  questionId: number,
  earnedScore: number,
  maxScore: number,
  isFullyCorrect: boolean
): void {
  const existing = store.mistakes.find((m) => m.user_id === userId && m.question_id === questionId);
  if (isFullyCorrect) {
    if (existing) {
      existing.is_mastered = true;
      existing.last_earned_score = earnedScore;
      existing.max_score = maxScore;
    }
    return;
  }
  if (existing) {
    existing.wrong_count += 1;
    existing.last_earned_score = earnedScore;
    existing.max_score = maxScore;
    existing.is_mastered = false;
    existing.last_wrong_at = nowIso();
  } else {
    store.mistakes.push({
      id: store.nextIds.mistake++,
      user_id: userId,
      question_id: questionId,
      wrong_count: 1,
      last_earned_score: earnedScore,
      max_score: maxScore,
      is_mastered: false,
      last_wrong_at: nowIso(),
    });
  }
}

function shouldMarkPretest(store: StaticStore, session: StoredSession, seqNum: number, q: TeacherQuestion): boolean {
  if (session.mode !== 'cat' || q.case_study_id !== null) return false;
  if (Number(session.config_json?.initial_pool_size ?? 0) < CAT_MIN_ITEMS) return false;
  const existing = store.examItems.filter((i) => i.session_id === session.id && i.is_pretest).length;
  if (existing >= CAT_PRETEST_TARGET) return false;
  return seqNum % 7 === 0 && seqNum > 5;
}

export async function staticApiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const store = await getStore();
  const method = (options.method || 'GET').toUpperCase();
  const url = new URL(path, 'http://static.local');
  const pathname = url.pathname;
  const body = options.body ? JSON.parse(String(options.body)) : {};

  // 健康检查与 2026 大纲
  if (pathname === '/api/health' && method === 'GET') {
    return { status: 'ok', blueprint: 'NCLEX-RN 2026-04 (static-demo)' } as T;
  }
  if (pathname === '/api/blueprint' && method === 'GET') {
    return store.blueprint as T;
  }

  // 登录与用户
  if (pathname === '/api/auth/login' && method === 'POST') {
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    const user = store.users.find((u) => u.username === username);
    if (!user || user.password !== password) {
      throw new Error('用户名或密码错误');
    }
    if (!user.is_active) {
      throw new Error('账号已停用，请联系老师');
    }
    return {
      access_token: `static:${user.id}`,
      token_type: 'bearer',
      user: stripPassword(user),
    } as T;
  }

  if (pathname === '/api/auth/me' && method === 'GET') {
    return stripPassword(getCurrentUser(store)) as T;
  }

  if (pathname === '/api/users' && method === 'GET') {
    requireTeacher(store);
    return store.users.map(stripPassword) as T;
  }

  if (pathname === '/api/users' && method === 'POST') {
    requireTeacher(store);
    const username = String(body.username || '').trim();
    if (store.users.some((u) => u.username === username)) {
      throw new Error(`用户名 '${username}' 已存在`);
    }
    const created: StoredUser = {
      id: store.nextIds.user++,
      username,
      display_name: String(body.display_name || username).trim(),
      role: body.role === 'teacher' ? 'teacher' : 'student',
      cohort: String(body.cohort || '默认班级').trim() || '默认班级',
      password: String(body.password || 'student123'),
      is_active: true,
      created_at: nowIso(),
    };
    store.users.push(created);
    saveStore(store);
    return stripPassword(created) as T;
  }

  const userMatch = pathname.match(/^\/api\/users\/(\d+)$/);
  if (userMatch && method === 'PATCH') {
    requireTeacher(store);
    const uid = Number(userMatch[1]);
    const user = store.users.find((u) => u.id === uid);
    if (!user) throw new Error('用户不存在');
    if (body.display_name !== undefined) user.display_name = String(body.display_name).trim();
    if (body.cohort !== undefined) user.cohort = String(body.cohort).trim() || '默认班级';
    if (body.is_active !== undefined) user.is_active = Boolean(body.is_active);
    if (body.password !== undefined) user.password = String(body.password);
    saveStore(store);
    return stripPassword(user) as T;
  }

  // Excel 提示（静态网页不支持服务端 xlsx 解析）
  if (pathname.endsWith('-xlsx')) {
    throw new Error('公开网页体验版运行在浏览器本地，暂不支持 .xlsx Excel 导入导出（已支持 JSON 导入导出）。如需 Excel 批量维护请双击本地 一键启动.bat 或部署后端服务。');
  }

  // 题库管理
  if (pathname === '/api/questions/export-json' && method === 'GET') {
    requireTeacher(store);
    const caseCodeById = new Map(store.cases.map((c) => [c.id, c.code]));
    return {
      version: 'nclex-rn-2026-v1',
      case_studies: store.cases.map(({ id: _i, created_by: _c, created_at: _t, ...rest }) => rest),
      questions: store.questions.map((q) => ({
        code: q.code,
        case_study_code: q.case_study_id ? (caseCodeById.get(q.case_study_id) ?? null) : null,
        case_step: q.case_step,
        item_type: q.item_type,
        scoring_rule: q.scoring_rule,
        client_needs_code: q.client_needs_code,
        specialty: q.specialty,
        cjmm_step: q.cjmm_step,
        tags_2026_json: q.tags_2026_json,
        difficulty: q.difficulty,
        max_score: q.max_score,
        stem_en: q.stem_en,
        ehr_tabs_json: q.ehr_tabs_json,
        content_json: q.content_json,
        answer_key_json: q.answer_key_json,
        rationale_json: q.rationale_json,
        source_style: q.source_style,
        status: q.status,
      })),
    } as T;
  }

  if (pathname === '/api/questions/import-json' && method === 'POST') {
    const teacher = requireTeacher(store);
    let importedCases = 0;
    let importedQuestions = 0;
    const errors: Array<{ index: number; code?: string; error: string }> = [];
    const caseIdByCode = new Map(store.cases.map((c) => [c.code, c.id]));
    const existingCodes = new Set(store.questions.map((q) => q.code));
    const seenCodes = new Set<string>();

    for (const c of Array.isArray(body.case_studies) ? body.case_studies : []) {
      if (!c?.code || caseIdByCode.has(c.code)) continue;
      const newCase: StoredCase = {
        id: store.nextIds.case++,
        code: c.code,
        title: c.title || c.code,
        client_needs_code: c.client_needs_code || 'PA',
        specialty: c.specialty || 'Med-Surg',
        scenario_summary: c.scenario_summary || '',
        progressive_ehr_json: c.progressive_ehr_json || {},
        status: c.status || 'draft',
        created_by: teacher.id,
        created_at: nowIso(),
      };
      store.cases.push(newCase);
      caseIdByCode.set(newCase.code, newCase.id);
      importedCases += 1;
    }

    const qList = Array.isArray(body.questions) ? body.questions : [];
    qList.forEach((raw: any, idx: number) => {
      const code = String(raw?.code || '').trim();
      if (!code || !raw?.item_type || !raw?.scoring_rule || !raw?.client_needs_code || !raw?.stem_en) {
        errors.push({ index: idx, code, error: '缺少必填字段（code / item_type / scoring_rule / client_needs_code / stem_en）' });
        return;
      }
      if (existingCodes.has(code) || seenCodes.has(code)) {
        errors.push({ index: idx, code, error: '题目编号已存在或本批次重复，已跳过' });
        return;
      }
      let resolvedCaseId: number | null = raw.case_study_id ?? null;
      if (resolvedCaseId === null && raw.case_study_code) {
        resolvedCaseId = caseIdByCode.get(raw.case_study_code) ?? null;
        if (resolvedCaseId === null) {
          errors.push({ index: idx, code, error: `找不到关联病例编号: ${raw.case_study_code}` });
          return;
        }
      }
      const ts = nowIso();
      store.questions.push({
        id: store.nextIds.question++,
        code,
        case_study_id: resolvedCaseId,
        case_step: raw.case_step ?? null,
        item_type: raw.item_type,
        scoring_rule: raw.scoring_rule,
        client_needs_code: raw.client_needs_code,
        specialty: raw.specialty || 'Med-Surg',
        cjmm_step: raw.cjmm_step ?? null,
        tags_2026_json: raw.tags_2026_json || [],
        difficulty: Number(raw.difficulty ?? 0),
        max_score: Number(raw.max_score ?? 1),
        stem_en: raw.stem_en,
        ehr_tabs_json: raw.ehr_tabs_json || [],
        content_json: raw.content_json || {},
        answer_key_json: raw.answer_key_json || {},
        rationale_json: raw.rationale_json || {},
        source_style: raw.source_style || 'qiyue_original',
        status: raw.status || 'draft',
        created_at: ts,
        updated_at: ts,
      });
      seenCodes.add(code);
      importedQuestions += 1;
    });

    saveStore(store);
    return { imported_cases: importedCases, imported_questions: importedQuestions, errors } as T;
  }

  if (pathname === '/api/questions' && method === 'GET') {
    const user = getCurrentUser(store);
    const cn = url.searchParams.get('client_needs_code') || '';
    const it = url.searchParams.get('item_type') || '';
    const st = url.searchParams.get('status') || '';
    const kw = (url.searchParams.get('keyword') || '').trim().toLowerCase();

    let rows = [...store.questions].sort((a, b) => b.id - a.id);
    if (user.role !== 'teacher') {
      rows = rows.filter((q) => q.status === 'published');
    } else if (st) {
      rows = rows.filter((q) => q.status === st);
    }
    if (cn) rows = rows.filter((q) => q.client_needs_code === cn);
    if (it) rows = rows.filter((q) => q.item_type === it);
    if (kw) {
      rows = rows.filter(
        (q) =>
          q.code.toLowerCase().includes(kw) ||
          q.stem_en.toLowerCase().includes(kw) ||
          q.specialty.toLowerCase().includes(kw)
      );
    }
    if (user.role === 'teacher') return rows as T;
    return rows.map(({ answer_key_json: _a, rationale_json: _r, ehr_tabs_json: _e, content_json: _c, stem_en: _s, ...pub }) => pub) as T;
  }

  if (pathname === '/api/questions' && method === 'POST') {
    requireTeacher(store);
    const code = String(body.code || '').trim();
    if (store.questions.some((q) => q.code === code)) {
      throw new Error(`题目编号 '${code}' 已存在`);
    }
    const ts = nowIso();
    const created: TeacherQuestion = {
      id: store.nextIds.question++,
      code,
      case_study_id: body.case_study_id ?? null,
      case_step: body.case_step ?? null,
      item_type: body.item_type,
      scoring_rule: body.scoring_rule,
      client_needs_code: body.client_needs_code,
      specialty: body.specialty || 'Med-Surg',
      cjmm_step: body.cjmm_step ?? null,
      tags_2026_json: body.tags_2026_json || [],
      difficulty: Number(body.difficulty ?? 0),
      max_score: Number(body.max_score ?? 1),
      stem_en: body.stem_en,
      ehr_tabs_json: body.ehr_tabs_json || [],
      content_json: body.content_json || {},
      answer_key_json: body.answer_key_json || {},
      rationale_json: body.rationale_json || {},
      source_style: body.source_style || 'qiyue_original',
      status: body.status || 'draft',
      created_at: ts,
      updated_at: ts,
    };
    store.questions.push(created);
    saveStore(store);
    return created as T;
  }

  const qStatusMatch = pathname.match(/^\/api\/questions\/(\d+)\/status$/);
  if (qStatusMatch && method === 'PATCH') {
    requireTeacher(store);
    const q = store.questions.find((x) => x.id === Number(qStatusMatch[1]));
    if (!q) throw new Error('题目不存在');
    q.status = body.status;
    q.updated_at = nowIso();
    saveStore(store);
    return q as T;
  }

  const qMatch = pathname.match(/^\/api\/questions\/(\d+)$/);
  if (qMatch) {
    requireTeacher(store);
    const qid = Number(qMatch[1]);
    const qIdx = store.questions.findIndex((x) => x.id === qid);
    if (qIdx < 0) throw new Error('题目不存在');
    if (method === 'GET') return store.questions[qIdx] as T;
    if (method === 'PUT') {
      const target = store.questions[qIdx];
      Object.assign(target, body, { updated_at: nowIso() });
      saveStore(store);
      return target as T;
    }
    if (method === 'DELETE') {
      if (store.examItems.some((i) => i.question_id === qid)) {
        throw new Error('该题已有学员作答记录，建议将状态设为“草稿”下架以保留历史成绩');
      }
      store.mistakes = store.mistakes.filter((m) => m.question_id !== qid);
      store.questions.splice(qIdx, 1);
      saveStore(store);
      return undefined as T;
    }
  }

  if (pathname === '/api/case-studies' && method === 'GET') {
    requireTeacher(store);
    return [...store.cases].sort((a, b) => b.id - a.id) as T;
  }

  // 考试流程
  if (pathname === '/api/exams' && method === 'POST') {
    const user = getCurrentUser(store);
    const mode = body.mode as 'tutor' | 'readiness' | 'cat';
    const allPublished = store.questions.filter((q) => q.status === 'published');
    if (allPublished.length === 0) throw new Error('当前题库中暂无已发布题目');

    if (mode === 'cat') {
      const session: StoredSession = {
        id: store.nextIds.session++,
        user_id: user.id,
        mode: 'cat',
        status: 'in_progress',
        config_json: {
          mode: 'cat',
          target_count: Math.min(CAT_MAX_ITEMS, allPublished.length),
          initial_pool_size: allPublished.length,
        },
        total_answered: 0,
        scored_answered: 0,
        current_theta: 0,
        current_se: 1.25,
        passing_result: 'pending',
        readiness_level: 'pending',
        stop_reason: null,
        time_limit_seconds: body.time_limit_seconds || CAT_TIME_LIMIT_SECONDS,
        elapsed_seconds: 0,
        started_at: nowIso(),
        completed_at: null,
      };
      const checkpoints = allPublished.length < CAT_MIN_ITEMS ? [3, 18, 36] : [10, 38, 66];
      const firstQ = selectNextCatQuestion(0, new Set(), {}, allPublished, new Set(), 0, null, checkpoints);
      if (!firstQ) throw new Error('无法抽取第一道自适应题目');
      store.sessions.push(session);
      store.examItems.push({
        id: store.nextIds.examItem++,
        session_id: session.id,
        question_id: firstQ.id,
        sequence_num: 1,
        is_pretest: false,
        response_json: null,
        earned_score: null,
        max_score: firstQ.max_score,
        is_fully_correct: null,
        time_spent_seconds: 0,
        theta_after: null,
        se_after: null,
        answered_at: null,
      });
      saveStore(store);
      return toSessionSummary(session) as T;
    }

    let pool = [...allPublished];
    if (mode === 'tutor') {
      if (body.mistakes_only) {
        const misIds = new Set(
          store.mistakes.filter((m) => m.user_id === user.id && !m.is_mastered).map((m) => m.question_id)
        );
        pool = pool.filter((q) => misIds.has(q.id));
        if (pool.length === 0) throw new Error('目前没有待攻克的错题，先去做几道练习吧！');
      }
      if (body.weak_areas_only && !body.mistakes_only) {
        const userSessionIds = new Set(store.sessions.filter((s) => s.user_id === user.id).map((s) => s.id));
        const cnPerf: Record<string, [number, number]> = {};
        for (const it of store.examItems) {
          if (!userSessionIds.has(it.session_id) || !it.answered_at || it.is_pretest) continue;
          const q = store.questions.find((x) => x.id === it.question_id);
          if (!q) continue;
          const entry = cnPerf[q.client_needs_code] || [0, 0];
          entry[0] += Number(it.earned_score ?? 0);
          entry[1] += Number(it.max_score ?? 1);
          cnPerf[q.client_needs_code] = entry;
        }
        const entries = Object.entries(cnPerf);
        if (entries.length > 0) {
          entries.sort((a, b) => a[1][0] / Math.max(1, a[1][1]) - b[1][0] / Math.max(1, b[1][1]));
          const below = entries.filter(([, [e, m]]) => m > 0 && e / m < 0.72).map(([c]) => c);
          const weakCodes = new Set(below.length > 0 ? below.slice(0, 3) : entries.slice(0, 2).map(([c]) => c));
          const misIds = new Set(
            store.mistakes.filter((m) => m.user_id === user.id && !m.is_mastered).map((m) => m.question_id)
          );
          const prioritized = pool.filter((q) => weakCodes.has(q.client_needs_code) || misIds.has(q.id));
          if (prioritized.length > 0) pool = prioritized;
        }
      }
      if (Array.isArray(body.client_needs_codes) && body.client_needs_codes.length > 0) {
        const set = new Set(body.client_needs_codes);
        pool = pool.filter((q) => set.has(q.client_needs_code));
      }
      if (Array.isArray(body.specialties) && body.specialties.length > 0) {
        const set = new Set(body.specialties);
        pool = pool.filter((q) => set.has(q.specialty));
      }
      if (Array.isArray(body.cjmm_steps) && body.cjmm_steps.length > 0) {
        const set = new Set(body.cjmm_steps);
        pool = pool.filter((q) => q.cjmm_step && set.has(q.cjmm_step));
      }
      if (pool.length === 0) throw new Error('按当前筛选条件未找到已发布题目，请放宽条件重试');
    }

    const reqCount = Number(body.question_count || (mode === 'readiness' ? 85 : 10));
    const chosen = selectBalancedQuestions(pool, Math.min(reqCount, pool.length));
    const defaultLimit =
      mode === 'tutor' ? Math.max(1800, chosen.length * 180) : Math.max(3600, chosen.length * 150);

    const session: StoredSession = {
      id: store.nextIds.session++,
      user_id: user.id,
      mode,
      status: 'in_progress',
      config_json: {
        mode,
        target_count: chosen.length,
        initial_pool_size: pool.length,
      },
      total_answered: 0,
      scored_answered: 0,
      current_theta: 0,
      current_se: 1.25,
      passing_result: 'pending',
      readiness_level: 'pending',
      stop_reason: null,
      time_limit_seconds: body.time_limit_seconds || defaultLimit,
      elapsed_seconds: 0,
      started_at: nowIso(),
      completed_at: null,
    };
    store.sessions.push(session);
    chosen.forEach((q, idx) => {
      store.examItems.push({
        id: store.nextIds.examItem++,
        session_id: session.id,
        question_id: q.id,
        sequence_num: idx + 1,
        is_pretest: false,
        response_json: null,
        earned_score: null,
        max_score: q.max_score,
        is_fully_correct: null,
        time_spent_seconds: 0,
        theta_after: null,
        se_after: null,
        answered_at: null,
      });
    });
    saveStore(store);
    return toSessionSummary(session) as T;
  }

  if (pathname === '/api/exams/history' && method === 'GET') {
    const user = getCurrentUser(store);
    const uidParam = url.searchParams.get('user_id');
    let targetUid = user.id;
    if (uidParam && Number(uidParam) !== user.id) {
      if (user.role !== 'teacher') throw new Error('仅老师可查看其他学员记录');
      targetUid = Number(uidParam);
    }
    const rows = store.sessions
      .filter((s) => s.user_id === targetUid)
      .sort((a, b) => b.started_at.localeCompare(a.started_at))
      .map(toSessionSummary);
    return rows as T;
  }

  const examCurrentMatch = pathname.match(/^\/api\/exams\/(\d+)\/current$/);
  if (examCurrentMatch && method === 'GET') {
    const user = getCurrentUser(store);
    const session = store.sessions.find((s) => s.id === Number(examCurrentMatch[1]));
    if (!session) throw new Error('考试记录不存在');
    if (session.user_id !== user.id && user.role !== 'teacher') throw new Error('无权访问该考试记录');
    if (session.status === 'completed') {
      return { status: 'completed', session_id: session.id, item: null } as T;
    }
    const pending = store.examItems
      .filter((i) => i.session_id === session.id && i.answered_at === null)
      .sort((a, b) => a.sequence_num - b.sequence_num)[0];
    if (!pending) {
      return { status: 'completed', session_id: session.id, item: null } as T;
    }
    const q = store.questions.find((x) => x.id === pending.question_id)!;
    const cs = q.case_study_id ? store.cases.find((c) => c.id === q.case_study_id) : undefined;
    return {
      status: 'in_progress',
      session_id: session.id,
      mode: session.mode,
      answered_count: session.total_answered,
      target_count: session.config_json?.target_count ?? null,
      time_limit_seconds: session.time_limit_seconds,
      elapsed_seconds: session.elapsed_seconds,
      remaining_seconds: Math.max(0, session.time_limit_seconds - session.elapsed_seconds),
      item: {
        exam_item_id: pending.id,
        sequence_num: pending.sequence_num,
        question_id: q.id,
        code: q.code,
        item_type: q.item_type,
        scoring_rule: q.scoring_rule,
        client_needs_code: q.client_needs_code,
        specialty: q.specialty,
        cjmm_step: q.cjmm_step,
        max_score: q.max_score,
        case_study_id: q.case_study_id,
        case_study_title: cs?.title ?? null,
        case_step: q.case_step,
        stem_en: q.stem_en,
        ehr_tabs: mergeEhrTabs(store, q),
        content: q.content_json,
        tags_2026: q.tags_2026_json,
        mode: session.mode,
      },
    } as T;
  }

  const examAnswerMatch = pathname.match(/^\/api\/exams\/(\d+)\/answer$/);
  if (examAnswerMatch && method === 'POST') {
    const user = getCurrentUser(store);
    const session = store.sessions.find((s) => s.id === Number(examAnswerMatch[1]));
    if (!session) throw new Error('考试记录不存在');
    if (session.user_id !== user.id && user.role !== 'teacher') throw new Error('无权访问该考试记录');
    if (session.status === 'completed') throw new Error('该考试已结束');

    const currentItem = store.examItems
      .filter((i) => i.session_id === session.id && i.answered_at === null)
      .sort((a, b) => a.sequence_num - b.sequence_num)[0];
    if (!currentItem) {
      finalizeSession(store, session, 'all_items_completed');
      saveStore(store);
      return { session_completed: true, stop_reason: session.stop_reason } as T;
    }

    const q = store.questions.find((x) => x.id === currentItem.question_id)!;
    const spent = Math.max(0, Math.floor(Number(body.time_spent_seconds ?? 0)));
    const result = scoreQuestionStatic(q.item_type, q.scoring_rule, q.content_json, q.answer_key_json, body.response_json);

    currentItem.response_json = body.response_json || {};
    currentItem.earned_score = result.earned_score;
    currentItem.max_score = result.max_score;
    currentItem.is_fully_correct = result.is_fully_correct;
    currentItem.time_spent_seconds = spent;
    currentItem.answered_at = nowIso();

    session.total_answered += 1;
    session.elapsed_seconds += spent;
    if (!currentItem.is_pretest) session.scored_answered += 1;

    const scoredRecords: Array<[number, number, number]> = store.examItems
      .filter((i) => i.session_id === session.id && i.answered_at !== null && !i.is_pretest)
      .map((i) => {
        const iq = store.questions.find((x) => x.id === i.question_id)!;
        return [iq.difficulty, Math.round(Number(i.earned_score ?? 0)), Math.max(1, i.max_score)];
      });
    const [theta, se] = estimateAbilityEap(scoredRecords);
    session.current_theta = theta;
    session.current_se = se;
    currentItem.theta_after = theta;
    currentItem.se_after = se;

    updateMistake(store, session.user_id, q.id, result.earned_score, result.max_score, result.is_fully_correct);

    let sessionCompleted = false;
    let stopReason: string | null = null;

    if (session.mode === 'cat') {
      const allPublished = store.questions.filter((x) => x.status === 'published');
      const answeredItems = store.examItems.filter((i) => i.session_id === session.id && i.answered_at !== null);
      const answeredIds = new Set(answeredItems.map((i) => i.question_id));
      const catCounts: Record<string, number> = {};
      const casesUsed = new Set<number>();
      for (const it of answeredItems) {
        const iq = store.questions.find((x) => x.id === it.question_id)!;
        catCounts[iq.client_needs_code] = (catCounts[iq.client_needs_code] ?? 0) + 1;
        if (iq.case_study_id !== null) casesUsed.add(iq.case_study_id);
      }

      let activeCaseId: number | null = null;
      if (q.case_study_id !== null) {
        const hasMoreInCase = allPublished.some(
          (x) => x.case_study_id === q.case_study_id && !answeredIds.has(x.id)
        );
        if (hasMoreInCase) activeCaseId = q.case_study_id;
      }

      const [shouldStop, reason, passingResult] = evaluateCatStopping(
        session.total_answered,
        session.scored_answered,
        theta,
        se,
        session.elapsed_seconds,
        activeCaseId !== null,
        false
      );
      if (shouldStop) {
        finalizeSession(store, session, reason || 'cat_stopped', passingResult);
        sessionCompleted = true;
        stopReason = session.stop_reason;
      } else {
        const checkpoints = allPublished.length < CAT_MIN_ITEMS ? [3, 18, 36] : [10, 38, 66];
        const nextQ = selectNextCatQuestion(
          theta,
          answeredIds,
          catCounts,
          allPublished,
          casesUsed,
          session.total_answered,
          activeCaseId,
          checkpoints
        );
        if (!nextQ) {
          finalizeSession(store, session, 'pool_exhausted');
          sessionCompleted = true;
          stopReason = session.stop_reason;
        } else {
          const nextSeq = session.total_answered + 1;
          store.examItems.push({
            id: store.nextIds.examItem++,
            session_id: session.id,
            question_id: nextQ.id,
            sequence_num: nextSeq,
            is_pretest: shouldMarkPretest(store, session, nextSeq, nextQ),
            response_json: null,
            earned_score: null,
            max_score: nextQ.max_score,
            is_fully_correct: null,
            time_spent_seconds: 0,
            theta_after: null,
            se_after: null,
            answered_at: null,
          });
        }
      }
    } else {
      const hasPending = store.examItems.some((i) => i.session_id === session.id && i.answered_at === null);
      if (!hasPending) {
        finalizeSession(store, session, 'all_items_completed');
        sessionCompleted = true;
        stopReason = session.stop_reason;
      }
    }

    saveStore(store);
    const payload: Record<string, any> = {
      session_completed: sessionCompleted,
      stop_reason: stopReason,
      answered_count: session.total_answered,
      elapsed_seconds: session.elapsed_seconds,
    };
    if (session.mode === 'tutor') {
      payload.feedback = {
        earned_score: result.earned_score,
        max_score: result.max_score,
        is_fully_correct: result.is_fully_correct,
        scoring_rule: result.scoring_rule,
        breakdown: result.breakdown,
        answer_key: q.answer_key_json,
        rationale: q.rationale_json,
        theta_after: theta,
      };
    }
    return payload as T;
  }

  const examFinishMatch = pathname.match(/^\/api\/exams\/(\d+)\/finish$/);
  if (examFinishMatch && method === 'POST') {
    const user = getCurrentUser(store);
    const session = store.sessions.find((s) => s.id === Number(examFinishMatch[1]));
    if (!session) throw new Error('考试记录不存在');
    if (session.user_id !== user.id && user.role !== 'teacher') throw new Error('无权访问该考试记录');
    if (session.status !== 'completed') {
      finalizeSession(store, session, 'manual_finish');
      saveStore(store);
    }
    return {
      session_id: session.id,
      status: session.status,
      passing_result: session.passing_result,
      stop_reason: session.stop_reason,
    } as T;
  }

  const examReportMatch = pathname.match(/^\/api\/exams\/(\d+)\/report$/);
  if (examReportMatch && method === 'GET') {
    const user = getCurrentUser(store);
    const session = store.sessions.find((s) => s.id === Number(examReportMatch[1]));
    if (!session) throw new Error('考试记录不存在');
    if (session.user_id !== user.id && user.role !== 'teacher') throw new Error('无权访问该考试记录');
    if (session.status !== 'completed') throw new Error('考试尚未结束，请先完成答题或交卷后再查看考评报告');

    const answered = store.examItems
      .filter((i) => i.session_id === session.id && i.answered_at !== null)
      .sort((a, b) => a.sequence_num - b.sequence_num);
    const scored = answered.filter((i) => !i.is_pretest);
    const totalEarned = scored.reduce((s, i) => s + Number(i.earned_score ?? 0), 0);
    const totalPossible = scored.reduce((s, i) => s + Number(i.max_score ?? 1), 0);
    const accuracy = totalPossible > 0 ? Math.round((totalEarned / totalPossible) * 10000) / 10000 : 0;
    const totalTime = answered.reduce((s, i) => s + i.time_spent_seconds, 0);
    const avgTime = answered.length > 0 ? Math.round((totalTime / answered.length) * 10) / 10 : 0;

    const abilityCurve = answered.map((i) => {
      const q = store.questions.find((x) => x.id === i.question_id)!;
      const t = Number(i.theta_after ?? 0);
      const s = Number(i.se_after ?? 1.25);
      return {
        sequence_num: i.sequence_num,
        theta: Math.round(t * 1000) / 1000,
        se: Math.round(s * 1000) / 1000,
        ci_low: Math.round((t - 1.96 * s) * 1000) / 1000,
        ci_high: Math.round((t + 1.96 * s) * 1000) / 1000,
        passing_line: PASSING_LOGIT,
        is_fully_correct: Boolean(i.is_fully_correct),
        client_needs_code: q.client_needs_code,
      };
    });

    const cnStats: Record<string, { count: number; earned: number; max: number }> = {};
    const cjmmStats: Record<string, { count: number; earned: number; max: number }> = {};
    for (const i of scored) {
      const q = store.questions.find((x) => x.id === i.question_id)!;
      const c = (cnStats[q.client_needs_code] ||= { count: 0, earned: 0, max: 0 });
      c.count += 1;
      c.earned += Number(i.earned_score ?? 0);
      c.max += Number(i.max_score ?? 1);
      if (q.cjmm_step) {
        const st = (cjmmStats[q.cjmm_step] ||= { count: 0, earned: 0, max: 0 });
        st.count += 1;
        st.earned += Number(i.earned_score ?? 0);
        st.max += Number(i.max_score ?? 1);
      }
    }

    const typeMap = new Map(store.blueprint.item_types.map((t) => [t.code, t.name_zh]));

    return {
      session: {
        id: session.id,
        user_id: session.user_id,
        mode: session.mode,
        status: session.status,
        total_answered: session.total_answered,
        scored_answered: session.scored_answered,
        current_theta: Math.round(session.current_theta * 1000) / 1000,
        current_se: Math.round(session.current_se * 1000) / 1000,
        passing_result: session.passing_result,
        readiness_level: session.readiness_level,
        readiness_label_zh: READINESS_ZH[session.readiness_level] || session.readiness_level,
        stop_reason: session.stop_reason,
        stop_reason_zh: STOP_REASON_ZH[session.stop_reason || ''] || session.stop_reason || '',
        elapsed_seconds: session.elapsed_seconds,
        avg_time_seconds: avgTime,
        total_earned: Math.round(totalEarned * 100) / 100,
        total_possible: totalPossible,
        accuracy,
        started_at: session.started_at,
        completed_at: session.completed_at,
      },
      ability_curve: abilityCurve,
      client_needs_breakdown: store.blueprint.client_needs.map((cat) => {
        const st = cnStats[cat.code] || { count: 0, earned: 0, max: 0 };
        const acc = st.max > 0 ? st.earned / st.max : 0;
        const [enLbl, zhLbl] = ratingLabel(acc, st.count);
        return {
          code: cat.code,
          name_en: cat.name_en,
          name_zh: cat.name_zh,
          target_range: `${Math.round(cat.min_pct * 100)}%–${Math.round(cat.max_pct * 100)}%`,
          item_count: st.count,
          earned_score: Math.round(st.earned * 100) / 100,
          max_score: st.max,
          accuracy: Math.round(acc * 10000) / 10000,
          rating_en: enLbl,
          rating_zh: zhLbl,
        };
      }),
      cjmm_breakdown: store.blueprint.cjmm_steps.map((step) => {
        const st = cjmmStats[step.code] || { count: 0, earned: 0, max: 0 };
        const acc = st.max > 0 ? st.earned / st.max : 0;
        const [enLbl, zhLbl] = ratingLabel(acc, st.count);
        return {
          code: step.code,
          step: step.step,
          name_en: step.name_en,
          name_zh: step.name_zh,
          item_count: st.count,
          earned_score: Math.round(st.earned * 100) / 100,
          max_score: st.max,
          accuracy: Math.round(acc * 10000) / 10000,
          rating_en: enLbl,
          rating_zh: zhLbl,
        };
      }),
      items: answered.map((i) => {
        const q = store.questions.find((x) => x.id === i.question_id)!;
        return {
          sequence_num: i.sequence_num,
          question_id: q.id,
          code: q.code,
          item_type: q.item_type,
          item_type_zh: typeMap.get(q.item_type) || q.item_type,
          scoring_rule: q.scoring_rule,
          client_needs_code: q.client_needs_code,
          specialty: q.specialty,
          cjmm_step: q.cjmm_step,
          tags_2026: q.tags_2026_json,
          is_pretest: i.is_pretest,
          stem_en: q.stem_en,
          ehr_tabs: mergeEhrTabs(store, q),
          content: q.content_json,
          response: i.response_json,
          answer_key: q.answer_key_json,
          rationale: q.rationale_json,
          earned_score: Number(i.earned_score ?? 0),
          max_score: i.max_score,
          is_fully_correct: Boolean(i.is_fully_correct),
          time_spent_seconds: i.time_spent_seconds,
          is_slow: i.time_spent_seconds > 150,
        };
      }),
    } as T;
  }

  // 统计与错题本
  if (pathname === '/api/analytics/student/overview' && method === 'GET') {
    const user = getCurrentUser(store);
    const sessions = store.sessions
      .filter((s) => s.user_id === user.id)
      .sort((a, b) => b.started_at.localeCompare(a.started_at));
    const completed = sessions.filter((s) => s.status === 'completed');
    const userSessionIds = new Set(sessions.map((s) => s.id));
    const answeredItems = store.examItems.filter(
      (i) => userSessionIds.has(i.session_id) && i.answered_at !== null && !i.is_pretest
    );
    const earned = answeredItems.reduce((s, i) => s + Number(i.earned_score ?? 0), 0);
    const possible = answeredItems.reduce((s, i) => s + Number(i.max_score ?? 1), 0);
    const cnStats: Record<string, { count: number; earned: number; max: number }> = {};
    for (const i of answeredItems) {
      const q = store.questions.find((x) => x.id === i.question_id);
      if (!q) continue;
      const st = (cnStats[q.client_needs_code] ||= { count: 0, earned: 0, max: 0 });
      st.count += 1;
      st.earned += Number(i.earned_score ?? 0);
      st.max += Number(i.max_score ?? 1);
    }
    const published = store.questions.filter((q) => q.status === 'published');
    const latest = completed[0];
    return {
      total_questions_answered: answeredItems.length,
      total_sessions_completed: completed.length,
      overall_accuracy: possible > 0 ? Math.round((earned / possible) * 10000) / 10000 : 0,
      latest_theta: latest ? Math.round(latest.current_theta * 1000) / 1000 : 0,
      latest_readiness: latest ? latest.readiness_level : 'pending',
      latest_readiness_zh: READINESS_ZH[latest ? latest.readiness_level : 'pending'] || '待评估',
      unmastered_mistakes: store.mistakes.filter((m) => m.user_id === user.id && !m.is_mastered).length,
      published_question_count: published.length,
      published_case_study_count: store.cases.filter((c) => c.status === 'published').length,
      available_specialties: [...new Set(published.map((q) => q.specialty).filter(Boolean))].sort(),
      client_needs_mastery: store.blueprint.client_needs.map((cat) => {
        const st = cnStats[cat.code] || { count: 0, earned: 0, max: 0 };
        const acc = st.max > 0 ? st.earned / st.max : 0;
        const [enLbl, zhLbl] = ratingLabel(acc, st.count);
        return {
          code: cat.code,
          name_en: cat.name_en,
          name_zh: cat.name_zh,
          target_range: `${Math.round(cat.min_pct * 100)}%–${Math.round(cat.max_pct * 100)}%`,
          answered_count: st.count,
          accuracy: Math.round(acc * 10000) / 10000,
          rating_zh: zhLbl,
          rating_en: enLbl,
        };
      }),
    } as T;
  }

  if (pathname === '/api/analytics/mistakes' && method === 'GET') {
    const user = getCurrentUser(store);
    const cnMap = new Map(store.blueprint.client_needs.map((c) => [c.code, c.name_zh]));
    const typeMap = new Map(store.blueprint.item_types.map((t) => [t.code, t.name_zh]));
    return store.mistakes
      .filter((m) => m.user_id === user.id)
      .sort((a, b) => Number(a.is_mastered) - Number(b.is_mastered) || b.last_wrong_at.localeCompare(a.last_wrong_at))
      .map((m) => {
        const q = store.questions.find((x) => x.id === m.question_id)!;
        return {
          id: m.id,
          question_id: q.id,
          code: q.code,
          client_needs_code: q.client_needs_code,
          client_needs_zh: cnMap.get(q.client_needs_code) || q.client_needs_code,
          specialty: q.specialty,
          item_type: q.item_type,
          item_type_zh: typeMap.get(q.item_type) || q.item_type,
          stem_preview: q.stem_en.slice(0, 120) + (q.stem_en.length > 120 ? '...' : ''),
          wrong_count: m.wrong_count,
          last_earned_score: m.last_earned_score,
          max_score: m.max_score,
          is_mastered: m.is_mastered,
          last_wrong_at: m.last_wrong_at,
        };
      }) as T;
  }

  if (pathname === '/api/analytics/teacher/overview' && method === 'GET') {
    requireTeacher(store);
    const students = store.users.filter((u) => u.role === 'student');
    const statusCounts: Record<string, number> = { draft: 0, review: 0, published: 0 };
    const cnCounts: Record<string, { total: number; published: number }> = {};
    for (const c of store.blueprint.client_needs) cnCounts[c.code] = { total: 0, published: 0 };
    const typeCounts: Record<string, number> = {};
    for (const q of store.questions) {
      statusCounts[q.status] = (statusCounts[q.status] ?? 0) + 1;
      if (cnCounts[q.client_needs_code]) {
        cnCounts[q.client_needs_code].total += 1;
        if (q.status === 'published') cnCounts[q.client_needs_code].published += 1;
      }
      typeCounts[q.item_type] = (typeCounts[q.item_type] ?? 0) + 1;
    }

    const completed = store.sessions
      .filter((s) => s.status === 'completed')
      .sort((a, b) => (b.completed_at || '').localeCompare(a.completed_at || ''));
    const passCount = completed.filter((s) => s.passing_result === 'pass').length;

    const allAnswered = store.examItems.filter((i) => i.answered_at !== null && !i.is_pretest);
    const classCn: Record<string, { earned: number; max: number; count: number }> = {};
    const classCjmm: Record<string, { earned: number; max: number; count: number }> = {};
    for (const it of allAnswered) {
      const q = store.questions.find((x) => x.id === it.question_id);
      if (!q) continue;
      const c = (classCn[q.client_needs_code] ||= { earned: 0, max: 0, count: 0 });
      c.earned += Number(it.earned_score ?? 0);
      c.max += Number(it.max_score ?? 1);
      c.count += 1;
      if (q.cjmm_step) {
        const s = (classCjmm[q.cjmm_step] ||= { earned: 0, max: 0, count: 0 });
        s.earned += Number(it.earned_score ?? 0);
        s.max += Number(it.max_score ?? 1);
        s.count += 1;
      }
    }

    const coverage = store.blueprint.client_needs.map((cat) => {
      const cc = cnCounts[cat.code] || { total: 0, published: 0 };
      const st = classCn[cat.code];
      return {
        code: cat.code,
        name_en: cat.name_en,
        name_zh: cat.name_zh,
        target_weight: cat.target_weight,
        target_range: `${Math.round(cat.min_pct * 100)}%–${Math.round(cat.max_pct * 100)}%`,
        total_questions: cc.total,
        published_questions: cc.published,
        class_accuracy: st && st.max > 0 ? Math.round((st.earned / st.max) * 10000) / 10000 : null,
        class_attempts: st?.count ?? 0,
      };
    });

    const cjmmBreakdown = store.blueprint.cjmm_steps.map((step) => {
      const st = classCjmm[step.code];
      return {
        code: step.code,
        step: step.step,
        name_en: step.name_en,
        name_zh: step.name_zh,
        class_accuracy: st && st.max > 0 ? Math.round((st.earned / st.max) * 10000) / 10000 : null,
        class_attempts: st?.count ?? 0,
      };
    });

    const cohortMap = new Map<string, any>();
    const studentRows = students.map((stu) => {
      const stuSessions = completed.filter((s) => s.user_id === stu.id);
      const latest = stuSessions[0];
      const sIds = new Set(stuSessions.map((s) => s.id));
      const stuItems = store.examItems.filter(
        (i) => sIds.has(i.session_id) && i.answered_at !== null && !i.is_pretest
      );
      const earned = stuItems.reduce((s, i) => s + Number(i.earned_score ?? 0), 0);
      const possible = stuItems.reduce((s, i) => s + Number(i.max_score ?? 1), 0);

      const cm = cohortMap.get(stu.cohort) || {
        cohort: stu.cohort,
        student_count: 0,
        completed_sessions: 0,
        pass_sessions: 0,
        earned: 0,
        possible: 0,
        theta_sum: 0,
        theta_count: 0,
      };
      cm.student_count += 1;
      cm.completed_sessions += stuSessions.length;
      cm.pass_sessions += stuSessions.filter((s) => s.passing_result === 'pass').length;
      cm.earned += earned;
      cm.possible += possible;
      if (latest) {
        cm.theta_sum += latest.current_theta;
        cm.theta_count += 1;
      }
      cohortMap.set(stu.cohort, cm);

      return {
        id: stu.id,
        username: stu.username,
        display_name: stu.display_name,
        cohort: stu.cohort,
        is_active: stu.is_active,
        completed_sessions: stuSessions.length,
        overall_accuracy: possible > 0 ? Math.round((earned / possible) * 10000) / 10000 : 0,
        latest_theta: latest ? Math.round(latest.current_theta * 1000) / 1000 : null,
        latest_passing_result: latest ? latest.passing_result : 'pending',
        latest_readiness_zh: READINESS_ZH[latest ? latest.readiness_level : 'pending'] || '待评估',
      };
    });

    return {
      student_count: students.length,
      question_total: store.questions.length,
      case_study_total: store.cases.length,
      question_status_counts: statusCounts,
      completed_session_count: completed.length,
      class_pass_rate: completed.length > 0 ? Math.round((passCount / completed.length) * 10000) / 10000 : 0,
      client_needs_coverage: coverage,
      cjmm_class_breakdown: cjmmBreakdown,
      weakest_client_needs: coverage
        .filter((c) => c.class_accuracy !== null)
        .sort((a, b) => (a.class_accuracy ?? 0) - (b.class_accuracy ?? 0))
        .slice(0, 2),
      weakest_cjmm: cjmmBreakdown
        .filter((s) => s.class_accuracy !== null)
        .sort((a, b) => (a.class_accuracy ?? 0) - (b.class_accuracy ?? 0))
        .slice(0, 2),
      cohort_comparison: [...cohortMap.values()].map((cm) => ({
        cohort: cm.cohort,
        student_count: cm.student_count,
        completed_sessions: cm.completed_sessions,
        pass_rate: cm.completed_sessions > 0 ? Math.round((cm.pass_sessions / cm.completed_sessions) * 10000) / 10000 : null,
        avg_accuracy: cm.possible > 0 ? Math.round((cm.earned / cm.possible) * 10000) / 10000 : null,
        avg_theta: cm.theta_count > 0 ? Math.round((cm.theta_sum / cm.theta_count) * 1000) / 1000 : null,
      })),
      item_type_counts: typeCounts,
      students: studentRows,
    } as T;
  }

  throw new Error(`未支持的静态模式接口：${method} ${pathname}`);
}

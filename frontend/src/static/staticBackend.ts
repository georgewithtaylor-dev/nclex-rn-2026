/**
 * 浏览器端轻量后端（仅在 VITE_STATIC_MODE=true 的 GitHub Pages 公开体验版中启用）。
 *
 * 6000+ 题分片架构设计：
 * 1. 只读内置题库从 `${BASE_URL}data/manifest.json` 并发拉取病例与分类分片，仅保存在内存中，
 *    绝不写入 localStorage（避免超过浏览器 5 MB 存储上限）。
 * 2. localStorage（键 `nclex_rn_2026_user_state_v2`）仅保存轻量用户态：账号、考试会话、
 *    作答、错题本、收藏本、老师新增自定义题与少量修改/删除覆盖记录。
 * 3. 自动兼容旧版 `nclex_rn_2026_static_store_v1`，按题目 code 无损迁移历史记录与自定义题后清理旧键。
 */

import {
  CAT_MAX_ITEMS,
  CAT_MIN_ITEMS,
  CAT_PRETEST_TARGET,
  CAT_TIME_LIMIT_SECONDS,
  PASSING_LOGIT,
  TARGET_WEIGHTS,
  computeLikelihoodLevel,
  estimateAbilityEapFull,
  evaluateCatStopping,
  selectNextCatQuestion,
} from './staticCat';
import { scoreQuestionStatic } from './staticScoring';
import type { BlueprintMeta, EhrTab, TeacherQuestion, User } from '../types';

const LEGACY_STORE_KEY = 'nclex_rn_2026_static_store_v1';
const USER_STATE_KEY = 'nclex_rn_2026_user_state_v2';
const TOKEN_KEY = 'nclex_rn_token';
const CUSTOM_ID_START = 100001;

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
  bank_pool?: 'practice' | 'cat';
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
  passing_probability?: number;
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

interface StoredBookmark {
  id: number;
  user_id: number;
  question_id: number;
  created_at: string;
}

interface StoredVocab {
  id: number;
  user_id: number;
  word: string;
  word_key: string;
  phonetic: string;
  zh_meaning: string;
  en_definition: string;
  is_mastered: boolean;
  created_at: string;
}

interface UserStateV2 {
  version: 2;
  nextIds: {
    user: number;
    customCase: number;
    customQuestion: number;
    session: number;
    examItem: number;
    mistake: number;
    bookmark: number;
    vocab?: number;
  };
  users: StoredUser[];
  sessions: StoredSession[];
  examItems: StoredExamItem[];
  mistakes: StoredMistake[];
  bookmarks: StoredBookmark[];
  vocabulary?: StoredVocab[];
  customCases: StoredCase[];
  customQuestions: TeacherQuestion[];
  questionOverrides: Record<string, Partial<TeacherQuestion>>;
  deletedQuestionCodes: string[];
}

interface BankManifest {
  bank_version: string;
  total_cases: number;
  total_questions: number;
  practice_total?: number;
  cat_total?: number;
  blueprint: BlueprintMeta;
  case_chunks: string[];
  question_chunks: string[];
}

interface RuntimeStore {
  blueprint: BlueprintMeta;
  bankVersion: string;
  baseCases: StoredCase[];
  baseQuestions: TeacherQuestion[];
  baseCaseCodes: Set<string>;
  baseQuestionCodes: Set<string>;
  userState: UserStateV2;
  cases: StoredCase[];
  questions: TeacherQuestion[];
  caseById: Map<number, StoredCase>;
  questionById: Map<number, TeacherQuestion>;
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
  practice: '日常练习（不评判通过）',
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

function createDefaultUserState(): UserStateV2 {
  const ts = nowIso();
  return {
    version: 2,
    nextIds: {
      user: 3,
      customCase: CUSTOM_ID_START,
      customQuestion: CUSTOM_ID_START,
      session: 1,
      examItem: 1,
      mistake: 1,
      bookmark: 1,
      vocab: 1,
    },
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
    sessions: [],
    examItems: [],
    mistakes: [],
    bookmarks: [],
    vocabulary: [],
    customCases: [],
    customQuestions: [],
    questionOverrides: {},
    deletedQuestionCodes: [],
  };
}

function rebuildIndexes(store: RuntimeStore): void {
  const deletedSet = new Set(store.userState.deletedQuestionCodes);
  const cases = [...store.baseCases, ...store.userState.customCases];
  const mergedQuestions: TeacherQuestion[] = [];

  for (const bq of store.baseQuestions) {
    if (deletedSet.has(bq.code)) continue;
    const override = store.userState.questionOverrides[bq.code];
    mergedQuestions.push(override ? { ...bq, ...override, id: bq.id, code: bq.code } : bq);
  }
  for (const cq of store.userState.customQuestions) {
    mergedQuestions.push(cq);
  }

  store.cases = cases;
  store.questions = mergedQuestions;
  store.caseById = new Map(cases.map((c) => [c.id, c]));
  store.questionById = new Map(mergedQuestions.map((q) => [q.id, q]));
}

function saveUserState(store: RuntimeStore): void {
  try {
    localStorage.setItem(USER_STATE_KEY, JSON.stringify(store.userState));
  } catch {
    // 隐私模式或空间不足时保留内存态
  }
}

async function fetchManifestBank(): Promise<{
  blueprint: BlueprintMeta;
  bankVersion: string;
  baseCases: StoredCase[];
  baseQuestions: TeacherQuestion[];
}> {
  const baseUrl = import.meta.env.BASE_URL || '/';
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;

  const mResp = await fetch(`${normalizedBase}data/manifest.json`);
  if (!mResp.ok) {
    throw new Error(`加载题库清单失败（状态码 ${mResp.status}）`);
  }
  const manifest = (await mResp.json()) as BankManifest;

  const [caseChunks, questionChunks] = await Promise.all([
    Promise.all(
      (manifest.case_chunks || []).map(async (fname) => {
        const r = await fetch(`${normalizedBase}data/${fname}`);
        if (!r.ok) throw new Error(`加载病例分片 ${fname} 失败（${r.status}）`);
        return (await r.json()) as any[];
      })
    ),
    Promise.all(
      (manifest.question_chunks || []).map(async (fname) => {
        const r = await fetch(`${normalizedBase}data/${fname}`);
        if (!r.ok) throw new Error(`加载题库分片 ${fname} 失败（${r.status}）`);
        return (await r.json()) as any[];
      })
    ),
  ]);

  const ts = nowIso();
  const rawCases = caseChunks.flat().sort((a, b) => String(a.code).localeCompare(String(b.code)));
  const caseIdByCode = new Map<string, number>();
  const baseCases: StoredCase[] = rawCases.map((c, idx) => {
    const id = idx + 1;
    caseIdByCode.set(c.code, id);
    return {
      id,
      code: c.code,
      title: c.title,
      client_needs_code: c.client_needs_code,
      specialty: c.specialty || 'Med-Surg',
      scenario_summary: c.scenario_summary || '',
      progressive_ehr_json: c.progressive_ehr_json || {},
      bank_pool: c.bank_pool === 'practice' ? 'practice' : 'cat',
      status: c.status || 'published',
      created_by: 1,
      created_at: ts,
    };
  });

  const rawQuestions = questionChunks
    .flat()
    .sort((a, b) => String(a.code).localeCompare(String(b.code)));
  const baseQuestions: TeacherQuestion[] = rawQuestions.map((q, idx) => {
    const id = idx + 1;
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
      bank_pool: q.bank_pool === 'cat' ? 'cat' : 'practice',
      status: q.status || 'published',
      created_at: ts,
      updated_at: ts,
    };
  });

  return {
    blueprint: manifest.blueprint,
    bankVersion: manifest.bank_version,
    baseCases,
    baseQuestions,
  };
}

function migrateLegacyV1(
  rawLegacy: any,
  baseCases: StoredCase[],
  baseQuestions: TeacherQuestion[]
): UserStateV2 {
  const next = createDefaultUserState();
  const baseCaseIdByCode = new Map(baseCases.map((c) => [c.code, c.id]));
  const baseQIdByCode = new Map(baseQuestions.map((q) => [q.code, q.id]));

  if (Array.isArray(rawLegacy.users) && rawLegacy.users.length > 0) {
    next.users = rawLegacy.users;
    const maxUid = Math.max(...next.users.map((u) => Number(u.id) || 0), 2);
    next.nextIds.user = maxUid + 1;
  }

  const oldCaseCodeById = new Map<number, string>();
  const caseIdRemap = new Map<number, number>();
  for (const c of Array.isArray(rawLegacy.cases) ? rawLegacy.cases : []) {
    oldCaseCodeById.set(c.id, c.code);
    const mapped = baseCaseIdByCode.get(c.code);
    if (mapped !== undefined) {
      caseIdRemap.set(c.id, mapped);
    } else {
      const newId = next.nextIds.customCase++;
      next.customCases.push({ ...c, id: newId });
      caseIdRemap.set(c.id, newId);
    }
  }

  const qIdRemap = new Map<number, number>();
  for (const q of Array.isArray(rawLegacy.questions) ? rawLegacy.questions : []) {
    const mapped = baseQIdByCode.get(q.code);
    if (mapped !== undefined) {
      qIdRemap.set(q.id, mapped);
    } else {
      const newId = next.nextIds.customQuestion++;
      const mappedCase =
        q.case_study_id !== null && q.case_study_id !== undefined
          ? (caseIdRemap.get(q.case_study_id) ?? null)
          : null;
      next.customQuestions.push({ ...q, id: newId, case_study_id: mappedCase });
      qIdRemap.set(q.id, newId);
    }
  }

  if (Array.isArray(rawLegacy.sessions)) {
    next.sessions = rawLegacy.sessions;
    const maxSid = Math.max(...next.sessions.map((s) => Number(s.id) || 0), 0);
    next.nextIds.session = maxSid + 1;
  }

  if (Array.isArray(rawLegacy.examItems)) {
    next.examItems = rawLegacy.examItems
      .map((item: StoredExamItem) => {
        const mappedQ = qIdRemap.get(item.question_id);
        return mappedQ !== undefined ? { ...item, question_id: mappedQ } : null;
      })
      .filter(Boolean) as StoredExamItem[];
    const maxEid = Math.max(...next.examItems.map((i) => Number(i.id) || 0), 0);
    next.nextIds.examItem = maxEid + 1;
  }

  if (Array.isArray(rawLegacy.mistakes)) {
    next.mistakes = rawLegacy.mistakes
      .map((m: StoredMistake) => {
        const mappedQ = qIdRemap.get(m.question_id);
        return mappedQ !== undefined ? { ...m, question_id: mappedQ } : null;
      })
      .filter(Boolean) as StoredMistake[];
    const maxMid = Math.max(...next.mistakes.map((m) => Number(m.id) || 0), 0);
    next.nextIds.mistake = maxMid + 1;
  }

  return next;
}

let cachedStore: RuntimeStore | null = null;
let initPromise: Promise<RuntimeStore> | null = null;

async function getStore(): Promise<RuntimeStore> {
  if (cachedStore) return cachedStore;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const bank = await fetchManifestBank();
    let userState: UserStateV2 | null = null;

    try {
      const rawV2 = localStorage.getItem(USER_STATE_KEY);
      if (rawV2) {
        const parsed = JSON.parse(rawV2) as UserStateV2;
        if (parsed?.version === 2 && Array.isArray(parsed.users)) {
          userState = {
            ...createDefaultUserState(),
            ...parsed,
            nextIds: {
              ...createDefaultUserState().nextIds,
              ...(parsed.nextIds || {}),
              vocab: parsed.nextIds?.vocab ?? 1,
            },
            bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [],
            vocabulary: Array.isArray(parsed.vocabulary) ? parsed.vocabulary : [],
            customCases: Array.isArray(parsed.customCases) ? parsed.customCases : [],
            customQuestions: Array.isArray(parsed.customQuestions) ? parsed.customQuestions : [],
            questionOverrides: parsed.questionOverrides || {},
            deletedQuestionCodes: Array.isArray(parsed.deletedQuestionCodes)
              ? parsed.deletedQuestionCodes
              : [],
          };
        }
      }
    } catch {
      userState = null;
    }

    if (!userState) {
      try {
        const rawV1 = localStorage.getItem(LEGACY_STORE_KEY);
        if (rawV1) {
          const parsedV1 = JSON.parse(rawV1);
          if (parsedV1?.initialized) {
            userState = migrateLegacyV1(parsedV1, bank.baseCases, bank.baseQuestions);
            localStorage.setItem(USER_STATE_KEY, JSON.stringify(userState));
            localStorage.removeItem(LEGACY_STORE_KEY);
          }
        }
      } catch {
        // 忽略损坏的旧缓存
      }
    }

    if (!userState) {
      userState = createDefaultUserState();
      try {
        localStorage.setItem(USER_STATE_KEY, JSON.stringify(userState));
      } catch {
        // ignore storage quota errors
      }
    }

    const runtime: RuntimeStore = {
      blueprint: bank.blueprint,
      bankVersion: bank.bankVersion,
      baseCases: bank.baseCases,
      baseQuestions: bank.baseQuestions,
      baseCaseCodes: new Set(bank.baseCases.map((c) => c.code)),
      baseQuestionCodes: new Set(bank.baseQuestions.map((q) => q.code)),
      userState,
      cases: [],
      questions: [],
      caseById: new Map(),
      questionById: new Map(),
    };
    rebuildIndexes(runtime);
    cachedStore = runtime;
    return runtime;
  })();

  try {
    return await initPromise;
  } finally {
    initPromise = null;
  }
}

function getCurrentUser(store: RuntimeStore): StoredUser {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token || !token.startsWith('static:')) {
    throw new Error('请先登录');
  }
  const id = Number(token.slice('static:'.length));
  const user = store.userState.users.find((u) => u.id === id);
  if (!user || !user.is_active) {
    throw new Error('账号不存在或已停用');
  }
  return user;
}

function requireTeacher(store: RuntimeStore): StoredUser {
  const user = getCurrentUser(store);
  if (user.role !== 'teacher') {
    throw new Error('仅老师角色可执行该操作');
  }
  return user;
}

function mergeEhrTabs(store: RuntimeStore, q: TeacherQuestion): EhrTab[] {
  const tabs: EhrTab[] = [];
  if (q.case_study_id !== null) {
    const cs = store.caseById.get(q.case_study_id);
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
      caseLists.length > 0
        ? Math.max(1, Math.floor(standalone.length / (caseLists.length + 1)))
        : standalone.length;
    return [...standalone.slice(0, insertPos), ...caseLists.flat(), ...standalone.slice(insertPos)];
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
  const maxCases =
    targetCount >= 18 ? Math.min(3, Math.floor(targetCount / 18)) : targetCount >= 10 ? 1 : 0;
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

function finalizeSession(
  store: RuntimeStore,
  session: StoredSession,
  stopReason: string,
  passingResult?: string
): void {
  const answered = store.userState.examItems.filter(
    (i) => i.session_id === session.id && i.answered_at !== null
  );
  const scored = answered.filter((i) => !i.is_pretest);

  session.status = 'completed';
  session.stop_reason = stopReason;
  session.completed_at = nowIso();
  if (session.mode === 'tutor') {
    session.passing_result = 'practice';
    session.readiness_level = 'practice';
    session.passing_probability = 0;
    return;
  }
  if (scored.length === 0) {
    session.passing_result = 'fail';
    session.readiness_level = 'low';
    session.passing_probability = 0;
  } else {
    const passProb = Number(session.passing_probability ?? 0.5);
    session.passing_result =
      passingResult || (session.current_theta >= PASSING_LOGIT ? 'pass' : 'fail');
    session.readiness_level = computeLikelihoodLevel(
      session.current_theta,
      session.current_se,
      passProb
    );
  }
}

function toSessionSummary(store: RuntimeStore, s: StoredSession) {
  const fullyCorrectCount = store.userState.examItems.filter(
    (i) => i.session_id === s.id && i.answered_at !== null && !i.is_pretest && i.is_fully_correct
  ).length;
  return {
    ...s,
    passing_probability: s.mode === 'tutor' ? 0 : Number(s.passing_probability ?? 0.5),
    target_count: s.config_json?.target_count ?? null,
    fully_correct_count: fullyCorrectCount,
  };
}

function updateMistake(
  store: RuntimeStore,
  userId: number,
  questionId: number,
  earnedScore: number,
  maxScore: number,
  isFullyCorrect: boolean
): void {
  const existing = store.userState.mistakes.find(
    (m) => m.user_id === userId && m.question_id === questionId
  );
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
    store.userState.mistakes.push({
      id: store.userState.nextIds.mistake++,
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

function shouldMarkPretest(
  store: RuntimeStore,
  session: StoredSession,
  seqNum: number,
  q: TeacherQuestion
): boolean {
  if (session.mode !== 'cat' || q.case_study_id !== null) return false;
  if (Number(session.config_json?.initial_pool_size ?? 0) < CAT_MIN_ITEMS) return false;
  const existing = store.userState.examItems.filter(
    (i) => i.session_id === session.id && i.is_pretest
  ).length;
  if (existing >= CAT_PRETEST_TARGET) return false;
  return seqNum % 7 === 0 && seqNum > 5;
}

function findLatestAnsweredItem(store: RuntimeStore, userId: number, questionId: number) {
  const userSessionIds = new Set(
    store.userState.sessions.filter((s) => s.user_id === userId).map((s) => s.id)
  );
  return store.userState.examItems
    .filter(
      (i) =>
        userSessionIds.has(i.session_id) && i.question_id === questionId && i.answered_at !== null
    )
    .sort((a, b) => (b.answered_at || '').localeCompare(a.answered_at || ''))[0];
}

function isLockedInActiveExam(store: RuntimeStore, userId: number, questionId: number): boolean {
  const activeSessionIds = new Set(
    store.userState.sessions
      .filter((s) => s.user_id === userId && s.status === 'in_progress')
      .map((s) => s.id)
  );
  return store.userState.examItems.some(
    (i) =>
      activeSessionIds.has(i.session_id) && i.question_id === questionId && i.answered_at === null
  );
}

export async function staticApiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const store = await getStore();
  const state = store.userState;
  const method = (options.method || 'GET').toUpperCase();
  const url = new URL(path, 'http://static.local');
  const pathname = url.pathname;
  const body = options.body ? JSON.parse(String(options.body)) : {};

  if (pathname === '/api/health' && method === 'GET') {
    return { status: 'ok', blueprint: 'NCLEX-RN 2026-04 (static-sharded)' } as T;
  }
  if (pathname === '/api/blueprint' && method === 'GET') {
    return store.blueprint as T;
  }

  // 登录与用户
  if (pathname === '/api/auth/login' && method === 'POST') {
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    const user = state.users.find((u) => u.username === username);
    if (!user || user.password !== password) throw new Error('用户名或密码错误');
    if (!user.is_active) throw new Error('账号已停用，请联系老师');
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
    return state.users.map(stripPassword) as T;
  }

  if (pathname === '/api/users' && method === 'POST') {
    requireTeacher(store);
    const username = String(body.username || '').trim();
    if (state.users.some((u) => u.username === username)) {
      throw new Error(`用户名 '${username}' 已存在`);
    }
    const created: StoredUser = {
      id: state.nextIds.user++,
      username,
      display_name: String(body.display_name || username).trim(),
      role: body.role === 'teacher' ? 'teacher' : 'student',
      cohort: String(body.cohort || '默认班级').trim() || '默认班级',
      password: String(body.password || 'student123'),
      is_active: true,
      created_at: nowIso(),
    };
    state.users.push(created);
    saveUserState(store);
    return stripPassword(created) as T;
  }

  const userMatch = pathname.match(/^\/api\/users\/(\d+)$/);
  if (userMatch && method === 'PATCH') {
    requireTeacher(store);
    const user = state.users.find((u) => u.id === Number(userMatch[1]));
    if (!user) throw new Error('用户不存在');
    if (body.display_name !== undefined) user.display_name = String(body.display_name).trim();
    if (body.cohort !== undefined) user.cohort = String(body.cohort).trim() || '默认班级';
    if (body.is_active !== undefined) user.is_active = Boolean(body.is_active);
    if (body.password !== undefined) user.password = String(body.password);
    saveUserState(store);
    return stripPassword(user) as T;
  }

  if (pathname.endsWith('-xlsx')) {
    throw new Error(
      '公开网页体验版运行在浏览器本地，暂不支持 .xlsx Excel 导入导出（已支持 JSON 导入导出）。如需 Excel 批量维护请双击本地 一键启动.bat 或部署后端服务。'
    );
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
        bank_pool: q.bank_pool || 'practice',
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
        id: state.nextIds.customCase++,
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
      state.customCases.push(newCase);
      caseIdByCode.set(newCase.code, newCase.id);
      importedCases += 1;
    }

    const qList = Array.isArray(body.questions) ? body.questions : [];
    qList.forEach((raw: any, idx: number) => {
      const code = String(raw?.code || '').trim();
      if (!code || !raw?.item_type || !raw?.scoring_rule || !raw?.client_needs_code || !raw?.stem_en) {
        errors.push({
          index: idx,
          code,
          error: '缺少必填字段（code / item_type / scoring_rule / client_needs_code / stem_en）',
        });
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
      state.customQuestions.push({
        id: state.nextIds.customQuestion++,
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
        bank_pool: raw.bank_pool === 'cat' ? 'cat' : 'practice',
        status: raw.status || 'draft',
        created_at: ts,
        updated_at: ts,
      });
      seenCodes.add(code);
      importedQuestions += 1;
    });

    rebuildIndexes(store);
    saveUserState(store);
    return { imported_cases: importedCases, imported_questions: importedQuestions, errors } as T;
  }

  if (pathname === '/api/questions' && method === 'GET') {
    const user = getCurrentUser(store);
    const cn = url.searchParams.get('client_needs_code') || '';
    const it = url.searchParams.get('item_type') || '';
    const bp = url.searchParams.get('bank_pool') || '';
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
    if (bp === 'practice' || bp === 'cat') rows = rows.filter((q) => (q.bank_pool || 'practice') === bp);
    if (kw) {
      rows = rows.filter(
        (q) =>
          q.code.toLowerCase().includes(kw) ||
          q.stem_en.toLowerCase().includes(kw) ||
          q.specialty.toLowerCase().includes(kw)
      );
    }
    if (user.role === 'teacher') return rows as T;
    return rows.map(
      ({
        answer_key_json: _a,
        rationale_json: _r,
        ehr_tabs_json: _e,
        content_json: _c,
        stem_en: _s,
        ...pub
      }) => pub
    ) as T;
  }

  if (pathname === '/api/questions' && method === 'POST') {
    requireTeacher(store);
    const code = String(body.code || '').trim();
    if (store.questions.some((q) => q.code === code)) {
      throw new Error(`题目编号 '${code}' 已存在`);
    }
    const ts = nowIso();
    const created: TeacherQuestion = {
      id: state.nextIds.customQuestion++,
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
      bank_pool: body.bank_pool === 'cat' ? 'cat' : 'practice',
      status: body.status || 'draft',
      created_at: ts,
      updated_at: ts,
    };
    state.customQuestions.push(created);
    rebuildIndexes(store);
    saveUserState(store);
    return created as T;
  }

  const qStatusMatch = pathname.match(/^\/api\/questions\/(\d+)\/status$/);
  if (qStatusMatch && method === 'PATCH') {
    requireTeacher(store);
    const q = store.questionById.get(Number(qStatusMatch[1]));
    if (!q) throw new Error('题目不存在');
    const ts = nowIso();
    if (store.baseQuestionCodes.has(q.code)) {
      state.questionOverrides[q.code] = {
        ...(state.questionOverrides[q.code] || {}),
        status: body.status,
        updated_at: ts,
      };
    } else {
      const cq = state.customQuestions.find((x) => x.id === q.id);
      if (cq) {
        cq.status = body.status;
        cq.updated_at = ts;
      }
    }
    rebuildIndexes(store);
    saveUserState(store);
    return store.questionById.get(q.id) as T;
  }

  const qMatch = pathname.match(/^\/api\/questions\/(\d+)$/);
  if (qMatch) {
    requireTeacher(store);
    const qid = Number(qMatch[1]);
    const target = store.questionById.get(qid);
    if (!target) throw new Error('题目不存在');
    if (method === 'GET') return target as T;
    if (method === 'PUT') {
      const ts = nowIso();
      if (store.baseQuestionCodes.has(target.code)) {
        state.questionOverrides[target.code] = {
          ...(state.questionOverrides[target.code] || {}),
          ...body,
          updated_at: ts,
        };
      } else {
        const cq = state.customQuestions.find((x) => x.id === qid);
        if (cq) Object.assign(cq, body, { updated_at: ts });
      }
      rebuildIndexes(store);
      saveUserState(store);
      return store.questionById.get(qid) as T;
    }
    if (method === 'DELETE') {
      if (state.examItems.some((i) => i.question_id === qid)) {
        throw new Error('该题已有学员作答记录，建议将状态设为“草稿”下架以保留历史成绩');
      }
      state.mistakes = state.mistakes.filter((m) => m.question_id !== qid);
      state.bookmarks = state.bookmarks.filter((b) => b.question_id !== qid);
      if (store.baseQuestionCodes.has(target.code)) {
        if (!state.deletedQuestionCodes.includes(target.code)) {
          state.deletedQuestionCodes.push(target.code);
        }
        delete state.questionOverrides[target.code];
      } else {
        state.customQuestions = state.customQuestions.filter((x) => x.id !== qid);
      }
      rebuildIndexes(store);
      saveUserState(store);
      return undefined as T;
    }
  }

  if (pathname === '/api/case-studies' && method === 'GET') {
    requireTeacher(store);
    return [...store.cases].sort((a, b) => b.id - a.id) as T;
  }

  // 收藏本
  if (pathname === '/api/bookmarks/ids' && method === 'GET') {
    const user = getCurrentUser(store);
    return {
      question_ids: state.bookmarks.filter((b) => b.user_id === user.id).map((b) => b.question_id),
    } as T;
  }

  if (pathname === '/api/bookmarks' && method === 'GET') {
    const user = getCurrentUser(store);
    const cnFilter = url.searchParams.get('client_needs_code') || '';
    const cnMap = new Map(store.blueprint.client_needs.map((c) => [c.code, c.name_zh]));
    const typeMap = new Map(store.blueprint.item_types.map((t) => [t.code, t.name_zh]));
    return state.bookmarks
      .filter((b) => b.user_id === user.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((b) => {
        const q = store.questionById.get(b.question_id);
        if (!q) return null;
        if (cnFilter && q.client_needs_code !== cnFilter) return null;
        return {
          id: b.id,
          question_id: q.id,
          code: q.code,
          client_needs_code: q.client_needs_code,
          client_needs_zh: cnMap.get(q.client_needs_code) || q.client_needs_code,
          specialty: q.specialty,
          item_type: q.item_type,
          item_type_zh: typeMap.get(q.item_type) || q.item_type,
          stem_preview: q.stem_en.slice(0, 120) + (q.stem_en.length > 120 ? '...' : ''),
          created_at: b.created_at,
        };
      })
      .filter(Boolean) as T;
  }

  const bookmarkMatch = pathname.match(/^\/api\/bookmarks\/(\d+)$/);
  if (bookmarkMatch) {
    const user = getCurrentUser(store);
    const qid = Number(bookmarkMatch[1]);
    if (method === 'POST') {
      const q = store.questionById.get(qid);
      if (!q || q.status !== 'published') throw new Error('题目不存在或未发布');
      if (!state.bookmarks.some((b) => b.user_id === user.id && b.question_id === qid)) {
        state.bookmarks.push({
          id: state.nextIds.bookmark++,
          user_id: user.id,
          question_id: qid,
          created_at: nowIso(),
        });
        saveUserState(store);
      }
      return { question_id: qid, bookmarked: true } as T;
    }
    if (method === 'DELETE') {
      state.bookmarks = state.bookmarks.filter(
        (b) => !(b.user_id === user.id && b.question_id === qid)
      );
      saveUserState(store);
      return { question_id: qid, bookmarked: false } as T;
    }
    if (method === 'GET') {
      const rec = state.bookmarks.find((b) => b.user_id === user.id && b.question_id === qid);
      if (!rec) throw new Error('未找到该收藏记录');
      const q = store.questionById.get(qid);
      if (!q) throw new Error('题目不存在');
      const cnMap = new Map(store.blueprint.client_needs.map((c) => [c.code, c.name_zh]));
      const typeMap = new Map(store.blueprint.item_types.map((t) => [t.code, t.name_zh]));
      const locked = isLockedInActiveExam(store, user.id, qid);
      const lastItem = findLatestAnsweredItem(store, user.id, qid);
      const mistake = state.mistakes.find((m) => m.user_id === user.id && m.question_id === qid);
      return {
        question_id: q.id,
        code: q.code,
        item_type: q.item_type,
        item_type_zh: typeMap.get(q.item_type) || q.item_type,
        scoring_rule: q.scoring_rule,
        client_needs_code: q.client_needs_code,
        client_needs_zh: cnMap.get(q.client_needs_code) || q.client_needs_code,
        specialty: q.specialty,
        cjmm_step: q.cjmm_step,
        max_score: q.max_score,
        stem_en: q.stem_en,
        ehr_tabs: mergeEhrTabs(store, q),
        content: q.content_json,
        answer_key: locked ? null : q.answer_key_json,
        rationale: locked ? null : q.rationale_json,
        last_response: locked ? null : (lastItem?.response_json ?? null),
        last_earned_score: locked
          ? null
          : lastItem
            ? Number(lastItem.earned_score ?? 0)
            : null,
        wrong_count: mistake?.wrong_count ?? 0,
        is_mastered: mistake ? mistake.is_mastered : null,
        is_bookmarked: true,
        locked_in_active_exam: locked,
      } as T;
    }
  }

  // 单词本
  if (pathname === '/api/vocabulary/keys' && method === 'GET') {
    const user = getCurrentUser(store);
    return (state.vocabulary || [])
      .filter((v) => v.user_id === user.id)
      .map((v) => v.word_key) as T;
  }

  if (pathname === '/api/vocabulary/by-word' && method === 'DELETE') {
    const user = getCurrentUser(store);
    const wordKey = (url.searchParams.get('word') || '').trim().toLowerCase();
    const list = state.vocabulary || [];
    const before = list.length;
    state.vocabulary = list.filter((v) => !(v.user_id === user.id && v.word_key === wordKey));
    saveUserState(store);
    return { removed: state.vocabulary.length < before, word_key: wordKey } as T;
  }

  if (pathname === '/api/vocabulary' && method === 'GET') {
    const user = getCurrentUser(store);
    const masteredFilter = url.searchParams.get('mastered');
    const kw = (url.searchParams.get('keyword') || '').trim().toLowerCase();
    let rows = (state.vocabulary || []).filter((v) => v.user_id === user.id);
    if (masteredFilter === 'true') rows = rows.filter((v) => v.is_mastered);
    if (masteredFilter === 'false') rows = rows.filter((v) => !v.is_mastered);
    if (kw) {
      rows = rows.filter(
        (v) =>
          v.word.toLowerCase().includes(kw) ||
          v.zh_meaning.toLowerCase().includes(kw) ||
          v.en_definition.toLowerCase().includes(kw)
      );
    }
    return rows.sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id) as T;
  }

  if (pathname === '/api/vocabulary' && method === 'POST') {
    const user = getCurrentUser(store);
    const cleaned = String(body.word || '').trim();
    if (!cleaned) throw new Error('单词不能为空');
    const wordKey = cleaned.toLowerCase();
    if (!Array.isArray(state.vocabulary)) state.vocabulary = [];
    if (!state.nextIds.vocab) state.nextIds.vocab = 1;
    const existing = state.vocabulary.find((v) => v.user_id === user.id && v.word_key === wordKey);
    if (existing) {
      if (String(body.phonetic || '').trim()) existing.phonetic = String(body.phonetic).trim();
      if (String(body.zh_meaning || '').trim()) existing.zh_meaning = String(body.zh_meaning).trim();
      if (String(body.en_definition || '').trim())
        existing.en_definition = String(body.en_definition).trim();
      saveUserState(store);
      return existing as T;
    }
    const rec: StoredVocab = {
      id: state.nextIds.vocab++,
      user_id: user.id,
      word: cleaned,
      word_key: wordKey,
      phonetic: String(body.phonetic || '').trim(),
      zh_meaning: String(body.zh_meaning || '').trim(),
      en_definition: String(body.en_definition || '').trim(),
      is_mastered: false,
      created_at: nowIso(),
    };
    state.vocabulary.push(rec);
    saveUserState(store);
    return rec as T;
  }

  const vocabMasteredMatch = pathname.match(/^\/api\/vocabulary\/(\d+)\/mastered$/);
  if (vocabMasteredMatch && method === 'PATCH') {
    const user = getCurrentUser(store);
    const vid = Number(vocabMasteredMatch[1]);
    const rec = (state.vocabulary || []).find((v) => v.id === vid && v.user_id === user.id);
    if (!rec) throw new Error('单词记录不存在');
    rec.is_mastered = Boolean(body.is_mastered);
    saveUserState(store);
    return rec as T;
  }

  const vocabMatch = pathname.match(/^\/api\/vocabulary\/(\d+)$/);
  if (vocabMatch && method === 'DELETE') {
    const user = getCurrentUser(store);
    const vid = Number(vocabMatch[1]);
    state.vocabulary = (state.vocabulary || []).filter(
      (v) => !(v.id === vid && v.user_id === user.id)
    );
    saveUserState(store);
    return undefined as T;
  }

  // 考试流程
  if (pathname === '/api/exams' && method === 'POST') {
    const user = getCurrentUser(store);
    const mode = body.mode as 'tutor' | 'readiness' | 'cat';
    const allPublished = store.questions.filter((q) => q.status === 'published');
    if (allPublished.length === 0) throw new Error('当前题库中暂无已发布题目');

    if (mode === 'cat') {
      const catPool = allPublished.filter((q) => (q.bank_pool || 'cat') === 'cat');
      if (catPool.length === 0) throw new Error('CAT 模考题库中暂无已发布题目');
      const session: StoredSession = {
        id: state.nextIds.session++,
        user_id: user.id,
        mode: 'cat',
        status: 'in_progress',
        config_json: {
          mode: 'cat',
          bank_pool: 'cat',
          target_count: Math.min(CAT_MAX_ITEMS, catPool.length),
          initial_pool_size: catPool.length,
        },
        total_answered: 0,
        scored_answered: 0,
        current_theta: 0,
        current_se: 1.25,
        passing_probability: 0.5,
        passing_result: 'pending',
        readiness_level: 'pending',
        stop_reason: null,
        time_limit_seconds: body.time_limit_seconds || CAT_TIME_LIMIT_SECONDS,
        elapsed_seconds: 0,
        started_at: nowIso(),
        completed_at: null,
      };
      const checkpoints = catPool.length < CAT_MIN_ITEMS ? [3, 18, 36] : [10, 38, 66];
      const firstQ = selectNextCatQuestion(
        0,
        new Set(),
        {},
        catPool,
        new Set(),
        0,
        null,
        checkpoints
      );
      if (!firstQ) throw new Error('无法抽取第一道自适应题目');
      state.sessions.push(session);
      state.examItems.push({
        id: state.nextIds.examItem++,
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
      saveUserState(store);
      return toSessionSummary(store, session) as T;
    }

    let pool = [...allPublished];
    let bankPoolUsed = 'practice';
    if (mode === 'tutor') {
      if (body.mistakes_only || body.bookmarks_only) {
        bankPoolUsed = 'saved_review';
      } else {
        pool = allPublished.filter((q) => (q.bank_pool || 'practice') === 'practice');
        if (pool.length === 0) throw new Error('日常练习题库中暂无已发布题目');
      }
      if (body.mistakes_only) {
        const misIds = new Set(
          state.mistakes
            .filter((m) => m.user_id === user.id && !m.is_mastered)
            .map((m) => m.question_id)
        );
        pool = pool.filter((q) => misIds.has(q.id));
        if (pool.length === 0) throw new Error('目前没有待攻克的错题，先去做几道练习吧！');
      }
      if (body.bookmarks_only) {
        const bmIds = new Set(
          state.bookmarks.filter((b) => b.user_id === user.id).map((b) => b.question_id)
        );
        pool = pool.filter((q) => bmIds.has(q.id));
        if (pool.length === 0) throw new Error('收藏本中暂无已发布题目，先去收藏几道题吧！');
      }
      if (body.weak_areas_only && !body.mistakes_only && !body.bookmarks_only) {
        const userSessionIds = new Set(
          state.sessions.filter((s) => s.user_id === user.id).map((s) => s.id)
        );
        const cnPerf: Record<string, [number, number]> = {};
        for (const it of state.examItems) {
          if (!userSessionIds.has(it.session_id) || !it.answered_at || it.is_pretest) continue;
          const q = store.questionById.get(it.question_id);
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
          const weakCodes = new Set(
            below.length > 0 ? below.slice(0, 3) : entries.slice(0, 2).map(([c]) => c)
          );
          const misIds = new Set(
            state.mistakes
              .filter((m) => m.user_id === user.id && !m.is_mastered)
              .map((m) => m.question_id)
          );
          const prioritized = pool.filter(
            (q) => weakCodes.has(q.client_needs_code) || misIds.has(q.id)
          );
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
    } else {
      bankPoolUsed = 'cat';
      const catPool = allPublished.filter((q) => (q.bank_pool || 'cat') === 'cat');
      pool = catPool.length > 0 ? catPool : [...allPublished];
    }

    const reqCount = Number(body.question_count || (mode === 'readiness' ? 85 : 10));
    const chosen = selectBalancedQuestions(pool, Math.min(reqCount, pool.length));
    const defaultLimit =
      mode === 'tutor' ? Math.max(1800, chosen.length * 180) : Math.max(3600, chosen.length * 150);

    const session: StoredSession = {
      id: state.nextIds.session++,
      user_id: user.id,
      mode,
      status: 'in_progress',
      config_json: {
        mode,
        bank_pool: bankPoolUsed,
        target_count: chosen.length,
        initial_pool_size: pool.length,
      },
      total_answered: 0,
      scored_answered: 0,
      current_theta: 0,
      current_se: 1.25,
      passing_probability: mode === 'tutor' ? 0 : 0.5,
      passing_result: 'pending',
      readiness_level: 'pending',
      stop_reason: null,
      time_limit_seconds: body.time_limit_seconds || defaultLimit,
      elapsed_seconds: 0,
      started_at: nowIso(),
      completed_at: null,
    };
    state.sessions.push(session);
    chosen.forEach((q, idx) => {
      state.examItems.push({
        id: state.nextIds.examItem++,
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
    saveUserState(store);
    return toSessionSummary(store, session) as T;
  }

  if (pathname === '/api/exams/history' && method === 'GET') {
    const user = getCurrentUser(store);
    const uidParam = url.searchParams.get('user_id');
    let targetUid = user.id;
    if (uidParam && Number(uidParam) !== user.id) {
      if (user.role !== 'teacher') throw new Error('仅老师可查看其他学员记录');
      targetUid = Number(uidParam);
    }
    return state.sessions
      .filter((s) => s.user_id === targetUid)
      .sort((a, b) => b.started_at.localeCompare(a.started_at))
      .map((s) => toSessionSummary(store, s)) as T;
  }

  const examCurrentMatch = pathname.match(/^\/api\/exams\/(\d+)\/current$/);
  if (examCurrentMatch && method === 'GET') {
    const user = getCurrentUser(store);
    const session = state.sessions.find((s) => s.id === Number(examCurrentMatch[1]));
    if (!session) throw new Error('考试记录不存在');
    if (session.user_id !== user.id && user.role !== 'teacher') throw new Error('无权访问该考试记录');
    if (session.status === 'completed') {
      return { status: 'completed', session_id: session.id, item: null } as T;
    }
    const pending = state.examItems
      .filter((i) => i.session_id === session.id && i.answered_at === null)
      .sort((a, b) => a.sequence_num - b.sequence_num)[0];
    if (!pending) return { status: 'completed', session_id: session.id, item: null } as T;
    const q = store.questionById.get(pending.question_id);
    if (!q) throw new Error('题目不存在');
    const cs = q.case_study_id ? store.caseById.get(q.case_study_id) : undefined;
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
    const session = state.sessions.find((s) => s.id === Number(examAnswerMatch[1]));
    if (!session) throw new Error('考试记录不存在');
    if (session.user_id !== user.id && user.role !== 'teacher') throw new Error('无权访问该考试记录');
    if (session.status === 'completed') throw new Error('该考试已结束');

    const currentItem = state.examItems
      .filter((i) => i.session_id === session.id && i.answered_at === null)
      .sort((a, b) => a.sequence_num - b.sequence_num)[0];
    if (!currentItem) {
      finalizeSession(store, session, 'all_items_completed');
      saveUserState(store);
      return { session_completed: true, stop_reason: session.stop_reason } as T;
    }

    const q = store.questionById.get(currentItem.question_id);
    if (!q) throw new Error('题目不存在');
    const spent = Math.max(0, Math.floor(Number(body.time_spent_seconds ?? 0)));
    const result = scoreQuestionStatic(
      q.item_type,
      q.scoring_rule,
      q.content_json,
      q.answer_key_json,
      body.response_json
    );

    currentItem.response_json = body.response_json || {};
    currentItem.earned_score = result.earned_score;
    currentItem.max_score = result.max_score;
    currentItem.is_fully_correct = result.is_fully_correct;
    currentItem.time_spent_seconds = spent;
    currentItem.answered_at = nowIso();

    session.total_answered += 1;
    session.elapsed_seconds += spent;
    if (!currentItem.is_pretest) session.scored_answered += 1;

    const scoredRecords: Array<[number, number, number]> = state.examItems
      .filter((i) => i.session_id === session.id && i.answered_at !== null && !i.is_pretest)
      .map((i) => {
        const iq = store.questionById.get(i.question_id);
        return [iq?.difficulty ?? 0, Math.round(Number(i.earned_score ?? 0)), Math.max(1, i.max_score)];
      });
    const [theta, se, passProb] = estimateAbilityEapFull(scoredRecords);
    session.current_theta = theta;
    session.current_se = se;
    session.passing_probability = session.mode === 'tutor' ? 0 : passProb;
    currentItem.theta_after = theta;
    currentItem.se_after = se;

    updateMistake(
      store,
      session.user_id,
      q.id,
      result.earned_score,
      result.max_score,
      result.is_fully_correct
    );

    let sessionCompleted = false;
    let stopReason: string | null = null;

    if (session.mode === 'cat') {
      const catPublished = store.questions.filter(
        (x) => x.status === 'published' && (x.bank_pool || 'cat') === 'cat'
      );
      const answeredItems = state.examItems.filter(
        (i) => i.session_id === session.id && i.answered_at !== null
      );
      const answeredIds = new Set(answeredItems.map((i) => i.question_id));
      const catCounts: Record<string, number> = {};
      const casesUsed = new Set<number>();
      for (const it of answeredItems) {
        const iq = store.questionById.get(it.question_id);
        if (!iq) continue;
        catCounts[iq.client_needs_code] = (catCounts[iq.client_needs_code] ?? 0) + 1;
        if (iq.case_study_id !== null) casesUsed.add(iq.case_study_id);
      }

      let activeCaseId: number | null = null;
      if (q.case_study_id !== null) {
        const hasMoreInCase = catPublished.some(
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
        const checkpoints = catPublished.length < CAT_MIN_ITEMS ? [3, 18, 36] : [10, 38, 66];
        const nextQ = selectNextCatQuestion(
          theta,
          answeredIds,
          catCounts,
          catPublished,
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
          state.examItems.push({
            id: state.nextIds.examItem++,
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
      const hasPending = state.examItems.some(
        (i) => i.session_id === session.id && i.answered_at === null
      );
      if (!hasPending) {
        finalizeSession(store, session, 'all_items_completed');
        sessionCompleted = true;
        stopReason = session.stop_reason;
      }
    }

    saveUserState(store);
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
    const sid = Number(examFinishMatch[1]);
    const session = state.sessions.find((s) => s.id === sid);
    if (!session) throw new Error('考试记录不存在');
    if (session.user_id !== user.id && user.role !== 'teacher') throw new Error('无权访问该考试记录');

    const hasAnswered = state.examItems.some(
      (i) => i.session_id === sid && i.answered_at !== null
    );
    if (session.status !== 'completed' && session.total_answered === 0 && !hasAnswered) {
      state.sessions = state.sessions.filter((s) => s.id !== sid);
      state.examItems = state.examItems.filter((i) => i.session_id !== sid);
      saveUserState(store);
      return {
        session_id: sid,
        status: 'abandoned',
        abandoned: true,
        passing_result: null,
        stop_reason: 'abandoned_empty',
      } as T;
    }

    if (session.status !== 'completed') {
      finalizeSession(store, session, 'manual_finish');
      saveUserState(store);
    }
    return {
      session_id: session.id,
      status: session.status,
      abandoned: false,
      passing_result: session.passing_result,
      stop_reason: session.stop_reason,
    } as T;
  }

  const examReportMatch = pathname.match(/^\/api\/exams\/(\d+)\/report$/);
  if (examReportMatch && method === 'GET') {
    const user = getCurrentUser(store);
    const session = state.sessions.find((s) => s.id === Number(examReportMatch[1]));
    if (!session) throw new Error('考试记录不存在');
    if (session.user_id !== user.id && user.role !== 'teacher') throw new Error('无权访问该考试记录');
    if (session.status !== 'completed') throw new Error('考试尚未结束，请先完成答题或交卷后再查看考评报告');

    const answered = state.examItems
      .filter((i) => i.session_id === session.id && i.answered_at !== null)
      .sort((a, b) => a.sequence_num - b.sequence_num);
    const scored = answered.filter((i) => !i.is_pretest);
    const fullyCorrectCount = scored.filter((i) => Boolean(i.is_fully_correct)).length;
    const totalEarned = scored.reduce((s, i) => s + Number(i.earned_score ?? 0), 0);
    const totalPossible = scored.reduce((s, i) => s + Number(i.max_score ?? 1), 0);
    const accuracy =
      totalPossible > 0 ? Math.round((totalEarned / totalPossible) * 10000) / 10000 : 0;
    const totalTime = answered.reduce((s, i) => s + i.time_spent_seconds, 0);
    const avgTime = answered.length > 0 ? Math.round((totalTime / answered.length) * 10) / 10 : 0;

    const isPractice = session.mode === 'tutor';
    const passProb = isPractice ? 0 : Math.round(Number(session.passing_probability ?? 0) * 10000) / 10000;
    const likelihoodLevel = isPractice
      ? 'practice'
      : ['very_high', 'high', 'borderline', 'low'].includes(session.readiness_level)
        ? session.readiness_level
        : computeLikelihoodLevel(session.current_theta, session.current_se, passProb);

    const abilityCurve = answered.map((i) => {
      const q = store.questionById.get(i.question_id);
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
        client_needs_code: q?.client_needs_code || '',
      };
    });

    const cnStats: Record<string, { count: number; earned: number; max: number }> = {};
    const cjmmStats: Record<string, { count: number; earned: number; max: number }> = {};
    for (const i of scored) {
      const q = store.questionById.get(i.question_id);
      if (!q) continue;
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
        passing_probability: passProb,
        passing_result: session.passing_result,
        readiness_level: likelihoodLevel,
        readiness_label_zh: READINESS_ZH[likelihoodLevel] || likelihoodLevel,
        likelihood_level: likelihoodLevel,
        likelihood_label_zh: READINESS_ZH[likelihoodLevel] || likelihoodLevel,
        fully_correct_count: fullyCorrectCount,
        item_count: scored.length,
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
      items: answered
        .map((i) => {
          const q = store.questionById.get(i.question_id);
          if (!q) return null;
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
        })
        .filter(Boolean),
    } as T;
  }

  // 统计与错题本
  if (pathname === '/api/analytics/student/overview' && method === 'GET') {
    const user = getCurrentUser(store);
    const sessions = state.sessions
      .filter((s) => s.user_id === user.id)
      .sort((a, b) => b.started_at.localeCompare(a.started_at));
    const completed = sessions.filter((s) => s.status === 'completed');
    const userSessionIds = new Set(sessions.map((s) => s.id));
    const answeredItems = state.examItems.filter(
      (i) => userSessionIds.has(i.session_id) && i.answered_at !== null && !i.is_pretest
    );
    const earned = answeredItems.reduce((s, i) => s + Number(i.earned_score ?? 0), 0);
    const possible = answeredItems.reduce((s, i) => s + Number(i.max_score ?? 1), 0);
    const cnStats: Record<string, { count: number; earned: number; max: number }> = {};
    for (const i of answeredItems) {
      const q = store.questionById.get(i.question_id);
      if (!q) continue;
      const st = (cnStats[q.client_needs_code] ||= { count: 0, earned: 0, max: 0 });
      st.count += 1;
      st.earned += Number(i.earned_score ?? 0);
      st.max += Number(i.max_score ?? 1);
    }
    const published = store.questions.filter((q) => q.status === 'published');
    const practiceBankTotal = published.filter((q) => (q.bank_pool || 'practice') === 'practice').length;
    const catBankTotal = published.filter((q) => (q.bank_pool || 'practice') === 'cat').length;
    const tutorSessionIds = new Set(sessions.filter((s) => s.mode === 'tutor').map((s) => s.id));
    const practiceAnswered = answeredItems.filter((i) => tutorSessionIds.has(i.session_id));
    const practiceUniqueIds = new Set(
      practiceAnswered
        .filter((i) => (store.questionById.get(i.question_id)?.bank_pool || 'practice') === 'practice')
        .map((i) => i.question_id)
    );
    const practiceFullyCorrect = practiceAnswered.filter((i) => Boolean(i.is_fully_correct)).length;
    const practiceCoverageRate =
      practiceBankTotal > 0
        ? Math.round((practiceUniqueIds.size / practiceBankTotal) * 10000) / 10000
        : 0;
    const practiceAccuracy =
      practiceAnswered.length > 0
        ? Math.round((practiceFullyCorrect / practiceAnswered.length) * 10000) / 10000
        : 0;
    const catCompleted = completed.filter((s) => s.mode !== 'tutor' && s.scored_answered > 0);
    const avgCatPassProb =
      catCompleted.length > 0
        ? Math.round(
            (catCompleted.reduce((acc, s) => acc + Number(s.passing_probability ?? 0), 0) /
              catCompleted.length) *
              10000
          ) / 10000
        : null;
    const avgCatLikelihood =
      avgCatPassProb === null
        ? 'pending'
        : avgCatPassProb >= 0.85
          ? 'very_high'
          : avgCatPassProb >= 0.65
            ? 'high'
            : avgCatPassProb < 0.4
              ? 'low'
              : 'borderline';
    const userVocab = (state.vocabulary || []).filter((v) => v.user_id === user.id);
    const userMistakes = state.mistakes.filter((m) => m.user_id === user.id);
    const unmastered = userMistakes.filter((m) => !m.is_mastered).length;
    const latestCat = catCompleted[0];
    const latest = completed[0];
    return {
      total_questions_answered: answeredItems.length,
      total_sessions_completed: completed.length,
      overall_accuracy: possible > 0 ? Math.round((earned / possible) * 10000) / 10000 : 0,
      latest_theta: latestCat
        ? Math.round(latestCat.current_theta * 1000) / 1000
        : latest
          ? Math.round(latest.current_theta * 1000) / 1000
          : 0,
      latest_readiness: latestCat ? latestCat.readiness_level : 'pending',
      latest_readiness_zh: READINESS_ZH[latestCat ? latestCat.readiness_level : 'pending'] || '待评估',
      practice_bank_total: practiceBankTotal,
      cat_bank_total: catBankTotal,
      practice_unique_answered: practiceUniqueIds.size,
      practice_total_answered: practiceAnswered.length,
      practice_fully_correct_count: practiceFullyCorrect,
      practice_coverage_rate: practiceCoverageRate,
      practice_accuracy: practiceAccuracy,
      cat_completed_count: catCompleted.length,
      avg_cat_pass_probability: avgCatPassProb,
      avg_cat_likelihood: avgCatLikelihood,
      avg_cat_likelihood_zh: READINESS_ZH[avgCatLikelihood] || '待评估',
      vocabulary_count: userVocab.length,
      unmastered_vocabulary: userVocab.filter((v) => !v.is_mastered).length,
      unmastered_mistakes: unmastered,
      total_mistakes: userMistakes.length,
      mastered_mistakes: Math.max(0, userMistakes.length - unmastered),
      bookmark_count: state.bookmarks.filter((b) => b.user_id === user.id).length,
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
    const cnFilter = url.searchParams.get('client_needs_code') || '';
    const masteredFilter = url.searchParams.get('mastered') || '';
    const cnMap = new Map(store.blueprint.client_needs.map((c) => [c.code, c.name_zh]));
    const typeMap = new Map(store.blueprint.item_types.map((t) => [t.code, t.name_zh]));
    return state.mistakes
      .filter((m) => m.user_id === user.id)
      .filter((m) =>
        masteredFilter === 'true' ? m.is_mastered : masteredFilter === 'false' ? !m.is_mastered : true
      )
      .sort(
        (a, b) =>
          Number(a.is_mastered) - Number(b.is_mastered) ||
          b.last_wrong_at.localeCompare(a.last_wrong_at)
      )
      .map((m) => {
        const q = store.questionById.get(m.question_id);
        if (!q) return null;
        if (cnFilter && q.client_needs_code !== cnFilter) return null;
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
      })
      .filter(Boolean) as T;
  }

  const mistakeMasteredMatch = pathname.match(/^\/api\/analytics\/mistakes\/(\d+)\/mastered$/);
  if (mistakeMasteredMatch && method === 'PATCH') {
    const user = getCurrentUser(store);
    const qid = Number(mistakeMasteredMatch[1]);
    const rec = state.mistakes.find((m) => m.user_id === user.id && m.question_id === qid);
    if (!rec) throw new Error('未找到该错题记录');
    rec.is_mastered = Boolean(body.is_mastered);
    saveUserState(store);
    return { question_id: qid, is_mastered: rec.is_mastered } as T;
  }

  const mistakeDetailMatch = pathname.match(/^\/api\/analytics\/mistakes\/(\d+)$/);
  if (mistakeDetailMatch && method === 'GET') {
    const user = getCurrentUser(store);
    const qid = Number(mistakeDetailMatch[1]);
    const rec = state.mistakes.find((m) => m.user_id === user.id && m.question_id === qid);
    if (!rec) throw new Error('未找到该错题记录');
    const q = store.questionById.get(qid);
    if (!q) throw new Error('题目不存在');
    const cnMap = new Map(store.blueprint.client_needs.map((c) => [c.code, c.name_zh]));
    const typeMap = new Map(store.blueprint.item_types.map((t) => [t.code, t.name_zh]));
    const lastItem = findLatestAnsweredItem(store, user.id, qid);
    const isBookmarked = state.bookmarks.some(
      (b) => b.user_id === user.id && b.question_id === qid
    );
    return {
      question_id: q.id,
      code: q.code,
      item_type: q.item_type,
      item_type_zh: typeMap.get(q.item_type) || q.item_type,
      scoring_rule: q.scoring_rule,
      client_needs_code: q.client_needs_code,
      client_needs_zh: cnMap.get(q.client_needs_code) || q.client_needs_code,
      specialty: q.specialty,
      cjmm_step: q.cjmm_step,
      max_score: q.max_score,
      stem_en: q.stem_en,
      ehr_tabs: mergeEhrTabs(store, q),
      content: q.content_json,
      answer_key: q.answer_key_json,
      rationale: q.rationale_json,
      last_response: lastItem?.response_json ?? null,
      last_earned_score: rec.last_earned_score,
      wrong_count: rec.wrong_count,
      is_mastered: rec.is_mastered,
      is_bookmarked: isBookmarked,
      locked_in_active_exam: false,
    } as T;
  }

  if (pathname === '/api/analytics/teacher/overview' && method === 'GET') {
    requireTeacher(store);
    const students = state.users.filter((u) => u.role === 'student');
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

    const practiceQuestionCount = store.questions.filter(
      (q) => (q.bank_pool || 'practice') === 'practice'
    ).length;
    const catQuestionCount = store.questions.filter(
      (q) => (q.bank_pool || 'practice') === 'cat'
    ).length;

    const completed = state.sessions
      .filter((s) => s.status === 'completed')
      .sort((a, b) => (b.completed_at || '').localeCompare(a.completed_at || ''));
    const evalSessions = completed.filter((s) => s.mode !== 'tutor');
    const passCount = evalSessions.filter((s) => s.passing_result === 'pass').length;

    const allAnswered = state.examItems.filter((i) => i.answered_at !== null && !i.is_pretest);
    const classCn: Record<string, { earned: number; max: number; count: number }> = {};
    const classCjmm: Record<string, { earned: number; max: number; count: number }> = {};
    for (const it of allAnswered) {
      const q = store.questionById.get(it.question_id);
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
      const stuItems = state.examItems.filter(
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
      const evalStuSessions = stuSessions.filter((s) => s.mode !== 'tutor');
      const latestEval = evalStuSessions[0];
      cm.student_count += 1;
      cm.completed_sessions += evalStuSessions.length;
      cm.pass_sessions += evalStuSessions.filter((s) => s.passing_result === 'pass').length;
      cm.earned += earned;
      cm.possible += possible;
      if (latestEval) {
        cm.theta_sum += latestEval.current_theta;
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
      practice_question_count: practiceQuestionCount,
      cat_question_count: catQuestionCount,
      case_study_total: store.cases.length,
      question_status_counts: statusCounts,
      completed_session_count: completed.length,
      eval_session_count: evalSessions.length,
      class_pass_rate:
        evalSessions.length > 0 ? Math.round((passCount / evalSessions.length) * 10000) / 10000 : 0,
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
        pass_rate:
          cm.completed_sessions > 0
            ? Math.round((cm.pass_sessions / cm.completed_sessions) * 10000) / 10000
            : null,
        avg_accuracy: cm.possible > 0 ? Math.round((cm.earned / cm.possible) * 10000) / 10000 : null,
        avg_theta: cm.theta_count > 0 ? Math.round((cm.theta_sum / cm.theta_count) * 1000) / 1000 : null,
      })),
      item_type_counts: typeCounts,
      students: studentRows,
    } as T;
  }

  throw new Error(`未支持的静态模式接口：${method} ${pathname}`);
}

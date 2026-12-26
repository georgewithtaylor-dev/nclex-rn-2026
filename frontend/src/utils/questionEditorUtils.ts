import type { EhrTab, QuestionMediaItem, TeacherQuestion } from '../types';

export interface OptionItem {
  id: string;
  text: string;
}

export interface MatrixColItem {
  id: string;
  label: string;
}

export interface MatrixRowItem {
  id: string;
  label: string;
}

export interface ClozeBlankItem {
  id: string;
  options: OptionItem[];
}

export interface HighlightTokenItem {
  id: string;
  text: string;
  selectable: boolean;
}

export interface RationaleLangDraft {
  summary: string;
  option_rationales: Record<string, string>;
  clinical_decision_steps: string[];
  educational_objective: string;
}

export interface EhrTabDraft {
  tab_name: string;
  content: string;
  extra: Record<string, any>;
}

export interface MediaDraftItem {
  url: string;
  caption: string;
  alt: string;
}

export interface VisualQuestionDraft {
  code: string;
  bankPool: 'practice' | 'cat';
  clientNeeds: string;
  specialty: string;
  itemType: string;
  trendSubType: string;
  subScoringRule: string;
  scoringRule: string;
  cjmmStep: string;
  difficulty: number;
  maxScore: number;
  status: 'draft' | 'review' | 'published';
  tags2026: string[];
  sourceStyle: string;
  stemEn: string;
  caseStudyId: number | null;
  caseStep: number | null;

  ehrTabs: EhrTabDraft[];
  media: MediaDraftItem[];

  options: OptionItem[];
  singleCorrectId: string;
  sataCorrectIds: string[];
  sataSelectCount: number | null;

  calcValue: string;
  calcTolerance: string;
  calcUnit: string;
  calcPlaceholder: string;

  matrixColumns: MatrixColItem[];
  matrixRows: MatrixRowItem[];
  matrixSingleMap: Record<string, string>;
  matrixMultiCells: string[];

  clozeTemplate: string;
  clozeBlanks: ClozeBlankItem[];
  clozeCorrectMap: Record<string, string>;

  rationaleMode: 'dyad' | 'triad';
  rationaleOrderIndependent: boolean;
  rationaleRootBlankId: string;
  rationaleRootCorrectId: string;
  rationaleSupportingBlankIds: string[];
  rationaleSupportingCorrect: Record<string, string>;
  rationaleSupportingSharedCorrectIds: string[];

  hlPassageTitle: string;
  hlTokens: HighlightTokenItem[];
  hlCorrectTokenIds: string[];

  bowtieConditionPrompt: string;
  bowtieActionsPrompt: string;
  bowtieParametersPrompt: string;
  bowtieConditions: OptionItem[];
  bowtieActions: OptionItem[];
  bowtieParameters: OptionItem[];
  bowtieConditionId: string;
  bowtieActionIds: string[];
  bowtieParameterIds: string[];

  rationaleEn: RationaleLangDraft;
  rationaleZh: RationaleLangDraft;

  extraContent: Record<string, any>;
  extraAnswerKey: Record<string, any>;
}

export const CLINICAL_MEDIA_OPTIONS: Array<{ url: string; label: string }> = [
  { url: 'clinical-media/ecg_afib.svg', label: 'ECG · 房颤 (AFib)' },
  { url: 'clinical-media/ecg_aflutter.svg', label: 'ECG · 房扑 (AFlutter)' },
  { url: 'clinical-media/ecg_chb.svg', label: 'ECG · 三度房室传导阻滞 (CHB)' },
  { url: 'clinical-media/ecg_digoxin_pvcs.svg', label: 'ECG · 地高辛中毒/室早 (PVCs)' },
  { url: 'clinical-media/ecg_hyperkalemia.svg', label: 'ECG · 高钾血症 (Hyperkalemia)' },
  { url: 'clinical-media/ecg_pacemaker_ftc.svg', label: 'ECG · 起搏器失夺获 (FTC)' },
  { url: 'clinical-media/ecg_pvc_trigeminy.svg', label: 'ECG · 室早三联律' },
  { url: 'clinical-media/ecg_sinus_brady.svg', label: 'ECG · 窦性心动过缓' },
  { url: 'clinical-media/ecg_stemi.svg', label: 'ECG · ST 段抬高型心梗 (STEMI)' },
  { url: 'clinical-media/ecg_torsades.svg', label: 'ECG · 尖端扭转型室速 (Torsades)' },
  { url: 'clinical-media/ecg_vfib.svg', label: 'ECG · 室颤 (VFib)' },
  { url: 'clinical-media/ecg_vtach.svg', label: 'ECG · 室速 (VTach)' },
  { url: 'clinical-media/fhr_accelerations.svg', label: '胎心 · 加速 (Accelerations)' },
  { url: 'clinical-media/fhr_early_decel.svg', label: '胎心 · 早期减速 (Early Decel)' },
  { url: 'clinical-media/fhr_late_decel.svg', label: '胎心 · 晚期减速 (Late Decel)' },
  { url: 'clinical-media/fhr_variable_decel.svg', label: '胎心 · 可变减速 (Variable Decel)' },
  { url: 'clinical-media/chest_tube_3chamber.svg', label: '护理 · 三腔胸腔闭式引流' },
  { url: 'clinical-media/injection_ventrogluteal.svg', label: '护理 · 臀中肌注射定位' },
  { url: 'clinical-media/iv_extravasation_vs_phlebitis.svg', label: '护理 · 静脉外渗与静脉炎' },
  { url: 'clinical-media/pressure_injury_stages.svg', label: '护理 · 压力性损伤分期' },
  { url: 'clinical-media/rule_of_nines_adult.svg', label: '护理 · 成人烧伤九分法' },
];

export const TAGS_2026_OPTIONS: Array<{ code: string; label: string }> = [
  { code: 'unbiased_care', label: '无偏见护理 (unbiased_care)' },
  { code: 'infection_prevention', label: '主动感染预防 (infection_prevention)' },
  { code: 'dignity_privacy', label: '尊严与隐私 (dignity_privacy)' },
  { code: 'multi_client_prioritization', label: '多患者排序 (multi_client_prioritization)' },
  { code: 'clinical_trend', label: '趋势判断 (clinical_trend)' },
];

const KNOWN_CONTENT_KEYS = new Set([
  'media',
  'sub_type',
  'options',
  'select_count',
  'unit',
  'placeholder',
  'rows',
  'columns',
  'template',
  'blanks',
  'mode',
  'passage_title',
  'tokens',
  'condition_prompt',
  'actions_prompt',
  'parameters_prompt',
  'conditions',
  'actions',
  'parameters',
]);

const KNOWN_ANSWER_KEYS = new Set([
  'sub_scoring_rule',
  'correct_id',
  'correct_ids',
  'correct_order',
  'correct_value',
  'tolerance',
  'correct_map',
  'correct_cells',
  'mode',
  'root_blank_id',
  'root_correct_id',
  'supporting',
  'order_independent_supporting',
  'supporting_blank_ids',
  'supporting_correct_ids',
  'correct_token_ids',
  'condition_id',
  'action_ids',
  'parameter_ids',
]);

export function getEffectiveType(itemType: string, trendSubType: string): string {
  return itemType === 'trend' ? trendSubType || 'single_choice' : itemType;
}

export function defaultScoringRuleForType(
  itemType: string,
  trendSubType = 'sata',
  sataSelectCount: number | null = null
): string {
  const eff = getEffectiveType(itemType, trendSubType);
  if (eff === 'single_choice' || eff === 'ordered_response' || eff === 'calculation') {
    return 'dichotomous';
  }
  if (eff === 'sata') {
    return typeof sataSelectCount === 'number' && sataSelectCount > 0
      ? 'zero_one_partial'
      : 'plus_minus';
  }
  if (eff === 'highlight_text' || eff === 'matrix_multiple_response') {
    return 'plus_minus';
  }
  if (eff === 'matrix_multiple_choice' || eff === 'cloze_dropdown' || eff === 'bowtie') {
    return 'zero_one_partial';
  }
  if (eff === 'rationale_cloze') {
    return 'rationale_dyad_triad';
  }
  return 'dichotomous';
}

export function computeRecommendedMaxScore(draft: VisualQuestionDraft): number {
  const eff = getEffectiveType(draft.itemType, draft.trendSubType);
  if (eff === 'single_choice' || eff === 'ordered_response' || eff === 'calculation') return 1;
  if (eff === 'sata') return Math.max(1, draft.sataCorrectIds.length);
  if (eff === 'highlight_text') return Math.max(1, draft.hlCorrectTokenIds.length);
  if (eff === 'matrix_multiple_response') return Math.max(1, draft.matrixMultiCells.length);
  if (eff === 'matrix_multiple_choice') {
    const valid = draft.matrixRows.filter((r) => Boolean(draft.matrixSingleMap[r.id])).length;
    return Math.max(1, valid || draft.matrixRows.length);
  }
  if (eff === 'cloze_dropdown') return Math.max(1, draft.clozeBlanks.length);
  if (eff === 'bowtie') {
    return Math.max(
      1,
      (draft.bowtieConditionId ? 1 : 0) +
        draft.bowtieActionIds.length +
        draft.bowtieParameterIds.length
    );
  }
  if (eff === 'rationale_cloze') {
    if (draft.rationaleMode === 'dyad') return 1;
    return draft.rationaleOrderIndependent
      ? Math.max(1, draft.rationaleSupportingSharedCorrectIds.length)
      : Math.max(1, draft.rationaleSupportingBlankIds.length);
  }
  return 1;
}

function emptyRationaleLang(): RationaleLangDraft {
  return {
    summary: '',
    option_rationales: {},
    clinical_decision_steps: [''],
    educational_objective: '',
  };
}

function toRationaleLangDraft(raw: any): RationaleLangDraft {
  if (!raw || typeof raw !== 'object') return emptyRationaleLang();
  const steps = Array.isArray(raw.clinical_decision_steps)
    ? raw.clinical_decision_steps.map((s: any) => String(s ?? ''))
    : [];
  const optRat: Record<string, string> = {};
  if (raw.option_rationales && typeof raw.option_rationales === 'object') {
    for (const [k, v] of Object.entries(raw.option_rationales)) {
      optRat[String(k)] = String(v ?? '');
    }
  }
  return {
    summary: String(raw.summary ?? ''),
    option_rationales: optRat,
    clinical_decision_steps: steps.length > 0 ? steps : [''],
    educational_objective: String(raw.educational_objective ?? ''),
  };
}

export function createEmptyVisualDraft(): VisualQuestionDraft {
  return {
    code: `Q-CUSTOM-${Date.now().toString().slice(-4)}`,
    bankPool: 'practice',
    clientNeeds: 'MOC',
    specialty: 'Med-Surg',
    itemType: 'single_choice',
    trendSubType: 'sata',
    subScoringRule: 'plus_minus',
    scoringRule: 'dichotomous',
    cjmmStep: 'take_actions',
    difficulty: 0,
    maxScore: 1,
    status: 'draft',
    tags2026: [],
    sourceStyle: 'qiyue_original',
    stemEn: '',
    caseStudyId: null,
    caseStep: null,
    ehrTabs: [],
    media: [],
    options: [
      { id: 'a', text: '' },
      { id: 'b', text: '' },
      { id: 'c', text: '' },
      { id: 'd', text: '' },
    ],
    singleCorrectId: 'a',
    sataCorrectIds: ['a'],
    sataSelectCount: null,
    calcValue: '',
    calcTolerance: '0.1',
    calcUnit: '',
    calcPlaceholder: 'Enter numeric value',
    matrixColumns: [
      { id: 'indicated', label: 'Indicated' },
      { id: 'contraindicated', label: 'Contraindicated' },
    ],
    matrixRows: [
      { id: 'r1', label: '' },
      { id: 'r2', label: '' },
    ],
    matrixSingleMap: { r1: 'indicated', r2: 'contraindicated' },
    matrixMultiCells: [],
    clozeTemplate: 'The nurse should anticipate {action_1} to prevent {complication}.',
    clozeBlanks: [
      {
        id: 'action_1',
        options: [
          { id: 'a1', text: '' },
          { id: 'a2', text: '' },
        ],
      },
      {
        id: 'complication',
        options: [
          { id: 'c1', text: '' },
          { id: 'c2', text: '' },
        ],
      },
    ],
    clozeCorrectMap: { action_1: 'a1', complication: 'c1' },
    rationaleMode: 'dyad',
    rationaleOrderIndependent: false,
    rationaleRootBlankId: 'root',
    rationaleRootCorrectId: 'r1',
    rationaleSupportingBlankIds: ['support_1'],
    rationaleSupportingCorrect: { support_1: 's1' },
    rationaleSupportingSharedCorrectIds: [],
    hlPassageTitle: 'Nurses\' Note',
    hlTokens: [
      { id: 't1', text: 'Client presents with ', selectable: false },
      { id: 't2', text: 'acute finding', selectable: true },
      { id: 't3', text: ' and ', selectable: false },
      { id: 't4', text: 'normal finding', selectable: true },
      { id: 't5', text: '.', selectable: false },
    ],
    hlCorrectTokenIds: ['t2'],
    bowtieConditionPrompt: 'Condition Most Likely (Select 1)',
    bowtieActionsPrompt: 'Actions to Take (Select 2)',
    bowtieParametersPrompt: 'Parameters to Monitor (Select 2)',
    bowtieConditions: [
      { id: 'c1', text: '' },
      { id: 'c2', text: '' },
      { id: 'c3', text: '' },
      { id: 'c4', text: '' },
    ],
    bowtieActions: [
      { id: 'a1', text: '' },
      { id: 'a2', text: '' },
      { id: 'a3', text: '' },
      { id: 'a4', text: '' },
      { id: 'a5', text: '' },
    ],
    bowtieParameters: [
      { id: 'p1', text: '' },
      { id: 'p2', text: '' },
      { id: 'p3', text: '' },
      { id: 'p4', text: '' },
      { id: 'p5', text: '' },
    ],
    bowtieConditionId: 'c1',
    bowtieActionIds: ['a1', 'a2'],
    bowtieParameterIds: ['p1', 'p2'],
    rationaleEn: emptyRationaleLang(),
    rationaleZh: emptyRationaleLang(),
    extraContent: {},
    extraAnswerKey: {},
  };
}

export function questionToVisualDraft(q: TeacherQuestion | null): VisualQuestionDraft {
  const base = createEmptyVisualDraft();
  if (!q) return base;

  const content = q.content_json || {};
  const ak = q.answer_key_json || {};
  const itemType = q.item_type;
  const trendSubType = itemType === 'trend' ? String(content.sub_type || 'sata') : 'sata';
  const eff = getEffectiveType(itemType, trendSubType);

  const extraContent: Record<string, any> = {};
  for (const [k, v] of Object.entries(content)) {
    if (!KNOWN_CONTENT_KEYS.has(k)) extraContent[k] = v;
  }
  const extraAnswerKey: Record<string, any> = {};
  for (const [k, v] of Object.entries(ak)) {
    if (!KNOWN_ANSWER_KEYS.has(k)) extraAnswerKey[k] = v;
  }

  let options: OptionItem[] = Array.isArray(content.options)
    ? content.options.map((o: any) => ({ id: String(o.id), text: String(o.text ?? '') }))
    : base.options;

  if (eff === 'ordered_response' && Array.isArray(ak.correct_order) && ak.correct_order.length > 0) {
    const byId = new Map(options.map((o) => [o.id, o]));
    const ordered: OptionItem[] = [];
    for (const id of ak.correct_order) {
      const hit = byId.get(String(id));
      if (hit) {
        ordered.push(hit);
        byId.delete(String(id));
      }
    }
    for (const leftover of byId.values()) ordered.push(leftover);
    options = ordered;
  }

  const clozeBlanks: ClozeBlankItem[] = Array.isArray(content.blanks)
    ? content.blanks.map((b: any) => ({
        id: String(b.id),
        options: Array.isArray(b.options)
          ? b.options.map((o: any) => ({ id: String(o.id), text: String(o.text ?? '') }))
          : [],
      }))
    : base.clozeBlanks;

  const rationaleMode: 'dyad' | 'triad' =
    String(ak.mode || content.mode || 'dyad').toLowerCase() === 'triad' ? 'triad' : 'dyad';
  const rationaleOrderIndependent = Boolean(ak.order_independent_supporting);
  const rationaleRootBlankId = String(ak.root_blank_id || clozeBlanks[0]?.id || 'root');
  const rationaleSupportingCorrect: Record<string, string> = {};
  const rationaleSupportingBlankIds: string[] = [];

  if (rationaleOrderIndependent && Array.isArray(ak.supporting_blank_ids)) {
    for (const bid of ak.supporting_blank_ids) {
      rationaleSupportingBlankIds.push(String(bid));
    }
  } else if (Array.isArray(ak.supporting)) {
    for (const spec of ak.supporting) {
      const bid = String(spec.blank_id);
      rationaleSupportingBlankIds.push(bid);
      rationaleSupportingCorrect[bid] = String(spec.correct_id ?? '');
    }
  } else {
    for (const b of clozeBlanks) {
      if (b.id !== rationaleRootBlankId) rationaleSupportingBlankIds.push(b.id);
    }
  }

  const ehrTabs: EhrTabDraft[] = Array.isArray(q.ehr_tabs_json)
    ? q.ehr_tabs_json.map((tab: EhrTab) => {
        const { tab_name, content: tabContent, ...rest } = tab as Record<string, any>;
        return {
          tab_name: String(tab_name ?? 'Chart'),
          content: String(tabContent ?? ''),
          extra: rest,
        };
      })
    : [];

  const media: MediaDraftItem[] = Array.isArray(content.media)
    ? content.media.map((m: QuestionMediaItem) => ({
        url: String(m.url ?? ''),
        caption: String(m.caption ?? ''),
        alt: String(m.alt ?? ''),
      }))
    : [];

  return {
    code: q.code,
    bankPool: q.bank_pool === 'cat' ? 'cat' : 'practice',
    clientNeeds: q.client_needs_code,
    specialty: q.specialty,
    itemType,
    trendSubType,
    subScoringRule: ak.sub_scoring_rule
      ? String(ak.sub_scoring_rule)
      : defaultScoringRuleForType('trend', trendSubType, content.select_count ?? null),
    scoringRule: q.scoring_rule,
    cjmmStep: q.cjmm_step || '',
    difficulty: Number(q.difficulty ?? 0),
    maxScore: Number(q.max_score ?? 1),
    status: q.status,
    tags2026: Array.isArray(q.tags_2026_json) ? [...q.tags_2026_json] : [],
    sourceStyle: q.source_style || 'qiyue_original',
    stemEn: q.stem_en,
    caseStudyId: q.case_study_id,
    caseStep: q.case_step,
    ehrTabs,
    media,
    options,
    singleCorrectId: String(ak.correct_id ?? options[0]?.id ?? ''),
    sataCorrectIds: Array.isArray(ak.correct_ids) ? ak.correct_ids.map(String) : [],
    sataSelectCount: typeof content.select_count === 'number' ? content.select_count : null,
    calcValue: ak.correct_value !== undefined ? String(ak.correct_value) : '',
    calcTolerance: ak.tolerance !== undefined ? String(ak.tolerance) : '0.01',
    calcUnit: String(content.unit ?? ''),
    calcPlaceholder: String(content.placeholder ?? 'Enter numeric value'),
    matrixColumns: Array.isArray(content.columns)
      ? content.columns.map((c: any) => ({ id: String(c.id), label: String(c.label ?? '') }))
      : base.matrixColumns,
    matrixRows: Array.isArray(content.rows)
      ? content.rows.map((r: any) => ({ id: String(r.id), label: String(r.label ?? '') }))
      : base.matrixRows,
    matrixSingleMap:
      ak.correct_map && typeof ak.correct_map === 'object'
        ? Object.fromEntries(Object.entries(ak.correct_map).map(([k, v]) => [String(k), String(v)]))
        : {},
    matrixMultiCells: Array.isArray(ak.correct_cells) ? ak.correct_cells.map(String) : [],
    clozeTemplate: typeof content.template === 'string' ? content.template : base.clozeTemplate,
    clozeBlanks,
    clozeCorrectMap:
      ak.correct_map && typeof ak.correct_map === 'object'
        ? Object.fromEntries(Object.entries(ak.correct_map).map(([k, v]) => [String(k), String(v)]))
        : {},
    rationaleMode,
    rationaleOrderIndependent,
    rationaleRootBlankId,
    rationaleRootCorrectId: String(ak.root_correct_id ?? ''),
    rationaleSupportingBlankIds,
    rationaleSupportingCorrect,
    rationaleSupportingSharedCorrectIds: Array.isArray(ak.supporting_correct_ids)
      ? ak.supporting_correct_ids.map(String)
      : [],
    hlPassageTitle: String(content.passage_title ?? ''),
    hlTokens: Array.isArray(content.tokens)
      ? content.tokens.map((t: any) => ({
          id: String(t.id),
          text: String(t.text ?? ''),
          selectable: Boolean(t.selectable),
        }))
      : base.hlTokens,
    hlCorrectTokenIds: Array.isArray(ak.correct_token_ids) ? ak.correct_token_ids.map(String) : [],
    bowtieConditionPrompt: String(content.condition_prompt ?? base.bowtieConditionPrompt),
    bowtieActionsPrompt: String(content.actions_prompt ?? base.bowtieActionsPrompt),
    bowtieParametersPrompt: String(content.parameters_prompt ?? base.bowtieParametersPrompt),
    bowtieConditions: Array.isArray(content.conditions)
      ? content.conditions.map((o: any) => ({ id: String(o.id), text: String(o.text ?? '') }))
      : base.bowtieConditions,
    bowtieActions: Array.isArray(content.actions)
      ? content.actions.map((o: any) => ({ id: String(o.id), text: String(o.text ?? '') }))
      : base.bowtieActions,
    bowtieParameters: Array.isArray(content.parameters)
      ? content.parameters.map((o: any) => ({ id: String(o.id), text: String(o.text ?? '') }))
      : base.bowtieParameters,
    bowtieConditionId: String(ak.condition_id ?? ''),
    bowtieActionIds: Array.isArray(ak.action_ids) ? ak.action_ids.map(String) : [],
    bowtieParameterIds: Array.isArray(ak.parameter_ids) ? ak.parameter_ids.map(String) : [],
    rationaleEn: toRationaleLangDraft(q.rationale_json?.en),
    rationaleZh: toRationaleLangDraft(q.rationale_json?.zh),
    extraContent,
    extraAnswerKey,
  };
}

export function getOptionRationaleTargets(
  draft: VisualQuestionDraft
): Array<{ key: string; label: string }> {
  const eff = getEffectiveType(draft.itemType, draft.trendSubType);
  if (eff === 'single_choice' || eff === 'sata' || eff === 'ordered_response') {
    return draft.options.map((o) => ({ key: o.id, label: `${o.id.toUpperCase()} · ${o.text || o.id}` }));
  }
  if (eff === 'matrix_multiple_choice' || eff === 'matrix_multiple_response') {
    return draft.matrixRows.map((r) => ({ key: r.id, label: `${r.id} · ${r.label || r.id}` }));
  }
  if (eff === 'cloze_dropdown' || eff === 'rationale_cloze') {
    return draft.clozeBlanks.map((b) => ({ key: b.id, label: `{${b.id}}` }));
  }
  if (eff === 'highlight_text') {
    return draft.hlTokens
      .filter((t) => t.selectable)
      .map((t) => ({ key: t.id, label: `${t.id} · ${t.text.slice(0, 48)}` }));
  }
  if (eff === 'bowtie') {
    return [
      ...draft.bowtieConditions.map((o) => ({ key: o.id, label: `病症 · ${o.text || o.id}` })),
      ...draft.bowtieActions.map((o) => ({ key: o.id, label: `措施 · ${o.text || o.id}` })),
      ...draft.bowtieParameters.map((o) => ({ key: o.id, label: `监测 · ${o.text || o.id}` })),
    ];
  }
  if (eff === 'calculation') {
    return [{ key: 'formula', label: '计算步骤 / Formula' }];
  }
  return [];
}

function cleanRationaleLang(r: RationaleLangDraft) {
  const cleanedOpt: Record<string, string> = {};
  for (const [k, v] of Object.entries(r.option_rationales)) {
    if (v.trim()) cleanedOpt[k] = v.trim();
  }
  return {
    summary: r.summary.trim(),
    option_rationales: cleanedOpt,
    clinical_decision_steps: r.clinical_decision_steps.map((s) => s.trim()).filter(Boolean),
    educational_objective: r.educational_objective.trim(),
  };
}

export function validateVisualDraft(draft: VisualQuestionDraft): string | null {
  if (!draft.code.trim()) return '请填写题目编号';
  if (!draft.stemEn.trim() || draft.stemEn.trim().length < 5) return '请填写英文题干';

  const eff = getEffectiveType(draft.itemType, draft.trendSubType);
  if (eff === 'single_choice') {
    if (draft.options.length < 2) return '至少需要 2 个选项';
    if (!draft.options.some((o) => o.id === draft.singleCorrectId)) return '请勾选正确答案';
  } else if (eff === 'sata') {
    if (draft.options.length < 2) return '至少需要 2 个选项';
    if (draft.sataCorrectIds.length === 0) return '请至少勾选 1 个正确选项';
  } else if (eff === 'ordered_response') {
    if (draft.options.length < 2) return '至少需要 2 个排序步骤';
  } else if (eff === 'calculation') {
    if (!draft.calcValue.trim() || Number.isNaN(Number(draft.calcValue.trim()))) {
      return '请填写正确的数字答案';
    }
  } else if (eff === 'matrix_multiple_choice') {
    if (draft.matrixColumns.length < 2 || draft.matrixRows.length < 1) return '请至少设置 2 列和 1 行';
    const missing = draft.matrixRows.find((r) => !draft.matrixSingleMap[r.id]);
    if (missing) return `请为行「${missing.label || missing.id}」选择正确答案`;
  } else if (eff === 'matrix_multiple_response') {
    if (draft.matrixColumns.length < 2 || draft.matrixRows.length < 1) return '请至少设置 2 列和 1 行';
    if (draft.matrixMultiCells.length === 0) return '请至少勾选 1 个正确单元格';
  } else if (eff === 'cloze_dropdown') {
    if (draft.clozeBlanks.length === 0) return '请至少添加 1 个填空位';
    for (const b of draft.clozeBlanks) {
      if (!draft.clozeCorrectMap[b.id]) return `请为空位 {${b.id}} 选择正确答案`;
    }
  } else if (eff === 'rationale_cloze') {
    if (!draft.rationaleRootBlankId || !draft.rationaleRootCorrectId) return '请设置主因空位与正确答案';
    if (draft.rationaleOrderIndependent) {
      if (draft.rationaleSupportingSharedCorrectIds.length === 0) return '请勾选支持项正确答案';
    } else if (draft.rationaleSupportingBlankIds.length === 0) {
      return '请至少配置 1 个支持空位';
    }
  } else if (eff === 'highlight_text') {
    if (draft.hlTokens.filter((t) => t.selectable).length === 0) return '请至少将 1 段文本设为可选';
    if (draft.hlCorrectTokenIds.length === 0) return '请至少勾选 1 个正确高亮线索';
  } else if (eff === 'bowtie') {
    if (!draft.bowtieConditionId) return '请选择 1 个正确病症';
    if (draft.bowtieActionIds.length === 0) return '请至少勾选 1 个正确护理措施';
    if (draft.bowtieParameterIds.length === 0) return '请至少勾选 1 个正确监测指标';
  }
  return null;
}

export function visualDraftToPayload(draft: VisualQuestionDraft): Record<string, any> {
  const eff = getEffectiveType(draft.itemType, draft.trendSubType);
  const content: Record<string, any> = { ...draft.extraContent };
  const answerKey: Record<string, any> = { ...draft.extraAnswerKey };

  if (draft.itemType === 'trend') {
    content.sub_type = draft.trendSubType || 'sata';
    if (draft.subScoringRule) {
      answerKey.sub_scoring_rule = draft.subScoringRule;
    }
  }

  const cleanMedia = draft.media
    .filter((m) => m.url.trim())
    .map((m) => ({
      url: m.url.trim(),
      ...(m.caption.trim() ? { caption: m.caption.trim() } : {}),
      ...(m.alt.trim() ? { alt: m.alt.trim() } : {}),
    }));
  if (cleanMedia.length > 0) {
    content.media = cleanMedia;
  } else {
    delete content.media;
  }

  if (eff === 'single_choice') {
    content.options = draft.options.map((o) => ({ id: o.id, text: o.text }));
    answerKey.correct_id = draft.singleCorrectId;
  } else if (eff === 'sata') {
    content.options = draft.options.map((o) => ({ id: o.id, text: o.text }));
    if (typeof draft.sataSelectCount === 'number' && draft.sataSelectCount > 0) {
      content.select_count = draft.sataSelectCount;
    } else {
      delete content.select_count;
    }
    answerKey.correct_ids = [...draft.sataCorrectIds];
  } else if (eff === 'ordered_response') {
    content.options = draft.options.map((o) => ({ id: o.id, text: o.text }));
    answerKey.correct_order = draft.options.map((o) => o.id);
  } else if (eff === 'calculation') {
    content.unit = draft.calcUnit;
    content.placeholder = draft.calcPlaceholder || 'Enter numeric value';
    answerKey.correct_value = Number(draft.calcValue.trim());
    answerKey.tolerance = Number(draft.calcTolerance.trim() || 0.01);
  } else if (eff === 'matrix_multiple_choice') {
    content.columns = draft.matrixColumns.map((c) => ({ id: c.id, label: c.label }));
    content.rows = draft.matrixRows.map((r) => ({ id: r.id, label: r.label }));
    answerKey.correct_map = { ...draft.matrixSingleMap };
  } else if (eff === 'matrix_multiple_response') {
    content.columns = draft.matrixColumns.map((c) => ({ id: c.id, label: c.label }));
    content.rows = draft.matrixRows.map((r) => ({ id: r.id, label: r.label }));
    answerKey.correct_cells = [...draft.matrixMultiCells];
  } else if (eff === 'cloze_dropdown') {
    content.template = draft.clozeTemplate;
    content.blanks = draft.clozeBlanks.map((b) => ({
      id: b.id,
      options: b.options.map((o) => ({ id: o.id, text: o.text })),
    }));
    answerKey.correct_map = { ...draft.clozeCorrectMap };
  } else if (eff === 'rationale_cloze') {
    content.mode = draft.rationaleMode;
    content.template = draft.clozeTemplate;
    content.blanks = draft.clozeBlanks.map((b) => ({
      id: b.id,
      options: b.options.map((o) => ({ id: o.id, text: o.text })),
    }));
    answerKey.mode = draft.rationaleMode;
    answerKey.root_blank_id = draft.rationaleRootBlankId;
    answerKey.root_correct_id = draft.rationaleRootCorrectId;
    if (draft.rationaleMode === 'triad' && draft.rationaleOrderIndependent) {
      answerKey.order_independent_supporting = true;
      answerKey.supporting_blank_ids = [...draft.rationaleSupportingBlankIds];
      answerKey.supporting_correct_ids = [...draft.rationaleSupportingSharedCorrectIds];
    } else {
      answerKey.supporting = draft.rationaleSupportingBlankIds.map((bid) => ({
        blank_id: bid,
        correct_id: draft.rationaleSupportingCorrect[bid] || '',
      }));
    }
  } else if (eff === 'highlight_text') {
    content.passage_title = draft.hlPassageTitle;
    content.tokens = draft.hlTokens.map((t) => ({
      id: t.id,
      text: t.text,
      selectable: t.selectable,
    }));
    answerKey.correct_token_ids = [...draft.hlCorrectTokenIds];
  } else if (eff === 'bowtie') {
    content.condition_prompt = draft.bowtieConditionPrompt;
    content.actions_prompt = draft.bowtieActionsPrompt;
    content.parameters_prompt = draft.bowtieParametersPrompt;
    content.conditions = draft.bowtieConditions.map((o) => ({ id: o.id, text: o.text }));
    content.actions = draft.bowtieActions.map((o) => ({ id: o.id, text: o.text }));
    content.parameters = draft.bowtieParameters.map((o) => ({ id: o.id, text: o.text }));
    answerKey.condition_id = draft.bowtieConditionId;
    answerKey.action_ids = [...draft.bowtieActionIds];
    answerKey.parameter_ids = [...draft.bowtieParameterIds];
  }

  return {
    code: draft.code.trim(),
    bank_pool: draft.bankPool,
    case_study_id: draft.caseStudyId,
    case_step: draft.caseStep,
    item_type: draft.itemType,
    scoring_rule: draft.scoringRule,
    client_needs_code: draft.clientNeeds,
    specialty: draft.specialty.trim() || 'Med-Surg',
    cjmm_step: draft.cjmmStep || null,
    tags_2026_json: [...draft.tags2026],
    difficulty: Number(draft.difficulty),
    max_score: Math.max(1, Number(draft.maxScore || computeRecommendedMaxScore(draft))),
    stem_en: draft.stemEn.trim(),
    ehr_tabs_json: draft.ehrTabs
      .filter((t) => t.tab_name.trim() || t.content.trim())
      .map((t) => ({
        ...t.extra,
        tab_name: t.tab_name.trim() || 'Chart',
        content: t.content,
      })),
    content_json: content,
    answer_key_json: answerKey,
    rationale_json: {
      en: cleanRationaleLang(draft.rationaleEn),
      zh: cleanRationaleLang(draft.rationaleZh),
    },
    source_style: draft.sourceStyle || 'qiyue_original',
    status: draft.status,
  };
}

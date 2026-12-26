/**
 * 结构化解析与临床思维导图构造器（零 React 依赖，便于脚本对全量 180 题直接校验）。
 */

export type OptionStatus = 'correct' | 'incorrect' | 'info';

export interface StructuredOptionCard {
  key: string;
  badge: string;
  status: OptionStatus;
  optionText: string;
  explanation: string;
  correctLabel?: string;
  userLabel?: string;
  userSelected?: boolean;
  userMatched?: boolean;
  distractors?: { text: string; selected?: boolean }[];
}

export interface ClozePreviewSegment {
  text: string;
  isBlank: boolean;
  isCorrect?: boolean;
}

export interface BowtieOptionRow {
  id: string;
  text: string;
  isCorrect: boolean;
  userSelected: boolean;
}

export interface BowtieColumn {
  titleEn: string;
  titleZh: string;
  tone: 'blue' | 'amber' | 'emerald';
  requiredCount: number;
  options: BowtieOptionRow[];
}

export interface CalculationOverview {
  correctValue: number | string;
  tolerance?: number;
  unit: string;
  userValue?: string;
  isCorrect?: boolean;
}

export interface MindMapData {
  centerTitle: string;
  cjmmLabel: string;
  reasoningSteps: string[];
  correctAnchors: string[];
  pitfallAnchors: string[];
  takeaway: string;
}

export interface DiagnosisItem {
  badge: string;
  optionText: string;
  reason: string;
  kind: 'wrong_picked' | 'missed_correct' | 'correct';
  extraLabel?: string;
}

export interface RationaleDiagnosis {
  hasUserAttempt: boolean;
  hasMistake: boolean;
  wrongPicked: DiagnosisItem[];
  missedCorrect: DiagnosisItem[];
  winningCorrect: DiagnosisItem[];
}

export interface StructuredRationale {
  effectiveType: string;
  summary: string;
  correctCount: number;
  incorrectCount: number;
  optionCards: StructuredOptionCard[];
  clozePreview?: ClozePreviewSegment[];
  bowtieColumns?: BowtieColumn[];
  calculationOverview?: CalculationOverview;
  diagnosis: RationaleDiagnosis;
  mindMap: MindMapData;
}

export interface RationaleLangInput {
  summary?: string;
  option_rationales?: Record<string, string>;
  clinical_decision_steps?: string[];
  educational_objective?: string;
}

export interface BuildRationaleParams {
  block: RationaleLangInput;
  lang: 'en' | 'zh';
  itemType?: string;
  content?: Record<string, any> | null;
  answerKey?: Record<string, any> | null;
  userResponse?: Record<string, any> | null;
  clientNeedsCode?: string;
  specialty?: string;
  cjmmStep?: string | null;
}

const CLIENT_NEEDS_NAMES: Record<string, { en: string; zh: string }> = {
  MOC: { en: 'Management of Care', zh: '护理管理' },
  SIPC: { en: 'Safety & Infection Prevention', zh: '安全与感染预防控制' },
  HPM: { en: 'Health Promotion & Maintenance', zh: '健康促进与维护' },
  PI_PSY: { en: 'Psychosocial Integrity', zh: '心理社会完整性' },
  BCC: { en: 'Basic Care & Comfort', zh: '基础护理与舒适' },
  PPT: { en: 'Pharmacological & Parenteral', zh: '药理与肠外治疗' },
  RRP: { en: 'Reduction of Risk Potential', zh: '风险因素降低' },
  PA: { en: 'Physiological Adaptation', zh: '生理适应' },
};

const CJMM_NAMES: Record<string, { step: number; en: string; zh: string }> = {
  recognize_cues: { step: 1, en: 'Recognize Cues', zh: '识别线索' },
  analyze_cues: { step: 2, en: 'Analyze Cues', zh: '分析线索' },
  prioritize_hypotheses: { step: 3, en: 'Prioritize Hypotheses', zh: '排定假设优先级' },
  generate_solutions: { step: 4, en: 'Generate Solutions', zh: '制定方案' },
  take_actions: { step: 5, en: 'Take Actions', zh: '采取行动' },
  evaluate_outcomes: { step: 6, en: 'Evaluate Outcomes', zh: '评估结果' },
};

const CALC_KEY_LABELS: Record<string, { en: string; zh: string }> = {
  conversion: { en: 'Unit Conversion', zh: '单位换算' },
  step1: { en: 'Step 1', zh: '第 1 步' },
  step2: { en: 'Step 2', zh: '第 2 步' },
  step3: { en: 'Step 3', zh: '第 3 步' },
  total: { en: 'Final Calculation', zh: '最终结果' },
  formula: { en: 'Formula & Calculation', zh: '计算公式与步骤' },
  rule_of_nines: { en: 'Rule of Nines (% TBSA)', zh: '九分法烧伤面积' },
  delay_trap: { en: 'Time Window Adjustment', zh: '时间起点陷阱' },
  clinical_update: { en: 'Clinical Update', zh: '临床补充' },
};

const LEAD_STATUS_RE = /^(?:Correct|Incorrect|正确|错误)\s*[:：]\s*/i;

function cleanExplanation(raw: string | undefined, status: OptionStatus): string {
  const txt = (raw || '').trim();
  if (!txt) return '';
  if (status === 'correct' || status === 'incorrect') {
    return txt.replace(LEAD_STATUS_RE, '').trim() || txt;
  }
  return txt;
}

function conciseAnchor(text: string, maxLen = 110): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLen) return cleaned;
  const cut = cleaned.slice(0, maxLen);
  const stopIdx = Math.max(cut.lastIndexOf('。'), cut.lastIndexOf('. '), cut.lastIndexOf('；'), cut.lastIndexOf('; '));
  if (stopIdx >= 28) {
    return cut.slice(0, stopIdx + 1).trim();
  }
  return `${cut.trim()}…`;
}

function optionLetter(idx: number, fallback: string): string {
  if (idx >= 0 && idx < 26) {
    return String.fromCharCode(65 + idx);
  }
  return fallback.toUpperCase();
}

function hasAnyResponse(resp: Record<string, any> | null | undefined): boolean {
  return Boolean(resp && Object.keys(resp).length > 0);
}

function buildClozePreview(
  template: string,
  blanks: { id: string; options: { id: string; text: string }[] }[],
  expectedByBlank: Record<string, string>
): ClozePreviewSegment[] {
  if (!template) return [];
  const blankMap = new Map(blanks.map((b) => [b.id, b]));
  const parts = template.split(/(\{[a-zA-Z0-9_]+\})/g);
  const segments: ClozePreviewSegment[] = [];
  for (const part of parts) {
    const m = part.match(/^\{([a-zA-Z0-9_]+)\}$/);
    if (!m) {
      if (part) segments.push({ text: part, isBlank: false });
      continue;
    }
    const blankId = m[1];
    const blank = blankMap.get(blankId);
    const correctId = expectedByBlank[blankId];
    const opt = blank?.options.find((o) => o.id === correctId);
    segments.push({
      text: opt?.text || correctId || blankId,
      isBlank: true,
      isCorrect: true,
    });
  }
  return segments;
}

function buildFallbackCards(optRat: Record<string, string>, lang: 'en' | 'zh'): StructuredOptionCard[] {
  return Object.entries(optRat).map(([key, raw]) => {
    const lower = raw.trim().toLowerCase();
    let status: OptionStatus = 'info';
    if (lower.startsWith('correct') || raw.trim().startsWith('正确')) status = 'correct';
    else if (lower.startsWith('incorrect') || raw.trim().startsWith('错误')) status = 'incorrect';
    return {
      key,
      badge: key.toUpperCase(),
      status,
      optionText: lang === 'zh' ? `要点 ${key.toUpperCase()}` : `Point ${key.toUpperCase()}`,
      explanation: cleanExplanation(raw, status),
    };
  });
}

export function buildStructuredRationale({
  block,
  lang,
  itemType = '',
  content,
  answerKey,
  userResponse,
  clientNeedsCode,
  specialty,
  cjmmStep,
}: BuildRationaleParams): StructuredRationale {
  const safeContent = content && typeof content === 'object' ? content : {};
  const safeAnswer = answerKey && typeof answerKey === 'object' ? answerKey : {};
  const safeResp = userResponse && typeof userResponse === 'object' ? userResponse : {};
  const respProvided = hasAnyResponse(safeResp);
  const optRat: Record<string, string> =
    block?.option_rationales && typeof block.option_rationales === 'object'
      ? block.option_rationales
      : {};

  const effectiveType =
    itemType === 'trend' ? String(safeContent.sub_type || 'single_choice') : itemType;

  let optionCards: StructuredOptionCard[] = [];
  let clozePreview: ClozePreviewSegment[] | undefined;
  let bowtieColumns: BowtieColumn[] | undefined;
  let calculationOverview: CalculationOverview | undefined;

  if (effectiveType === 'single_choice' && Array.isArray(safeContent.options)) {
    const correctId = String(safeAnswer.correct_id ?? '');
    const selectedId = safeResp.selected_id ? String(safeResp.selected_id) : '';
    optionCards = safeContent.options.map((opt: any, idx: number) => {
      const id = String(opt.id);
      const isCorrect = id === correctId;
      const status: OptionStatus = isCorrect ? 'correct' : 'incorrect';
      const userSelected = respProvided ? selectedId === id : undefined;
      return {
        key: id,
        badge: optionLetter(idx, id),
        status,
        optionText: String(opt.text || id),
        explanation:
          cleanExplanation(optRat[id], status) ||
          (isCorrect
            ? lang === 'zh'
              ? '该选项为正确临床判断。'
              : 'This option represents the best clinical action.'
            : lang === 'zh'
              ? '该选项并非最佳临床选择。'
              : 'This option is less appropriate than the correct answer.'),
        userSelected,
        userMatched: userSelected !== undefined ? userSelected === isCorrect : undefined,
      };
    });
  } else if (effectiveType === 'sata' && Array.isArray(safeContent.options)) {
    const correctSet = new Set<string>(
      Array.isArray(safeAnswer.correct_ids) ? safeAnswer.correct_ids.map(String) : []
    );
    const selectedSet = new Set<string>(
      Array.isArray(safeResp.selected_ids) ? safeResp.selected_ids.map(String) : []
    );
    optionCards = safeContent.options.map((opt: any, idx: number) => {
      const id = String(opt.id);
      const isCorrect = correctSet.has(id);
      const status: OptionStatus = isCorrect ? 'correct' : 'incorrect';
      const userSelected = respProvided ? selectedSet.has(id) : undefined;
      return {
        key: id,
        badge: optionLetter(idx, id),
        status,
        optionText: String(opt.text || id),
        explanation:
          cleanExplanation(optRat[id], status) ||
          (isCorrect
            ? lang === 'zh'
              ? '应选中该项。'
              : 'This finding/intervention should be selected.'
            : lang === 'zh'
              ? '不应选中该项。'
              : 'This option should not be selected.'),
        userSelected,
        userMatched: userSelected !== undefined ? userSelected === isCorrect : undefined,
      };
    });
  } else if (effectiveType === 'highlight_text' && Array.isArray(safeContent.tokens)) {
    const correctSet = new Set<string>(
      Array.isArray(safeAnswer.correct_token_ids) ? safeAnswer.correct_token_ids.map(String) : []
    );
    const selectedSet = new Set<string>(
      Array.isArray(safeResp.selected_token_ids) ? safeResp.selected_token_ids.map(String) : []
    );
    const selectableTokens = safeContent.tokens.filter((t: any) => Boolean(t.selectable));
    optionCards = selectableTokens.map((tok: any, idx: number) => {
      const id = String(tok.id);
      const isCorrect = correctSet.has(id);
      const status: OptionStatus = isCorrect ? 'correct' : 'incorrect';
      const userSelected = respProvided ? selectedSet.has(id) : undefined;
      return {
        key: id,
        badge: `${lang === 'zh' ? '线索' : 'Cue'} ${idx + 1}`,
        status,
        optionText: String(tok.text || id).trim(),
        explanation:
          cleanExplanation(optRat[id], status) ||
          (isCorrect
            ? lang === 'zh'
              ? '属于需要立即关注的关键临床线索。'
              : 'Key abnormal cue requiring immediate attention.'
            : lang === 'zh'
              ? '非急性异常线索或属于基线背景信息。'
              : 'Expected baseline finding or chronic history, not an acute red flag.'),
        userSelected,
        userMatched: userSelected !== undefined ? userSelected === isCorrect : undefined,
      };
    });
  } else if (
    effectiveType === 'matrix_multiple_choice' &&
    Array.isArray(safeContent.rows) &&
    Array.isArray(safeContent.columns)
  ) {
    const colMap = new Map<string, string>(
      safeContent.columns.map((c: any) => [String(c.id), String(c.label)])
    );
    const correctMap: Record<string, string> = safeAnswer.correct_map || {};
    const userSel: Record<string, string> = safeResp.selections || {};
    optionCards = safeContent.rows.map((row: any, idx: number) => {
      const rId = String(row.id);
      const expectedColId = String(correctMap[rId] ?? '');
      const userColId = userSel[rId] ? String(userSel[rId]) : '';
      const matched = respProvided ? userColId === expectedColId : undefined;
      const status: OptionStatus = matched === false ? 'incorrect' : 'correct';
      return {
        key: rId,
        badge: `${lang === 'zh' ? '第' : 'Row'} ${idx + 1}${lang === 'zh' ? ' 行' : ''}`,
        status,
        optionText: String(row.label || rId),
        correctLabel: colMap.get(expectedColId) || expectedColId,
        userLabel: respProvided
          ? colMap.get(userColId) || (userColId || (lang === 'zh' ? '未选择' : 'Unanswered'))
          : undefined,
        userMatched: matched,
        explanation: cleanExplanation(optRat[rId], 'info'),
      };
    });
  } else if (
    effectiveType === 'matrix_multiple_response' &&
    Array.isArray(safeContent.rows) &&
    Array.isArray(safeContent.columns)
  ) {
    const colMap = new Map<string, string>(
      safeContent.columns.map((c: any) => [String(c.id), String(c.label)])
    );
    const correctCells = new Set<string>(
      Array.isArray(safeAnswer.correct_cells) ? safeAnswer.correct_cells.map(String) : []
    );
    const userCells = new Set<string>(
      Array.isArray(safeResp.selected_cells) ? safeResp.selected_cells.map(String) : []
    );
    optionCards = safeContent.rows.map((row: any, idx: number) => {
      const rId = String(row.id);
      const expectedCols = safeContent.columns
        .filter((c: any) => correctCells.has(`${rId}:${c.id}`))
        .map((c: any) => String(c.id));
      const pickedCols = safeContent.columns
        .filter((c: any) => userCells.has(`${rId}:${c.id}`))
        .map((c: any) => String(c.id));
      const matched = respProvided
        ? expectedCols.length === pickedCols.length &&
          expectedCols.every((cid: string) => pickedCols.includes(cid))
        : undefined;
      const status: OptionStatus = matched === false ? 'incorrect' : 'correct';
      return {
        key: rId,
        badge: `${lang === 'zh' ? '第' : 'Row'} ${idx + 1}${lang === 'zh' ? ' 行' : ''}`,
        status,
        optionText: String(row.label || rId),
        correctLabel: expectedCols.length
          ? expectedCols.map((cid: string) => colMap.get(cid) || cid).join(' · ')
          : lang === 'zh'
            ? '无需勾选'
            : 'None',
        userLabel: respProvided
          ? pickedCols.length
            ? pickedCols.map((cid: string) => colMap.get(cid) || cid).join(' · ')
            : lang === 'zh'
              ? '未勾选'
              : 'None selected'
          : undefined,
        userMatched: matched,
        explanation: cleanExplanation(optRat[rId], 'info'),
      };
    });
  } else if (
    (effectiveType === 'cloze_dropdown' || effectiveType === 'rationale_cloze') &&
    Array.isArray(safeContent.blanks)
  ) {
    const blanks: { id: string; options: { id: string; text: string }[] }[] = safeContent.blanks;
    const expectedByBlank: Record<string, string> = {};
    const independentSupportBlanks = new Set<string>();
    const independentSupportCorrectIds = new Set<string>();

    if (effectiveType === 'cloze_dropdown') {
      const cmap: Record<string, string> = safeAnswer.correct_map || {};
      Object.entries(cmap).forEach(([k, v]) => {
        expectedByBlank[k] = String(v);
      });
    } else {
      const rootBlankId = String(safeAnswer.root_blank_id || 'root');
      if (safeAnswer.root_correct_id) {
        expectedByBlank[rootBlankId] = String(safeAnswer.root_correct_id);
      }
      if (
        safeAnswer.order_independent_supporting &&
        Array.isArray(safeAnswer.supporting_blank_ids) &&
        Array.isArray(safeAnswer.supporting_correct_ids)
      ) {
        safeAnswer.supporting_blank_ids.forEach((bId: string, i: number) => {
          independentSupportBlanks.add(String(bId));
          const cId = safeAnswer.supporting_correct_ids[i];
          if (cId !== undefined) {
            expectedByBlank[String(bId)] = String(cId);
            independentSupportCorrectIds.add(String(cId));
          }
        });
      } else if (Array.isArray(safeAnswer.supporting)) {
        safeAnswer.supporting.forEach((sp: any) => {
          if (sp?.blank_id && sp?.correct_id) {
            expectedByBlank[String(sp.blank_id)] = String(sp.correct_id);
          }
        });
      }
    }

    clozePreview = buildClozePreview(String(safeContent.template || ''), blanks, expectedByBlank);

    const userSel: Record<string, string> = safeResp.selections || {};
    optionCards = blanks.map((blank, idx) => {
      const bId = String(blank.id);
      const isIndependent = independentSupportBlanks.has(bId);
      const expectedOptId = expectedByBlank[bId] || '';
      const userOptId = userSel[bId] ? String(userSel[bId]) : '';
      const optMap = new Map(blank.options.map((o) => [String(o.id), String(o.text)]));
      const correctOptText = isIndependent
        ? Array.from(independentSupportCorrectIds)
            .map((cid) => optMap.get(cid) || cid)
            .join(' / ')
        : optMap.get(expectedOptId) || expectedOptId;
      const userMatched = respProvided
        ? isIndependent
          ? independentSupportCorrectIds.has(userOptId)
          : userOptId === expectedOptId
        : undefined;
      const distractors = blank.options
        .filter((o) =>
          isIndependent
            ? !independentSupportCorrectIds.has(String(o.id))
            : String(o.id) !== expectedOptId
        )
        .map((o) => ({
          text: String(o.text),
          selected: respProvided ? userOptId === String(o.id) : false,
        }));
      const status: OptionStatus = userMatched === false ? 'incorrect' : 'correct';
      return {
        key: bId,
        badge: `${lang === 'zh' ? '填空' : 'Blank'} ${idx + 1}`,
        status,
        optionText: correctOptText,
        userLabel: respProvided
          ? optMap.get(userOptId) || (userOptId || (lang === 'zh' ? '未选择' : 'Unanswered'))
          : undefined,
        userMatched,
        distractors,
        explanation: cleanExplanation(optRat[bId], 'info'),
      };
    });
  } else if (effectiveType === 'bowtie') {
    const condCorrect = String(safeAnswer.condition_id ?? '');
    const actCorrect = new Set<string>(
      Array.isArray(safeAnswer.action_ids) ? safeAnswer.action_ids.map(String) : []
    );
    const paramCorrect = new Set<string>(
      Array.isArray(safeAnswer.parameter_ids) ? safeAnswer.parameter_ids.map(String) : []
    );

    const condUser = safeResp.condition_id ? String(safeResp.condition_id) : '';
    const actUser = new Set<string>(
      Array.isArray(safeResp.action_ids) ? safeResp.action_ids.map(String) : []
    );
    const paramUser = new Set<string>(
      Array.isArray(safeResp.parameter_ids) ? safeResp.parameter_ids.map(String) : []
    );

    const actions: any[] = Array.isArray(safeContent.actions) ? safeContent.actions : [];
    const conditions: any[] = Array.isArray(safeContent.conditions) ? safeContent.conditions : [];
    const parameters: any[] = Array.isArray(safeContent.parameters) ? safeContent.parameters : [];

    bowtieColumns = [
      {
        titleEn: 'Actions to Take (2)',
        titleZh: '护理措施（选 2 项）',
        tone: 'blue',
        requiredCount: 2,
        options: actions.map((o) => ({
          id: String(o.id),
          text: String(o.text || o.id),
          isCorrect: actCorrect.has(String(o.id)),
          userSelected: respProvided ? actUser.has(String(o.id)) : false,
        })),
      },
      {
        titleEn: 'Condition Most Likely (1)',
        titleZh: '最可能诊断（选 1 项）',
        tone: 'amber',
        requiredCount: 1,
        options: conditions.map((o) => ({
          id: String(o.id),
          text: String(o.text || o.id),
          isCorrect: String(o.id) === condCorrect,
          userSelected: respProvided ? condUser === String(o.id) : false,
        })),
      },
      {
        titleEn: 'Parameters to Monitor (2)',
        titleZh: '监测指标（选 2 项）',
        tone: 'emerald',
        requiredCount: 2,
        options: parameters.map((o) => ({
          id: String(o.id),
          text: String(o.text || o.id),
          isCorrect: paramCorrect.has(String(o.id)),
          userSelected: respProvided ? paramUser.has(String(o.id)) : false,
        })),
      },
    ];

    const condLabels = conditions.filter((o) => String(o.id) === condCorrect).map((o) => String(o.text));
    const actLabels = actions.filter((o) => actCorrect.has(String(o.id))).map((o) => String(o.text));
    const paramLabels = parameters.filter((o) => paramCorrect.has(String(o.id))).map((o) => String(o.text));

    optionCards = [
      {
        key: 'condition',
        badge: lang === 'zh' ? '核心诊断' : 'Condition',
        status: 'correct',
        optionText: condLabels.join(' · ') || condCorrect,
        explanation: cleanExplanation(optRat.condition, 'info'),
      },
      {
        key: 'actions',
        badge: lang === 'zh' ? '护理措施' : 'Actions',
        status: 'correct',
        optionText: actLabels.join(' · ') || Array.from(actCorrect).join(' · '),
        explanation: cleanExplanation(optRat.actions, 'info'),
      },
      {
        key: 'parameters',
        badge: lang === 'zh' ? '监测指标' : 'Parameters',
        status: 'correct',
        optionText: paramLabels.join(' · ') || Array.from(paramCorrect).join(' · '),
        explanation: cleanExplanation(optRat.parameters, 'info'),
      },
    ];
  } else if (effectiveType === 'ordered_response' && Array.isArray(safeContent.options)) {
    const optMap = new Map<string, string>(
      safeContent.options.map((o: any) => [String(o.id), String(o.text)])
    );
    const correctOrder: string[] = Array.isArray(safeAnswer.correct_order)
      ? safeAnswer.correct_order.map(String)
      : safeContent.options.map((o: any) => String(o.id));
    const userOrder: string[] = Array.isArray(safeResp.ordered_ids)
      ? safeResp.ordered_ids.map(String)
      : [];
    optionCards = correctOrder.map((id, idx) => {
      const userPos = userOrder.indexOf(id);
      const matched = respProvided && userOrder.length > 0 ? userPos === idx : undefined;
      return {
        key: id,
        badge: `${lang === 'zh' ? '步骤' : 'Step'} ${idx + 1}`,
        status: matched === false ? 'incorrect' : 'correct',
        optionText: optMap.get(id) || id,
        userLabel:
          respProvided && userPos >= 0
            ? lang === 'zh'
              ? `你的排序：第 ${userPos + 1} 步`
              : `Your order: Step ${userPos + 1}`
            : undefined,
        userMatched: matched,
        explanation: cleanExplanation(optRat[id], 'info'),
      };
    });
  } else if (effectiveType === 'calculation') {
    const correctVal = safeAnswer.correct_value ?? '';
    const tol = typeof safeAnswer.tolerance === 'number' ? safeAnswer.tolerance : undefined;
    const unit = String(safeContent.unit || '');
    const userValStr =
      safeResp.value !== undefined && safeResp.value !== null ? String(safeResp.value).trim() : '';
    let isCorrect: boolean | undefined;
    if (respProvided && userValStr !== '' && typeof correctVal === 'number') {
      const parsed = Number(userValStr);
      if (Number.isFinite(parsed)) {
        isCorrect = Math.abs(parsed - correctVal) <= (tol ?? 0.01);
      } else {
        isCorrect = false;
      }
    }
    calculationOverview = {
      correctValue: correctVal,
      tolerance: tol,
      unit,
      userValue: respProvided ? userValStr || (lang === 'zh' ? '未填写' : 'Unanswered') : undefined,
      isCorrect,
    };
    optionCards = Object.entries(optRat).map(([key, raw]) => {
      const meta = CALC_KEY_LABELS[key];
      const label = meta ? (lang === 'zh' ? meta.zh : meta.en) : key.replace(/_/g, ' ').toUpperCase();
      return {
        key,
        badge: label,
        status: key === 'total' || key === 'formula' ? 'correct' : 'info',
        optionText: label,
        explanation: cleanExplanation(raw, 'info'),
      };
    });
  }

  if (optionCards.length === 0 && Object.keys(optRat).length > 0) {
    optionCards = buildFallbackCards(optRat, lang);
  }

  const correctCount = optionCards.filter((c) => c.status === 'correct').length;
  const incorrectCount = optionCards.filter((c) => c.status === 'incorrect').length;

  // 构造临床推理思维导图数据
  const cnMeta = clientNeedsCode ? CLIENT_NEEDS_NAMES[clientNeedsCode] : undefined;
  const cnLabel = cnMeta ? (lang === 'zh' ? cnMeta.zh : cnMeta.en) : clientNeedsCode || '';
  const centerParts = [specialty || '', cnLabel].filter(Boolean);
  const centerTitle =
    centerParts.join(' · ') || (lang === 'zh' ? '核心临床考点' : 'Core Clinical Concept');

  const cjmmMeta = cjmmStep ? CJMM_NAMES[cjmmStep] : undefined;
  const cjmmLabel = cjmmMeta
    ? lang === 'zh'
      ? `CJMM 步骤 ${cjmmMeta.step} · ${cjmmMeta.zh}`
      : `CJMM Step ${cjmmMeta.step} · ${cjmmMeta.en}`
    : '';

  const reasoningSteps = Array.isArray(block?.clinical_decision_steps)
    ? block.clinical_decision_steps.map((s) => String(s).trim()).filter(Boolean)
    : [];

  const correctAnchors = optionCards
    .filter((c) => c.status === 'correct')
    .slice(0, 4)
    .map((c) => {
      const basis = c.correctLabel
        ? `${c.optionText} → ${c.correctLabel}`
        : c.optionText || c.explanation;
      return conciseAnchor(basis, 95);
    })
    .filter(Boolean);

  const pitfallCards = optionCards.filter((c) => c.status === 'incorrect');
  const pitfallAnchors = pitfallCards
    .slice(0, 3)
    .map((c) => conciseAnchor(c.explanation || c.optionText, 95))
    .filter(Boolean);

  // 构造“一秒看懂对错”诊断数据
  const wrongPicked: DiagnosisItem[] = [];
  const missedCorrect: DiagnosisItem[] = [];
  const winningCorrect: DiagnosisItem[] = [];

  if (effectiveType === 'calculation' && calculationOverview) {
    const unitSuffix = calculationOverview.unit ? ` ${calculationOverview.unit}` : '';
    const answerText = `${calculationOverview.correctValue}${unitSuffix}`;
    const explain =
      optionCards[0]?.explanation ||
      (lang === 'zh' ? '请核对单位换算与计算公式。' : 'Check unit conversion and dosage formula.');
    winningCorrect.push({
      badge: lang === 'zh' ? '答案' : 'Answer',
      optionText: answerText,
      reason: conciseAnchor(explain, 160),
      kind: 'correct',
    });
    if (calculationOverview.isCorrect === false) {
      wrongPicked.push({
        badge: lang === 'zh' ? '你的输入' : 'Your Entry',
        optionText: `${calculationOverview.userValue}${unitSuffix}`,
        reason: conciseAnchor(
          lang === 'zh'
            ? `与标准答案 ${answerText} 不一致，请检查下方分步计算。`
            : `Differs from the target value ${answerText}. Review the step-by-step calculation below.`,
          160
        ),
        kind: 'wrong_picked',
      });
    }
  } else {
    for (const c of optionCards) {
      if (c.userSelected === true && c.status === 'incorrect') {
        wrongPicked.push({
          badge: c.badge,
          optionText: c.optionText,
          reason: conciseAnchor(c.explanation, 150),
          kind: 'wrong_picked',
        });
      } else if (c.userSelected === false && c.status === 'correct') {
        missedCorrect.push({
          badge: c.badge,
          optionText: c.optionText,
          reason: conciseAnchor(c.explanation, 150),
          kind: 'missed_correct',
        });
      } else if (c.userSelected === undefined && c.userMatched === false) {
        wrongPicked.push({
          badge: c.badge,
          optionText: c.optionText,
          reason: conciseAnchor(c.explanation, 150),
          kind: 'wrong_picked',
          extraLabel: c.userLabel,
        });
      }

      if (c.status === 'correct' || c.correctLabel || (effectiveType === 'ordered_response' && c.badge)) {
        const displayText = c.correctLabel
          ? `${c.optionText} → ${c.correctLabel}`
          : c.optionText;
        if (winningCorrect.length < 6) {
          winningCorrect.push({
            badge: c.badge,
            optionText: displayText,
            reason: conciseAnchor(c.explanation, 140),
            kind: 'correct',
          });
        }
      }
    }

    if (effectiveType === 'bowtie' && bowtieColumns && respProvided) {
      for (const col of bowtieColumns) {
        const colTitle = lang === 'zh' ? col.titleZh : col.titleEn;
        for (const opt of col.options) {
          if (opt.userSelected && !opt.isCorrect) {
            wrongPicked.push({
              badge: colTitle,
              optionText: opt.text,
              reason:
                lang === 'zh'
                  ? '该选项不属于此病情的最佳选择。'
                  : 'This choice is not indicated for the identified condition.',
              kind: 'wrong_picked',
            });
          } else if (!opt.userSelected && opt.isCorrect) {
            missedCorrect.push({
              badge: colTitle,
              optionText: opt.text,
              reason:
                lang === 'zh'
                  ? '该项属于此病情的必选答案。'
                  : 'This choice is required for safe management.',
              kind: 'missed_correct',
            });
          }
        }
      }
    }
  }

  const hasMistake = wrongPicked.length > 0 || missedCorrect.length > 0;

  return {
    effectiveType,
    summary: String(block?.summary || '').trim(),
    correctCount,
    incorrectCount,
    optionCards,
    clozePreview,
    bowtieColumns,
    calculationOverview,
    diagnosis: {
      hasUserAttempt: respProvided,
      hasMistake,
      wrongPicked,
      missedCorrect,
      winningCorrect,
    },
    mindMap: {
      centerTitle,
      cjmmLabel,
      reasoningSteps,
      correctAnchors,
      pitfallAnchors,
      takeaway: String(block?.educational_objective || '').trim(),
    },
  };
}

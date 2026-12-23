/**
 * 浏览器端 NGN 评分引擎（精确对应 backend/app/engines/scoring.py）。
 * 仅在 VITE_STATIC_MODE=true 的 GitHub Pages 公开体验版中调用。
 */

export interface ScoreResult {
  earned_score: number;
  max_score: number;
  is_fully_correct: boolean;
  scoring_rule: string;
  breakdown: Record<string, any>;
}

function toStrList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((v) => String(v));
}

function dedupePreserve(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    if (!seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

function scoreDichotomous(
  itemType: string,
  content: Record<string, any>,
  answerKey: Record<string, any>,
  response: Record<string, any>
): ScoreResult {
  if (itemType === 'single_choice') {
    const selectedId = response.selected_id;
    const correctId = answerKey.correct_id;
    const isCorrect = selectedId !== undefined && selectedId !== null && String(selectedId) === String(correctId);
    return {
      earned_score: isCorrect ? 1 : 0,
      max_score: 1,
      is_fully_correct: isCorrect,
      scoring_rule: 'dichotomous',
      breakdown: { selected_id: selectedId ?? null, correct_id: correctId ?? null },
    };
  }

  if (itemType === 'ordered_response') {
    const submitted = toStrList(response.ordered_ids);
    const correctOrder = toStrList(answerKey.correct_order);
    const isCorrect =
      correctOrder.length > 0 &&
      submitted.length === correctOrder.length &&
      submitted.every((v, idx) => v === correctOrder[idx]);
    return {
      earned_score: isCorrect ? 1 : 0,
      max_score: 1,
      is_fully_correct: isCorrect,
      scoring_rule: 'dichotomous',
      breakdown: { submitted_order: submitted, correct_order: correctOrder },
    };
  }

  if (itemType === 'calculation') {
    const rawVal = response.value;
    const correctVal = Number(answerKey.correct_value ?? 0);
    const tolerance = Number(answerKey.tolerance ?? 0.01);
    let parsed: number | null = null;
    if (rawVal !== undefined && rawVal !== null) {
      const text = String(rawVal).trim().replace(/,/g, '');
      if (text) {
        const n = Number(text);
        if (Number.isFinite(n)) parsed = n;
      }
    }
    const isCorrect = parsed !== null && Math.abs(parsed - correctVal) <= tolerance;
    return {
      earned_score: isCorrect ? 1 : 0,
      max_score: 1,
      is_fully_correct: isCorrect,
      scoring_rule: 'dichotomous',
      breakdown: {
        submitted_value: rawVal ?? null,
        parsed_value: parsed,
        correct_value: correctVal,
        tolerance,
        unit: content.unit ?? '',
      },
    };
  }

  return {
    earned_score: 0,
    max_score: 1,
    is_fully_correct: false,
    scoring_rule: 'dichotomous',
    breakdown: { error: `Unsupported dichotomous item_type: ${itemType}` },
  };
}

function scorePlusMinus(
  itemType: string,
  answerKey: Record<string, any>,
  response: Record<string, any>
): ScoreResult {
  let correctSet: Set<string>;
  let selectedSet: Set<string>;

  if (itemType === 'sata') {
    correctSet = new Set(toStrList(answerKey.correct_ids));
    selectedSet = new Set(toStrList(response.selected_ids));
  } else if (itemType === 'highlight_text') {
    correctSet = new Set(toStrList(answerKey.correct_token_ids));
    selectedSet = new Set(toStrList(response.selected_token_ids));
  } else if (itemType === 'matrix_multiple_response') {
    correctSet = new Set(toStrList(answerKey.correct_cells));
    selectedSet = new Set(toStrList(response.selected_cells));
  } else {
    correctSet = new Set(toStrList(answerKey.correct_ids));
    selectedSet = new Set(toStrList(response.selected_ids));
  }

  const correctHits = [...selectedSet].filter((x) => correctSet.has(x)).sort();
  const incorrectHits = [...selectedSet].filter((x) => !correctSet.has(x)).sort();
  const missed = [...correctSet].filter((x) => !selectedSet.has(x)).sort();
  const rawScore = correctHits.length - incorrectHits.length;
  const earned = Math.max(0, rawScore);
  const maxScore = Math.max(1, correctSet.size);

  return {
    earned_score: earned,
    max_score: maxScore,
    is_fully_correct: earned === maxScore && incorrectHits.length === 0,
    scoring_rule: 'plus_minus',
    breakdown: {
      correct_hits: correctHits,
      incorrect_hits: incorrectHits,
      missed,
      raw_plus_minus: rawScore,
    },
  };
}

function scoreZeroOnePartial(
  itemType: string,
  content: Record<string, any>,
  answerKey: Record<string, any>,
  response: Record<string, any>
): ScoreResult {
  if (itemType === 'sata') {
    const correctSet = new Set(toStrList(answerKey.correct_ids));
    const selectedUnique = new Set(toStrList(response.selected_ids));
    const selectCount = content.select_count;
    const maxScore = Math.max(1, correctSet.size);
    if (typeof selectCount === 'number' && selectedUnique.size > selectCount) {
      return {
        earned_score: 0,
        max_score: maxScore,
        is_fully_correct: false,
        scoring_rule: 'zero_one_partial',
        breakdown: {
          error: `Selected ${selectedUnique.size} items, exceeds limit ${selectCount}`,
          correct_hits: [],
        },
      };
    }
    const hits = [...selectedUnique].filter((x) => correctSet.has(x)).sort();
    const missed = [...correctSet].filter((x) => !selectedUnique.has(x)).sort();
    const extraWrong = [...selectedUnique].filter((x) => !correctSet.has(x));
    const earned = hits.length;
    return {
      earned_score: earned,
      max_score: maxScore,
      is_fully_correct: earned === maxScore && extraWrong.length === 0,
      scoring_rule: 'zero_one_partial',
      breakdown: { correct_hits: hits, missed },
    };
  }

  if (itemType === 'matrix_multiple_choice' || itemType === 'cloze_dropdown') {
    const correctMapRaw = answerKey.correct_map || {};
    const correctMap: Record<string, string> = {};
    for (const [k, v] of Object.entries(correctMapRaw)) {
      correctMap[String(k)] = String(v);
    }
    const submittedRaw =
      response.selections && typeof response.selections === 'object' ? response.selections : {};
    const submittedMap: Record<string, string> = {};
    for (const [k, v] of Object.entries(submittedRaw)) {
      submittedMap[String(k)] = String(v);
    }
    const keys = Object.keys(correctMap);
    const hits = keys.filter((k) => submittedMap[k] === correctMap[k]);
    const missed = keys.filter((k) => submittedMap[k] !== correctMap[k]);
    const maxScore = Math.max(1, keys.length);
    return {
      earned_score: hits.length,
      max_score: maxScore,
      is_fully_correct: keys.length > 0 && hits.length === keys.length,
      scoring_rule: 'zero_one_partial',
      breakdown: { correct_keys: hits, incorrect_keys: missed, correct_map: correctMap },
    };
  }

  if (itemType === 'bowtie') {
    const correctCondition = String(answerKey.condition_id ?? '');
    const correctActions = new Set(toStrList(answerKey.action_ids));
    const correctParams = new Set(toStrList(answerKey.parameter_ids));

    const selCondition = String(response.condition_id ?? '');
    const selActions = new Set(
      dedupePreserve(toStrList(response.action_ids)).slice(0, Math.max(1, correctActions.size))
    );
    const selParams = new Set(
      dedupePreserve(toStrList(response.parameter_ids)).slice(0, Math.max(1, correctParams.size))
    );

    const condHit = correctCondition && selCondition === correctCondition ? 1 : 0;
    const actionHits = [...selActions].filter((x) => correctActions.has(x)).sort();
    const paramHits = [...selParams].filter((x) => correctParams.has(x)).sort();

    const earned = condHit + actionHits.length + paramHits.length;
    const maxScore = Math.max(1, 1 + correctActions.size + correctParams.size);
    return {
      earned_score: earned,
      max_score: maxScore,
      is_fully_correct: earned === maxScore,
      scoring_rule: 'zero_one_partial',
      breakdown: {
        condition_correct: Boolean(condHit),
        action_hits: actionHits,
        parameter_hits: paramHits,
      },
    };
  }

  return {
    earned_score: 0,
    max_score: 1,
    is_fully_correct: false,
    scoring_rule: 'zero_one_partial',
    breakdown: { error: `Unsupported zero_one_partial item_type: ${itemType}` },
  };
}

function scoreRationaleDyadTriad(
  answerKey: Record<string, any>,
  response: Record<string, any>
): ScoreResult {
  const mode = String(answerKey.mode ?? 'dyad').toLowerCase();
  const rootBlank = String(answerKey.root_blank_id ?? 'root');
  const correctRoot = String(answerKey.root_correct_id ?? '');
  const selectionsRaw =
    response.selections && typeof response.selections === 'object' ? response.selections : {};
  const selections: Record<string, string> = {};
  for (const [k, v] of Object.entries(selectionsRaw)) {
    selections[String(k)] = String(v);
  }

  const rootCorrect = Boolean(correctRoot) && selections[rootBlank] === correctRoot;
  const orderIndependent = Boolean(answerKey.order_independent_supporting);
  const supportingList = Array.isArray(answerKey.supporting) ? answerKey.supporting : [];

  if (mode === 'dyad') {
    let suppOk = false;
    if (supportingList.length === 1) {
      const spec = supportingList[0];
      const bId = String(spec.blank_id ?? 'support_1');
      const cId = String(spec.correct_id ?? '');
      suppOk = Boolean(cId) && selections[bId] === cId;
    }
    const earned = rootCorrect && suppOk ? 1 : 0;
    return {
      earned_score: earned,
      max_score: 1,
      is_fully_correct: earned === 1,
      scoring_rule: 'rationale_dyad_triad',
      breakdown: { mode: 'dyad', root_correct: rootCorrect, supporting_correct: suppOk },
    };
  }

  let suppHits: string[] = [];
  let maxScore = 2;
  if (orderIndependent) {
    const blankIds = toStrList(answerKey.supporting_blank_ids);
    const correctSuppSet = new Set(toStrList(answerKey.supporting_correct_ids));
    const submittedValues = dedupePreserve(
      blankIds.filter((b) => Boolean(selections[b])).map((b) => selections[b])
    );
    const submittedSet = new Set(submittedValues.slice(0, correctSuppSet.size));
    suppHits = [...submittedSet].filter((x) => correctSuppSet.has(x)).sort();
    maxScore = Math.max(1, correctSuppSet.size);
  } else {
    for (const spec of supportingList) {
      const bId = String(spec.blank_id ?? '');
      const cId = String(spec.correct_id ?? '');
      if (bId && cId && selections[bId] === cId) {
        suppHits.push(bId);
      }
    }
    maxScore = Math.max(1, supportingList.length || 2);
  }

  const earned = rootCorrect ? suppHits.length : 0;
  return {
    earned_score: earned,
    max_score: maxScore,
    is_fully_correct: rootCorrect && earned === maxScore,
    scoring_rule: 'rationale_dyad_triad',
    breakdown: {
      mode: 'triad',
      root_correct: rootCorrect,
      supporting_hits: suppHits,
      order_independent: orderIndependent,
    },
  };
}

export function scoreQuestionStatic(
  itemType: string,
  scoringRule: string,
  contentJson: Record<string, any> | undefined,
  answerKeyJson: Record<string, any> | undefined,
  responseJson: Record<string, any> | null | undefined
): ScoreResult {
  const content = contentJson || {};
  const answerKey = answerKeyJson || {};
  const response = responseJson || {};

  let effectiveType = itemType;
  let effectiveRule = scoringRule;
  if (itemType === 'trend') {
    effectiveType = String(content.sub_type ?? 'single_choice');
    effectiveRule = String(answerKey.sub_scoring_rule ?? scoringRule);
  }

  if (effectiveRule === 'dichotomous') {
    return scoreDichotomous(effectiveType, content, answerKey, response);
  }
  if (effectiveRule === 'plus_minus') {
    return scorePlusMinus(effectiveType, answerKey, response);
  }
  if (effectiveRule === 'zero_one_partial') {
    return scoreZeroOnePartial(effectiveType, content, answerKey, response);
  }
  if (effectiveRule === 'rationale_dyad_triad') {
    return scoreRationaleDyadTriad(answerKey, response);
  }
  return {
    earned_score: 0,
    max_score: 1,
    is_fully_correct: false,
    scoring_rule: effectiveRule,
    breakdown: { error: `Unknown scoring rule: ${effectiveRule}` },
  };
}

"""NCSBN 新一代 NCLEX (NGN) 官方同款评分引擎。

支持 4 种评分规则与 11 种题型：
- dichotomous (0/1 记分制): single_choice, ordered_response, calculation
- plus_minus (+/- 加减分制，最低 0 分): 不定项 sata, highlight_text, matrix_multiple_response
- zero_one_partial (0/1 部分给分制，不倒扣): 限定数量 sata, matrix_multiple_choice, cloze_dropdown, bowtie
- rationale_dyad_triad (关联给分制): rationale_cloze (Dyad 1分 / Triad 2分)
- trend: 委托给 sub_type 对应的题型与规则
"""

from dataclasses import dataclass, field
from typing import Any


@dataclass
class ScoreResult:
    earned_score: float
    max_score: int
    is_fully_correct: bool
    scoring_rule: str
    breakdown: dict[str, Any] = field(default_factory=dict)


def _to_str_list(value: Any) -> list[str]:
    if not isinstance(value, list):
        return []
    return [str(v) for v in value]


def _dedupe_preserve(items: list[str]) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for item in items:
        if item not in seen:
            seen.add(item)
            out.append(item)
    return out


def _score_dichotomous(
    item_type: str,
    content: dict[str, Any],
    answer_key: dict[str, Any],
    response: dict[str, Any],
) -> ScoreResult:
    if item_type == "single_choice":
        selected_id = response.get("selected_id")
        correct_id = answer_key.get("correct_id")
        is_correct = selected_id is not None and str(selected_id) == str(correct_id)
        return ScoreResult(
            earned_score=1.0 if is_correct else 0.0,
            max_score=1,
            is_fully_correct=is_correct,
            scoring_rule="dichotomous",
            breakdown={"selected_id": selected_id, "correct_id": correct_id},
        )

    if item_type == "ordered_response":
        submitted = _to_str_list(response.get("ordered_ids"))
        correct_order = _to_str_list(answer_key.get("correct_order"))
        is_correct = len(correct_order) > 0 and submitted == correct_order
        return ScoreResult(
            earned_score=1.0 if is_correct else 0.0,
            max_score=1,
            is_fully_correct=is_correct,
            scoring_rule="dichotomous",
            breakdown={"submitted_order": submitted, "correct_order": correct_order},
        )

    if item_type == "calculation":
        raw_val = response.get("value")
        correct_val = float(answer_key.get("correct_value", 0.0))
        tolerance = float(answer_key.get("tolerance", 0.01))
        parsed: float | None = None
        if raw_val is not None:
            text = str(raw_val).strip().replace(",", "")
            if text:
                try:
                    parsed = float(text)
                except ValueError:
                    parsed = None
        is_correct = parsed is not None and abs(parsed - correct_val) <= tolerance
        return ScoreResult(
            earned_score=1.0 if is_correct else 0.0,
            max_score=1,
            is_fully_correct=is_correct,
            scoring_rule="dichotomous",
            breakdown={
                "submitted_value": raw_val,
                "parsed_value": parsed,
                "correct_value": correct_val,
                "tolerance": tolerance,
                "unit": content.get("unit", ""),
            },
        )

    return ScoreResult(
        earned_score=0.0,
        max_score=1,
        is_fully_correct=False,
        scoring_rule="dichotomous",
        breakdown={"error": f"Unsupported dichotomous item_type: {item_type}"},
    )


def _score_plus_minus(
    item_type: str,
    answer_key: dict[str, Any],
    response: dict[str, Any],
) -> ScoreResult:
    if item_type == "sata":
        correct_set = set(_to_str_list(answer_key.get("correct_ids")))
        selected_set = set(_to_str_list(response.get("selected_ids")))
    elif item_type == "highlight_text":
        correct_set = set(_to_str_list(answer_key.get("correct_token_ids")))
        selected_set = set(_to_str_list(response.get("selected_token_ids")))
    elif item_type == "matrix_multiple_response":
        correct_set = set(_to_str_list(answer_key.get("correct_cells")))
        selected_set = set(_to_str_list(response.get("selected_cells")))
    else:
        correct_set = set(_to_str_list(answer_key.get("correct_ids")))
        selected_set = set(_to_str_list(response.get("selected_ids")))

    correct_hits = sorted(selected_set & correct_set)
    incorrect_hits = sorted(selected_set - correct_set)
    missed = sorted(correct_set - selected_set)
    raw_score = len(correct_hits) - len(incorrect_hits)
    earned = float(max(0, raw_score))
    max_score = max(1, len(correct_set))
    return ScoreResult(
        earned_score=earned,
        max_score=max_score,
        is_fully_correct=(earned == max_score and len(incorrect_hits) == 0),
        scoring_rule="plus_minus",
        breakdown={
            "correct_hits": correct_hits,
            "incorrect_hits": incorrect_hits,
            "missed": missed,
            "raw_plus_minus": raw_score,
        },
    )


def _score_zero_one_partial(
    item_type: str,
    content: dict[str, Any],
    answer_key: dict[str, Any],
    response: dict[str, Any],
) -> ScoreResult:
    if item_type == "sata":
        correct_set = set(_to_str_list(answer_key.get("correct_ids")))
        selected_unique = set(_to_str_list(response.get("selected_ids")))
        select_count = content.get("select_count")
        max_score = max(1, len(correct_set))
        if isinstance(select_count, int) and len(selected_unique) > select_count:
            # 超过题干限定选择数量时记 0 分，防止全选作弊
            return ScoreResult(
                earned_score=0.0,
                max_score=max_score,
                is_fully_correct=False,
                scoring_rule="zero_one_partial",
                breakdown={
                    "error": f"Selected {len(selected_unique)} items, exceeds limit {select_count}",
                    "correct_hits": [],
                },
            )
        hits = sorted(selected_unique & correct_set)
        earned = float(len(hits))
        return ScoreResult(
            earned_score=earned,
            max_score=max_score,
            is_fully_correct=(earned == max_score and len(selected_unique - correct_set) == 0),
            scoring_rule="zero_one_partial",
            breakdown={"correct_hits": hits, "missed": sorted(correct_set - selected_unique)},
        )

    if item_type in ("matrix_multiple_choice", "cloze_dropdown"):
        correct_map_raw = answer_key.get("correct_map", {})
        correct_map = {str(k): str(v) for k, v in correct_map_raw.items()}
        submitted_raw = response.get("selections", {})
        submitted_map = {str(k): str(v) for k, v in submitted_raw.items()} if isinstance(submitted_raw, dict) else {}
        hits = [k for k, v in correct_map.items() if submitted_map.get(k) == v]
        missed = [k for k in correct_map if k not in hits]
        max_score = max(1, len(correct_map))
        earned = float(len(hits))
        return ScoreResult(
            earned_score=earned,
            max_score=max_score,
            is_fully_correct=(len(hits) == len(correct_map) and len(correct_map) > 0),
            scoring_rule="zero_one_partial",
            breakdown={"correct_keys": hits, "incorrect_keys": missed, "correct_map": correct_map},
        )

    if item_type == "bowtie":
        correct_condition = str(answer_key.get("condition_id", ""))
        correct_actions = set(_to_str_list(answer_key.get("action_ids")))
        correct_params = set(_to_str_list(answer_key.get("parameter_ids")))

        sel_condition = str(response.get("condition_id", ""))
        # 严格去重并限制槽位上限，防止重复提交同一正确项刷分
        sel_actions_list = _dedupe_preserve(_to_str_list(response.get("action_ids")))
        sel_params_list = _dedupe_preserve(_to_str_list(response.get("parameter_ids")))
        action_limit = max(1, len(correct_actions))
        param_limit = max(1, len(correct_params))

        sel_actions = set(sel_actions_list[:action_limit])
        sel_params = set(sel_params_list[:param_limit])

        cond_hit = 1 if (correct_condition and sel_condition == correct_condition) else 0
        action_hits = sorted(sel_actions & correct_actions)
        param_hits = sorted(sel_params & correct_params)

        earned = float(cond_hit + len(action_hits) + len(param_hits))
        max_score = 1 + len(correct_actions) + len(correct_params)
        return ScoreResult(
            earned_score=earned,
            max_score=max(1, max_score),
            is_fully_correct=(earned == max_score),
            scoring_rule="zero_one_partial",
            breakdown={
                "condition_correct": bool(cond_hit),
                "action_hits": action_hits,
                "parameter_hits": param_hits,
            },
        )

    return ScoreResult(
        earned_score=0.0,
        max_score=1,
        is_fully_correct=False,
        scoring_rule="zero_one_partial",
        breakdown={"error": f"Unsupported zero_one_partial item_type: {item_type}"},
    )


def _score_rationale_dyad_triad(
    answer_key: dict[str, Any],
    response: dict[str, Any],
) -> ScoreResult:
    """NCSBN 官方 Dyad / Triad 关联给分规则：
    - Dyad（2 项，满分 1 分）：主因与依据必须同时选对才得 1 分，否则 0 分。
    - Triad（3 项，满分 2 分）：主因错直接 0 分；主因对后每选对 1 个支持项得 1 分。
    """
    mode = str(answer_key.get("mode", "dyad")).lower()
    root_blank = str(answer_key.get("root_blank_id", "root"))
    correct_root = str(answer_key.get("root_correct_id", ""))
    selections_raw = response.get("selections", {})
    selections = {str(k): str(v) for k, v in selections_raw.items()} if isinstance(selections_raw, dict) else {}

    submitted_root = selections.get(root_blank, "")
    root_correct = bool(correct_root) and submitted_root == correct_root

    order_independent = bool(answer_key.get("order_independent_supporting", False))
    supporting_list = answer_key.get("supporting", [])

    if mode == "dyad":
        supp_ok = False
        if isinstance(supporting_list, list) and len(supporting_list) == 1:
            spec = supporting_list[0]
            b_id = str(spec.get("blank_id", "support_1"))
            c_id = str(spec.get("correct_id", ""))
            supp_ok = bool(c_id) and selections.get(b_id, "") == c_id
        earned = 1.0 if (root_correct and supp_ok) else 0.0
        return ScoreResult(
            earned_score=earned,
            max_score=1,
            is_fully_correct=(earned == 1.0),
            scoring_rule="rationale_dyad_triad",
            breakdown={"mode": "dyad", "root_correct": root_correct, "supporting_correct": supp_ok},
        )

    # Triad（默认满分 2 分）
    if order_independent:
        blank_ids = _to_str_list(answer_key.get("supporting_blank_ids"))
        correct_supp_set = set(_to_str_list(answer_key.get("supporting_correct_ids")))
        submitted_supp_values = _dedupe_preserve(
            [selections[b] for b in blank_ids if b in selections and selections[b]]
        )
        submitted_supp_set = set(submitted_supp_values[: len(correct_supp_set)])
        supp_hits = sorted(submitted_supp_set & correct_supp_set)
        max_score = max(1, len(correct_supp_set))
    else:
        supp_hits = []
        if isinstance(supporting_list, list):
            for spec in supporting_list:
                b_id = str(spec.get("blank_id", ""))
                c_id = str(spec.get("correct_id", ""))
                if b_id and c_id and selections.get(b_id, "") == c_id:
                    supp_hits.append(b_id)
        max_score = max(1, len(supporting_list) if isinstance(supporting_list, list) else 2)

    earned = float(len(supp_hits)) if root_correct else 0.0
    return ScoreResult(
        earned_score=earned,
        max_score=max_score,
        is_fully_correct=(root_correct and earned == max_score),
        scoring_rule="rationale_dyad_triad",
        breakdown={
            "mode": "triad",
            "root_correct": root_correct,
            "supporting_hits": supp_hits,
            "order_independent": order_independent,
        },
    )


def score_question(
    item_type: str,
    scoring_rule: str,
    content_json: dict[str, Any],
    answer_key_json: dict[str, Any],
    response_json: dict[str, Any] | None,
) -> ScoreResult:
    """统一入口：依据题型与官方评分规则给出得分及明细。"""
    response = response_json or {}
    effective_type = item_type
    effective_rule = scoring_rule

    if item_type == "trend":
        effective_type = str(content_json.get("sub_type", "single_choice"))
        effective_rule = str(answer_key_json.get("sub_scoring_rule", scoring_rule))

    if effective_rule == "dichotomous":
        return _score_dichotomous(effective_type, content_json, answer_key_json, response)
    if effective_rule == "plus_minus":
        return _score_plus_minus(effective_type, answer_key_json, response)
    if effective_rule == "zero_one_partial":
        return _score_zero_one_partial(effective_type, content_json, answer_key_json, response)
    if effective_rule == "rationale_dyad_triad":
        return _score_rationale_dyad_triad(answer_key_json, response)

    return ScoreResult(
        earned_score=0.0,
        max_score=1,
        is_fully_correct=False,
        scoring_rule=effective_rule,
        breakdown={"error": f"Unknown scoring rule: {effective_rule}"},
    )

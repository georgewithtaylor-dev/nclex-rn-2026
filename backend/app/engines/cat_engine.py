"""NCLEX-RN CAT（计算机自适应测试）核心引擎。

心理测量学实现：
- 采用 Partial Credit Model (PCM，部分信用模型)，同时兼容 0/1 传统题和 NGN 多级部分给分题。
- 采用 EAP（预期后验估计）在 [-4.0, 4.0] 81 个节点上实时估算考生能力值 theta 与标准误 SE。
- 选题策略同时兼顾：6 题连贯病例完整性、2026 大纲 8 子类比例均衡、Fisher 信息量最大化。
"""

import math
import random
from typing import Any

from app.core.blueprint_2026 import TARGET_WEIGHTS

PASSING_LOGIT = 0.0
CAT_MIN_ITEMS = 85
CAT_MAX_ITEMS = 150
CAT_PRETEST_TARGET = 15
CAT_TIME_LIMIT_SECONDS = 18000  # 5 小时

_THETA_MIN = -4.0
_THETA_MAX = 4.0
_GRID_POINTS = 81
_PRIOR_MEAN = 0.0
_PRIOR_SD = 1.25
_Z_95 = 1.96

_THETA_GRID: list[float] = [
    _THETA_MIN + i * (_THETA_MAX - _THETA_MIN) / (_GRID_POINTS - 1) for i in range(_GRID_POINTS)
]
_PRIOR_WEIGHTS: list[float] = [
    math.exp(-0.5 * ((t - _PRIOR_MEAN) / _PRIOR_SD) ** 2) for t in _THETA_GRID
]
_PRIOR_SUM = sum(_PRIOR_WEIGHTS)
_PRIOR_PROBS: list[float] = [w / _PRIOR_SUM for w in _PRIOR_WEIGHTS]


def _step_thresholds(difficulty: float, max_score: int) -> list[float]:
    m = max(1, int(max_score))
    if m == 1:
        return [difficulty]
    return [difficulty - 0.5 + (j / (m - 1)) for j in range(m)]


def pcm_probabilities(theta: float, difficulty: float, max_score: int) -> list[float]:
    """计算 Partial Credit Model 下得分 0..max_score 的概率分布。"""
    thresholds = _step_thresholds(difficulty, max_score)
    etas = [0.0]
    cumulative = 0.0
    for tau in thresholds:
        cumulative += theta - tau
        etas.append(cumulative)
    max_eta = max(etas)
    exps = [math.exp(e - max_eta) for e in etas]
    denom = sum(exps)
    return [e / denom for e in exps]


def item_fisher_information(theta: float, difficulty: float, max_score: int) -> float:
    """PCM 下某道题在能力值 theta 处的 Fisher 信息量（等于得分分布的方差）。"""
    probs = pcm_probabilities(theta, difficulty, max_score)
    expected = sum(k * p for k, p in enumerate(probs))
    variance = sum(((k - expected) ** 2) * p for k, p in enumerate(probs))
    return variance


def estimate_ability_eap_full(
    scored_records: list[tuple[float, int, int]],
) -> tuple[float, float, float]:
    """使用 EAP 方法估计能力值 theta、标准误 SE 以及后验通过概率 P(theta >= 0)。

    scored_records: [(difficulty, earned_score_int, max_score_int), ...]
    """
    if not scored_records:
        return 0.0, _PRIOR_SD, 0.5

    log_posteriors: list[float] = []
    for idx, theta in enumerate(_THETA_GRID):
        log_p = math.log(max(_PRIOR_PROBS[idx], 1e-300))
        for diff, earned, max_s in scored_records:
            m = max(1, int(max_s))
            k = max(0, min(m, int(round(earned))))
            probs = pcm_probabilities(theta, float(diff), m)
            log_p += math.log(max(probs[k], 1e-300))
        log_posteriors.append(log_p)

    max_lp = max(log_posteriors)
    weights = [math.exp(lp - max_lp) for lp in log_posteriors]
    total_w = sum(weights)
    posteriors = [w / total_w for w in weights]

    theta_hat = sum(t * p for t, p in zip(_THETA_GRID, posteriors))
    variance = sum(((t - theta_hat) ** 2) * p for t, p in zip(_THETA_GRID, posteriors))
    se_hat = math.sqrt(max(variance, 1e-6))

    pass_prob = 0.0
    for t, p in zip(_THETA_GRID, posteriors):
        if t > PASSING_LOGIT + 1e-12:
            pass_prob += p
        elif abs(t - PASSING_LOGIT) <= 1e-12:
            pass_prob += 0.5 * p
    pass_prob = max(0.0, min(1.0, pass_prob))
    return round(theta_hat, 4), round(se_hat, 4), round(pass_prob, 4)


def estimate_ability_eap(scored_records: list[tuple[float, int, int]]) -> tuple[float, float]:
    """使用 EAP 方法估计能力值 theta 与标准误 SE。"""
    theta_hat, se_hat, _ = estimate_ability_eap_full(scored_records)
    return theta_hat, se_hat


def compute_likelihood_level(theta: float, se: float, pass_prob: float) -> str:
    """依据 NGN IRT 能力值、95% 置信区间及后验通过概率判定四档通过可能性。"""
    ci_low = theta - _Z_95 * se
    ci_high = theta + _Z_95 * se
    if ci_low > PASSING_LOGIT or pass_prob >= 0.85:
        return "very_high"
    if pass_prob >= 0.65:
        return "high"
    if ci_high < PASSING_LOGIT or pass_prob < 0.40:
        return "low"
    return "borderline"


def compute_readiness_level(theta: float, se: float, accuracy_rate: float = 0.0) -> str:
    """兼容旧调用签名：基于正态后验近似 P(theta >= 0) 映射至四档通过把握。"""
    _ = accuracy_rate
    pass_prob_approx = 0.5 * (
        1.0 + math.erf((theta - PASSING_LOGIT) / (max(se, 1e-6) * math.sqrt(2.0)))
    )
    return compute_likelihood_level(theta, se, pass_prob_approx)


def evaluate_cat_stopping(
    total_answered: int,
    scored_answered: int,
    theta: float,
    se: float,
    elapsed_seconds: int,
    inside_case_study: bool = False,
    pool_exhausted: bool = False,
) -> tuple[bool, str | None, str]:
    """判断是否满足停考规则。

    返回: (should_stop, stop_reason, passing_result)
    """
    final_result = "pass" if theta >= PASSING_LOGIT else "fail"

    if elapsed_seconds >= CAT_TIME_LIMIT_SECONDS:
        return True, "time_expired", final_result

    if pool_exhausted:
        return True, "pool_exhausted", final_result

    # 正在 6 题病例组内时不中途打断，确保病例完整性
    if inside_case_study:
        return False, None, "pending"

    if total_answered >= CAT_MAX_ITEMS:
        return True, "max_items_reached", final_result

    if total_answered >= CAT_MIN_ITEMS and scored_answered >= 1:
        if theta - _Z_95 * se > PASSING_LOGIT:
            return True, "confidence_pass", "pass"
        if theta + _Z_95 * se < PASSING_LOGIT:
            return True, "confidence_fail", "fail"

    return False, None, "pending"


def select_next_cat_question(
    current_theta: float,
    answered_ids: set[int],
    category_counts: dict[str, int],
    candidate_questions: list[Any],
    case_studies_used: set[int],
    total_answered: int,
    active_case_study_id: int | None = None,
    case_checkpoints: list[int] | None = None,
    rng: random.Random | None = None,
) -> Any | None:
    """选择下一道最合适的 CAT 题目。

    candidate_questions 中对象需具有属性: id, case_study_id, case_step, client_needs_code, difficulty, max_score
    """
    chooser = rng or random
    remaining = [q for q in candidate_questions if q.id not in answered_ids]
    if not remaining:
        return None

    # 1. 若正处于未完成的连贯病例组中，按 case_step 顺序继续出题
    if active_case_study_id is not None:
        case_rem = [q for q in remaining if q.case_study_id == active_case_study_id]
        if case_rem:
            case_rem.sort(key=lambda q: (q.case_step or 999, q.id))
            return case_rem[0]

    # 2. 检查是否到达插入完整 6 题 NGN 病例组的节点（最多 3 组）
    checkpoints = case_checkpoints if case_checkpoints is not None else [10, 38, 66]
    if len(case_studies_used) < 3 and any(total_answered >= cp for cp in checkpoints[len(case_studies_used) :]):
        case_groups: dict[int, list[Any]] = {}
        for q in remaining:
            if q.case_study_id is not None and q.case_study_id not in case_studies_used:
                case_groups.setdefault(q.case_study_id, []).append(q)
        # 优先选择完整的 6 题病例组，其次按已有的最大病例组
        viable_cases = [qs for qs in case_groups.values() if len(qs) >= 6]
        if viable_cases:
            chosen_case = chooser.choice(viable_cases)
            chosen_case.sort(key=lambda q: (q.case_step or 999, q.id))
            return chosen_case[0]

    # 3. 常规独立单题：优先补齐 2026 大纲 8 子类最大缺口
    standalone = [q for q in remaining if q.case_study_id is None]
    pool = standalone if standalone else remaining

    total_cat_seen = max(1, sum(category_counts.values()))
    available_codes = {q.client_needs_code for q in pool}
    ranked_codes = sorted(
        available_codes,
        key=lambda code: TARGET_WEIGHTS.get(code, 0.1) - (category_counts.get(code, 0) / total_cat_seen),
        reverse=True,
    )
    target_pool = [q for q in pool if q.client_needs_code == ranked_codes[0]] if ranked_codes else pool

    # 4. 在目标子类候选池中计算 Fisher 信息量，从前 3 名中随机选取（减少重复卷）
    scored_candidates = [
        (item_fisher_information(current_theta, q.difficulty, q.max_score), q)
        for q in target_pool
    ]
    scored_candidates.sort(key=lambda pair: pair[0], reverse=True)
    top_k = [pair[1] for pair in scored_candidates[:3]]
    return chooser.choice(top_k)

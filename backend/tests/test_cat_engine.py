"""测试 CAT / IRT 自适应引擎、停考规则与 2026 大纲配平。"""

from types import SimpleNamespace
import random

from app.engines.cat_engine import (
    CAT_MAX_ITEMS,
    CAT_TIME_LIMIT_SECONDS,
    estimate_ability_eap,
    evaluate_cat_stopping,
    item_fisher_information,
    pcm_probabilities,
    select_next_cat_question,
)


def test_pcm_probabilities_sum_to_one():
    for m in (1, 2, 4, 5):
        probs = pcm_probabilities(theta=0.3, difficulty=0.0, max_score=m)
        assert len(probs) == m + 1
        assert abs(sum(probs) - 1.0) < 1e-9
        assert all(p > 0 for p in probs)


def test_fisher_information_peaks_at_difficulty():
    info_matched = item_fisher_information(theta=0.5, difficulty=0.5, max_score=1)
    info_far = item_fisher_information(theta=0.5, difficulty=2.5, max_score=1)
    assert info_matched > info_far


def test_eap_ability_direction_and_stability():
    t0, se0 = estimate_ability_eap([])
    assert t0 == 0.0 and se0 == 1.25

    t_high, se_high = estimate_ability_eap([(0.0, 1, 1), (0.3, 1, 1), (0.6, 1, 1), (0.9, 1, 1)])
    t_low, se_low = estimate_ability_eap([(0.0, 0, 1), (-0.3, 0, 1), (-0.6, 0, 1), (-0.9, 0, 1)])
    assert t_high > 0.5 and se_high < se0
    assert t_low < -0.5 and se_low < se0

    # 支持多级部分给分
    t_poly, _ = estimate_ability_eap([(0.0, 4, 5), (0.5, 2, 2)])
    assert t_poly > 0.0


def test_cat_stopping_rules():
    # 未满85题不提前因置信区间停考
    stop, reason, res = evaluate_cat_stopping(84, 70, 2.0, 0.2, 1000)
    assert stop is False and reason is None and res == "pending"

    # 85题后95% CI高于0 -> 通过
    stop, reason, res = evaluate_cat_stopping(85, 70, 0.9, 0.25, 3600)
    assert stop is True and reason == "confidence_pass" and res == "pass"

    # 85题后95% CI低于0 -> 未通过
    stop, reason, res = evaluate_cat_stopping(85, 70, -0.9, 0.25, 3600)
    assert stop is True and reason == "confidence_fail" and res == "fail"

    # 正在6题病例组内时不打断
    stop, _, _ = evaluate_cat_stopping(86, 72, 1.5, 0.2, 3600, inside_case_study=True)
    assert stop is False

    # 150题封顶停考
    stop, reason, res = evaluate_cat_stopping(CAT_MAX_ITEMS, 135, 0.05, 0.3, 7000)
    assert stop is True and reason == "max_items_reached" and res == "pass"

    # 5小时超时停考
    stop, reason, res = evaluate_cat_stopping(40, 35, -0.2, 0.4, CAT_TIME_LIMIT_SECONDS)
    assert stop is True and reason == "time_expired" and res == "fail"


def test_select_next_cat_question_blueprint_and_case_study():
    rng = random.Random(42)
    candidates = []
    # 构建 6 题病例组
    for step in range(1, 7):
        candidates.append(
            SimpleNamespace(
                id=100 + step,
                case_study_id=99,
                case_step=step,
                client_needs_code="PA",
                difficulty=0.0,
                max_score=2,
            )
        )
    # 构建多个大纲独立题
    for idx, code in enumerate(["MOC", "MOC", "SIPC", "PPT", "RRP", "HPM", "PI_PSY", "BCC", "PA"], start=1):
        candidates.append(
            SimpleNamespace(
                id=idx,
                case_study_id=None,
                case_step=None,
                client_needs_code=code,
                difficulty=0.0 if code != "MOC" else 0.1,
                max_score=1,
            )
        )

    # 1. 第1题优先选权重最高且缺口最大的子类 MOC (target=0.18)
    first = select_next_cat_question(0.0, set(), {}, candidates, set(), 0, rng=rng)
    assert first is not None and first.client_needs_code == "MOC"

    # 2. 到达病例插入节点(10)时应抽取完整的病例第1题
    case_first = select_next_cat_question(
        0.0, {1, 2}, {"MOC": 2}, candidates, set(), 10, case_checkpoints=[10], rng=rng
    )
    assert case_first is not None and case_first.case_study_id == 99 and case_first.case_step == 1

    # 3. 病例组进行中必须严格按 case_step 顺序出下一题
    case_second = select_next_cat_question(
        0.0, {1, 2, 101}, {"MOC": 2, "PA": 1}, candidates, {99}, 11, active_case_study_id=99, rng=rng
    )
    assert case_second is not None and case_second.id == 102

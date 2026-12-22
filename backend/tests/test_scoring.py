"""测试 NCSBN NGN 4 大评分规则与全部 11 种题型。"""

from app.engines.scoring import score_question


def test_single_choice_dichotomous():
    res_ok = score_question("single_choice", "dichotomous", {}, {"correct_id": "b"}, {"selected_id": "b"})
    assert res_ok.earned_score == 1.0 and res_ok.max_score == 1 and res_ok.is_fully_correct is True

    res_bad = score_question("single_choice", "dichotomous", {}, {"correct_id": "b"}, {"selected_id": "a"})
    assert res_bad.earned_score == 0.0 and res_bad.is_fully_correct is False


def test_ordered_response_dichotomous():
    key = {"correct_order": ["a", "b", "c", "d"]}
    assert score_question("ordered_response", "dichotomous", {}, key, {"ordered_ids": ["a", "b", "c", "d"]}).earned_score == 1.0
    assert score_question("ordered_response", "dichotomous", {}, key, {"ordered_ids": ["a", "c", "b", "d"]}).earned_score == 0.0


def test_calculation_tolerance_and_invalid_input():
    key = {"correct_value": 13.5, "tolerance": 0.1}
    assert score_question("calculation", "dichotomous", {"unit": "mL/hr"}, key, {"value": "13.5"}).earned_score == 1.0
    assert score_question("calculation", "dichotomous", {"unit": "mL/hr"}, key, {"value": "13.58"}).earned_score == 1.0
    assert score_question("calculation", "dichotomous", {"unit": "mL/hr"}, key, {"value": "13.9"}).earned_score == 0.0
    assert score_question("calculation", "dichotomous", {"unit": "mL/hr"}, key, {"value": "not-a-number"}).earned_score == 0.0
    assert score_question("calculation", "dichotomous", {"unit": "mL/hr"}, key, {"value": "1,3.5"}).earned_score == 1.0


def test_sata_plus_minus_rules():
    key = {"correct_ids": ["a", "b", "c"]}
    # 全对
    r1 = score_question("sata", "plus_minus", {}, key, {"selected_ids": ["a", "b", "c"]})
    assert r1.earned_score == 3.0 and r1.is_fully_correct is True
    # 对2错1 -> 2-1=1
    r2 = score_question("sata", "plus_minus", {}, key, {"selected_ids": ["a", "b", "d"]})
    assert r2.earned_score == 1.0 and r2.is_fully_correct is False
    # 对1错3 -> 1-3=-2，最低记0分
    r3 = score_question("sata", "plus_minus", {}, key, {"selected_ids": ["a", "d", "e", "f"]})
    assert r3.earned_score == 0.0 and r3.max_score == 3
    # 重复提交同一选项不刷分
    r4 = score_question("sata", "plus_minus", {}, key, {"selected_ids": ["a", "a", "a"]})
    assert r4.earned_score == 1.0


def test_sata_select_n_zero_one_partial():
    content = {"select_count": 3}
    key = {"correct_ids": ["a", "b", "c"]}
    # 选3个对2错1，不倒扣得2分
    r1 = score_question("sata", "zero_one_partial", content, key, {"selected_ids": ["a", "b", "d"]})
    assert r1.earned_score == 2.0 and r1.max_score == 3 and r1.is_fully_correct is False
    # 超过限定数量3防作弊 -> 0分
    r2 = score_question("sata", "zero_one_partial", content, key, {"selected_ids": ["a", "b", "c", "d"]})
    assert r2.earned_score == 0.0


def test_matrix_and_highlight_and_cloze():
    # matrix_multiple_response (+/-)
    r_mmr = score_question(
        "matrix_multiple_response",
        "plus_minus",
        {},
        {"correct_cells": ["r1:c1", "r2:c2", "r2:c3"]},
        {"selected_cells": ["r1:c1", "r2:c2", "r1:c3"]},
    )
    assert r_mmr.earned_score == 1.0 and r_mmr.max_score == 3

    # highlight_text (+/-)
    r_hl = score_question(
        "highlight_text",
        "plus_minus",
        {},
        {"correct_token_ids": ["t2", "t8", "t10", "t12"]},
        {"selected_token_ids": ["t2", "t8", "t4"]},
    )
    assert r_hl.earned_score == 1.0 and r_hl.max_score == 4

    # matrix_multiple_choice (0/1 partial)
    r_mmc = score_question(
        "matrix_multiple_choice",
        "zero_one_partial",
        {},
        {"correct_map": {"r1": "ind", "r2": "ind", "r3": "con"}},
        {"selections": {"r1": "ind", "r2": "con", "r3": "con"}},
    )
    assert r_mmc.earned_score == 2.0 and r_mmc.max_score == 3

    # cloze_dropdown (0/1 partial)
    r_cl = score_question(
        "cloze_dropdown",
        "zero_one_partial",
        {},
        {"correct_map": {"b1": "norepi", "b2": "central"}},
        {"selections": {"b1": "norepi", "b2": "subq"}},
    )
    assert r_cl.earned_score == 1.0 and r_cl.max_score == 2


def test_bowtie_unordered_and_dedupe():
    key = {"condition_id": "hyperk", "action_ids": ["ca", "insulin"], "parameter_ids": ["ecg", "glucose"]}
    # 顺序互换得满分5
    r1 = score_question(
        "bowtie",
        "zero_one_partial",
        {},
        key,
        {"condition_id": "hyperk", "action_ids": ["insulin", "ca"], "parameter_ids": ["glucose", "ecg"]},
    )
    assert r1.earned_score == 5.0 and r1.is_fully_correct is True
    # 重复提交同一个正确项不可刷分
    r2 = score_question(
        "bowtie",
        "zero_one_partial",
        {},
        key,
        {"condition_id": "hyperk", "action_ids": ["ca", "ca"], "parameter_ids": ["ecg", "wrong"]},
    )
    assert r2.earned_score == 3.0 and r2.max_score == 5


def test_rationale_dyad_and_triad():
    # Dyad: 对一半=0分，全对=1分
    dyad_key = {
        "mode": "dyad",
        "root_blank_id": "root",
        "root_correct_id": "septic_shock",
        "supporting": [{"blank_id": "support_1", "correct_id": "lactate_map"}],
    }
    assert score_question("rationale_cloze", "rationale_dyad_triad", {}, dyad_key, {"selections": {"root": "septic_shock", "support_1": "wrong"}}).earned_score == 0.0
    assert score_question("rationale_cloze", "rationale_dyad_triad", {}, dyad_key, {"selections": {"root": "wrong", "support_1": "lactate_map"}}).earned_score == 0.0
    assert score_question("rationale_cloze", "rationale_dyad_triad", {}, dyad_key, {"selections": {"root": "septic_shock", "support_1": "lactate_map"}}).earned_score == 1.0

    # Triad: 主因错=0分；主因对+1支持=1分；主因对+2支持(无序)=2分
    triad_key = {
        "mode": "triad",
        "root_blank_id": "root",
        "root_correct_id": "hypocalcemia",
        "order_independent_supporting": True,
        "supporting_blank_ids": ["supp_1", "supp_2"],
        "supporting_correct_ids": ["chvostek", "trousseau"],
    }
    assert score_question("rationale_cloze", "rationale_dyad_triad", {}, triad_key, {"selections": {"root": "wrong", "supp_1": "chvostek", "supp_2": "trousseau"}}).earned_score == 0.0
    assert score_question("rationale_cloze", "rationale_dyad_triad", {}, triad_key, {"selections": {"root": "hypocalcemia", "supp_1": "chvostek", "supp_2": "wrong"}}).earned_score == 1.0
    r_tri_full = score_question("rationale_cloze", "rationale_dyad_triad", {}, triad_key, {"selections": {"root": "hypocalcemia", "supp_1": "trousseau", "supp_2": "chvostek"}})
    assert r_tri_full.earned_score == 2.0 and r_tri_full.is_fully_correct is True
    # 支持空重复提交同一正确项只算1分
    r_tri_dup = score_question("rationale_cloze", "rationale_dyad_triad", {}, triad_key, {"selections": {"root": "hypocalcemia", "supp_1": "chvostek", "supp_2": "chvostek"}})
    assert r_tri_dup.earned_score == 1.0


def test_trend_delegation():
    res = score_question(
        "trend",
        "plus_minus",
        {"sub_type": "sata"},
        {"correct_ids": ["a", "b", "c", "d"]},
        {"selected_ids": ["a", "b", "c", "e"]},
    )
    assert res.earned_score == 2.0 and res.max_score == 4

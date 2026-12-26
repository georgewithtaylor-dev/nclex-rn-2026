"""全量 180 题原创题库自动化质检与真实题池全长 CAT 仿真测试。"""

import random
import re
from types import SimpleNamespace

from app.core.blueprint_2026 import CLIENT_NEEDS_MAP, VALID_CJMM_CODES, VALID_CLIENT_NEEDS_CODES, VALID_ITEM_TYPES, VALID_SCORING_RULES
from app.engines.cat_engine import (
    CAT_MAX_ITEMS,
    estimate_ability_eap,
    evaluate_cat_stopping,
    select_next_cat_question,
)
from app.engines.scoring import score_question
from app.question_bank.loader import load_question_bank
from app.schemas.schemas import CaseStudyCreate, QuestionCreate

_CJK_RE = re.compile(r"[\u4e00-\u9fff]")


def _has_cjk(obj) -> bool:
    if isinstance(obj, str):
        return bool(_CJK_RE.search(obj))
    if isinstance(obj, list):
        return any(_has_cjk(x) for x in obj)
    if isinstance(obj, dict):
        return any(_has_cjk(v) for v in obj.values())
    return False


def _build_perfect_response(item_type: str, content: dict, answer_key: dict) -> dict:
    eff = content.get("sub_type", "single_choice") if item_type == "trend" else item_type
    if eff == "single_choice":
        return {"selected_id": answer_key["correct_id"]}
    if eff == "ordered_response":
        return {"ordered_ids": list(answer_key["correct_order"])}
    if eff == "calculation":
        return {"value": str(answer_key["correct_value"])}
    if eff == "sata":
        return {"selected_ids": list(answer_key["correct_ids"])}
    if eff == "highlight_text":
        return {"selected_token_ids": list(answer_key["correct_token_ids"])}
    if eff == "matrix_multiple_response":
        return {"selected_cells": list(answer_key["correct_cells"])}
    if eff in ("matrix_multiple_choice", "cloze_dropdown"):
        return {"selections": dict(answer_key["correct_map"])}
    if eff == "bowtie":
        return {
            "condition_id": answer_key["condition_id"],
            "action_ids": list(answer_key["action_ids"]),
            "parameter_ids": list(answer_key["parameter_ids"]),
        }
    if eff == "rationale_cloze":
        sel = {answer_key.get("root_blank_id", "root"): answer_key["root_correct_id"]}
        if answer_key.get("mode", "dyad") == "dyad":
            supp = answer_key["supporting"][0]
            sel[supp["blank_id"]] = supp["correct_id"]
        else:
            if answer_key.get("order_independent_supporting"):
                for b_id, c_id in zip(answer_key["supporting_blank_ids"], answer_key["supporting_correct_ids"]):
                    sel[b_id] = c_id
            else:
                for spec in answer_key["supporting"]:
                    sel[spec["blank_id"]] = spec["correct_id"]
        return {"selections": sel}
    raise AssertionError(f"Unsupported type for perfect response builder: {eff}")


from pathlib import Path

def test_question_bank_volume_uniqueness_and_schema():
    cases, questions = load_question_bank()
    assert len(cases) >= 5, f"Expected >=5 case studies, got {len(cases)}"
    assert len(questions) >= 360, f"Expected >=360 questions, got {len(questions)}"

    media_root = Path(__file__).resolve().parent.parent.parent / "frontend" / "public"
    media_item_count = 0

    case_codes = set()
    for cs in cases:
        CaseStudyCreate.model_validate(cs)
        assert cs["code"] not in case_codes, f"Duplicate case code: {cs['code']}"
        case_codes.add(cs["code"])
        assert not _has_cjk(cs.get("progressive_ehr_json", {})), f"Chinese found in EHR of {cs['code']}"

    q_codes = set()
    stems = set()
    case_step_map: dict[str, set[int]] = {}
    type_seen = set()
    rule_seen = set()
    cjmm_seen = set()
    tags_seen = set()

    for q in questions:
        QuestionCreate.model_validate(q)
        code = q["code"]
        assert code not in q_codes, f"Duplicate question code: {code}"
        q_codes.add(code)

        norm_stem = q["stem_en"].strip().lower()
        assert norm_stem not in stems, f"Duplicate stem found in {code}"
        stems.add(norm_stem)

        assert q["client_needs_code"] in VALID_CLIENT_NEEDS_CODES
        assert q["item_type"] in VALID_ITEM_TYPES
        assert q["scoring_rule"] in VALID_SCORING_RULES
        if q.get("cjmm_step"):
            assert q["cjmm_step"] in VALID_CJMM_CODES
            cjmm_seen.add(q["cjmm_step"])

        type_seen.add(q["item_type"])
        rule_seen.add(q["scoring_rule"])
        tags_seen.update(q.get("tags_2026_json", []))

        # 纯英文检查
        assert not _has_cjk(q["stem_en"]), f"Chinese in stem_en of {code}"
        assert not _has_cjk(q.get("ehr_tabs_json", [])), f"Chinese in ehr_tabs_json of {code}"
        assert not _has_cjk(q.get("content_json", {})), f"Chinese in content_json of {code}"

        # 双语深度解析完整性
        rat = q.get("rationale_json", {})
        for lang in ("en", "zh"):
            assert lang in rat, f"Missing rationale.{lang} in {code}"
            blk = rat[lang]
            assert isinstance(blk.get("summary"), str) and blk["summary"].strip(), f"Empty summary.{lang} in {code}"
            assert isinstance(blk.get("option_rationales"), dict) and len(blk["option_rationales"]) >= 1, f"Empty option_rationales.{lang} in {code}"
            assert isinstance(blk.get("clinical_decision_steps"), list) and len(blk["clinical_decision_steps"]) >= 1, f"Empty decision steps.{lang} in {code}"
            assert isinstance(blk.get("educational_objective"), str) and blk["educational_objective"].strip(), f"Empty educational objective.{lang} in {code}"

        # 病例组步骤完整性
        if q.get("case_study_code"):
            cc = q["case_study_code"]
            assert cc in case_codes, f"Question {code} references unknown case {cc}"
            step = q.get("case_step")
            assert isinstance(step, int) and 1 <= step <= 6
            case_step_map.setdefault(cc, set()).add(step)

    for cc in case_codes:
        assert case_step_map.get(cc) == {1, 2, 3, 4, 5, 6}, f"Case {cc} incomplete steps: {case_step_map.get(cc)}"

    # 全覆盖检查
    assert len(type_seen) == 11, f"Missing item types: {VALID_ITEM_TYPES - type_seen}"
    assert len(rule_seen) == 4, f"Missing scoring rules: {VALID_SCORING_RULES - rule_seen}"
    assert len(cjmm_seen) == 6, f"Missing CJMM steps: {VALID_CJMM_CODES - cjmm_seen}"
    assert {"unbiased_care", "infection_prevention", "dignity_privacy", "multi_client_prioritization", "clinical_trend"}.issubset(tags_seen)

    # 临床图片题校验
    for q in questions:
        media = (q.get("content_json") or {}).get("media")
        if media:
            assert isinstance(media, list) and len(media) >= 1
            media_item_count += 1
            for m in media:
                url = str(m.get("url", ""))
                assert url.startswith("clinical-media/"), f"Unexpected media url in {q['code']}: {url}"
                assert (media_root / url).is_file(), f"Missing media file for {q['code']}: {media_root / url}"
    assert media_item_count >= 20, f"Expected >=20 visual media questions, got {media_item_count}"


def test_question_bank_scoring_roundtrip_all_items():
    _, questions = load_question_bank()
    for q in questions:
        code = q["code"]
        perfect_resp = _build_perfect_response(q["item_type"], q["content_json"], q["answer_key_json"])
        r_full = score_question(q["item_type"], q["scoring_rule"], q["content_json"], q["answer_key_json"], perfect_resp)
        assert r_full.earned_score == r_full.max_score, f"{code}: earned {r_full.earned_score} != max {r_full.max_score} ({r_full.breakdown})"
        assert r_full.max_score == q["max_score"], f"{code}: scored max {r_full.max_score} != declared max {q['max_score']}"
        assert r_full.is_fully_correct is True, f"{code}: perfect response not marked fully correct"

        r_empty = score_question(q["item_type"], q["scoring_rule"], q["content_json"], q["answer_key_json"], {})
        assert r_empty.earned_score == 0.0, f"{code}: empty response scored {r_empty.earned_score}"


def test_question_bank_2026_blueprint_ratios_and_difficulty():
    cases, questions = load_question_bank()
    assert len(cases) == 5
    assert len(questions) == 360

    practice_qs = [q for q in questions if q.get("bank_pool") == "practice"]
    cat_qs = [q for q in questions if q.get("bank_pool") == "cat"]
    assert len(practice_qs) == 180, f"Expected 180 practice questions, got {len(practice_qs)}"
    assert len(cat_qs) == 180, f"Expected 180 cat questions, got {len(cat_qs)}"
    assert {q["code"] for q in practice_qs}.isdisjoint({q["code"] for q in cat_qs})
    assert sum(1 for q in practice_qs if (q.get("content_json") or {}).get("media")) == 12
    assert sum(1 for q in cat_qs if (q.get("content_json") or {}).get("media")) == 12

    for label, pool in (("all", questions), ("practice", practice_qs), ("cat", cat_qs)):
        total = len(pool)
        counts: dict[str, int] = {}
        diff_buckets: dict[str, dict[str, int]] = {}
        for q in pool:
            cn = q["client_needs_code"]
            counts[cn] = counts.get(cn, 0) + 1
            d = q["difficulty"]
            b = diff_buckets.setdefault(cn, {"easy": 0, "med": 0, "hard": 0})
            if d < -0.25:
                b["easy"] += 1
            elif d <= 0.25:
                b["med"] += 1
            else:
                b["hard"] += 1

        for cn, meta in CLIENT_NEEDS_MAP.items():
            pct = counts.get(cn, 0) / total
            assert meta["min_pct"] <= pct <= meta["max_pct"], (
                f"[{label}] {cn} ratio {pct:.3f} outside official range "
                f"[{meta['min_pct']}, {meta['max_pct']}] (count={counts.get(cn, 0)}/{total})"
            )
            b = diff_buckets[cn]
            assert b["easy"] >= 1 and b["med"] >= 1 and b["hard"] >= 1, (
                f"[{label}] {cn} difficulty missing tier: {b}"
            )


def _simulate_cat(profile: str, seed: int = 123) -> tuple[int, str, str, int]:
    cases, questions = load_question_bank()
    cat_cases = [c for c in cases if c.get("bank_pool") == "cat"]
    cat_questions = [q for q in questions if q.get("bank_pool") == "cat"]
    assert len(cat_cases) == 3
    case_id_map = {c["code"]: idx + 1 for idx, c in enumerate(cat_cases)}
    pool = [
        SimpleNamespace(
            id=idx + 1,
            case_study_id=case_id_map.get(q.get("case_study_code")) if q.get("case_study_code") else None,
            case_step=q.get("case_step"),
            client_needs_code=q["client_needs_code"],
            difficulty=float(q["difficulty"]),
            max_score=int(q["max_score"]),
        )
        for idx, q in enumerate(cat_questions)
    ]
    rng = random.Random(seed)
    answered_ids: set[int] = set()
    category_counts: dict[str, int] = {}
    cases_used: set[int] = set()
    scored_records: list[tuple[float, int, int]] = []
    theta, se = 0.0, 1.25
    active_case_id = None
    total_answered = 0
    stop_reason = ""
    passing_result = "pending"

    for _ in range(CAT_MAX_ITEMS + 5):
        q = select_next_cat_question(
            current_theta=theta,
            answered_ids=answered_ids,
            category_counts=category_counts,
            candidate_questions=pool,
            case_studies_used=cases_used,
            total_answered=total_answered,
            active_case_study_id=active_case_id,
            case_checkpoints=[10, 38, 66],
            rng=rng,
        )
        assert q is not None, "CAT pool exhausted unexpectedly!"
        answered_ids.add(q.id)
        category_counts[q.client_needs_code] = category_counts.get(q.client_needs_code, 0) + 1
        if q.case_study_id is not None:
            cases_used.add(q.case_study_id)
        total_answered += 1

        # 模拟考生作答
        if profile == "strong":
            earned = q.max_score
        elif profile == "weak":
            earned = 0
        else:
            # 真正临界考生：能力始终围绕及格线 0.0 上下小幅波动（避免偶数题恰好抽到高分多选题导致偏离）
            earned = q.max_score if theta <= 0.0 else 0
        scored_records.append((q.difficulty, earned, q.max_score))
        theta, se = estimate_ability_eap(scored_records)

        if q.case_study_id is not None:
            rem_in_case = [x for x in pool if x.case_study_id == q.case_study_id and x.id not in answered_ids]
            active_case_id = q.case_study_id if rem_in_case else None
        else:
            active_case_id = None

        should_stop, reason, res = evaluate_cat_stopping(
            total_answered=total_answered,
            scored_answered=len(scored_records),
            theta=theta,
            se=se,
            elapsed_seconds=total_answered * 60,
            inside_case_study=(active_case_id is not None),
            pool_exhausted=False,
        )
        if should_stop:
            stop_reason = reason or ""
            passing_result = res
            break

    return total_answered, stop_reason, passing_result, len(cases_used)


def test_full_length_cat_simulations_on_real_bank():
    n_s, reason_s, res_s, cases_s = _simulate_cat("strong")
    assert 85 <= n_s <= 95 and reason_s == "confidence_pass" and res_s == "pass" and cases_s == 3

    n_w, reason_w, res_w, cases_w = _simulate_cat("weak")
    assert 85 <= n_w <= 95 and reason_w == "confidence_fail" and res_w == "fail" and cases_w == 3

    n_b, reason_b, _, cases_b = _simulate_cat("borderline")
    assert n_b >= 150 and reason_b == "max_items_reached" and cases_b == 3

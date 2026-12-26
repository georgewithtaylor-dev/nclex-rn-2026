"""CPR 考评诊断报告、学员学习总览与老师教研看板统计服务。"""

from collections import defaultdict
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.blueprint_2026 import CJMM_STEPS, CLIENT_NEEDS_CATEGORIES, ITEM_TYPE_MAP
from app.engines.cat_engine import PASSING_LOGIT, compute_likelihood_level
from app.models.models import (
    BookmarkRecord,
    CaseStudy,
    ExamItem,
    ExamSession,
    MistakeRecord,
    Question,
    User,
    VocabularyRecord,
)
from app.services.exam_service import _merge_ehr_tabs

_STOP_REASON_ZH = {
    "confidence_pass": "达到 95% 置信度判定通过（CAT 自动停考）",
    "confidence_fail": "达到 95% 置信度判定未通过（CAT 自动停考）",
    "max_items_reached": "已完成最大题量 150 题",
    "time_expired": "已达到 5 小时考试时限",
    "all_items_completed": "已完成本套全部题目",
    "pool_exhausted": "当前已发布题库已全部抽完（早期题库自动收尾）",
    "manual_finish": "考生主动提前交卷",
}

_READINESS_ZH = {
    "very_high": "极高通过把握（Very High）",
    "high": "较高通过把握（High）",
    "borderline": "临界水平（Borderline）",
    "low": "把握偏低（Low）",
    "practice": "日常练习（不评判通过）",
    "pending": "待评估",
}


def _rating_label(accuracy: float, count: int) -> tuple[str, str]:
    if count == 0:
        return "Not Tested", "未测到"
    if accuracy >= 0.72:
        return "Above Passing Standard", "高于及格标准"
    if accuracy >= 0.55:
        return "Near Passing Standard", "接近及格标准"
    return "Below Passing Standard", "低于及格标准"


def build_exam_report(db: Session, session: ExamSession) -> dict[str, Any]:
    answered = [i for i in session.items if i.answered_at is not None]
    scored = [i for i in answered if not i.is_pretest]
    total_earned = sum(float(i.earned_score or 0.0) for i in scored)
    total_possible = sum(int(i.max_score or 1) for i in scored)
    fully_correct_count = sum(1 for i in scored if i.is_fully_correct)
    accuracy = round(total_earned / total_possible, 4) if total_possible > 0 else 0.0
    total_time = sum(int(i.time_spent_seconds or 0) for i in answered)
    avg_time = round(total_time / len(answered), 1) if answered else 0.0

    is_practice = session.mode == "tutor"
    pass_prob = 0.0 if is_practice else round(float(session.passing_probability or 0.0), 4)
    likelihood_level = (
        "practice"
        if is_practice
        else (
            session.readiness_level
            if session.readiness_level in ("very_high", "high", "borderline", "low")
            else compute_likelihood_level(session.current_theta, session.current_se, pass_prob)
        )
    )

    # 能力变化曲线
    curve = []
    for i in answered:
        t = float(i.theta_after if i.theta_after is not None else 0.0)
        s = float(i.se_after if i.se_after is not None else 1.25)
        curve.append(
            {
                "sequence_num": i.sequence_num,
                "theta": round(t, 3),
                "se": round(s, 3),
                "ci_low": round(t - 1.96 * s, 3),
                "ci_high": round(t + 1.96 * s, 3),
                "passing_line": PASSING_LOGIT,
                "is_fully_correct": bool(i.is_fully_correct),
                "client_needs_code": i.question.client_needs_code,
            }
        )

    # 2026 大纲 8 子类体检表
    cn_stats: dict[str, dict[str, float]] = defaultdict(lambda: {"count": 0, "earned": 0.0, "max": 0.0})
    cjmm_stats: dict[str, dict[str, float]] = defaultdict(lambda: {"count": 0, "earned": 0.0, "max": 0.0})

    for i in scored:
        q = i.question
        cn_stats[q.client_needs_code]["count"] += 1
        cn_stats[q.client_needs_code]["earned"] += float(i.earned_score or 0.0)
        cn_stats[q.client_needs_code]["max"] += float(i.max_score or 1)
        if q.cjmm_step:
            cjmm_stats[q.cjmm_step]["count"] += 1
            cjmm_stats[q.cjmm_step]["earned"] += float(i.earned_score or 0.0)
            cjmm_stats[q.cjmm_step]["max"] += float(i.max_score or 1)

    client_needs_breakdown = []
    for cat in CLIENT_NEEDS_CATEGORIES:
        st = cn_stats[cat["code"]]
        acc = (st["earned"] / st["max"]) if st["max"] > 0 else 0.0
        en_lbl, zh_lbl = _rating_label(acc, int(st["count"]))
        client_needs_breakdown.append(
            {
                "code": cat["code"],
                "name_en": cat["name_en"],
                "name_zh": cat["name_zh"],
                "target_range": f"{int(cat['min_pct'] * 100)}%–{int(cat['max_pct'] * 100)}%",
                "item_count": int(st["count"]),
                "earned_score": round(st["earned"], 2),
                "max_score": int(st["max"]),
                "accuracy": round(acc, 4),
                "rating_en": en_lbl,
                "rating_zh": zh_lbl,
            }
        )

    cjmm_breakdown = []
    for step in CJMM_STEPS:
        st = cjmm_stats[step["code"]]
        acc = (st["earned"] / st["max"]) if st["max"] > 0 else 0.0
        en_lbl, zh_lbl = _rating_label(acc, int(st["count"]))
        cjmm_breakdown.append(
            {
                "code": step["code"],
                "step": step["step"],
                "name_en": step["name_en"],
                "name_zh": step["name_zh"],
                "item_count": int(st["count"]),
                "earned_score": round(st["earned"], 2),
                "max_score": int(st["max"]),
                "accuracy": round(acc, 4),
                "rating_en": en_lbl,
                "rating_zh": zh_lbl,
            }
        )

    review_items = []
    for i in answered:
        q = i.question
        review_items.append(
            {
                "sequence_num": i.sequence_num,
                "question_id": q.id,
                "code": q.code,
                "item_type": q.item_type,
                "item_type_zh": ITEM_TYPE_MAP.get(q.item_type, {}).get("name_zh", q.item_type),
                "scoring_rule": q.scoring_rule,
                "client_needs_code": q.client_needs_code,
                "specialty": q.specialty,
                "cjmm_step": q.cjmm_step,
                "tags_2026": q.tags_2026_json,
                "is_pretest": i.is_pretest,
                "stem_en": q.stem_en,
                "ehr_tabs": _merge_ehr_tabs(q),
                "content": q.content_json,
                "response": i.response_json,
                "answer_key": q.answer_key_json,
                "rationale": q.rationale_json,
                "earned_score": float(i.earned_score or 0.0),
                "max_score": int(i.max_score or 1),
                "is_fully_correct": bool(i.is_fully_correct),
                "time_spent_seconds": int(i.time_spent_seconds or 0),
                "is_slow": int(i.time_spent_seconds or 0) > 150,
            }
        )

    return {
        "session": {
            "id": session.id,
            "user_id": session.user_id,
            "mode": session.mode,
            "status": session.status,
            "total_answered": session.total_answered,
            "scored_answered": session.scored_answered,
            "current_theta": round(session.current_theta, 3),
            "current_se": round(session.current_se, 3),
            "passing_probability": pass_prob,
            "passing_result": session.passing_result,
            "readiness_level": likelihood_level,
            "readiness_label_zh": _READINESS_ZH.get(likelihood_level, likelihood_level),
            "likelihood_level": likelihood_level,
            "likelihood_label_zh": _READINESS_ZH.get(likelihood_level, likelihood_level),
            "fully_correct_count": fully_correct_count,
            "item_count": len(scored),
            "stop_reason": session.stop_reason,
            "stop_reason_zh": _STOP_REASON_ZH.get(session.stop_reason or "", session.stop_reason or ""),
            "elapsed_seconds": session.elapsed_seconds,
            "avg_time_seconds": avg_time,
            "total_earned": round(total_earned, 2),
            "total_possible": total_possible,
            "accuracy": accuracy,
            "started_at": session.started_at.isoformat(),
            "completed_at": session.completed_at.isoformat() if session.completed_at else None,
        },
        "ability_curve": curve,
        "client_needs_breakdown": client_needs_breakdown,
        "cjmm_breakdown": cjmm_breakdown,
        "items": review_items,
    }


def build_student_overview(db: Session, user: User) -> dict[str, Any]:
    sessions = list(
        db.scalars(
            select(ExamSession)
            .where(ExamSession.user_id == user.id)
            .order_by(ExamSession.started_at.desc())
        ).all()
    )
    completed = [s for s in sessions if s.status == "completed"]
    answered_items = list(
        db.scalars(
            select(ExamItem)
            .join(ExamSession, ExamItem.session_id == ExamSession.id)
            .where(
                ExamSession.user_id == user.id,
                ExamItem.answered_at.is_not(None),
                ExamItem.is_pretest.is_(False),
            )
        ).all()
    )

    total_earned = sum(float(i.earned_score or 0.0) for i in answered_items)
    total_possible = sum(int(i.max_score or 1) for i in answered_items)
    overall_accuracy = round(total_earned / total_possible, 4) if total_possible > 0 else 0.0

    cn_stats: dict[str, dict[str, float]] = defaultdict(lambda: {"count": 0, "earned": 0.0, "max": 0.0})
    for i in answered_items:
        code = i.question.client_needs_code
        cn_stats[code]["count"] += 1
        cn_stats[code]["earned"] += float(i.earned_score or 0.0)
        cn_stats[code]["max"] += float(i.max_score or 1)

    client_needs_mastery = []
    for cat in CLIENT_NEEDS_CATEGORIES:
        st = cn_stats[cat["code"]]
        acc = (st["earned"] / st["max"]) if st["max"] > 0 else 0.0
        en_lbl, zh_lbl = _rating_label(acc, int(st["count"]))
        client_needs_mastery.append(
            {
                "code": cat["code"],
                "name_en": cat["name_en"],
                "name_zh": cat["name_zh"],
                "target_range": f"{int(cat['min_pct'] * 100)}%–{int(cat['max_pct'] * 100)}%",
                "answered_count": int(st["count"]),
                "accuracy": round(acc, 4),
                "rating_zh": zh_lbl,
                "rating_en": en_lbl,
            }
        )

    unmastered_mistakes = db.scalar(
        select(func.count(MistakeRecord.id)).where(
            MistakeRecord.user_id == user.id,
            MistakeRecord.is_mastered.is_(False),
        )
    ) or 0
    total_mistakes = db.scalar(
        select(func.count(MistakeRecord.id)).where(MistakeRecord.user_id == user.id)
    ) or 0
    mastered_mistakes = max(0, int(total_mistakes) - int(unmastered_mistakes))
    bookmark_count = db.scalar(
        select(func.count(BookmarkRecord.id)).where(BookmarkRecord.user_id == user.id)
    ) or 0

    published_count = db.scalar(
        select(func.count(Question.id)).where(Question.status == "published")
    ) or 0
    practice_bank_total = db.scalar(
        select(func.count(Question.id)).where(
            Question.status == "published", Question.bank_pool == "practice"
        )
    ) or 0
    cat_bank_total = db.scalar(
        select(func.count(Question.id)).where(
            Question.status == "published", Question.bank_pool == "cat"
        )
    ) or 0
    case_study_count = db.scalar(
        select(func.count(CaseStudy.id)).where(CaseStudy.status == "published")
    ) or 0
    vocabulary_count = db.scalar(
        select(func.count(VocabularyRecord.id)).where(VocabularyRecord.user_id == user.id)
    ) or 0
    unmastered_vocabulary = db.scalar(
        select(func.count(VocabularyRecord.id)).where(
            VocabularyRecord.user_id == user.id,
            VocabularyRecord.is_mastered.is_(False),
        )
    ) or 0
    specialties = sorted(
        {
            sp
            for sp in db.scalars(
                select(Question.specialty).where(Question.status == "published")
            ).all()
            if sp
        }
    )

    practice_answered = [i for i in answered_items if i.session.mode == "tutor"]
    practice_unique_ids = {
        i.question_id for i in practice_answered if (i.question.bank_pool or "practice") == "practice"
    }
    practice_total_answered = len(practice_answered)
    practice_fully_correct_count = sum(1 for i in practice_answered if i.is_fully_correct)
    practice_coverage_rate = (
        round(len(practice_unique_ids) / practice_bank_total, 4) if practice_bank_total > 0 else 0.0
    )
    practice_accuracy = (
        round(practice_fully_correct_count / practice_total_answered, 4)
        if practice_total_answered > 0
        else 0.0
    )

    cat_completed = [s for s in completed if s.mode != "tutor" and s.scored_answered > 0]
    avg_cat_pass_prob: float | None = (
        round(sum(float(s.passing_probability or 0.0) for s in cat_completed) / len(cat_completed), 4)
        if cat_completed
        else None
    )
    if avg_cat_pass_prob is None:
        avg_cat_likelihood = "pending"
    elif avg_cat_pass_prob >= 0.85:
        avg_cat_likelihood = "very_high"
    elif avg_cat_pass_prob >= 0.65:
        avg_cat_likelihood = "high"
    elif avg_cat_pass_prob < 0.40:
        avg_cat_likelihood = "low"
    else:
        avg_cat_likelihood = "borderline"

    latest_cat = cat_completed[0] if cat_completed else None
    latest_completed = completed[0] if completed else None
    return {
        "total_questions_answered": len(answered_items),
        "total_sessions_completed": len(completed),
        "overall_accuracy": overall_accuracy,
        "latest_theta": round(latest_cat.current_theta, 3) if latest_cat else (round(latest_completed.current_theta, 3) if latest_completed else 0.0),
        "latest_readiness": latest_cat.readiness_level if latest_cat else "pending",
        "latest_readiness_zh": _READINESS_ZH.get(
            latest_cat.readiness_level if latest_cat else "pending", "待评估"
        ),
        "practice_bank_total": int(practice_bank_total),
        "cat_bank_total": int(cat_bank_total),
        "practice_unique_answered": len(practice_unique_ids),
        "practice_total_answered": practice_total_answered,
        "practice_fully_correct_count": practice_fully_correct_count,
        "practice_coverage_rate": practice_coverage_rate,
        "practice_accuracy": practice_accuracy,
        "cat_completed_count": len(cat_completed),
        "avg_cat_pass_probability": avg_cat_pass_prob,
        "avg_cat_likelihood": avg_cat_likelihood,
        "avg_cat_likelihood_zh": _READINESS_ZH.get(avg_cat_likelihood, "待评估"),
        "vocabulary_count": int(vocabulary_count),
        "unmastered_vocabulary": int(unmastered_vocabulary),
        "unmastered_mistakes": int(unmastered_mistakes),
        "total_mistakes": int(total_mistakes),
        "mastered_mistakes": int(mastered_mistakes),
        "bookmark_count": int(bookmark_count),
        "published_question_count": int(published_count),
        "published_case_study_count": int(case_study_count),
        "available_specialties": specialties,
        "client_needs_mastery": client_needs_mastery,
    }


def build_teacher_overview(db: Session) -> dict[str, Any]:
    students = list(
        db.scalars(select(User).where(User.role == "student").order_by(User.id.asc())).all()
    )
    all_questions = list(db.scalars(select(Question)).all())
    status_counts = {"draft": 0, "review": 0, "published": 0}
    cn_counts: dict[str, dict[str, int]] = {
        c["code"]: {"total": 0, "published": 0} for c in CLIENT_NEEDS_CATEGORIES
    }
    type_counts: dict[str, int] = defaultdict(int)

    for q in all_questions:
        status_counts[q.status] = status_counts.get(q.status, 0) + 1
        if q.client_needs_code in cn_counts:
            cn_counts[q.client_needs_code]["total"] += 1
            if q.status == "published":
                cn_counts[q.client_needs_code]["published"] += 1
        type_counts[q.item_type] += 1

    practice_question_count = sum(1 for q in all_questions if (q.bank_pool or "practice") == "practice")
    cat_question_count = sum(1 for q in all_questions if (q.bank_pool or "practice") == "cat")

    completed_sessions = list(
        db.scalars(
            select(ExamSession)
            .where(ExamSession.status == "completed")
            .order_by(ExamSession.completed_at.desc())
        ).all()
    )
    eval_sessions = [s for s in completed_sessions if s.mode != "tutor"]
    pass_count = sum(1 for s in eval_sessions if s.passing_result == "pass")
    pass_rate = round(pass_count / len(eval_sessions), 4) if eval_sessions else 0.0

    # 按子类与 CJMM 6 步统计全班答题正确率找薄弱点
    all_answered = list(
        db.scalars(
            select(ExamItem).where(
                ExamItem.answered_at.is_not(None),
                ExamItem.is_pretest.is_(False),
            )
        ).all()
    )
    class_cn_stats: dict[str, dict[str, float]] = defaultdict(lambda: {"earned": 0.0, "max": 0.0, "count": 0})
    class_cjmm_stats: dict[str, dict[str, float]] = defaultdict(lambda: {"earned": 0.0, "max": 0.0, "count": 0})
    for it in all_answered:
        c = it.question.client_needs_code
        class_cn_stats[c]["earned"] += float(it.earned_score or 0.0)
        class_cn_stats[c]["max"] += float(it.max_score or 1)
        class_cn_stats[c]["count"] += 1
        if it.question.cjmm_step:
            st_key = it.question.cjmm_step
            class_cjmm_stats[st_key]["earned"] += float(it.earned_score or 0.0)
            class_cjmm_stats[st_key]["max"] += float(it.max_score or 1)
            class_cjmm_stats[st_key]["count"] += 1

    coverage = []
    for cat in CLIENT_NEEDS_CATEGORIES:
        cc = cn_counts[cat["code"]]
        st = class_cn_stats[cat["code"]]
        class_acc = round(st["earned"] / st["max"], 4) if st["max"] > 0 else None
        coverage.append(
            {
                "code": cat["code"],
                "name_en": cat["name_en"],
                "name_zh": cat["name_zh"],
                "target_weight": cat["target_weight"],
                "target_range": f"{int(cat['min_pct'] * 100)}%–{int(cat['max_pct'] * 100)}%",
                "total_questions": cc["total"],
                "published_questions": cc["published"],
                "class_accuracy": class_acc,
                "class_attempts": int(st["count"]),
            }
        )

    cjmm_class_breakdown = []
    for step in CJMM_STEPS:
        st = class_cjmm_stats[step["code"]]
        class_acc = round(st["earned"] / st["max"], 4) if st["max"] > 0 else None
        cjmm_class_breakdown.append(
            {
                "code": step["code"],
                "step": step["step"],
                "name_en": step["name_en"],
                "name_zh": step["name_zh"],
                "class_accuracy": class_acc,
                "class_attempts": int(st["count"]),
            }
        )

    tested_cn = [c for c in coverage if c["class_accuracy"] is not None]
    weakest_client_needs = sorted(tested_cn, key=lambda x: x["class_accuracy"])[:2]
    tested_cjmm = [s for s in cjmm_class_breakdown if s["class_accuracy"] is not None]
    weakest_cjmm = sorted(tested_cjmm, key=lambda x: x["class_accuracy"])[:2]

    # 按班级 cohort 汇总横向对比
    cohort_map: dict[str, dict[str, Any]] = {}
    student_rows = []
    for stu in students:
        stu_sessions = [s for s in completed_sessions if s.user_id == stu.id]
        latest = stu_sessions[0] if stu_sessions else None
        stu_items = [
            it
            for s in stu_sessions
            for it in s.items
            if it.answered_at is not None and not it.is_pretest
        ]
        earned = sum(float(i.earned_score or 0.0) for i in stu_items)
        possible = sum(int(i.max_score or 1) for i in stu_items)
        student_rows.append(
            {
                "id": stu.id,
                "username": stu.username,
                "display_name": stu.display_name,
                "cohort": stu.cohort,
                "is_active": stu.is_active,
                "completed_sessions": len(stu_sessions),
                "overall_accuracy": round(earned / possible, 4) if possible > 0 else 0.0,
                "latest_theta": round(latest.current_theta, 3) if latest else None,
                "latest_passing_result": latest.passing_result if latest else "pending",
                "latest_readiness_zh": _READINESS_ZH.get(
                    latest.readiness_level if latest else "pending", "待评估"
                ),
            }
        )
        cm = cohort_map.setdefault(
            stu.cohort,
            {
                "cohort": stu.cohort,
                "student_count": 0,
                "completed_sessions": 0,
                "pass_sessions": 0,
                "earned": 0.0,
                "possible": 0.0,
                "theta_sum": 0.0,
                "theta_count": 0,
            },
        )
        cm["student_count"] += 1
        eval_stu_sessions = [s for s in stu_sessions if s.mode != "tutor"]
        cm["completed_sessions"] += len(eval_stu_sessions)
        cm["pass_sessions"] += sum(1 for s in eval_stu_sessions if s.passing_result == "pass")
        cm["earned"] += earned
        cm["possible"] += possible
        latest_eval = eval_stu_sessions[0] if eval_stu_sessions else None
        if latest_eval is not None:
            cm["theta_sum"] += latest_eval.current_theta
            cm["theta_count"] += 1

    cohort_comparison = [
        {
            "cohort": cm["cohort"],
            "student_count": cm["student_count"],
            "completed_sessions": cm["completed_sessions"],
            "pass_rate": round(cm["pass_sessions"] / cm["completed_sessions"], 4)
            if cm["completed_sessions"] > 0
            else None,
            "avg_accuracy": round(cm["earned"] / cm["possible"], 4) if cm["possible"] > 0 else None,
            "avg_theta": round(cm["theta_sum"] / cm["theta_count"], 3) if cm["theta_count"] > 0 else None,
        }
        for cm in cohort_map.values()
    ]

    case_study_total = db.scalar(select(func.count(CaseStudy.id))) or 0

    return {
        "student_count": len(students),
        "question_total": len(all_questions),
        "practice_question_count": practice_question_count,
        "cat_question_count": cat_question_count,
        "case_study_total": int(case_study_total),
        "question_status_counts": status_counts,
        "completed_session_count": len(completed_sessions),
        "eval_session_count": len(eval_sessions),
        "class_pass_rate": pass_rate,
        "client_needs_coverage": coverage,
        "cjmm_class_breakdown": cjmm_class_breakdown,
        "weakest_client_needs": weakest_client_needs,
        "weakest_cjmm": weakest_cjmm,
        "cohort_comparison": cohort_comparison,
        "item_type_counts": dict(type_counts),
        "students": student_rows,
    }

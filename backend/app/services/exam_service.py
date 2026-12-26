"""考试会话与做题流程核心业务服务。"""

from collections import Counter
from datetime import datetime, timezone
import random
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.blueprint_2026 import TARGET_WEIGHTS, VALID_CJMM_CODES, VALID_CLIENT_NEEDS_CODES
from app.engines.cat_engine import (
    CAT_MAX_ITEMS,
    CAT_MIN_ITEMS,
    CAT_PRETEST_TARGET,
    CAT_TIME_LIMIT_SECONDS,
    PASSING_LOGIT,
    compute_likelihood_level,
    estimate_ability_eap_full,
    evaluate_cat_stopping,
    select_next_cat_question,
)
from app.engines.scoring import score_question
from app.models.models import BookmarkRecord, CaseStudy, ExamItem, ExamSession, MistakeRecord, Question, User
from app.schemas.schemas import ExamCreateRequest


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _merge_ehr_tabs(question: Question) -> list[dict[str, Any]]:
    """合并独立题自带的电子病历或病例组的渐进式电子病历（只展示 <= case_step）。"""
    tabs: list[dict[str, Any]] = []
    if question.case_study and isinstance(question.case_study.progressive_ehr_json, dict):
        step = question.case_step or 6
        prog = question.case_study.progressive_ehr_json
        # 结构支持 {"tabs": [{"tab_name": "Nurses' Notes", "entries": [{"step": 1, "content": "..."}]}]}
        for tab_spec in prog.get("tabs", []):
            tab_name = str(tab_spec.get("tab_name", "Chart"))
            entries = [
                e for e in tab_spec.get("entries", []) if int(e.get("step", 1)) <= step
            ]
            if entries:
                combined = "\n\n".join(str(e.get("content", "")) for e in entries)
                tabs.append({"tab_name": tab_name, "content": combined, "entries": entries})
    if question.ehr_tabs_json:
        for extra in question.ehr_tabs_json:
            tabs.append(extra)
    return tabs


def serialize_question_for_exam(exam_item: ExamItem, session: ExamSession) -> dict[str, Any]:
    """序列化当前题目给学员作答——严格屏蔽 answer_key_json 与 rationale_json。"""
    q = exam_item.question
    return {
        "exam_item_id": exam_item.id,
        "sequence_num": exam_item.sequence_num,
        "question_id": q.id,
        "code": q.code,
        "item_type": q.item_type,
        "scoring_rule": q.scoring_rule,
        "client_needs_code": q.client_needs_code,
        "specialty": q.specialty,
        "cjmm_step": q.cjmm_step,
        "max_score": q.max_score,
        "case_study_id": q.case_study_id,
        "case_study_title": q.case_study.title if q.case_study else None,
        "case_step": q.case_step,
        "stem_en": q.stem_en,
        "ehr_tabs": _merge_ehr_tabs(q),
        "content": q.content_json,
        "tags_2026": q.tags_2026_json,
        "mode": session.mode,
    }


def _published_questions_query():
    return select(Question).where(Question.status == "published")


def _select_balanced_questions(
    pool: list[Question],
    target_count: int,
    rng: random.Random,
) -> list[Question]:
    """按 2026 大纲 8 子类权重均衡抽取题目（尽量保留完整病例组）。"""
    if len(pool) <= target_count:
        items = list(pool)
        # 保证病例组内题目连续且按步骤排序
        standalone = [q for q in items if q.case_study_id is None]
        cases: dict[int, list[Question]] = {}
        for q in items:
            if q.case_study_id is not None:
                cases.setdefault(q.case_study_id, []).append(q)
        rng.shuffle(standalone)
        ordered: list[Question] = []
        # 穿插病例组
        case_lists = list(cases.values())
        for cl in case_lists:
            cl.sort(key=lambda x: (x.case_step or 999, x.id))
        insert_pos = max(1, len(standalone) // (len(case_lists) + 1)) if case_lists else len(standalone)
        ordered.extend(standalone[:insert_pos])
        for cl in case_lists:
            ordered.extend(cl)
        ordered.extend(standalone[insert_pos:])
        return ordered

    selected: list[Question] = []
    used_ids: set[int] = set()
    cat_counts: Counter[str] = Counter()

    # 若目标题量 >= 12，尽量带入 1~3 组完整病例
    cases_map: dict[int, list[Question]] = {}
    for q in pool:
        if q.case_study_id is not None:
            cases_map.setdefault(q.case_study_id, []).append(q)
    full_cases = [sorted(qs, key=lambda x: (x.case_step or 999, x.id)) for qs in cases_map.values() if len(qs) >= 6]
    rng.shuffle(full_cases)
    max_cases = min(3, target_count // 18) if target_count >= 18 else (1 if target_count >= 10 else 0)
    for cl in full_cases[:max_cases]:
        if len(selected) + len(cl) <= target_count:
            selected.extend(cl)
            for q in cl:
                used_ids.add(q.id)
                cat_counts[q.client_needs_code] += 1

    standalone = [q for q in pool if q.id not in used_ids and q.case_study_id is None]
    while len(selected) < target_count and standalone:
        total = max(1, len(selected))
        avail_codes = {q.client_needs_code for q in standalone}
        best_code = max(
            avail_codes,
            key=lambda c: TARGET_WEIGHTS.get(c, 0.1) - (cat_counts[c] / total),
        )
        choices = [q for q in standalone if q.client_needs_code == best_code]
        chosen = rng.choice(choices)
        selected.append(chosen)
        standalone.remove(chosen)
        used_ids.add(chosen.id)
        cat_counts[chosen.client_needs_code] += 1

    # 如仍不足，从剩余题补齐
    leftover = [q for q in pool if q.id not in used_ids]
    rng.shuffle(leftover)
    for q in leftover:
        if len(selected) >= target_count:
            break
        selected.append(q)
        used_ids.add(q.id)

    return selected


def _should_mark_pretest(session: ExamSession, sequence_num: int, question: Question) -> bool:
    """CAT 模式下预留少量试测题模拟官方规则（仅在总题库 >= 85 时启用）。"""
    if session.mode != "cat":
        return False
    if question.case_study_id is not None:
        return False
    pool_size = int(session.config_json.get("initial_pool_size", 0))
    if pool_size < CAT_MIN_ITEMS:
        return False
    existing_pretest = sum(1 for item in session.items if item.is_pretest)
    if existing_pretest >= CAT_PRETEST_TARGET:
        return False
    return sequence_num % 7 == 0 and sequence_num > 5


def create_exam_session(db: Session, user: User, req: ExamCreateRequest) -> ExamSession:
    query = _published_questions_query()
    all_published = list(db.scalars(query).all())
    if not all_published:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="当前题库中暂无已发布题目，请联系老师先发布题目",
        )

    rng = random.Random()
    if req.mode == "cat":
        cat_pool = [q for q in all_published if (q.bank_pool or "cat") == "cat"]
        if not cat_pool:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="CAT 模考题库中暂无已发布题目，请联系老师发布题目",
            )
        default_limit = req.time_limit_seconds or CAT_TIME_LIMIT_SECONDS
        config = {
            "mode": "cat",
            "bank_pool": "cat",
            "target_count": min(CAT_MAX_ITEMS, len(cat_pool)),
            "initial_pool_size": len(cat_pool),
            "client_needs_codes": [],
            "specialties": [],
            "mistakes_only": False,
        }
        session = ExamSession(
            user_id=user.id,
            mode="cat",
            status="in_progress",
            config_json=config,
            time_limit_seconds=default_limit,
            current_theta=0.0,
            current_se=1.25,
            passing_probability=0.5,
            passing_result="pending",
            readiness_level="pending",
        )
        db.add(session)
        db.flush()

        # 抽选第 1 题
        checkpoints = [3, 18, 36] if len(cat_pool) < CAT_MIN_ITEMS else [10, 38, 66]
        first_q = select_next_cat_question(
            current_theta=0.0,
            answered_ids=set(),
            category_counts={},
            candidate_questions=cat_pool,
            case_studies_used=set(),
            total_answered=0,
            active_case_study_id=None,
            case_checkpoints=checkpoints,
            rng=rng,
        )
        if first_q is None:
            raise HTTPException(status_code=400, detail="无法抽取第一道自适应题目")
        db.add(
            ExamItem(
                session_id=session.id,
                question_id=first_q.id,
                sequence_num=1,
                is_pretest=False,
                max_score=first_q.max_score,
            )
        )
        db.commit()
        db.refresh(session)
        return session

    # tutor / readiness 模式：预生成题目列表
    pool = list(all_published)
    bank_pool_used = "practice"
    if req.mode == "tutor":
        if req.mistakes_only or req.bookmarks_only:
            bank_pool_used = "saved_review"
        else:
            pool = [q for q in all_published if (q.bank_pool or "practice") == "practice"]
            if not pool:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="日常练习题库中暂无已发布题目，请联系老师发布题目",
                )
        weak_codes_used: list[str] = []
        if req.mistakes_only:
            mistake_q_ids = set(
                db.scalars(
                    select(MistakeRecord.question_id).where(
                        MistakeRecord.user_id == user.id,
                        MistakeRecord.is_mastered.is_(False),
                    )
                ).all()
            )
            pool = [q for q in pool if q.id in mistake_q_ids]
            if not pool:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="目前没有待攻克的错题，先去做几道练习吧！",
                )
        if req.bookmarks_only:
            bookmark_q_ids = set(
                db.scalars(
                    select(BookmarkRecord.question_id).where(
                        BookmarkRecord.user_id == user.id,
                    )
                ).all()
            )
            pool = [q for q in pool if q.id in bookmark_q_ids]
            if not pool:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="收藏本中暂无已发布题目，先去收藏几道题吧！",
                )
        if req.weak_areas_only and not req.mistakes_only and not req.bookmarks_only:
            # 统计该学员在 2026 八大子类的历史得分率，优先聚焦薄弱子类与未掌握错题
            answered_hist = list(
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
            cn_perf: dict[str, list[float]] = {}
            for it in answered_hist:
                c = it.question.client_needs_code
                entry = cn_perf.setdefault(c, [0.0, 0.0])
                entry[0] += float(it.earned_score or 0.0)
                entry[1] += float(it.max_score or 1)
            if cn_perf:
                ranked = sorted(cn_perf.items(), key=lambda kv: (kv[1][0] / kv[1][1]) if kv[1][1] > 0 else 0.0)
                below_std = [c for c, (e, m) in ranked if m > 0 and (e / m) < 0.72]
                weak_codes_used = below_std[:3] if below_std else [c for c, _ in ranked[:2]]
                weak_mistake_ids = set(
                    db.scalars(
                        select(MistakeRecord.question_id).where(
                            MistakeRecord.user_id == user.id,
                            MistakeRecord.is_mastered.is_(False),
                        )
                    ).all()
                )
                prioritized = [
                    q for q in pool if q.client_needs_code in weak_codes_used or q.id in weak_mistake_ids
                ]
                if prioritized:
                    pool = prioritized
        if req.client_needs_codes:
            valid_codes = [c for c in req.client_needs_codes if c in VALID_CLIENT_NEEDS_CODES]
            if valid_codes:
                pool = [q for q in pool if q.client_needs_code in valid_codes]
        if req.specialties:
            spec_set = set(req.specialties)
            pool = [q for q in pool if q.specialty in spec_set]
        if req.cjmm_steps:
            valid_cjmm = {s for s in req.cjmm_steps if s in VALID_CJMM_CODES}
            if valid_cjmm:
                pool = [q for q in pool if q.cjmm_step in valid_cjmm]
        if not pool:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="按当前筛选条件未找到已发布题目，请放宽条件重试",
            )
        target_count = min(req.question_count, len(pool))
        chosen = _select_balanced_questions(pool, target_count, rng)
        default_limit = req.time_limit_seconds or max(1800, target_count * 180)
    else:
        weak_codes_used = []
        bank_pool_used = "cat"
        pool = [q for q in all_published if (q.bank_pool or "cat") == "cat"] or list(all_published)
        # 兼容旧 readiness API：从 CAT 模考池按 2026 大纲比例抽题
        target_count = min(req.question_count or 85, len(pool))
        chosen = _select_balanced_questions(pool, target_count, rng)
        default_limit = req.time_limit_seconds or max(3600, target_count * 150)

    config = {
        "mode": req.mode,
        "bank_pool": bank_pool_used,
        "target_count": len(chosen),
        "initial_pool_size": len(pool),
        "client_needs_codes": req.client_needs_codes,
        "specialties": req.specialties,
        "cjmm_steps": req.cjmm_steps,
        "mistakes_only": req.mistakes_only,
        "bookmarks_only": req.bookmarks_only,
        "weak_areas_only": req.weak_areas_only,
        "weak_codes_used": weak_codes_used,
    }
    session = ExamSession(
        user_id=user.id,
        mode=req.mode,
        status="in_progress",
        config_json=config,
        time_limit_seconds=default_limit,
        current_theta=0.0,
        current_se=1.25,
        passing_probability=0.0 if req.mode == "tutor" else 0.5,
        passing_result="pending",
        readiness_level="pending",
    )
    db.add(session)
    db.flush()

    for idx, q in enumerate(chosen, start=1):
        db.add(
            ExamItem(
                session_id=session.id,
                question_id=q.id,
                sequence_num=idx,
                is_pretest=False,
                max_score=q.max_score,
            )
        )
    db.commit()
    db.refresh(session)
    return session


def get_authorized_session(db: Session, session_id: int, user: User) -> ExamSession:
    session = db.get(ExamSession, session_id)
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="考试记录不存在")
    if session.user_id != user.id and user.role != "teacher":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="无权访问该考试记录")
    return session


def get_current_exam_payload(db: Session, session: ExamSession) -> dict[str, Any]:
    if session.status == "completed":
        return {"status": "completed", "session_id": session.id, "item": None}

    pending_item = next((i for i in session.items if i.answered_at is None), None)
    if pending_item is None:
        return {"status": "completed", "session_id": session.id, "item": None}

    target_count = session.config_json.get("target_count") if session.config_json else None
    remaining_seconds = max(0, session.time_limit_seconds - session.elapsed_seconds)
    return {
        "status": "in_progress",
        "session_id": session.id,
        "mode": session.mode,
        "answered_count": session.total_answered,
        "target_count": target_count,
        "time_limit_seconds": session.time_limit_seconds,
        "elapsed_seconds": session.elapsed_seconds,
        "remaining_seconds": remaining_seconds,
        "item": serialize_question_for_exam(pending_item, session),
    }


def _update_mistake_record(
    db: Session,
    user_id: int,
    question_id: int,
    earned_score: float,
    max_score: int,
    is_fully_correct: bool,
) -> None:
    record = db.scalar(
        select(MistakeRecord).where(
            MistakeRecord.user_id == user_id,
            MistakeRecord.question_id == question_id,
        )
    )
    if is_fully_correct:
        if record:
            record.is_mastered = True
            record.last_earned_score = earned_score
            record.max_score = max_score
        return

    if record:
        record.wrong_count += 1
        record.last_earned_score = earned_score
        record.max_score = max_score
        record.is_mastered = False
        record.last_wrong_at = _utcnow()
    else:
        db.add(
            MistakeRecord(
                user_id=user_id,
                question_id=question_id,
                wrong_count=1,
                last_earned_score=earned_score,
                max_score=max_score,
                is_mastered=False,
                last_wrong_at=_utcnow(),
            )
        )


def _finalize_session(
    session: ExamSession,
    stop_reason: str,
    passing_result: str | None = None,
) -> None:
    answered_items = [i for i in session.items if i.answered_at is not None]
    scored_items = [i for i in answered_items if not i.is_pretest]

    session.status = "completed"
    session.stop_reason = stop_reason
    session.completed_at = _utcnow()
    if session.mode == "tutor":
        session.passing_result = "practice"
        session.readiness_level = "practice"
        session.passing_probability = 0.0
        return
    if len(scored_items) == 0:
        session.passing_result = "fail"
        session.readiness_level = "low"
        session.passing_probability = 0.0
    else:
        session.passing_result = passing_result or ("pass" if session.current_theta >= PASSING_LOGIT else "fail")
        session.readiness_level = compute_likelihood_level(
            session.current_theta, session.current_se, session.passing_probability
        )


def submit_exam_answer(
    db: Session,
    session: ExamSession,
    response_json: dict[str, Any],
    time_spent_seconds: int,
) -> dict[str, Any]:
    if session.status == "completed":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="该考试已结束")

    current_item = next((i for i in session.items if i.answered_at is None), None)
    if current_item is None:
        _finalize_session(session, "all_items_completed")
        db.commit()
        return {"session_completed": True, "stop_reason": session.stop_reason}

    question = current_item.question
    result = score_question(
        item_type=question.item_type,
        scoring_rule=question.scoring_rule,
        content_json=question.content_json,
        answer_key_json=question.answer_key_json,
        response_json=response_json,
    )

    current_item.response_json = response_json
    current_item.earned_score = result.earned_score
    current_item.max_score = result.max_score
    current_item.is_fully_correct = result.is_fully_correct
    current_item.time_spent_seconds = max(0, int(time_spent_seconds))
    current_item.answered_at = _utcnow()

    session.total_answered += 1
    session.elapsed_seconds += max(0, int(time_spent_seconds))
    if not current_item.is_pretest:
        session.scored_answered += 1

    # 重新估算能力值 theta 与标准误 SE
    scored_records = [
        (i.question.difficulty, int(round(i.earned_score or 0.0)), int(i.max_score or 1))
        for i in session.items
        if i.answered_at is not None and not i.is_pretest
    ]
    theta, se, pass_prob = estimate_ability_eap_full(scored_records)
    session.current_theta = theta
    session.current_se = se
    session.passing_probability = 0.0 if session.mode == "tutor" else pass_prob
    current_item.theta_after = theta
    current_item.se_after = se

    # 更新错题本
    _update_mistake_record(
        db=db,
        user_id=session.user_id,
        question_id=question.id,
        earned_score=result.earned_score,
        max_score=result.max_score,
        is_fully_correct=result.is_fully_correct,
    )

    session_completed = False
    stop_reason: str | None = None

    if session.mode == "cat":
        all_published = list(db.scalars(_published_questions_query()).all())
        cat_published = [q for q in all_published if (q.bank_pool or "cat") == "cat"]
        answered_ids = {i.question_id for i in session.items if i.answered_at is not None}
        category_counts: dict[str, int] = {}
        case_studies_used: set[int] = set()
        for it in session.items:
            if it.answered_at is not None:
                code = it.question.client_needs_code
                category_counts[code] = category_counts.get(code, 0) + 1
                if it.question.case_study_id is not None:
                    case_studies_used.add(it.question.case_study_id)

        # 判断当前是否正处于某个未完成的病例组中
        active_case_id: int | None = None
        if question.case_study_id is not None:
            rem_in_case = [
                q
                for q in cat_published
                if q.case_study_id == question.case_study_id and q.id not in answered_ids
            ]
            if rem_in_case:
                active_case_id = question.case_study_id

        should_stop, reason, passing_result = evaluate_cat_stopping(
            total_answered=session.total_answered,
            scored_answered=session.scored_answered,
            theta=theta,
            se=se,
            elapsed_seconds=session.elapsed_seconds,
            inside_case_study=(active_case_id is not None),
            pool_exhausted=False,
        )

        if should_stop:
            _finalize_session(session, reason or "cat_stopped", passing_result)
            session_completed = True
            stop_reason = session.stop_reason
        else:
            checkpoints = [3, 18, 36] if len(cat_published) < CAT_MIN_ITEMS else [10, 38, 66]
            next_q = select_next_cat_question(
                current_theta=theta,
                answered_ids=answered_ids,
                category_counts=category_counts,
                candidate_questions=cat_published,
                case_studies_used=case_studies_used,
                total_answered=session.total_answered,
                active_case_study_id=active_case_id,
                case_checkpoints=checkpoints,
            )
            if next_q is None:
                _finalize_session(session, "pool_exhausted")
                session_completed = True
                stop_reason = session.stop_reason
            else:
                next_seq = session.total_answered + 1
                db.add(
                    ExamItem(
                        session_id=session.id,
                        question_id=next_q.id,
                        sequence_num=next_seq,
                        is_pretest=_should_mark_pretest(session, next_seq, next_q),
                        max_score=next_q.max_score,
                    )
                )
    else:
        # tutor / readiness 模式：检查是否还有未答题目
        next_pending = next((i for i in session.items if i.answered_at is None), None)
        if next_pending is None:
            _finalize_session(session, "all_items_completed")
            session_completed = True
            stop_reason = session.stop_reason

    db.commit()

    payload: dict[str, Any] = {
        "session_completed": session_completed,
        "stop_reason": stop_reason,
        "answered_count": session.total_answered,
        "elapsed_seconds": session.elapsed_seconds,
    }
    # 教学模式立即返回得分、答案与双语三合一解析；模拟真考模式不泄露答案与能力值
    if session.mode == "tutor":
        payload["feedback"] = {
            "earned_score": result.earned_score,
            "max_score": result.max_score,
            "is_fully_correct": result.is_fully_correct,
            "scoring_rule": result.scoring_rule,
            "breakdown": result.breakdown,
            "answer_key": question.answer_key_json,
            "rationale": question.rationale_json,
            "theta_after": theta,
        }
    return payload


def finish_exam_session(db: Session, session: ExamSession) -> ExamSession | None:
    if session.status == "completed":
        return session
    has_answered = any(i.answered_at is not None for i in session.items)
    if session.total_answered == 0 and not has_answered:
        db.delete(session)
        db.commit()
        return None
    _finalize_session(session, "manual_finish")
    db.commit()
    db.refresh(session)
    return session

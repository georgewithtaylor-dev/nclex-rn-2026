from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.db.database import get_db
from app.models.models import ExamSession, User
from app.schemas.schemas import ExamAnswerRequest, ExamCreateRequest, ExamSessionSummary
from app.services.analytics import build_exam_report
from app.services.exam_service import (
    create_exam_session,
    finish_exam_session,
    get_authorized_session,
    get_current_exam_payload,
    submit_exam_answer,
)

router = APIRouter(prefix="/api/exams", tags=["考试与评分"])


@router.post("", status_code=status.HTTP_201_CREATED)
def start_exam(
    req: ExamCreateRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    session = create_exam_session(db, current_user, req)
    summary = ExamSessionSummary.model_validate(session).model_dump(mode="json")
    summary["target_count"] = session.config_json.get("target_count") if session.config_json else None
    return summary


@router.get("/history", response_model=list[ExamSessionSummary])
def list_exam_history(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    user_id: int | None = Query(default=None),
) -> list[ExamSessionSummary]:
    target_uid = current_user.id
    if user_id is not None and user_id != current_user.id:
        if current_user.role != "teacher":
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="仅老师可查看其他学员记录")
        target_uid = user_id

    sessions = db.scalars(
        select(ExamSession)
        .where(ExamSession.user_id == target_uid)
        .order_by(ExamSession.started_at.desc())
    ).all()
    out: list[ExamSessionSummary] = []
    for s in sessions:
        dto = ExamSessionSummary.model_validate(s)
        dto.target_count = s.config_json.get("target_count") if s.config_json else None
        dto.fully_correct_count = sum(
            1 for it in s.items if it.answered_at is not None and not it.is_pretest and it.is_fully_correct
        )
        out.append(dto)
    return out


@router.get("/{session_id}/current")
def get_current_item(
    session_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    session = get_authorized_session(db, session_id, current_user)
    return get_current_exam_payload(db, session)


@router.post("/{session_id}/answer")
def answer_current_item(
    session_id: int,
    req: ExamAnswerRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    session = get_authorized_session(db, session_id, current_user)
    return submit_exam_answer(db, session, req.response_json, req.time_spent_seconds)


@router.post("/{session_id}/finish")
def finish_exam(
    session_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    session = get_authorized_session(db, session_id, current_user)
    finished = finish_exam_session(db, session)
    if finished is None:
        return {
            "session_id": session_id,
            "status": "abandoned",
            "abandoned": True,
            "passing_result": None,
            "stop_reason": "abandoned_empty",
        }
    return {
        "session_id": finished.id,
        "status": finished.status,
        "abandoned": False,
        "passing_result": finished.passing_result,
        "stop_reason": finished.stop_reason,
    }


@router.get("/{session_id}/report")
def get_exam_report(
    session_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    session = get_authorized_session(db, session_id, current_user)
    if session.status != "completed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="考试尚未结束，请先完成答题或交卷后再查看考评报告",
        )
    return build_exam_report(db, session)

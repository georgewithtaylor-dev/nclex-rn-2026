from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.blueprint_2026 import CLIENT_NEEDS_MAP, ITEM_TYPE_MAP
from app.core.security import get_current_user, require_teacher
from app.db.database import get_db
from app.models.models import BookmarkRecord, ExamItem, ExamSession, MistakeRecord, User
from app.services.analytics import build_student_overview, build_teacher_overview
from app.services.exam_service import _merge_ehr_tabs

router = APIRouter(prefix="/api/analytics", tags=["考评分析与报表"])


class MasteredUpdate(BaseModel):
    is_mastered: bool


def _latest_answered_item(db: Session, user_id: int, question_id: int) -> ExamItem | None:
    return db.scalar(
        select(ExamItem)
        .join(ExamSession, ExamItem.session_id == ExamSession.id)
        .where(
            ExamSession.user_id == user_id,
            ExamItem.question_id == question_id,
            ExamItem.answered_at.is_not(None),
        )
        .order_by(ExamItem.answered_at.desc())
        .limit(1)
    )


@router.get("/student/overview")
def get_student_overview(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    return build_student_overview(db, current_user)


@router.get("/mistakes")
def get_student_mistakes(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    client_needs_code: str | None = Query(default=None),
    mastered: str | None = Query(default=None),
) -> list[dict[str, Any]]:
    query = (
        select(MistakeRecord)
        .where(MistakeRecord.user_id == current_user.id)
        .order_by(MistakeRecord.is_mastered.asc(), MistakeRecord.last_wrong_at.desc())
    )
    if mastered == "true":
        query = query.where(MistakeRecord.is_mastered.is_(True))
    elif mastered == "false":
        query = query.where(MistakeRecord.is_mastered.is_(False))

    rows = db.scalars(query).all()
    out: list[dict[str, Any]] = []
    for r in rows:
        q = r.question
        if client_needs_code and q.client_needs_code != client_needs_code:
            continue
        out.append(
            {
                "id": r.id,
                "question_id": q.id,
                "code": q.code,
                "client_needs_code": q.client_needs_code,
                "client_needs_zh": CLIENT_NEEDS_MAP.get(q.client_needs_code, {}).get("name_zh", q.client_needs_code),
                "specialty": q.specialty,
                "item_type": q.item_type,
                "item_type_zh": ITEM_TYPE_MAP.get(q.item_type, {}).get("name_zh", q.item_type),
                "stem_preview": q.stem_en[:120] + ("..." if len(q.stem_en) > 120 else ""),
                "wrong_count": r.wrong_count,
                "last_earned_score": r.last_earned_score,
                "max_score": r.max_score,
                "is_mastered": r.is_mastered,
                "last_wrong_at": r.last_wrong_at.isoformat(),
            }
        )
    return out


@router.get("/mistakes/{question_id}")
def get_mistake_detail(
    question_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    record = db.scalar(
        select(MistakeRecord).where(
            MistakeRecord.user_id == current_user.id,
            MistakeRecord.question_id == question_id,
        )
    )
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="未找到该错题记录")
    q = record.question
    last_item = _latest_answered_item(db, current_user.id, question_id)
    is_bookmarked = (
        db.scalar(
            select(BookmarkRecord.id).where(
                BookmarkRecord.user_id == current_user.id,
                BookmarkRecord.question_id == question_id,
            )
        )
        is not None
    )
    return {
        "question_id": q.id,
        "code": q.code,
        "item_type": q.item_type,
        "item_type_zh": ITEM_TYPE_MAP.get(q.item_type, {}).get("name_zh", q.item_type),
        "scoring_rule": q.scoring_rule,
        "client_needs_code": q.client_needs_code,
        "client_needs_zh": CLIENT_NEEDS_MAP.get(q.client_needs_code, {}).get("name_zh", q.client_needs_code),
        "specialty": q.specialty,
        "cjmm_step": q.cjmm_step,
        "max_score": q.max_score,
        "stem_en": q.stem_en,
        "ehr_tabs": _merge_ehr_tabs(q),
        "content": q.content_json,
        "answer_key": q.answer_key_json,
        "rationale": q.rationale_json,
        "last_response": last_item.response_json if last_item else None,
        "last_earned_score": record.last_earned_score,
        "wrong_count": record.wrong_count,
        "is_mastered": record.is_mastered,
        "is_bookmarked": is_bookmarked,
        "locked_in_active_exam": False,
    }


@router.patch("/mistakes/{question_id}/mastered")
def update_mistake_mastered(
    question_id: int,
    req: MasteredUpdate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    record = db.scalar(
        select(MistakeRecord).where(
            MistakeRecord.user_id == current_user.id,
            MistakeRecord.question_id == question_id,
        )
    )
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="未找到该错题记录")
    record.is_mastered = req.is_mastered
    db.commit()
    return {"question_id": question_id, "is_mastered": record.is_mastered}


@router.get("/teacher/overview")
def get_teacher_overview(
    _: Annotated[User, Depends(require_teacher)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    return build_teacher_overview(db)

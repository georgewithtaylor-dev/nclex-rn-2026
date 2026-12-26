from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.blueprint_2026 import CLIENT_NEEDS_MAP, ITEM_TYPE_MAP
from app.core.security import get_current_user
from app.db.database import get_db
from app.models.models import BookmarkRecord, ExamItem, ExamSession, MistakeRecord, Question, User
from app.services.exam_service import _merge_ehr_tabs

router = APIRouter(prefix="/api/bookmarks", tags=["题目收藏本"])


def _is_locked_in_active_exam(db: Session, user_id: int, question_id: int) -> bool:
    hit = db.scalar(
        select(ExamItem.id)
        .join(ExamSession, ExamItem.session_id == ExamSession.id)
        .where(
            ExamSession.user_id == user_id,
            ExamSession.status == "in_progress",
            ExamItem.question_id == question_id,
            ExamItem.answered_at.is_(None),
        )
        .limit(1)
    )
    return hit is not None


@router.get("")
def list_bookmarks(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    client_needs_code: str | None = Query(default=None),
) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(BookmarkRecord)
        .where(BookmarkRecord.user_id == current_user.id)
        .order_by(BookmarkRecord.created_at.desc())
    ).all()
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
                "created_at": r.created_at.isoformat(),
            }
        )
    return out


@router.get("/ids")
def list_bookmark_ids(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, list[int]]:
    ids = list(
        db.scalars(
            select(BookmarkRecord.question_id).where(BookmarkRecord.user_id == current_user.id)
        ).all()
    )
    return {"question_ids": ids}


@router.post("/{question_id}", status_code=status.HTTP_201_CREATED)
def add_bookmark(
    question_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    q = db.get(Question, question_id)
    if not q or q.status != "published":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="题目不存在或未发布")
    existing = db.scalar(
        select(BookmarkRecord).where(
            BookmarkRecord.user_id == current_user.id,
            BookmarkRecord.question_id == question_id,
        )
    )
    if not existing:
        existing = BookmarkRecord(user_id=current_user.id, question_id=question_id)
        db.add(existing)
        db.commit()
        db.refresh(existing)
    return {"question_id": question_id, "bookmarked": True}


@router.delete("/{question_id}")
def remove_bookmark(
    question_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    existing = db.scalar(
        select(BookmarkRecord).where(
            BookmarkRecord.user_id == current_user.id,
            BookmarkRecord.question_id == question_id,
        )
    )
    if existing:
        db.delete(existing)
        db.commit()
    return {"question_id": question_id, "bookmarked": False}


@router.get("/{question_id}")
def get_bookmark_detail(
    question_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    existing = db.scalar(
        select(BookmarkRecord).where(
            BookmarkRecord.user_id == current_user.id,
            BookmarkRecord.question_id == question_id,
        )
    )
    if not existing:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="未找到该收藏记录")

    q = existing.question
    locked = _is_locked_in_active_exam(db, current_user.id, question_id)
    last_item = db.scalar(
        select(ExamItem)
        .join(ExamSession, ExamItem.session_id == ExamSession.id)
        .where(
            ExamSession.user_id == current_user.id,
            ExamItem.question_id == question_id,
            ExamItem.answered_at.is_not(None),
        )
        .order_by(ExamItem.answered_at.desc())
        .limit(1)
    )
    mistake = db.scalar(
        select(MistakeRecord).where(
            MistakeRecord.user_id == current_user.id,
            MistakeRecord.question_id == question_id,
        )
    )

    payload: dict[str, Any] = {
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
        "answer_key": None if locked else q.answer_key_json,
        "rationale": None if locked else q.rationale_json,
        "last_response": None if locked else (last_item.response_json if last_item else None),
        "last_earned_score": None if locked else (float(last_item.earned_score or 0.0) if last_item else None),
        "wrong_count": mistake.wrong_count if mistake else 0,
        "is_mastered": mistake.is_mastered if mistake else None,
        "is_bookmarked": True,
        "locked_in_active_exam": locked,
    }
    return payload

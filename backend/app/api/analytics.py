from typing import Annotated, Any

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.blueprint_2026 import CLIENT_NEEDS_MAP, ITEM_TYPE_MAP
from app.core.security import get_current_user, require_teacher
from app.db.database import get_db
from app.models.models import MistakeRecord, User
from app.services.analytics import build_student_overview, build_teacher_overview

router = APIRouter(prefix="/api/analytics", tags=["考评分析与报表"])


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
) -> list[dict[str, Any]]:
    rows = db.scalars(
        select(MistakeRecord)
        .where(MistakeRecord.user_id == current_user.id)
        .order_by(MistakeRecord.is_mastered.asc(), MistakeRecord.last_wrong_at.desc())
    ).all()
    out: list[dict[str, Any]] = []
    for r in rows:
        q = r.question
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


@router.get("/teacher/overview")
def get_teacher_overview(
    _: Annotated[User, Depends(require_teacher)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    return build_teacher_overview(db)

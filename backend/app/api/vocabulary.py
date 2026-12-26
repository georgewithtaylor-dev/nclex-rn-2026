from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.db.database import get_db
from app.models.models import User, VocabularyRecord

router = APIRouter(prefix="/api/vocabulary", tags=["单词本"])


class VocabularyUpsertRequest(BaseModel):
    word: str = Field(..., min_length=1, max_length=120)
    phonetic: str = Field(default="", max_length=120)
    zh_meaning: str = Field(default="")
    en_definition: str = Field(default="")


class VocabularyMasteredRequest(BaseModel):
    is_mastered: bool


def _serialize(rec: VocabularyRecord) -> dict[str, Any]:
    return {
        "id": rec.id,
        "word": rec.word,
        "word_key": rec.word_key,
        "phonetic": rec.phonetic,
        "zh_meaning": rec.zh_meaning,
        "en_definition": rec.en_definition,
        "is_mastered": rec.is_mastered,
        "created_at": rec.created_at.isoformat(),
    }


@router.get("")
def list_vocabulary(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    mastered: bool | None = Query(default=None),
    keyword: str | None = Query(default=None),
) -> list[dict[str, Any]]:
    stmt = (
        select(VocabularyRecord)
        .where(VocabularyRecord.user_id == current_user.id)
        .order_by(VocabularyRecord.created_at.desc(), VocabularyRecord.id.desc())
    )
    if mastered is not None:
        stmt = stmt.where(VocabularyRecord.is_mastered.is_(mastered))
    if keyword and keyword.strip():
        kw = f"%{keyword.strip()}%"
        stmt = stmt.where(
            or_(
                VocabularyRecord.word.ilike(kw),
                VocabularyRecord.zh_meaning.ilike(kw),
                VocabularyRecord.en_definition.ilike(kw),
            )
        )
    rows = db.scalars(stmt).all()
    return [_serialize(r) for r in rows]


@router.get("/keys")
def list_vocabulary_keys(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> list[str]:
    return list(
        db.scalars(
            select(VocabularyRecord.word_key).where(VocabularyRecord.user_id == current_user.id)
        ).all()
    )


@router.post("", status_code=status.HTTP_201_CREATED)
def upsert_vocabulary(
    req: VocabularyUpsertRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    cleaned = req.word.strip()
    if not cleaned:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="单词不能为空")
    word_key = cleaned.lower()
    existing = db.scalar(
        select(VocabularyRecord).where(
            VocabularyRecord.user_id == current_user.id,
            VocabularyRecord.word_key == word_key,
        )
    )
    if existing:
        if req.phonetic.strip():
            existing.phonetic = req.phonetic.strip()
        if req.zh_meaning.strip():
            existing.zh_meaning = req.zh_meaning.strip()
        if req.en_definition.strip():
            existing.en_definition = req.en_definition.strip()
        db.commit()
        db.refresh(existing)
        return _serialize(existing)

    rec = VocabularyRecord(
        user_id=current_user.id,
        word=cleaned,
        word_key=word_key,
        phonetic=req.phonetic.strip(),
        zh_meaning=req.zh_meaning.strip(),
        en_definition=req.en_definition.strip(),
        is_mastered=False,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return _serialize(rec)


@router.patch("/{vocab_id}/mastered")
def set_vocabulary_mastered(
    vocab_id: int,
    req: VocabularyMasteredRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    rec = db.get(VocabularyRecord, vocab_id)
    if not rec or rec.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="单词记录不存在")
    rec.is_mastered = req.is_mastered
    db.commit()
    db.refresh(rec)
    return _serialize(rec)


@router.delete("/by-word")
def delete_vocabulary_by_word(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    word: str = Query(..., min_length=1),
) -> dict[str, Any]:
    word_key = word.strip().lower()
    rec = db.scalar(
        select(VocabularyRecord).where(
            VocabularyRecord.user_id == current_user.id,
            VocabularyRecord.word_key == word_key,
        )
    )
    if rec:
        db.delete(rec)
        db.commit()
    return {"removed": rec is not None, "word_key": word_key}


@router.delete("/{vocab_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_vocabulary(
    vocab_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> None:
    rec = db.get(VocabularyRecord, vocab_id)
    if not rec or rec.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="单词记录不存在")
    db.delete(rec)
    db.commit()

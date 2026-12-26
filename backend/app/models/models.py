from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    username: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    display_name: Mapped[str] = mapped_column(String(100), nullable=False)
    role: Mapped[str] = mapped_column(String(20), nullable=False, default="student")  # teacher | student
    password_hash: Mapped[str] = mapped_column(String(256), nullable=False)
    cohort: Mapped[str] = mapped_column(String(100), nullable=False, default="默认班级")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    sessions: Mapped[list["ExamSession"]] = relationship(back_populates="user")


class CaseStudy(Base):
    __tablename__ = "case_studies"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    code: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    client_needs_code: Mapped[str] = mapped_column(String(20), index=True, nullable=False)
    specialty: Mapped[str] = mapped_column(String(80), nullable=False, default="Med-Surg")
    scenario_summary: Mapped[str] = mapped_column(Text, nullable=False, default="")
    progressive_ehr_json: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    bank_pool: Mapped[str] = mapped_column(String(20), nullable=False, default="cat", index=True)  # practice | cat
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="draft")  # draft | review | published
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    questions: Mapped[list["Question"]] = relationship(back_populates="case_study")


class Question(Base):
    __tablename__ = "questions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    code: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    case_study_id: Mapped[int | None] = mapped_column(ForeignKey("case_studies.id"), nullable=True, index=True)
    case_step: Mapped[int | None] = mapped_column(Integer, nullable=True)  # 1..6 for unfolding case study
    item_type: Mapped[str] = mapped_column(String(40), index=True, nullable=False)
    scoring_rule: Mapped[str] = mapped_column(String(40), nullable=False)
    client_needs_code: Mapped[str] = mapped_column(String(20), index=True, nullable=False)
    specialty: Mapped[str] = mapped_column(String(80), index=True, nullable=False, default="Med-Surg")
    cjmm_step: Mapped[str | None] = mapped_column(String(40), nullable=True, index=True)
    tags_2026_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    difficulty: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    max_score: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    stem_en: Mapped[str] = mapped_column(Text, nullable=False)
    ehr_tabs_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    content_json: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    answer_key_json: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    rationale_json: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    source_style: Mapped[str] = mapped_column(String(64), nullable=False, default="qiyue_original")
    bank_pool: Mapped[str] = mapped_column(String(20), nullable=False, default="practice", index=True)  # practice | cat
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="draft", index=True)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    case_study: Mapped[CaseStudy | None] = relationship(back_populates="questions")


class ExamSession(Base):
    __tablename__ = "exam_sessions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    mode: Mapped[str] = mapped_column(String(20), nullable=False)  # tutor | readiness | cat
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="in_progress")  # in_progress | completed
    config_json: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    total_answered: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    scored_answered: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    current_theta: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    current_se: Mapped[float] = mapped_column(Float, nullable=False, default=1.25)
    passing_probability: Mapped[float] = mapped_column(Float, nullable=False, default=0.5)
    passing_result: Mapped[str] = mapped_column(String(20), nullable=False, default="pending")  # pass | fail | practice | pending
    readiness_level: Mapped[str] = mapped_column(
        String(20), nullable=False, default="pending"
    )  # very_high | high | borderline | low | pending
    stop_reason: Mapped[str | None] = mapped_column(String(64), nullable=True)
    time_limit_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=18000)
    elapsed_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    user: Mapped[User] = relationship(back_populates="sessions")
    items: Mapped[list["ExamItem"]] = relationship(
        back_populates="session", order_by="ExamItem.sequence_num", cascade="all, delete-orphan"
    )


class ExamItem(Base):
    __tablename__ = "exam_items"
    __table_args__ = (UniqueConstraint("session_id", "sequence_num", name="uq_session_seq"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    session_id: Mapped[int] = mapped_column(ForeignKey("exam_sessions.id"), nullable=False, index=True)
    question_id: Mapped[int] = mapped_column(ForeignKey("questions.id"), nullable=False, index=True)
    sequence_num: Mapped[int] = mapped_column(Integer, nullable=False)
    is_pretest: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    response_json: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    earned_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    max_score: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    is_fully_correct: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    time_spent_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    theta_after: Mapped[float | None] = mapped_column(Float, nullable=True)
    se_after: Mapped[float | None] = mapped_column(Float, nullable=True)
    answered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    session: Mapped[ExamSession] = relationship(back_populates="items")
    question: Mapped[Question] = relationship()


class MistakeRecord(Base):
    __tablename__ = "mistake_records"
    __table_args__ = (UniqueConstraint("user_id", "question_id", name="uq_user_question_mistake"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    question_id: Mapped[int] = mapped_column(ForeignKey("questions.id"), nullable=False, index=True)
    wrong_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    last_earned_score: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    max_score: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    is_mastered: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    last_wrong_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    question: Mapped[Question] = relationship()


class BookmarkRecord(Base):
    __tablename__ = "bookmark_records"
    __table_args__ = (UniqueConstraint("user_id", "question_id", name="uq_user_question_bookmark"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    question_id: Mapped[int] = mapped_column(ForeignKey("questions.id"), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    question: Mapped[Question] = relationship()


class VocabularyRecord(Base):
    __tablename__ = "vocabulary_records"
    __table_args__ = (UniqueConstraint("user_id", "word_key", name="uq_user_vocab_word"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    word: Mapped[str] = mapped_column(String(120), nullable=False)
    word_key: Mapped[str] = mapped_column(String(120), index=True, nullable=False)
    phonetic: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    zh_meaning: Mapped[str] = mapped_column(Text, nullable=False, default="")
    en_definition: Mapped[str] = mapped_column(Text, nullable=False, default="")
    is_mastered: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

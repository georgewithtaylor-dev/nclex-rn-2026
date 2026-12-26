from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.blueprint_2026 import (
    VALID_CJMM_CODES,
    VALID_CLIENT_NEEDS_CODES,
    VALID_ITEM_TYPES,
    VALID_SCORING_RULES,
)


# -------------------- 认证与用户 --------------------
class LoginRequest(BaseModel):
    username: str = Field(..., min_length=2, max_length=64)
    password: str = Field(..., min_length=4, max_length=128)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    display_name: str
    role: str
    cohort: str
    is_active: bool
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class UserCreate(BaseModel):
    username: str = Field(..., min_length=2, max_length=64)
    display_name: str = Field(..., min_length=1, max_length=100)
    password: str = Field(..., min_length=6, max_length=128)
    role: Literal["teacher", "student"] = "student"
    cohort: str = Field(default="默认班级", max_length=100)


class UserUpdate(BaseModel):
    display_name: str | None = Field(default=None, min_length=1, max_length=100)
    cohort: str | None = Field(default=None, max_length=100)
    is_active: bool | None = None
    password: str | None = Field(default=None, min_length=6, max_length=128)


# -------------------- 病例组与题目 --------------------
class CaseStudyBase(BaseModel):
    code: str = Field(..., min_length=2, max_length=64)
    title: str = Field(..., min_length=2, max_length=200)
    client_needs_code: str
    specialty: str = Field(default="Med-Surg", max_length=80)
    scenario_summary: str = ""
    progressive_ehr_json: dict[str, Any] = Field(default_factory=dict)
    bank_pool: Literal["practice", "cat"] = "cat"
    status: Literal["draft", "review", "published"] = "draft"

    @field_validator("client_needs_code")
    @classmethod
    def check_cn(cls, v: str) -> str:
        if v not in VALID_CLIENT_NEEDS_CODES:
            raise ValueError(f"无效的 2026 大纲子类代码: {v}")
        return v


class CaseStudyCreate(CaseStudyBase):
    pass


class CaseStudyOut(CaseStudyBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_by: int | None
    created_at: datetime


class QuestionBase(BaseModel):
    code: str = Field(..., min_length=2, max_length=64)
    case_study_code: str | None = None
    case_study_id: int | None = None
    case_step: int | None = Field(default=None, ge=1, le=6)
    item_type: str
    scoring_rule: str
    client_needs_code: str
    specialty: str = Field(default="Med-Surg", max_length=80)
    cjmm_step: str | None = None
    tags_2026_json: list[str] = Field(default_factory=list)
    difficulty: float = Field(default=0.0, ge=-3.0, le=3.0)
    max_score: int = Field(default=1, ge=1, le=20)
    stem_en: str = Field(..., min_length=5)
    ehr_tabs_json: list[dict[str, Any]] = Field(default_factory=list)
    content_json: dict[str, Any] = Field(default_factory=dict)
    answer_key_json: dict[str, Any] = Field(default_factory=dict)
    rationale_json: dict[str, Any] = Field(default_factory=dict)
    source_style: str = Field(default="qiyue_original", max_length=64)
    bank_pool: Literal["practice", "cat"] = "practice"
    status: Literal["draft", "review", "published"] = "draft"

    @field_validator("client_needs_code")
    @classmethod
    def check_cn(cls, v: str) -> str:
        if v not in VALID_CLIENT_NEEDS_CODES:
            raise ValueError(f"无效的 2026 大纲子类代码: {v}")
        return v

    @field_validator("item_type")
    @classmethod
    def check_item_type(cls, v: str) -> str:
        if v not in VALID_ITEM_TYPES:
            raise ValueError(f"无效的题型代码: {v}")
        return v

    @field_validator("scoring_rule")
    @classmethod
    def check_scoring_rule(cls, v: str) -> str:
        if v not in VALID_SCORING_RULES:
            raise ValueError(f"无效的评分规则代码: {v}")
        return v

    @field_validator("cjmm_step")
    @classmethod
    def check_cjmm(cls, v: str | None) -> str | None:
        if v is not None and v not in VALID_CJMM_CODES:
            raise ValueError(f"无效的 CJMM 步骤代码: {v}")
        return v


class QuestionCreate(QuestionBase):
    pass


class QuestionUpdate(BaseModel):
    case_study_id: int | None = None
    case_step: int | None = Field(default=None, ge=1, le=6)
    item_type: str | None = None
    scoring_rule: str | None = None
    client_needs_code: str | None = None
    specialty: str | None = None
    cjmm_step: str | None = None
    tags_2026_json: list[str] | None = None
    difficulty: float | None = Field(default=None, ge=-3.0, le=3.0)
    max_score: int | None = Field(default=None, ge=1, le=20)
    stem_en: str | None = None
    ehr_tabs_json: list[dict[str, Any]] | None = None
    content_json: dict[str, Any] | None = None
    answer_key_json: dict[str, Any] | None = None
    rationale_json: dict[str, Any] | None = None
    source_style: str | None = None
    bank_pool: Literal["practice", "cat"] | None = None
    status: Literal["draft", "review", "published"] | None = None

    @field_validator("client_needs_code")
    @classmethod
    def check_cn(cls, v: str | None) -> str | None:
        if v is not None and v not in VALID_CLIENT_NEEDS_CODES:
            raise ValueError(f"无效的 2026 大纲子类代码: {v}")
        return v

    @field_validator("item_type")
    @classmethod
    def check_item_type(cls, v: str | None) -> str | None:
        if v is not None and v not in VALID_ITEM_TYPES:
            raise ValueError(f"无效的题型代码: {v}")
        return v

    @field_validator("scoring_rule")
    @classmethod
    def check_scoring_rule(cls, v: str | None) -> str | None:
        if v is not None and v not in VALID_SCORING_RULES:
            raise ValueError(f"无效的评分规则代码: {v}")
        return v

    @field_validator("cjmm_step")
    @classmethod
    def check_cjmm(cls, v: str | None) -> str | None:
        if v is not None and v not in VALID_CJMM_CODES:
            raise ValueError(f"无效的 CJMM 步骤代码: {v}")
        return v


class QuestionStatusUpdate(BaseModel):
    status: Literal["draft", "review", "published"]


class QuestionTeacherOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    case_study_id: int | None
    case_step: int | None
    item_type: str
    scoring_rule: str
    client_needs_code: str
    specialty: str
    cjmm_step: str | None
    tags_2026_json: list[str]
    difficulty: float
    max_score: int
    stem_en: str
    ehr_tabs_json: list[dict[str, Any]]
    content_json: dict[str, Any]
    answer_key_json: dict[str, Any]
    rationale_json: dict[str, Any]
    source_style: str
    bank_pool: str
    status: str
    created_at: datetime
    updated_at: datetime


class QuestionPublicSummary(BaseModel):
    """面向非管理视图的脱敏题目概要（不含答案与解析）。"""

    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    case_study_id: int | None
    case_step: int | None
    item_type: str
    scoring_rule: str
    client_needs_code: str
    specialty: str
    cjmm_step: str | None
    tags_2026_json: list[str]
    max_score: int
    bank_pool: str
    status: str


class BulkImportPayload(BaseModel):
    case_studies: list[CaseStudyCreate] = Field(default_factory=list)
    questions: list[dict[str, Any]] = Field(default_factory=list)


class BulkImportResult(BaseModel):
    imported_cases: int
    imported_questions: int
    errors: list[dict[str, Any]]


# -------------------- 考试流程 --------------------
class ExamCreateRequest(BaseModel):
    mode: Literal["tutor", "readiness", "cat"]
    question_count: int = Field(default=10, ge=1, le=150)
    client_needs_codes: list[str] = Field(default_factory=list)
    specialties: list[str] = Field(default_factory=list)
    cjmm_steps: list[str] = Field(default_factory=list)
    mistakes_only: bool = False
    bookmarks_only: bool = False
    weak_areas_only: bool = False
    time_limit_seconds: int | None = Field(default=None, ge=60, le=36000)


class ExamAnswerRequest(BaseModel):
    response_json: dict[str, Any] = Field(default_factory=dict)
    time_spent_seconds: int = Field(default=0, ge=0, le=18000)


class ExamSessionSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    mode: str
    status: str
    total_answered: int
    scored_answered: int
    current_theta: float
    current_se: float
    passing_probability: float = 0.5
    passing_result: str
    readiness_level: str
    stop_reason: str | None
    time_limit_seconds: int
    elapsed_seconds: int
    started_at: datetime
    completed_at: datetime | None
    target_count: int | None = None
    fully_correct_count: int | None = None

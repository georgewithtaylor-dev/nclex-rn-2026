from typing import Annotated, Any

from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile, status
from pydantic import ValidationError
from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session

from app.core.blueprint_2026 import (
    CJMM_STEPS,
    CLIENT_NEEDS_CATEGORIES,
    ITEM_TYPES,
    SCORING_RULES,
    UPDATES_2026,
)
from app.core.security import get_current_user, require_teacher
from app.db.database import get_db
from app.models.models import BookmarkRecord, CaseStudy, ExamItem, MistakeRecord, Question, User
from app.schemas.schemas import (
    BulkImportPayload,
    BulkImportResult,
    CaseStudyCreate,
    CaseStudyOut,
    QuestionCreate,
    QuestionPublicSummary,
    QuestionStatusUpdate,
    QuestionTeacherOut,
    QuestionUpdate,
)
from app.services.excel_io import (
    build_template_xlsx,
    export_questions_xlsx,
    import_questions_xlsx,
)

router = APIRouter(prefix="/api", tags=["题库与2026大纲"])


@router.get("/blueprint")
def get_blueprint() -> dict[str, Any]:
    return {
        "effective_period": "2026-04-01 至 2029-03-31",
        "client_needs": CLIENT_NEEDS_CATEGORIES,
        "updates_2026": UPDATES_2026,
        "cjmm_steps": CJMM_STEPS,
        "item_types": ITEM_TYPES,
        "scoring_rules": SCORING_RULES,
    }


@router.get("/questions/export-json")
def export_questions_json(
    _: Annotated[User, Depends(require_teacher)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    cases = list(db.scalars(select(CaseStudy).order_by(CaseStudy.id.asc())).all())
    questions = list(db.scalars(select(Question).order_by(Question.id.asc())).all())
    case_code_by_id = {c.id: c.code for c in cases}

    return {
        "version": "nclex-rn-2026-v1",
        "case_studies": [
            {
                "code": c.code,
                "title": c.title,
                "client_needs_code": c.client_needs_code,
                "specialty": c.specialty,
                "scenario_summary": c.scenario_summary,
                "progressive_ehr_json": c.progressive_ehr_json,
                "bank_pool": c.bank_pool,
                "status": c.status,
            }
            for c in cases
        ],
        "questions": [
            {
                "code": q.code,
                "case_study_code": case_code_by_id.get(q.case_study_id) if q.case_study_id else None,
                "case_step": q.case_step,
                "item_type": q.item_type,
                "scoring_rule": q.scoring_rule,
                "client_needs_code": q.client_needs_code,
                "specialty": q.specialty,
                "cjmm_step": q.cjmm_step,
                "tags_2026_json": q.tags_2026_json,
                "difficulty": q.difficulty,
                "max_score": q.max_score,
                "stem_en": q.stem_en,
                "ehr_tabs_json": q.ehr_tabs_json,
                "content_json": q.content_json,
                "answer_key_json": q.answer_key_json,
                "rationale_json": q.rationale_json,
                "source_style": q.source_style,
                "bank_pool": q.bank_pool,
                "status": q.status,
            }
            for q in questions
        ],
    }


@router.get("/questions/template-xlsx")
def download_questions_template_xlsx(
    _: Annotated[User, Depends(require_teacher)],
) -> Response:
    data = build_template_xlsx()
    return Response(
        content=data,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="nclex-rn-2026-template.xlsx"'},
    )


@router.get("/questions/export-xlsx")
def export_questions_xlsx_endpoint(
    _: Annotated[User, Depends(require_teacher)],
    db: Annotated[Session, Depends(get_db)],
) -> Response:
    data = export_questions_xlsx(db)
    return Response(
        content=data,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="nclex-rn-2026-questions.xlsx"'},
    )


@router.post("/questions/import-xlsx", response_model=BulkImportResult)
async def import_questions_xlsx_endpoint(
    file: Annotated[UploadFile, File(...)],
    teacher: Annotated[User, Depends(require_teacher)],
    db: Annotated[Session, Depends(get_db)],
) -> BulkImportResult:
    if not file.filename or not file.filename.lower().endswith(".xlsx"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="请上传 .xlsx 格式的 Excel 文件",
        )
    content = await file.read()
    if len(content) > 10 * 1024 * 1024:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="文件体积不能超过 10MB",
        )
    return import_questions_xlsx(db, content, teacher.id)


@router.post("/questions/import-json", response_model=BulkImportResult)
def import_questions_json(
    payload: BulkImportPayload,
    teacher: Annotated[User, Depends(require_teacher)],
    db: Annotated[Session, Depends(get_db)],
) -> BulkImportResult:
    imported_cases = 0
    imported_questions = 0
    errors: list[dict[str, Any]] = []

    case_id_by_code = {c.code: c.id for c in db.scalars(select(CaseStudy)).all()}
    existing_q_codes = set(db.scalars(select(Question.code)).all())
    seen_codes: set[str] = set()

    for idx, case_data in enumerate(payload.case_studies):
        if case_data.code in case_id_by_code:
            continue
        new_case = CaseStudy(
            code=case_data.code,
            title=case_data.title,
            client_needs_code=case_data.client_needs_code,
            specialty=case_data.specialty,
            scenario_summary=case_data.scenario_summary,
            progressive_ehr_json=case_data.progressive_ehr_json,
            bank_pool=case_data.bank_pool,
            status=case_data.status,
            created_by=teacher.id,
        )
        db.add(new_case)
        db.flush()
        case_id_by_code[new_case.code] = new_case.id
        imported_cases += 1

    for idx, raw_q in enumerate(payload.questions):
        try:
            q_data = QuestionCreate.model_validate(raw_q)
        except ValidationError as exc:
            errors.append({"index": idx, "code": raw_q.get("code"), "error": exc.errors()})
            continue

        if q_data.code in existing_q_codes or q_data.code in seen_codes:
            errors.append({"index": idx, "code": q_data.code, "error": "题目编号已存在或本批次重复，已跳过"})
            continue

        resolved_case_id = q_data.case_study_id
        if resolved_case_id is None and q_data.case_study_code:
            resolved_case_id = case_id_by_code.get(q_data.case_study_code)
            if resolved_case_id is None:
                errors.append(
                    {
                        "index": idx,
                        "code": q_data.code,
                        "error": f"找不到关联病例编号: {q_data.case_study_code}",
                    }
                )
                continue

        db.add(
            Question(
                code=q_data.code,
                case_study_id=resolved_case_id,
                case_step=q_data.case_step,
                item_type=q_data.item_type,
                scoring_rule=q_data.scoring_rule,
                client_needs_code=q_data.client_needs_code,
                specialty=q_data.specialty,
                cjmm_step=q_data.cjmm_step,
                tags_2026_json=q_data.tags_2026_json,
                difficulty=q_data.difficulty,
                max_score=q_data.max_score,
                stem_en=q_data.stem_en,
                ehr_tabs_json=q_data.ehr_tabs_json,
                content_json=q_data.content_json,
                answer_key_json=q_data.answer_key_json,
                rationale_json=q_data.rationale_json,
                source_style=q_data.source_style,
                bank_pool=q_data.bank_pool,
                status=q_data.status,
                created_by=teacher.id,
            )
        )
        seen_codes.add(q_data.code)
        imported_questions += 1

    db.commit()
    return BulkImportResult(
        imported_cases=imported_cases,
        imported_questions=imported_questions,
        errors=errors,
    )


@router.get("/questions")
def list_questions(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    client_needs_code: str | None = Query(default=None),
    item_type: str | None = Query(default=None),
    bank_pool: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    keyword: str | None = Query(default=None),
) -> list[dict[str, Any]]:
    query = select(Question).order_by(Question.id.desc())
    if current_user.role != "teacher":
        query = query.where(Question.status == "published")
    elif status_filter:
        query = query.where(Question.status == status_filter)
    if client_needs_code:
        query = query.where(Question.client_needs_code == client_needs_code)
    if item_type:
        query = query.where(Question.item_type == item_type)
    if bank_pool in ("practice", "cat"):
        query = query.where(Question.bank_pool == bank_pool)
    if keyword and keyword.strip():
        kw = f"%{keyword.strip()}%"
        query = query.where(
            or_(Question.code.ilike(kw), Question.stem_en.ilike(kw), Question.specialty.ilike(kw))
        )

    rows = db.scalars(query).all()
    if current_user.role == "teacher":
        return [QuestionTeacherOut.model_validate(r).model_dump(mode="json") for r in rows]
    return [QuestionPublicSummary.model_validate(r).model_dump(mode="json") for r in rows]


@router.get("/questions/{question_id}", response_model=QuestionTeacherOut)
def get_question(
    question_id: int,
    _: Annotated[User, Depends(require_teacher)],
    db: Annotated[Session, Depends(get_db)],
) -> QuestionTeacherOut:
    q = db.get(Question, question_id)
    if not q:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="题目不存在")
    return QuestionTeacherOut.model_validate(q)


@router.post("/questions", response_model=QuestionTeacherOut, status_code=status.HTTP_201_CREATED)
def create_question(
    req: QuestionCreate,
    teacher: Annotated[User, Depends(require_teacher)],
    db: Annotated[Session, Depends(get_db)],
) -> QuestionTeacherOut:
    if db.scalar(select(Question).where(Question.code == req.code)):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"题目编号 '{req.code}' 已存在")

    resolved_case_id = req.case_study_id
    if resolved_case_id is None and req.case_study_code:
        case_obj = db.scalar(select(CaseStudy).where(CaseStudy.code == req.case_study_code))
        if not case_obj:
            raise HTTPException(status_code=400, detail=f"找不到病例编号 '{req.case_study_code}'")
        resolved_case_id = case_obj.id

    q = Question(
        code=req.code,
        case_study_id=resolved_case_id,
        case_step=req.case_step,
        item_type=req.item_type,
        scoring_rule=req.scoring_rule,
        client_needs_code=req.client_needs_code,
        specialty=req.specialty,
        cjmm_step=req.cjmm_step,
        tags_2026_json=req.tags_2026_json,
        difficulty=req.difficulty,
        max_score=req.max_score,
        stem_en=req.stem_en,
        ehr_tabs_json=req.ehr_tabs_json,
        content_json=req.content_json,
        answer_key_json=req.answer_key_json,
        rationale_json=req.rationale_json,
        source_style=req.source_style,
        bank_pool=req.bank_pool,
        status=req.status,
        created_by=teacher.id,
    )
    db.add(q)
    db.commit()
    db.refresh(q)
    return QuestionTeacherOut.model_validate(q)


@router.put("/questions/{question_id}", response_model=QuestionTeacherOut)
def update_question(
    question_id: int,
    req: QuestionUpdate,
    _: Annotated[User, Depends(require_teacher)],
    db: Annotated[Session, Depends(get_db)],
) -> QuestionTeacherOut:
    q = db.get(Question, question_id)
    if not q:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="题目不存在")
    for field_name, val in req.model_dump(exclude_unset=True).items():
        setattr(q, field_name, val)
    db.commit()
    db.refresh(q)
    return QuestionTeacherOut.model_validate(q)


@router.patch("/questions/{question_id}/status", response_model=QuestionTeacherOut)
def update_question_status(
    question_id: int,
    req: QuestionStatusUpdate,
    _: Annotated[User, Depends(require_teacher)],
    db: Annotated[Session, Depends(get_db)],
) -> QuestionTeacherOut:
    q = db.get(Question, question_id)
    if not q:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="题目不存在")
    q.status = req.status
    db.commit()
    db.refresh(q)
    return QuestionTeacherOut.model_validate(q)


@router.delete("/questions/{question_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_question(
    question_id: int,
    _: Annotated[User, Depends(require_teacher)],
    db: Annotated[Session, Depends(get_db)],
) -> None:
    q = db.get(Question, question_id)
    if not q:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="题目不存在")
    used_count = db.scalar(select(func.count(ExamItem.id)).where(ExamItem.question_id == question_id)) or 0
    if used_count > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="该题已有学员作答记录，建议将状态设为“草稿”下架以保留历史成绩",
        )
    db.execute(delete(MistakeRecord).where(MistakeRecord.question_id == question_id))
    db.execute(delete(BookmarkRecord).where(BookmarkRecord.question_id == question_id))
    db.delete(q)
    db.commit()


@router.get("/case-studies", response_model=list[CaseStudyOut])
def list_case_studies(
    _: Annotated[User, Depends(require_teacher)],
    db: Annotated[Session, Depends(get_db)],
) -> list[CaseStudyOut]:
    rows = db.scalars(select(CaseStudy).order_by(CaseStudy.id.desc())).all()
    return [CaseStudyOut.model_validate(c) for c in rows]


@router.post("/case-studies", response_model=CaseStudyOut, status_code=status.HTTP_201_CREATED)
def create_case_study(
    req: CaseStudyCreate,
    teacher: Annotated[User, Depends(require_teacher)],
    db: Annotated[Session, Depends(get_db)],
) -> CaseStudyOut:
    if db.scalar(select(CaseStudy).where(CaseStudy.code == req.code)):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"病例编号 '{req.code}' 已存在")
    cs = CaseStudy(
        code=req.code,
        title=req.title,
        client_needs_code=req.client_needs_code,
        specialty=req.specialty,
        scenario_summary=req.scenario_summary,
        progressive_ehr_json=req.progressive_ehr_json,
        bank_pool=req.bank_pool,
        status=req.status,
        created_by=teacher.id,
    )
    db.add(cs)
    db.commit()
    db.refresh(cs)
    return CaseStudyOut.model_validate(cs)

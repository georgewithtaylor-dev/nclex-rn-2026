"""幂等增量初始化默认体验账号与完整 2026 大纲原创题库。

- 保留已有用户、历史考试与错题记录；
- 按 code 增量写入题库目录 backend/app/question_bank/ 中缺失的病例组与题目，
  确保旧的 18 题本地库启动后可平滑升级至 180 题完整库。
"""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.models import CaseStudy, Question, User
from app.question_bank.loader import load_question_bank


def seed_demo_if_empty(db: Session) -> dict[str, int]:
    """按 code 幂等补齐体验账号、病例组与题目。返回本次新增数量统计。"""
    # 1. 默认体验账号（已存在则跳过）
    teacher = db.scalar(select(User).where(User.username == "teacher"))
    if not teacher:
        teacher = User(
            username="teacher",
            display_name="王老师",
            role="teacher",
            cohort="教研管理组",
            password_hash=hash_password("teacher123"),
            is_active=True,
        )
        db.add(teacher)
        db.flush()

    student = db.scalar(select(User).where(User.username == "student"))
    if not student:
        student = User(
            username="student",
            display_name="林同学",
            role="student",
            cohort="2026春季冲刺班",
            password_hash=hash_password("student123"),
            is_active=True,
        )
        db.add(student)
        db.flush()

    # 2. 从模块化 JSON 题库增量加载病例与题目
    case_defs, question_defs = load_question_bank()
    existing_cases = {c.code: c for c in db.scalars(select(CaseStudy)).all()}
    case_id_by_code = {code: obj.id for code, obj in existing_cases.items()}
    existing_questions = {q.code: q for q in db.scalars(select(Question)).all()}

    added_cases = 0
    for cs in case_defs:
        code = cs["code"]
        target_pool = cs.get("bank_pool", "cat")
        if code in existing_cases:
            if existing_cases[code].bank_pool != target_pool:
                existing_cases[code].bank_pool = target_pool
            continue
        case_obj = CaseStudy(
            code=code,
            title=cs["title"],
            client_needs_code=cs["client_needs_code"],
            specialty=cs.get("specialty", "Med-Surg"),
            scenario_summary=cs.get("scenario_summary", ""),
            progressive_ehr_json=cs.get("progressive_ehr_json", {}),
            bank_pool=target_pool,
            status=cs.get("status", "published"),
            created_by=teacher.id,
        )
        db.add(case_obj)
        db.flush()
        existing_cases[code] = case_obj
        case_id_by_code[code] = case_obj.id
        added_cases += 1

    added_questions = 0
    for qd in question_defs:
        q_code = qd["code"]
        target_style = qd.get("source_style", "qiyue_original")
        target_pool = qd.get("bank_pool", "practice")
        existing_q = existing_questions.get(q_code)
        if existing_q is not None:
            rat = existing_q.rationale_json if isinstance(existing_q.rationale_json, dict) else {}
            needs_rat = any(
                not isinstance(rat.get(lang), dict)
                or "clinical_decision_steps" not in rat.get(lang, {})
                or "educational_objective" not in rat.get(lang, {})
                for lang in ("en", "zh")
            )
            if needs_rat:
                existing_q.rationale_json = qd.get("rationale_json", {})
            if existing_q.source_style != target_style:
                existing_q.source_style = target_style
            if existing_q.bank_pool != target_pool:
                existing_q.bank_pool = target_pool
            continue
        case_code = qd.get("case_study_code")
        resolved_case_id = case_id_by_code.get(case_code) if case_code else None
        q_obj = Question(
            code=q_code,
            case_study_id=resolved_case_id,
            case_step=qd.get("case_step"),
            item_type=qd["item_type"],
            scoring_rule=qd["scoring_rule"],
            client_needs_code=qd["client_needs_code"],
            specialty=qd.get("specialty", "Med-Surg"),
            cjmm_step=qd.get("cjmm_step"),
            tags_2026_json=qd.get("tags_2026_json", []),
            difficulty=float(qd.get("difficulty", 0.0)),
            max_score=int(qd.get("max_score", 1)),
            stem_en=qd["stem_en"],
            ehr_tabs_json=qd.get("ehr_tabs_json", []),
            content_json=qd.get("content_json", {}),
            answer_key_json=qd.get("answer_key_json", {}),
            rationale_json=qd.get("rationale_json", {}),
            source_style=target_style,
            bank_pool=target_pool,
            status=qd.get("status", "published"),
            created_by=teacher.id,
        )
        db.add(q_obj)
        existing_questions[q_code] = q_obj
        added_questions += 1

    db.commit()
    return {"added_cases": added_cases, "added_questions": added_questions}

"""Excel (.xlsx) 题库模板下载、批量导入与导出服务（基于 openpyxl）。"""

from io import BytesIO
import json
from typing import Any

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font, PatternFill
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.blueprint_2026 import (
    CJMM_STEPS,
    CLIENT_NEEDS_CATEGORIES,
    ITEM_TYPES,
    SCORING_RULES,
    UPDATES_2026,
)
from app.models.models import CaseStudy, Question
from app.schemas.schemas import BulkImportResult, QuestionCreate

COLUMNS = [
    "code",
    "case_study_code",
    "case_step",
    "item_type",
    "scoring_rule",
    "client_needs_code",
    "specialty",
    "cjmm_step",
    "tags_2026_json",
    "difficulty",
    "max_score",
    "stem_en",
    "ehr_tabs_json",
    "content_json",
    "answer_key_json",
    "rationale_json",
    "source_style",
    "bank_pool",
    "status",
]

COLUMN_LABELS = {
    "code": "题目编号*",
    "case_study_code": "关联病例编号",
    "case_step": "病例步骤(1-6)",
    "item_type": "题型代码*",
    "scoring_rule": "评分规则*",
    "client_needs_code": "2026大纲子类*",
    "specialty": "专科",
    "cjmm_step": "CJMM步骤",
    "tags_2026_json": "2026标签(JSON数组)",
    "difficulty": "难度(-3~3)",
    "max_score": "满分",
    "stem_en": "英文题干*",
    "ehr_tabs_json": "电子病历(JSON数组)",
    "content_json": "选项与题面内容(JSON)*",
    "answer_key_json": "标准答案(JSON)*",
    "rationale_json": "双语深度解析(JSON)*",
    "source_style": "风格标识",
    "bank_pool": "题库池(practice/cat)",
    "status": "状态(draft/review/published)",
}


def _style_header(ws, row_idx: int = 1, fill_hex: str = "005A9C") -> None:
    fill = PatternFill(start_color=fill_hex, end_color=fill_hex, fill_type="solid")
    font = Font(color="FFFFFF", bold=True)
    for cell in ws[row_idx]:
        cell.fill = fill
        cell.font = font
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)


def build_template_xlsx() -> bytes:
    """生成带中文说明与 2 道填写示例（单选 + SATA）的 Excel 导入模板。"""
    wb = Workbook()
    ws = wb.active
    ws.title = "题目模板"

    ws.append(COLUMNS)
    _style_header(ws, 1, "005A9C")
    ws.append([COLUMN_LABELS[c] for c in COLUMNS])
    _style_header(ws, 2, "E8F2FA")
    for cell in ws[2]:
        cell.font = Font(color="003E6B", bold=True, size=9)

    sample_1 = [
        "Q-XLSX-DEMO-01",
        "",
        "",
        "single_choice",
        "dichotomous",
        "MOC",
        "Leadership & Ethics",
        "take_actions",
        json.dumps(["unbiased_care"], ensure_ascii=False),
        -0.1,
        1,
        "Which task is most appropriate for the RN to delegate to an experienced UAP?",
        "[]",
        json.dumps(
            {
                "options": [
                    {"id": "a", "text": "Assessing lung sounds after nebulizer treatment"},
                    {"id": "b", "text": "Measuring routine intake and output for a stable client"},
                    {"id": "c", "text": "Teaching insulin injection technique prior to discharge"},
                    {"id": "d", "text": "Evaluating pain relief 30 minutes after IV morphine"},
                ]
            },
            ensure_ascii=False,
        ),
        json.dumps({"correct_id": "b"}, ensure_ascii=False),
        json.dumps(
            {
                "en": {
                    "summary": "Routine intake and output for a stable client is within UAP scope.",
                    "option_rationales": {
                        "a": "Assessment requires RN judgment.",
                        "b": "Correct: Stable, non-invasive I&O can be delegated.",
                        "c": "Teaching requires RN licensure.",
                        "d": "Evaluation requires RN judgment.",
                    },
                    "clinical_decision_steps": [
                        "Apply the 5 Rights of Delegation.",
                        "Eliminate EAT tasks (Evaluate, Assess, Teach) for UAP.",
                    ],
                    "educational_objective": "UAP can do stable, predictable tasks; RNs never delegate EAT.",
                },
                "zh": {
                    "summary": "稳定患者的常规出入量记录属于 UAP 职责范围。",
                    "option_rationales": {
                        "a": "听诊评估必须由 RN 完成。",
                        "b": "正确：稳定、无创的出入量测量可安全委派给 UAP。",
                        "c": "健康宣教必须由 RN 完成。",
                        "d": "用药效果评估必须由 RN 完成。",
                    },
                    "clinical_decision_steps": [
                        "套用委派五权利原则。",
                        "排除 EAT（评估、教学、评价）任务。",
                    ],
                    "educational_objective": "UAP 仅做稳定常规护理；RN 绝不委派 EAT。",
                },
            },
            ensure_ascii=False,
        ),
        "qiyue_original",
        "practice",
        "draft",
    ]
    sample_2 = [
        "Q-XLSX-DEMO-02",
        "",
        "",
        "sata",
        "plus_minus",
        "SIPC",
        "Infection Prevention",
        "generate_solutions",
        json.dumps(["infection_prevention"], ensure_ascii=False),
        0.1,
        3,
        "Which measures prevent catheter-associated urinary tract infection (CAUTI)? Select all that apply.",
        "[]",
        json.dumps(
            {
                "options": [
                    {"id": "a", "text": "Keep the drainage bag below bladder level at all times"},
                    {"id": "b", "text": "Maintain a closed sterile drainage system"},
                    {"id": "c", "text": "Perform daily perineal hygiene with soap and water"},
                    {"id": "d", "text": "Routinely irrigate the catheter every shift to maintain patency"},
                ]
            },
            ensure_ascii=False,
        ),
        json.dumps({"correct_ids": ["a", "b", "c"]}, ensure_ascii=False),
        json.dumps(
            {
                "en": {
                    "summary": "CAUTI prevention relies on closed drainage, dependent bag position, and daily hygiene.",
                    "option_rationales": {
                        "a": "Correct: Prevents urine reflux.",
                        "b": "Correct: Breaking the seal introduces bacteria.",
                        "c": "Correct: Reduces meatal colonization.",
                        "d": "Incorrect: Routine irrigation breaks the closed system and increases infection.",
                    },
                    "clinical_decision_steps": [
                        "Focus on 2026 proactive infection prevention.",
                        "Avoid actions that break sterile closed systems.",
                    ],
                    "educational_objective": "CAUTI bundle: Below bladder + Closed system + Daily hygiene + Early removal.",
                },
                "zh": {
                    "summary": "预防导尿管相关尿路感染（CAUTI）需保持密闭引流、引流袋低于膀胱并做好会阴清洁。",
                    "option_rationales": {
                        "a": "正确：防止尿液反流。",
                        "b": "正确：防止破坏密闭系统带入细菌。",
                        "c": "正确：减少尿道口细菌定植。",
                        "d": "错误：常规冲洗会破坏密闭系统增加感染风险。",
                    },
                    "clinical_decision_steps": [
                        "紧扣 2026 主动感染预防原则。",
                        "排除一切破坏密闭无菌系统的操作。",
                    ],
                    "educational_objective": "CAUTI 预防四要点：低位引流袋、密闭系统、每日清洁、尽早拔管。",
                },
            },
            ensure_ascii=False,
        ),
        "qiyue_original",
        "cat",
        "draft",
    ]
    ws.append(sample_1)
    ws.append(sample_2)

    for col_idx, col_name in enumerate(COLUMNS, start=1):
        letter = ws.cell(row=1, column=col_idx).column_letter
        ws.column_dimensions[letter].width = 36 if col_name.endswith("_json") or col_name == "stem_en" else 20

    # 第二个工作表：填写说明
    guide = wb.create_sheet("填写说明")
    guide.append(["类型", "代码", "中文说明", "英文说明 / 备注"])
    _style_header(guide, 1, "003E6B")

    for c in CLIENT_NEEDS_CATEGORIES:
        guide.append(["2026大纲子类", c["code"], c["name_zh"], f"{c['name_en']} ({int(c['min_pct']*100)}%-{int(c['max_pct']*100)}%)"])
    for t in ITEM_TYPES:
        guide.append(["题型代码", t["code"], t["name_zh"], t["name_en"]])
    for r in SCORING_RULES:
        guide.append(["评分规则", r["code"], r["name_zh"], r["name_en"]])
    for s in CJMM_STEPS:
        guide.append(["CJMM步骤", s["code"], f"第{s['step']}步：{s['name_zh']}", s["name_en"]])
    for u in UPDATES_2026:
        guide.append(["2026专项标签", u["code"], u["name_zh"], u["name_en"]])

    guide.column_dimensions["A"].width = 16
    guide.column_dimensions["B"].width = 28
    guide.column_dimensions["C"].width = 28
    guide.column_dimensions["D"].width = 48

    buf = BytesIO()
    wb.save(buf)
    return buf.getvalue()


def export_questions_xlsx(db: Session) -> bytes:
    """导出当前全部题库至 Excel (.xlsx)。"""
    wb = Workbook()
    ws = wb.active
    ws.title = "题目列表"
    ws.append(COLUMNS)
    _style_header(ws, 1, "005A9C")

    cases = list(db.scalars(select(CaseStudy)).all())
    case_code_by_id = {c.id: c.code for c in cases}
    questions = list(db.scalars(select(Question).order_by(Question.id.asc())).all())

    for q in questions:
        ws.append(
            [
                q.code,
                case_code_by_id.get(q.case_study_id, "") if q.case_study_id else "",
                q.case_step if q.case_step is not None else "",
                q.item_type,
                q.scoring_rule,
                q.client_needs_code,
                q.specialty,
                q.cjmm_step or "",
                json.dumps(q.tags_2026_json or [], ensure_ascii=False),
                q.difficulty,
                q.max_score,
                q.stem_en,
                json.dumps(q.ehr_tabs_json or [], ensure_ascii=False),
                json.dumps(q.content_json or {}, ensure_ascii=False),
                json.dumps(q.answer_key_json or {}, ensure_ascii=False),
                json.dumps(q.rationale_json or {}, ensure_ascii=False),
                q.source_style,
                q.bank_pool,
                q.status,
            ]
        )

    for col_idx, col_name in enumerate(COLUMNS, start=1):
        letter = ws.cell(row=1, column=col_idx).column_letter
        ws.column_dimensions[letter].width = 36 if col_name.endswith("_json") or col_name == "stem_en" else 20

    buf = BytesIO()
    wb.save(buf)
    return buf.getvalue()


def _parse_json_cell(raw: Any, default: Any, field_name: str) -> Any:
    if raw is None or (isinstance(raw, str) and not raw.strip()):
        return default
    if isinstance(raw, (dict, list)):
        return raw
    try:
        return json.loads(str(raw))
    except json.JSONDecodeError as exc:
        raise ValueError(f"字段 '{field_name}' 不是合法 JSON：{exc.msg}") from exc


def import_questions_xlsx(db: Session, file_bytes: bytes, teacher_id: int) -> BulkImportResult:
    """安全逐行解析并导入 Excel 题目，跳过错误与重复行而不抛 500。"""
    errors: list[dict[str, Any]] = []
    try:
        wb = load_workbook(filename=BytesIO(file_bytes), data_only=True)
    except Exception as exc:
        return BulkImportResult(
            imported_cases=0,
            imported_questions=0,
            errors=[{"row": 0, "error": f"无法解析 Excel 文件，请确认格式为 .xlsx：{exc}"}],
        )

    ws = wb.active
    rows = list(ws.iter_rows(values_only=True))
    if not rows:
        return BulkImportResult(
            imported_cases=0,
            imported_questions=0,
            errors=[{"row": 0, "error": "Excel 文件为空"}],
        )

    headers = [str(h).strip() if h is not None else "" for h in rows[0]]
    missing = [req for req in ("code", "item_type", "scoring_rule", "client_needs_code", "stem_en") if req not in headers]
    if missing:
        return BulkImportResult(
            imported_cases=0,
            imported_questions=0,
            errors=[{"row": 1, "error": f"缺少必填表头列：{', '.join(missing)}，请先下载最新模板"}],
        )

    col_idx = {name: idx for idx, name in enumerate(headers) if name}
    existing_codes = set(db.scalars(select(Question.code)).all())
    seen_codes: set[str] = set()
    case_id_by_code = {c.code: c.id for c in db.scalars(select(CaseStudy)).all()}

    imported_questions = 0
    for excel_row_num, row in enumerate(rows[1:], start=2):
        # 自动跳过模板第 2 行中文说明行与完全空行
        if not row or all(v is None or str(v).strip() == "" for v in row):
            continue
        code_raw = row[col_idx["code"]] if col_idx["code"] < len(row) else None
        if code_raw is None or str(code_raw).strip() == "":
            continue
        code_str = str(code_raw).strip()
        if code_str.startswith("题目编号"):
            continue

        def get_val(name: str) -> Any:
            idx = col_idx.get(name)
            if idx is None or idx >= len(row):
                return None
            return row[idx]

        if code_str in existing_codes or code_str in seen_codes:
            errors.append({"row": excel_row_num, "code": code_str, "error": "题目编号已存在或本批次重复，已跳过"})
            continue

        try:
            case_step_raw = get_val("case_step")
            case_step = int(case_step_raw) if case_step_raw not in (None, "") else None
            diff_raw = get_val("difficulty")
            difficulty = float(diff_raw) if diff_raw not in (None, "") else 0.0
            max_score_raw = get_val("max_score")
            max_score = int(max_score_raw) if max_score_raw not in (None, "") else 1
            cjmm_raw = get_val("cjmm_step")
            cjmm_step = str(cjmm_raw).strip() if cjmm_raw not in (None, "") else None
            case_code_raw = get_val("case_study_code")
            case_study_code = str(case_code_raw).strip() if case_code_raw not in (None, "") else None

            raw_dict: dict[str, Any] = {
                "code": code_str,
                "case_study_code": case_study_code,
                "case_step": case_step,
                "item_type": str(get_val("item_type") or "").strip(),
                "scoring_rule": str(get_val("scoring_rule") or "").strip(),
                "client_needs_code": str(get_val("client_needs_code") or "").strip(),
                "specialty": str(get_val("specialty") or "Med-Surg").strip() or "Med-Surg",
                "cjmm_step": cjmm_step,
                "tags_2026_json": _parse_json_cell(get_val("tags_2026_json"), [], "tags_2026_json"),
                "difficulty": difficulty,
                "max_score": max_score,
                "stem_en": str(get_val("stem_en") or "").strip(),
                "ehr_tabs_json": _parse_json_cell(get_val("ehr_tabs_json"), [], "ehr_tabs_json"),
                "content_json": _parse_json_cell(get_val("content_json"), {}, "content_json"),
                "answer_key_json": _parse_json_cell(get_val("answer_key_json"), {}, "answer_key_json"),
                "rationale_json": _parse_json_cell(get_val("rationale_json"), {}, "rationale_json"),
                "source_style": str(get_val("source_style") or "qiyue_original").strip(),
                "bank_pool": str(get_val("bank_pool") or "practice").strip() or "practice",
                "status": str(get_val("status") or "draft").strip() or "draft",
            }
            q_data = QuestionCreate.model_validate(raw_dict)
        except (ValueError, ValidationError) as exc:
            msg = exc.errors() if isinstance(exc, ValidationError) else str(exc)
            errors.append({"row": excel_row_num, "code": code_str, "error": msg})
            continue

        resolved_case_id = None
        if q_data.case_study_code:
            resolved_case_id = case_id_by_code.get(q_data.case_study_code)
            if resolved_case_id is None:
                errors.append(
                    {
                        "row": excel_row_num,
                        "code": code_str,
                        "error": f"找不到关联病例编号：{q_data.case_study_code}",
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
                created_by=teacher_id,
            )
        )
        seen_codes.add(q_data.code)
        imported_questions += 1

    db.commit()
    return BulkImportResult(
        imported_cases=0,
        imported_questions=imported_questions,
        errors=errors,
    )

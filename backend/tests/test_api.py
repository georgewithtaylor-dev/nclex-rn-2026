"""全链路 API 集成测试（使用独立内存 SQLite，不影响本地开发库）。"""

from collections.abc import Generator
from io import BytesIO

from fastapi.testclient import TestClient
from openpyxl import load_workbook
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.db.database import Base, get_db
from app.main import app
from app.seed_demo import seed_demo_if_empty


@pytest.fixture()
def client() -> Generator[TestClient, None, None]:
    test_engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
        future=True,
    )
    TestingSession = sessionmaker(bind=test_engine, autocommit=False, autoflush=False, future=True)
    Base.metadata.create_all(bind=test_engine)

    with TestingSession() as db:
        seed_demo_if_empty(db)

    def override_get_db() -> Generator[Session, None, None]:
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as tc:
        yield tc
    app.dependency_overrides.clear()


def _login(client: TestClient, username: str, password: str) -> str:
    resp = client.post("/api/auth/login", json={"username": username, "password": password})
    assert resp.status_code == 200, resp.text
    return resp.json()["access_token"]


def _auth_header(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_health_and_blueprint(client: TestClient):
    h = client.get("/api/health")
    assert h.status_code == 200 and h.json()["status"] == "ok"

    bp = client.get("/api/blueprint")
    assert bp.status_code == 200
    data = bp.json()
    assert len(data["client_needs"]) == 8
    assert len(data["cjmm_steps"]) == 6
    assert len(data["item_types"]) == 11


def test_role_permissions_and_teacher_management(client: TestClient):
    teacher_token = _login(client, "teacher", "teacher123")
    student_token = _login(client, "student", "student123")

    # 学员禁止访问老师专属接口
    assert client.get("/api/users", headers=_auth_header(student_token)).status_code == 403
    assert client.get("/api/analytics/teacher/overview", headers=_auth_header(student_token)).status_code == 403
    assert client.get("/api/questions/template-xlsx", headers=_auth_header(student_token)).status_code == 403

    # 老师可查看全部已播种题库（>= 180 题，>= 5 组病例）
    qs = client.get("/api/questions", headers=_auth_header(teacher_token))
    assert qs.status_code == 200 and len(qs.json()) >= 180
    initial_total = len(qs.json())

    cs = client.get("/api/case-studies", headers=_auth_header(teacher_token))
    assert cs.status_code == 200 and len(cs.json()) >= 5

    # 老师新建学员
    created_u = client.post(
        "/api/users",
        headers=_auth_header(teacher_token),
        json={
            "username": "student2",
            "display_name": "陈同学",
            "password": "password123",
            "role": "student",
            "cohort": "2026秋季班",
        },
    )
    assert created_u.status_code == 201
    new_uid = created_u.json()["id"]

    # 停用/启用账号测试
    patch_u = client.patch(f"/api/users/{new_uid}", headers=_auth_header(teacher_token), json={"is_active": False})
    assert patch_u.status_code == 200 and patch_u.json()["is_active"] is False
    assert client.post("/api/auth/login", json={"username": "student2", "password": "password123"}).status_code == 403
    client.patch(f"/api/users/{new_uid}", headers=_auth_header(teacher_token), json={"is_active": True})

    # 老师 JSON 导入导出 + 单批次重复 code 防护（不抛 500）
    exp = client.get("/api/questions/export-json", headers=_auth_header(teacher_token))
    assert exp.status_code == 200 and len(exp.json()["questions"]) == initial_total

    dup_q = {
        "code": "Q-TEST-IMP-DUP",
        "item_type": "single_choice",
        "scoring_rule": "dichotomous",
        "client_needs_code": "MOC",
        "specialty": "Leadership",
        "difficulty": 0.1,
        "max_score": 1,
        "stem_en": "Which delegation task is appropriate for an experienced UAP?",
        "content_json": {"options": [{"id": "a", "text": "Obtaining routine vital signs for a stable client"}]},
        "answer_key_json": {"correct_id": "a"},
        "rationale_json": {"en": {"summary": "Stable vitals can be delegated."}, "zh": {"summary": "稳定患者生命体征可委派 UAP。"}},
        "status": "draft",
    }
    imp = client.post(
        "/api/questions/import-json",
        headers=_auth_header(teacher_token),
        json={"case_studies": [], "questions": [dup_q, dup_q]},
    )
    assert imp.status_code == 200
    assert imp.json()["imported_questions"] == 1
    assert len(imp.json()["errors"]) == 1

    # 未被作答的题目可以正常删除
    all_after = client.get("/api/questions", headers=_auth_header(teacher_token)).json()
    target_id = next(q["id"] for q in all_after if q["code"] == "Q-TEST-IMP-DUP")
    assert client.delete(f"/api/questions/{target_id}", headers=_auth_header(teacher_token)).status_code == 204


def test_excel_template_export_and_import(client: TestClient):
    teacher_token = _login(client, "teacher", "teacher123")
    headers = _auth_header(teacher_token)

    tpl = client.get("/api/questions/template-xlsx", headers=headers)
    assert tpl.status_code == 200
    assert "spreadsheetml" in tpl.headers["content-type"]

    # 直接将模板里的示例行回传导入 -> 应导入 2 道示例题
    imp1 = client.post(
        "/api/questions/import-xlsx",
        headers=headers,
        files={"file": ("template.xlsx", tpl.content, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    )
    assert imp1.status_code == 200
    assert imp1.json()["imported_questions"] == 2
    assert len(imp1.json()["errors"]) == 0

    # 再次导入相同文件 -> 全部作为重复跳过而不报错
    imp2 = client.post(
        "/api/questions/import-xlsx",
        headers=headers,
        files={"file": ("template.xlsx", tpl.content, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    )
    assert imp2.status_code == 200
    assert imp2.json()["imported_questions"] == 0
    assert len(imp2.json()["errors"]) == 2

    # 导出 Excel 检查行数
    exp = client.get("/api/questions/export-xlsx", headers=headers)
    assert exp.status_code == 200
    wb = load_workbook(BytesIO(exp.content))
    assert wb.active.max_row >= 183


def test_student_tutor_smart_weak_area_and_delete_protection(client: TestClient):
    student_token = _login(client, "student", "student123")
    teacher_token = _login(client, "teacher", "teacher123")
    s_headers = _auth_header(student_token)
    t_headers = _auth_header(teacher_token)

    # 开启 3 题 Tutor 练习
    start = client.post("/api/exams", headers=s_headers, json={"mode": "tutor", "question_count": 3})
    assert start.status_code == 201
    session_id = start.json()["id"]
    first_qid = None

    # 作答前严禁泄露答案和解析
    for step in range(3):
        cur = client.get(f"/api/exams/{session_id}/current", headers=s_headers)
        assert cur.status_code == 200
        item = cur.json()["item"]
        assert item is not None
        if step == 0:
            first_qid = item["question_id"]
        assert "answer_key" not in item and "answer_key_json" not in item
        assert "rationale" not in item and "rationale_json" not in item

        ans = client.post(
            f"/api/exams/{session_id}/answer",
            headers=s_headers,
            json={"response_json": {"selected_id": "wrong_option"}, "time_spent_seconds": 35},
        )
        assert ans.status_code == 200
        body = ans.json()
        assert "feedback" in body
        assert "zh" in body["feedback"]["rationale"] and "en" in body["feedback"]["rationale"]
        if step == 2:
            assert body["session_completed"] is True

    # 已被作答过的题目删除应返回 409 保护历史成绩
    assert client.delete(f"/api/questions/{first_qid}", headers=t_headers).status_code == 409

    # 生成完整练习总结报告（严禁返回 PASS/FAIL）
    rep = client.get(f"/api/exams/{session_id}/report", headers=s_headers)
    assert rep.status_code == 200
    rdata = rep.json()
    assert rdata["session"]["passing_result"] == "practice"
    assert rdata["session"]["likelihood_level"] == "practice"
    assert rdata["session"]["passing_probability"] == 0.0
    assert rdata["session"]["fully_correct_count"] == 0
    assert rdata["session"]["item_count"] == 3
    assert len(rdata["ability_curve"]) == 3
    assert len(rdata["client_needs_breakdown"]) == 8
    assert len(rdata["cjmm_breakdown"]) == 6

    # 校验练习题库隔离与顶部 3 大 KPI
    ov_stu = client.get("/api/analytics/student/overview", headers=s_headers).json()
    assert ov_stu["practice_bank_total"] == 180
    assert ov_stu["cat_bank_total"] == 180
    assert ov_stu["practice_unique_answered"] == 3
    assert ov_stu["practice_total_answered"] == 3
    assert ov_stu["practice_accuracy"] == 0.0
    assert ov_stu["cat_completed_count"] == 0
    assert ov_stu["avg_cat_pass_probability"] is None

    # 校验老师查询该题确属 practice 池
    q_detail = client.get(f"/api/questions/{first_qid}", headers=t_headers).json()
    assert q_detail["bank_pool"] == "practice"

    # 智能补弱专练开考
    weak_start = client.post(
        "/api/exams",
        headers=s_headers,
        json={"mode": "tutor", "question_count": 5, "weak_areas_only": True},
    )
    assert weak_start.status_code == 201
    weak_sid = weak_start.json()["id"]
    assert client.get(f"/api/exams/{weak_sid}/current", headers=s_headers).status_code == 200

    # 错题自动入库
    mistakes = client.get("/api/analytics/mistakes", headers=s_headers)
    assert mistakes.status_code == 200 and len(mistakes.json()) >= 1


def test_student_cat_and_teacher_advanced_overview(client: TestClient):
    student_token = _login(client, "student", "student123")
    teacher_token = _login(client, "teacher", "teacher123")

    start = client.post("/api/exams", headers=_auth_header(student_token), json={"mode": "cat"})
    assert start.status_code == 201
    session_id = start.json()["id"]

    for _ in range(2):
        cur = client.get(f"/api/exams/{session_id}/current", headers=_auth_header(student_token))
        assert cur.status_code == 200 and cur.json()["item"] is not None
        qid_cat = cur.json()["item"]["question_id"]
        assert client.get(f"/api/questions/{qid_cat}", headers=_auth_header(teacher_token)).json()["bank_pool"] == "cat"
        ans = client.post(
            f"/api/exams/{session_id}/answer",
            headers=_auth_header(student_token),
            json={"response_json": {"selected_id": "a"}, "time_spent_seconds": 40},
        )
        assert ans.status_code == 200
        assert "feedback" not in ans.json()

    fin = client.post(f"/api/exams/{session_id}/finish", headers=_auth_header(student_token))
    assert fin.status_code == 200 and fin.json()["status"] == "completed"

    # 老师可查看学员考试历史与完整 CPR 报告
    stu_id = client.get("/api/auth/me", headers=_auth_header(student_token)).json()["id"]
    hist = client.get(f"/api/exams/history?user_id={stu_id}", headers=_auth_header(teacher_token))
    assert hist.status_code == 200 and len(hist.json()) == 1

    rep = client.get(f"/api/exams/{session_id}/report", headers=_auth_header(teacher_token))
    assert rep.status_code == 200
    r_sess = rep.json()["session"]
    assert r_sess["total_answered"] == 2
    assert 0.0 <= r_sess["passing_probability"] <= 1.0
    assert r_sess["likelihood_level"] in {"low", "borderline", "high", "very_high"}
    assert r_sess["passing_result"] in {"pass", "fail"}

    ov_stu = client.get("/api/analytics/student/overview", headers=_auth_header(student_token)).json()
    assert ov_stu["cat_completed_count"] == 1
    assert ov_stu["avg_cat_pass_probability"] is not None

    # 老师看板高级分析字段完整
    ov = client.get("/api/analytics/teacher/overview", headers=_auth_header(teacher_token))
    assert ov.status_code == 200
    data = ov.json()
    assert data["question_total"] >= 360
    assert data["practice_question_count"] >= 180
    assert data["cat_question_count"] >= 180
    assert data["case_study_total"] >= 5
    assert data["completed_session_count"] == 1
    assert data["eval_session_count"] == 1
    assert len(data["cjmm_class_breakdown"]) == 6
    assert len(data["cohort_comparison"]) >= 1


def test_bookmarks_mistake_detail_and_abandon_empty_exam(client: TestClient):
    student_token = _login(client, "student", "student123")
    headers = _auth_header(student_token)

    # 1. 开考后 0 题直接点击 End Exam -> 放弃且不留空记录、不误判 PASS
    empty_start = client.post("/api/exams", headers=headers, json={"mode": "tutor", "question_count": 5})
    assert empty_start.status_code == 201
    empty_sid = empty_start.json()["id"]
    fin_empty = client.post(f"/api/exams/{empty_sid}/finish", headers=headers)
    assert fin_empty.status_code == 200
    assert fin_empty.json()["abandoned"] is True
    assert fin_empty.json()["status"] == "abandoned"
    assert fin_empty.json()["passing_result"] is None
    assert client.get("/api/exams/history", headers=headers).json() == []
    assert client.get(f"/api/exams/{empty_sid}/report", headers=headers).status_code == 404

    # 2. 进行中考试收藏题目 -> 收藏详情应隐藏答案与解析防作弊
    start = client.post("/api/exams", headers=headers, json={"mode": "tutor", "question_count": 2})
    assert start.status_code == 201
    sid = start.json()["id"]
    cur_item = client.get(f"/api/exams/{sid}/current", headers=headers).json()["item"]
    qid = cur_item["question_id"]

    add_bm = client.post(f"/api/bookmarks/{qid}", headers=headers)
    assert add_bm.status_code == 201 and add_bm.json()["bookmarked"] is True
    assert qid in client.get("/api/bookmarks/ids", headers=headers).json()["question_ids"]

    locked_detail = client.get(f"/api/bookmarks/{qid}", headers=headers)
    assert locked_detail.status_code == 200
    assert locked_detail.json()["locked_in_active_exam"] is True
    assert locked_detail.json()["answer_key"] is None
    assert locked_detail.json()["rationale"] is None

    # 3. 故意答错该题进入错题本，结束后查看错题与收藏详情均应返回完整解析
    ans = client.post(
        f"/api/exams/{sid}/answer",
        headers=headers,
        json={"response_json": {"selected_id": "wrong"}, "time_spent_seconds": 12},
    )
    assert ans.status_code == 200
    fin = client.post(f"/api/exams/{sid}/finish", headers=headers)
    assert fin.status_code == 200 and fin.json()["abandoned"] is False

    bm_detail = client.get(f"/api/bookmarks/{qid}", headers=headers)
    assert bm_detail.status_code == 200
    assert bm_detail.json()["locked_in_active_exam"] is False
    assert bm_detail.json()["rationale"] is not None

    mis_detail = client.get(f"/api/analytics/mistakes/{qid}", headers=headers)
    assert mis_detail.status_code == 200
    assert mis_detail.json()["code"] == cur_item["code"]
    assert mis_detail.json()["is_bookmarked"] is True

    # 手动标记已掌握 / 取消掌握
    mark = client.patch(f"/api/analytics/mistakes/{qid}/mastered", headers=headers, json={"is_mastered": True})
    assert mark.status_code == 200 and mark.json()["is_mastered"] is True

    # 按收藏本组卷
    bm_exam = client.post(
        "/api/exams",
        headers=headers,
        json={"mode": "tutor", "question_count": 10, "bookmarks_only": True},
    )
    assert bm_exam.status_code == 201 and bm_exam.json()["target_count"] == 1
    client.post(f"/api/exams/{bm_exam.json()['id']}/finish", headers=headers)

    # 概览统计包含 bookmark_count / total_mistakes / mastered_mistakes
    ov = client.get("/api/analytics/student/overview", headers=headers).json()
    assert ov["bookmark_count"] == 1
    assert ov["total_mistakes"] >= 1
    assert ov["mastered_mistakes"] == 1

    # 取消收藏
    rm = client.delete(f"/api/bookmarks/{qid}", headers=headers)
    assert rm.status_code == 200 and rm.json()["bookmarked"] is False
    assert qid not in client.get("/api/bookmarks/ids", headers=headers).json()["question_ids"]


def test_vocabulary_book_crud_and_pool_filter(client: TestClient):
    student_token = _login(client, "student", "student123")
    teacher_token = _login(client, "teacher", "teacher123")
    s_headers = _auth_header(student_token)
    t_headers = _auth_header(teacher_token)

    # 老师按题库池筛选题目
    p_list = client.get("/api/questions?bank_pool=practice", headers=t_headers).json()
    c_list = client.get("/api/questions?bank_pool=cat", headers=t_headers).json()
    assert len(p_list) == 180 and len(c_list) == 180
    assert all(q["bank_pool"] == "practice" for q in p_list)
    assert all(q["bank_pool"] == "cat" for q in c_list)

    # 新增与幂等更新单词
    w1 = client.post(
        "/api/vocabulary",
        headers=s_headers,
        json={"word": "Orthopnea", "phonetic": "/ˌɔːrθɒpˈniːə/", "zh_meaning": "端坐呼吸"},
    )
    assert w1.status_code == 201
    vid = w1.json()["id"]
    w1_upd = client.post(
        "/api/vocabulary",
        headers=s_headers,
        json={"word": "orthopnea", "en_definition": "Dyspnea when lying flat."},
    )
    assert w1_upd.status_code == 201 and w1_upd.json()["id"] == vid
    assert w1_upd.json()["zh_meaning"] == "端坐呼吸"
    assert w1_upd.json()["en_definition"] == "Dyspnea when lying flat."
    assert "orthopnea" in client.get("/api/vocabulary/keys", headers=s_headers).json()

    # 添加第 2 词并标记掌握
    w2 = client.post("/api/vocabulary", headers=s_headers, json={"word": "diaphoresis", "zh_meaning": "大汗"})
    assert w2.status_code == 201
    assert client.patch(f"/api/vocabulary/{vid}/mastered", headers=s_headers, json={"is_mastered": True}).json()["is_mastered"] is True

    ov = client.get("/api/analytics/student/overview", headers=s_headers).json()
    assert ov["vocabulary_count"] == 2
    assert ov["unmastered_vocabulary"] == 1

    assert len(client.get("/api/vocabulary?mastered=false", headers=s_headers).json()) == 1
    assert len(client.get("/api/vocabulary?keyword=flat", headers=s_headers).json()) == 1

    # 按单词删除与按 ID 删除
    rm_by_word = client.delete("/api/vocabulary/by-word?word=Orthopnea", headers=s_headers)
    assert rm_by_word.status_code == 200 and rm_by_word.json()["removed"] is True
    assert client.delete(f"/api/vocabulary/{w2.json()['id']}", headers=s_headers).status_code == 204
    assert client.get("/api/vocabulary", headers=s_headers).json() == []

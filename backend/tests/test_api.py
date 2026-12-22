"""全链路 API 集成测试（使用独立内存 SQLite，不影响本地开发库）。"""

from collections.abc import Generator

from fastapi.testclient import TestClient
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

    # 老师可查看18道预置示范题
    qs = client.get("/api/questions", headers=_auth_header(teacher_token))
    assert qs.status_code == 200 and len(qs.json()) == 18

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

    # 老师 JSON 导入导出闭环
    exp = client.get("/api/questions/export-json", headers=_auth_header(teacher_token))
    assert exp.status_code == 200 and len(exp.json()["questions"]) == 18

    imp = client.post(
        "/api/questions/import-json",
        headers=_auth_header(teacher_token),
        json={
            "case_studies": [],
            "questions": [
                {
                    "code": "Q-TEST-IMP-01",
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
            ],
        },
    )
    assert imp.status_code == 200 and imp.json()["imported_questions"] == 1


def test_student_tutor_and_no_answer_leak(client: TestClient):
    student_token = _login(client, "student", "student123")
    headers = _auth_header(student_token)

    # 开启 3 题 Tutor 练习
    start = client.post("/api/exams", headers=headers, json={"mode": "tutor", "question_count": 3})
    assert start.status_code == 201
    session_id = start.json()["id"]

    # 作答前严禁泄露答案和解析
    for step in range(3):
        cur = client.get(f"/api/exams/{session_id}/current", headers=headers)
        assert cur.status_code == 200
        item = cur.json()["item"]
        assert item is not None
        assert "answer_key" not in item and "answer_key_json" not in item
        assert "rationale" not in item and "rationale_json" not in item

        ans = client.post(
            f"/api/exams/{session_id}/answer",
            headers=headers,
            json={"response_json": {"selected_id": "wrong_option"}, "time_spent_seconds": 35},
        )
        assert ans.status_code == 200
        body = ans.json()
        assert "feedback" in body
        assert "rationale" in body["feedback"]
        assert "zh" in body["feedback"]["rationale"]
        assert "en" in body["feedback"]["rationale"]
        if step == 2:
            assert body["session_completed"] is True

    # 生成完整 CPR 考评报告
    rep = client.get(f"/api/exams/{session_id}/report", headers=headers)
    assert rep.status_code == 200
    rdata = rep.json()
    assert len(rdata["ability_curve"]) == 3
    assert len(rdata["client_needs_breakdown"]) == 8
    assert len(rdata["cjmm_breakdown"]) == 6
    assert len(rdata["items"]) == 3

    # 错题自动入库
    mistakes = client.get("/api/analytics/mistakes", headers=headers)
    assert mistakes.status_code == 200 and len(mistakes.json()) >= 1


def test_student_cat_and_teacher_overview(client: TestClient):
    student_token = _login(client, "student", "student123")
    teacher_token = _login(client, "teacher", "teacher123")

    start = client.post("/api/exams", headers=_auth_header(student_token), json={"mode": "cat"})
    assert start.status_code == 201
    session_id = start.json()["id"]

    # 连续做完2题确认不提前泄答案且进度正常推进
    for _ in range(2):
        cur = client.get(f"/api/exams/{session_id}/current", headers=_auth_header(student_token))
        assert cur.status_code == 200 and cur.json()["item"] is not None
        ans = client.post(
            f"/api/exams/{session_id}/answer",
            headers=_auth_header(student_token),
            json={"response_json": {"selected_id": "a"}, "time_spent_seconds": 40},
        )
        assert ans.status_code == 200
        # CAT 真考模式下作答过程不泄露 feedback 与答案
        assert "feedback" not in ans.json()

    # 主动提前交卷生成报告
    fin = client.post(f"/api/exams/{session_id}/finish", headers=_auth_header(student_token))
    assert fin.status_code == 200 and fin.json()["status"] == "completed"

    rep = client.get(f"/api/exams/{session_id}/report", headers=_auth_header(student_token))
    assert rep.status_code == 200 and rep.json()["session"]["total_answered"] == 2

    # 老师看板统计正确反映已完成会话
    ov = client.get("/api/analytics/teacher/overview", headers=_auth_header(teacher_token))
    assert ov.status_code == 200
    assert ov.json()["question_total"] == 18
    assert ov.json()["completed_session_count"] == 1

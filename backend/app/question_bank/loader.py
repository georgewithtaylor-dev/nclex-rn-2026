"""模块化题库加载器：从 cases/*.json 与 standalone/*.json 读取 2026 大纲原创题库。"""

import json
from pathlib import Path
from typing import Any

BANK_DIR = Path(__file__).resolve().parent
CASES_DIR = BANK_DIR / "cases"
STANDALONE_DIR = BANK_DIR / "standalone"


def load_question_bank() -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """返回 (case_studies, questions) 两个列表，所有读取均显式使用 utf-8。"""
    case_studies: list[dict[str, Any]] = []
    questions: list[dict[str, Any]] = []

    if CASES_DIR.exists():
        for path in sorted(CASES_DIR.glob("*.json")):
            data = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                cs = data.get("case_study")
                if isinstance(cs, dict):
                    case_studies.append(cs)
                qs = data.get("questions", [])
                if isinstance(qs, list):
                    questions.extend(qs)

    if STANDALONE_DIR.exists():
        for path in sorted(STANDALONE_DIR.glob("*.json")):
            data = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(data, list):
                questions.extend(data)

    return case_studies, questions

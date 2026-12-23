"""将 backend 模块化 180 题原创题库与 2026 大纲常量打包为前端静态 JSON 数据包。"""

import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT / "backend"
sys.path.insert(0, str(BACKEND_DIR))

from app.core.blueprint_2026 import (  # noqa: E402
    CJMM_STEPS,
    CLIENT_NEEDS_CATEGORIES,
    ITEM_TYPES,
    SCORING_RULES,
    UPDATES_2026,
)
from app.question_bank.loader import load_question_bank  # noqa: E402


def main() -> None:
    cases, questions = load_question_bank()
    bundle = {
        "version": "nclex-rn-2026-static-v1",
        "blueprint": {
            "effective_period": "2026-04-01 至 2029-03-31",
            "client_needs": CLIENT_NEEDS_CATEGORIES,
            "updates_2026": UPDATES_2026,
            "cjmm_steps": CJMM_STEPS,
            "item_types": ITEM_TYPES,
            "scoring_rules": SCORING_RULES,
        },
        "case_studies": cases,
        "questions": questions,
    }
    out_path = ROOT / "frontend" / "public" / "data" / "question-bank.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(bundle, ensure_ascii=False), encoding="utf-8")
    size_kb = out_path.stat().st_size / 1024
    print(f"OK: {out_path} ({len(cases)} cases, {len(questions)} questions, {size_kb:.1f} KB)")


if __name__ == "__main__":
    main()

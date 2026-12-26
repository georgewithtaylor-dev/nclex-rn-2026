"""将 backend 模块化原创题库打包为支持 6000+ 题（练习 3000 + CAT 3000）流畅加载的分片 JSON 数据包。

输出至 frontend/public/data/：
- manifest.json（版本、总题数、练习/CAT 双池题量、2026 大纲、病例分片与题目分片列表）
- cases.json
- p-<CODE>.json / c-<CODE>.json（若某池子类超过 400 题，则自动拆分为 -1.json, -2.json, ...）
"""

from collections import defaultdict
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

BANK_VERSION = "2026-12-26-v4"
MAX_ITEMS_PER_CHUNK = 400


def main() -> None:
    cases, questions = load_question_bank()
    out_dir = ROOT / "frontend" / "public" / "data"
    out_dir.mkdir(parents=True, exist_ok=True)

    for stale in out_dir.glob("*.json"):
        stale.unlink()

    cases_sorted = sorted(cases, key=lambda c: str(c.get("code", "")))
    (out_dir / "cases.json").write_text(json.dumps(cases_sorted, ensure_ascii=False), encoding="utf-8")

    by_pool_cn: dict[tuple[str, str], list[dict]] = defaultdict(list)
    practice_total = 0
    cat_total = 0
    for q in questions:
        pool = str(q.get("bank_pool", "practice"))
        if pool not in ("practice", "cat"):
            pool = "practice"
        if pool == "practice":
            practice_total += 1
        else:
            cat_total += 1
        cn_code = str(q.get("client_needs_code", "OTHER"))
        by_pool_cn[(pool, cn_code)].append(q)

    question_chunks: list[str] = []
    for pool, cn_code in sorted(by_pool_cn.keys()):
        prefix = "p" if pool == "practice" else "c"
        items = sorted(by_pool_cn[(pool, cn_code)], key=lambda q: str(q.get("code", "")))
        if len(items) <= MAX_ITEMS_PER_CHUNK:
            fname = f"{prefix}-{cn_code}.json"
            (out_dir / fname).write_text(json.dumps(items, ensure_ascii=False), encoding="utf-8")
            question_chunks.append(fname)
        else:
            part = 1
            for offset in range(0, len(items), MAX_ITEMS_PER_CHUNK):
                slice_items = items[offset : offset + MAX_ITEMS_PER_CHUNK]
                fname = f"{prefix}-{cn_code}-{part}.json"
                (out_dir / fname).write_text(json.dumps(slice_items, ensure_ascii=False), encoding="utf-8")
                question_chunks.append(fname)
                part += 1

    manifest = {
        "bank_version": BANK_VERSION,
        "total_cases": len(cases_sorted),
        "total_questions": len(questions),
        "practice_total": practice_total,
        "cat_total": cat_total,
        "blueprint": {
            "effective_period": "2026-04-01 至 2029-03-31",
            "client_needs": CLIENT_NEEDS_CATEGORIES,
            "updates_2026": UPDATES_2026,
            "cjmm_steps": CJMM_STEPS,
            "item_types": ITEM_TYPES,
            "scoring_rules": SCORING_RULES,
        },
        "case_chunks": ["cases.json"],
        "question_chunks": question_chunks,
    }
    (out_dir / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False), encoding="utf-8")

    total_kb = sum(p.stat().st_size for p in out_dir.glob("*.json")) / 1024
    print(
        f"OK: {out_dir} ({len(cases_sorted)} cases, {len(questions)} questions "
        f"[practice={practice_total}, cat={cat_total}], "
        f"{len(question_chunks)} chunks, total {total_kb:.1f} KB)"
    )


if __name__ == "__main__":
    main()

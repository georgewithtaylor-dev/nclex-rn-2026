from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api import analytics, auth, bookmarks, exams, questions, vocabulary
from app.core.config import CORS_ORIGINS
from app.db.database import SessionLocal, init_db
from app.seed_demo import seed_demo_if_empty


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    with SessionLocal() as db:
        seed_demo_if_empty(db)
    yield


app = FastAPI(
    title="NCLEX-RN 2026 模拟题库与 CAT 考评系统 API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(questions.router)
app.include_router(exams.router)
app.include_router(analytics.router)
app.include_router(bookmarks.router)
app.include_router(vocabulary.router)


@app.get("/api/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "blueprint": "NCLEX-RN 2026-04"}


# 生产/局域网单进程托管：若前端已 build，则自动挂载 frontend/dist 静态资源与 SPA 回退
_FRONTEND_DIST = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"
if (_FRONTEND_DIST / "index.html").is_file():
    _ASSETS_DIR = _FRONTEND_DIST / "assets"
    if _ASSETS_DIR.is_dir():
        app.mount("/assets", StaticFiles(directory=_ASSETS_DIR), name="frontend-assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str) -> FileResponse:
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API 接口不存在")
        dist_root = _FRONTEND_DIST.resolve()
        candidate = (dist_root / full_path).resolve()
        if candidate.is_file() and candidate.is_relative_to(dist_root):
            return FileResponse(candidate)
        return FileResponse(dist_root / "index.html")

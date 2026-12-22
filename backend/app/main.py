from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import analytics, auth, exams, questions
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
    version="0.1.0",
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


@app.get("/api/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "blueprint": "NCLEX-RN 2026-04"}

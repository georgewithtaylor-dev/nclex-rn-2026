from collections.abc import Generator
from sqlalchemy import create_engine, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import DATABASE_URL

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}

engine = create_engine(DATABASE_URL, connect_args=connect_args, future=True)
SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False, future=True)


class Base(DeclarativeBase):
    pass


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _ensure_sqlite_columns() -> None:
    """平滑迁移旧本地 SQLite 表结构，避免覆盖已有数据。"""
    if not DATABASE_URL.startswith("sqlite"):
        return
    migrations = [
        ("case_studies", "bank_pool", "TEXT NOT NULL DEFAULT 'cat'"),
        ("questions", "bank_pool", "TEXT NOT NULL DEFAULT 'practice'"),
        ("exam_sessions", "passing_probability", "REAL NOT NULL DEFAULT 0.5"),
    ]
    with engine.begin() as conn:
        for table, column, ddl in migrations:
            cols = {row[1] for row in conn.execute(text(f"PRAGMA table_info({table})")).fetchall()}
            if column not in cols:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}"))


def init_db() -> None:
    # 确保所有 ORM 模型已注册到 Base.metadata
    from app.models import models  # noqa: F401

    Base.metadata.create_all(bind=engine)
    _ensure_sqlite_columns()

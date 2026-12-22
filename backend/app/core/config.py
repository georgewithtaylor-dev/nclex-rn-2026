from pathlib import Path
import os
import secrets

BASE_DIR = Path(__file__).resolve().parent.parent.parent
DATA_DIR = BASE_DIR / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)

DATABASE_URL = os.getenv("NCLEX_DATABASE_URL", f"sqlite:///{(DATA_DIR / 'nclex.db').as_posix()}")

# 开发环境默认本地固定密钥可保证重启后令牌不失效；生产环境应通过环境变量覆盖
_DEFAULT_SECRET_FILE = DATA_DIR / ".jwt_secret"


def _load_secret_key() -> str:
    env_key = os.getenv("NCLEX_JWT_SECRET")
    if env_key:
        return env_key
    if _DEFAULT_SECRET_FILE.exists():
        stored = _DEFAULT_SECRET_FILE.read_text(encoding="utf-8").strip()
        if stored:
            return stored
    generated = secrets.token_urlsafe(48)
    _DEFAULT_SECRET_FILE.write_text(generated, encoding="utf-8")
    return generated


JWT_SECRET_KEY = _load_secret_key()
JWT_ALGORITHM = "HS256"
JWT_EXPIRE_HOURS = int(os.getenv("NCLEX_JWT_EXPIRE_HOURS", "24"))

CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "NCLEX_CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if origin.strip()
]

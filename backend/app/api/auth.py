from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import (
    create_access_token,
    get_current_user,
    hash_password,
    require_teacher,
    verify_password,
)
from app.db.database import get_db
from app.models.models import User
from app.schemas.schemas import LoginRequest, TokenResponse, UserCreate, UserOut, UserUpdate

router = APIRouter(prefix="/api", tags=["认证与用户"])


@router.post("/auth/login", response_model=TokenResponse)
def login(req: LoginRequest, db: Annotated[Session, Depends(get_db)]) -> TokenResponse:
    user = db.scalar(select(User).where(User.username == req.username.strip()))
    if not user or not verify_password(req.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="用户名或密码错误")
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="账号已停用，请联系老师")
    token = create_access_token(user.id, user.username, user.role)
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.get("/auth/me", response_model=UserOut)
def get_me(current_user: Annotated[User, Depends(get_current_user)]) -> UserOut:
    return UserOut.model_validate(current_user)


@router.get("/users", response_model=list[UserOut])
def list_users(
    _: Annotated[User, Depends(require_teacher)],
    db: Annotated[Session, Depends(get_db)],
) -> list[UserOut]:
    users = db.scalars(select(User).order_by(User.id.asc())).all()
    return [UserOut.model_validate(u) for u in users]


@router.post("/users", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def create_user(
    req: UserCreate,
    _: Annotated[User, Depends(require_teacher)],
    db: Annotated[Session, Depends(get_db)],
) -> UserOut:
    username = req.username.strip()
    exists = db.scalar(select(User).where(User.username == username))
    if exists:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"用户名 '{username}' 已存在")
    user = User(
        username=username,
        display_name=req.display_name.strip(),
        role=req.role,
        cohort=req.cohort.strip() or "默认班级",
        password_hash=hash_password(req.password),
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return UserOut.model_validate(user)


@router.patch("/users/{user_id}", response_model=UserOut)
def update_user(
    user_id: int,
    req: UserUpdate,
    _: Annotated[User, Depends(require_teacher)],
    db: Annotated[Session, Depends(get_db)],
) -> UserOut:
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="用户不存在")
    if req.display_name is not None:
        user.display_name = req.display_name.strip()
    if req.cohort is not None:
        user.cohort = req.cohort.strip() or "默认班级"
    if req.is_active is not None:
        user.is_active = req.is_active
    if req.password is not None:
        user.password_hash = hash_password(req.password)
    db.commit()
    db.refresh(user)
    return UserOut.model_validate(user)

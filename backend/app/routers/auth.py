from __future__ import annotations

import re

from fastapi import APIRouter, Depends, HTTPException, status

from ..auth import (
    create_access_token,
    get_current_user,
    hash_password,
    normalize_email,
    normalize_phone,
    row_to_user_profile,
    verify_password,
)
from ..config import Settings, get_settings
from ..database import get_connection, new_id, utc_now_iso
from ..models import AuthResponse, LoginRequest, RegisterRequest, UserProfile
from ..services.email import send_welcome_email

router = APIRouter(prefix="/api/auth", tags=["auth"])

EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


@router.post("/register", response_model=AuthResponse, status_code=201)
def register(
    payload: RegisterRequest,
    settings: Settings = Depends(get_settings),
) -> AuthResponse:
    email = normalize_email(payload.email)
    if not EMAIL_REGEX.match(email):
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    try:
        phone = normalize_phone(payload.phone)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    now = utc_now_iso()
    user_id = new_id("usr")
    pw_hash = hash_password(payload.password)

    with get_connection() as conn:
        existing_email = conn.execute(
            "SELECT id FROM users WHERE email = ?", (email,)
        ).fetchone()
        if existing_email is not None:
            raise HTTPException(
                status_code=409, detail="An account with this email already exists."
            )

        existing_phone = conn.execute(
            "SELECT id FROM users WHERE phone = ?", (phone,)
        ).fetchone()
        if existing_phone is not None:
            raise HTTPException(
                status_code=409,
                detail="An account with this phone number already exists.",
            )

        conn.execute(
            """
            INSERT INTO users (
                id, name, email, phone, password_hash, city, preferred_language,
                senior_mode, high_contrast, voice_assisted_cues,
                auto_play_translated_tts, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, 1, 1, ?, ?)
            """,
            (
                user_id,
                payload.name.strip(),
                email,
                phone,
                pw_hash,
                payload.city.strip(),
                payload.preferred_language,
                now,
                now,
            ),
        )
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        user = row_to_user_profile(row)

    token = create_access_token(user.id, settings)
    send_welcome_email(user.email, user.name, settings)
    return AuthResponse(access_token=token, user=user)


@router.post("/login", response_model=AuthResponse)
def login(
    payload: LoginRequest,
    settings: Settings = Depends(get_settings),
) -> AuthResponse:
    email = normalize_email(payload.email)
    try:
        phone = normalize_phone(payload.phone)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM users WHERE email = ? AND phone = ?",
            (email, phone),
        ).fetchone()
        if row is None or not verify_password(payload.password, row["password_hash"]):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid email, phone number, or password.",
            )
        user = row_to_user_profile(row)

    token = create_access_token(user.id, settings)
    send_welcome_email(user.email, user.name, settings)
    return AuthResponse(access_token=token, user=user)


@router.get("/me", response_model=UserProfile)
def get_me(current_user: UserProfile = Depends(get_current_user)) -> UserProfile:
    return current_user

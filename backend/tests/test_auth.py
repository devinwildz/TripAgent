from datetime import datetime, timedelta, timezone

import jwt
import pytest
from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials

from app.auth.dependencies import get_current_user
from app.auth.security import (
    JWT_ALGORITHM,
    JWT_AUDIENCE,
    JWT_ISSUER,
    JWT_SECRET_KEY,
    hash_password,
    verify_password,
    create_access_token,
    decode_access_token,
)


def test_password_hashing():
    password = "MySecurePassword123"

    hashed = hash_password(password)

    assert hashed != password
    assert verify_password(password, hashed)


def test_wrong_password():
    hashed = hash_password("MySecurePassword123")

    assert not verify_password("WrongPassword123", hashed)


def test_jwt_token():
    token = create_access_token("test-user-123")

    payload = decode_access_token(token)

    assert payload["sub"] == "test-user-123"
    assert payload["iss"] == JWT_ISSUER
    assert payload["aud"] == JWT_AUDIENCE


@pytest.mark.asyncio
async def test_missing_subject_is_rejected():
    token = jwt.encode(
        {
            "exp": datetime.now(timezone.utc) + timedelta(minutes=5),
            "iss": JWT_ISSUER,
            "aud": JWT_AUDIENCE,
        },
        JWT_SECRET_KEY,
        algorithm=JWT_ALGORITHM,
    )

    credentials = HTTPAuthorizationCredentials(
        scheme="Bearer",
        credentials=token,
    )

    with pytest.raises(HTTPException) as exc_info:
        await get_current_user(credentials, db=None)

    assert exc_info.value.status_code == 401
    assert exc_info.value.detail == "Invalid authentication token"


@pytest.mark.asyncio
async def test_expired_token_is_rejected():
    token = jwt.encode(
        {
            "sub": "test-user-123",
            "exp": datetime.now(timezone.utc) - timedelta(minutes=5),
            "iss": JWT_ISSUER,
            "aud": JWT_AUDIENCE,
        },
        JWT_SECRET_KEY,
        algorithm=JWT_ALGORITHM,
    )

    credentials = HTTPAuthorizationCredentials(
        scheme="Bearer",
        credentials=token,
    )

    with pytest.raises(HTTPException) as exc_info:
        await get_current_user(credentials, db=None)

    assert exc_info.value.status_code == 401
    assert exc_info.value.detail == "Invalid or expired token"


@pytest.mark.asyncio
async def test_wrong_audience_is_rejected():
    token = jwt.encode(
        {
            "sub": "test-user-123",
            "exp": datetime.now(timezone.utc) + timedelta(minutes=5),
            "iss": JWT_ISSUER,
            "aud": "another-client",
        },
        JWT_SECRET_KEY,
        algorithm=JWT_ALGORITHM,
    )

    credentials = HTTPAuthorizationCredentials(
        scheme="Bearer",
        credentials=token,
    )

    with pytest.raises(HTTPException) as exc_info:
        await get_current_user(credentials, db=None)

    assert exc_info.value.status_code == 401

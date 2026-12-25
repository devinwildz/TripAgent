import json
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import httpx
import pytest
import pytest_asyncio
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy import event
from sqlalchemy.ext.asyncio import (
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.pool import StaticPool

from app import main
from app.auth.dependencies import get_current_user
from app.auth.models import (
    Base,
    Conversation,
    SavedTrip,
    SavedTripContext,
    RevokedToken,
    User,
    get_db,
)
from app.auth.security import hash_password
from app.auth.tokens import purge_expired_revoked_tokens


class FakeSessionService:
    def __init__(self):
        self.sessions = {}
        self.deleted = []

    async def create_session(self, *, app_name, user_id):
        session = SimpleNamespace(id=f"{user_id}-new-session", events=[])
        self.sessions[(app_name, user_id, session.id)] = session
        return session

    async def get_session(self, *, app_name, user_id, session_id):
        return self.sessions.get((app_name, user_id, session_id))

    async def delete_session(self, *, app_name, user_id, session_id):
        self.deleted.append((app_name, user_id, session_id))
        self.sessions.pop((app_name, user_id, session_id), None)


class FakeRunner:
    def __init__(self, session_service):
        self.session_service = session_service

    async def run_async(self, **_kwargs):
        payload = {
            "status": "complete",
            "trip_context": {
                "destination": "Manali",
                "duration_days": 1,
                "travelers": 1,
                "total_budget": 1000,
                "currency": "INR",
            },
            "trip_plan": {
                "budget_breakdown": {
                    "accommodation": 350,
                    "food": 200,
                    "transportation": 250,
                    "activities": 100,
                    "emergency_buffer": 100,
                },
                "transport_options": [],
                "destination": "Manali",
                "duration_days": 1,
                "estimated_budget": 1000,
                "currency": "INR",
                "itinerary": [
                    {
                        "day": 1,
                        "title": "Explore Manali",
                        "activities": ["Visit Hadimba Temple"],
                    }
                ],
                "travel_tips": ["Check local weather before traveling."],
            },
        }
        response_text = (
            "Here is a concise itinerary for Manali."
            f"\n{main.TRIP_JSON_MARKER}\n"
            f"{json.dumps(payload)}"
        )

        for chunk in (
            "Here is a concise itinerary ",
            "for Manali.\n",
            main.TRIP_JSON_MARKER,
            json.dumps(payload),
        ):
            yield SimpleNamespace(
                partial=True,
                content=SimpleNamespace(
                    parts=[
                        SimpleNamespace(
                            text=chunk,
                            function_call=None,
                        )
                    ]
                ),
            )

        yield SimpleNamespace(
            partial=False,
            is_final_response=lambda: True,
            content=SimpleNamespace(
                parts=[
                    SimpleNamespace(
                        text=response_text,
                        function_call=None,
                    )
                ]
            ),
        )


@pytest_asyncio.fixture
async def api_context(monkeypatch):
    engine = create_async_engine(
        "sqlite+aiosqlite:///:memory:",
        poolclass=StaticPool,
    )

    @event.listens_for(engine.sync_engine, "connect")
    def enable_foreign_keys(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(
        engine,
        expire_on_commit=False,
    )

    async def override_get_db():
        async with session_factory() as session:
            yield session

    user = User(
        id="user-1",
        email="traveler@example.com",
        hashed_password=hash_password("SecurePassword123"),
    )

    async with session_factory() as session:
        session.add(user)
        await session.commit()

    main.app.dependency_overrides[get_db] = override_get_db
    main.app.dependency_overrides[get_current_user] = lambda: user

    session_service = FakeSessionService()
    monkeypatch.setattr(
        main,
        "session_service",
        session_service,
    )
    monkeypatch.setattr(
        main,
        "runner",
        FakeRunner(session_service),
    )
    monkeypatch.setattr(main, "AsyncSessionLocal", session_factory)

    transport = httpx.ASGITransport(app=main.app)

    async with httpx.AsyncClient(
        transport=transport,
        base_url="http://testserver",
    ) as client:
        yield client, session_factory, user, session_service

    main.app.dependency_overrides.clear()
    await engine.dispose()


@pytest.mark.asyncio
async def test_register_login_and_authenticated_user(api_context):
    client, _, _, _ = api_context

    register_response = await client.post(
        "/auth/register",
        json={
            "email": "new-user@example.com",
            "password": "AnotherSecure123",
        },
    )

    assert register_response.status_code == 201

    login_response = await client.post(
        "/auth/login",
        json={
            "email": "new-user@example.com",
            "password": "AnotherSecure123",
        },
    )

    assert login_response.status_code == 200
    token = login_response.json()["access_token"]

    main.app.dependency_overrides.pop(get_current_user)

    me_response = await client.get(
        "/auth/me",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert me_response.status_code == 200
    assert me_response.json()["email"] == "new-user@example.com"


@pytest.mark.asyncio
async def test_logout_revokes_current_token(api_context):
    client, _, _, _ = api_context

    login_response = await client.post(
        "/auth/login",
        json={
            "email": "traveler@example.com",
            "password": "SecurePassword123",
        },
    )

    assert login_response.status_code == 200
    token = login_response.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    main.app.dependency_overrides.pop(get_current_user)

    logout_response = await client.post(
        "/auth/logout",
        headers=headers,
    )

    assert logout_response.status_code == 204

    me_response = await client.get(
        "/auth/me",
        headers=headers,
    )

    assert me_response.status_code == 401
    assert me_response.json()["detail"] == (
        "Authentication token has been revoked"
    )


@pytest.mark.asyncio
async def test_expired_revoked_tokens_are_purged(api_context, monkeypatch):
    _, session_factory, user, _ = api_context
    now = datetime.now(timezone.utc)

    async with session_factory() as db:
        db.add_all(
            [
                RevokedToken(
                    jti="expired-token",
                    user_id=user.id,
                    expires_at=now - timedelta(minutes=1),
                ),
                RevokedToken(
                    jti="active-token",
                    user_id=user.id,
                    expires_at=now + timedelta(minutes=30),
                ),
            ]
        )
        await db.commit()

    monkeypatch.setattr(
        "app.auth.tokens.AsyncSessionLocal",
        session_factory,
    )

    deleted_count = await purge_expired_revoked_tokens()

    assert deleted_count == 1

    async with session_factory() as db:
        remaining = await db.scalars(select(RevokedToken))

    assert [token.jti for token in remaining] == ["active-token"]


@pytest.mark.asyncio
async def test_registration_rejects_weak_password(api_context):
    client, _, _, _ = api_context

    response = await client.post(
        "/auth/register",
        json={
            "email": "weak-password@example.com",
            "password": "alllowercase123",
        },
    )

    assert response.status_code == 422
    assert response.json()["code"] == "validation_error"
    assert response.json()["message"] == "Request validation failed"
    assert response.json()["details"][0]["field"] == "password"
    assert "uppercase letter" in response.json()["details"][0]["message"]


@pytest.mark.asyncio
async def test_registration_maps_database_uniqueness_error_to_409(
    api_context,
):
    client, _, _, _ = api_context

    async def fail_commit():
        raise IntegrityError(
            "INSERT INTO users",
            {},
            Exception("UNIQUE constraint failed: users.email"),
        )

    async def rollback():
        return None

    original_override = main.app.dependency_overrides[get_db]

    class FailingSession:
        async def execute(self, _statement):
            return SimpleNamespace(scalar_one_or_none=lambda: None)

        def add(self, _user):
            return None

        async def commit(self):
            await fail_commit()

        async def rollback(self):
            await rollback()

    async def override_failing_db():
        yield FailingSession()

    main.app.dependency_overrides[get_db] = override_failing_db

    try:
        response = await client.post(
            "/auth/register",
            json={
                "email": "race@example.com",
                "password": "RacePassword123",
            },
        )
    finally:
        main.app.dependency_overrides[get_db] = original_override

    assert response.status_code == 409
    assert response.json()["detail"] == "Email already registered"


@pytest.mark.asyncio
async def test_session_history_enforces_user_ownership(api_context):
    client, session_factory, user, session_service = api_context
    session_id = "owned-session"
    session_service.sessions[(main.APP_NAME, user.id, session_id)] = (
        SimpleNamespace(
            id=session_id,
            events=[
                SimpleNamespace(
                    author="user",
                    content=SimpleNamespace(
                        parts=[SimpleNamespace(text="Plan a trip")]
                    ),
                )
            ],
        )
    )

    response = await client.get(
        f"/sessions/{session_id}/messages",
    )

    assert response.status_code == 200
    assert response.json()["messages"] == [
        {"role": "user", "message": "Plan a trip"}
    ]

    other_user = User(
        id="user-2",
        email="other@example.com",
        hashed_password=hash_password("SecurePassword123"),
    )
    async with session_factory() as db:
        db.add(other_user)
        await db.commit()

    main.app.dependency_overrides[get_current_user] = lambda: other_user

    forbidden_response = await client.get(
        f"/sessions/{session_id}/messages",
    )

    assert forbidden_response.status_code == 404


@pytest.mark.asyncio
async def test_trip_context_update_and_delete_cleanup(api_context):
    client, session_factory, user, session_service = api_context
    session_id = "trip-session"
    session_service.sessions[(main.APP_NAME, user.id, session_id)] = (
        SimpleNamespace(id=session_id, events=[])
    )

    async with session_factory() as db:
        db.add_all(
            [
                Conversation(
                    id="conversation-1",
                    user_id=user.id,
                    session_id=session_id,
                    title="Manali trip",
                ),
                SavedTripContext(
                    id="context-1",
                    user_id=user.id,
                    session_id=session_id,
                    context_data={
                        "destination": "Manali",
                        "duration_days": 1,
                        "total_budget": 1000,
                    },
                ),
            ]
        )
        await db.commit()

    update_response = await client.patch(
        f"/trips/{session_id}/context",
        json={"duration_days": 3, "total_budget": 2500},
    )

    assert update_response.status_code == 200
    assert update_response.json()["context"]["duration_days"] == 3
    assert update_response.json()["context"]["total_budget"] == 2500

    delete_response = await client.delete(
        f"/sessions/{session_id}",
    )

    assert delete_response.status_code == 200
    assert session_service.deleted == [
        (main.APP_NAME, user.id, session_id)
    ]

    async with session_factory() as db:
        conversation = await db.scalar(
            select(Conversation).where(
                Conversation.session_id == session_id
            )
        )
        trip_context = await db.scalar(
            select(SavedTripContext).where(
                SavedTripContext.session_id == session_id
            )
        )

    assert conversation is None
    assert trip_context is None


@pytest.mark.asyncio
async def test_saved_trip_survives_chat_deletion_and_is_user_scoped(api_context):
    client, session_factory, user, session_service = api_context
    session_id = "saved-trip-session"
    session_service.sessions[(main.APP_NAME, user.id, session_id)] = (
        SimpleNamespace(id=session_id, events=[])
    )

    async with session_factory() as db:
        db.add(
            Conversation(
                id="saved-trip-conversation",
                user_id=user.id,
                session_id=session_id,
                title="Manali trip",
            )
        )
        await db.commit()

    trip = {
        "status": "complete",
        "trip_context": {
            "origin": "Dehradun",
            "destination": "Manali",
            "duration_days": 1,
            "travelers": 2,
            "total_budget": 1000,
            "currency": "INR",
        },
        "trip_plan": {
            "destination": "Manali",
            "duration_days": 1,
            "estimated_budget": 1000,
            "currency": "INR",
            "budget_breakdown": {
                "accommodation": 350,
                "food": 200,
                "transportation": 250,
                "activities": 100,
                "emergency_buffer": 100,
            },
            "transport_options": [],
            "itinerary": [
                {
                    "day": 1,
                    "title": "Explore Manali",
                    "activities": ["Visit Hadimba Temple"],
                }
            ],
            "travel_tips": ["Check local weather before traveling."],
        },
    }

    save_response = await client.post("/saved-trips", json={"trip": trip})
    assert save_response.status_code == 201
    saved_trip_id = save_response.json()["id"]

    duplicate_save_response = await client.post(
        "/saved-trips",
        json={"trip": trip},
    )
    assert duplicate_save_response.status_code == 200
    assert duplicate_save_response.json()["id"] == saved_trip_id

    delete_chat_response = await client.delete(
        f"/sessions/{session_id}",
    )
    assert delete_chat_response.status_code == 200

    list_response = await client.get("/saved-trips")
    assert list_response.status_code == 200
    assert len(list_response.json()) == 1
    assert list_response.json()[0]["id"] == saved_trip_id
    assert list_response.json()[0]["trip_data"]["trip_plan"]["destination"] == "Manali"

    other_user = User(
        id="saved-trip-other-user",
        email="other-saved-trip@example.com",
        hashed_password=hash_password("SecurePassword123"),
    )
    async with session_factory() as db:
        db.add(other_user)
        await db.commit()

    main.app.dependency_overrides[get_current_user] = lambda: other_user
    assert (await client.get("/saved-trips")).json() == []
    assert (
        await client.delete(f"/saved-trips/{saved_trip_id}")
    ).status_code == 404

    main.app.dependency_overrides[get_current_user] = lambda: user
    delete_saved_response = await client.delete(
        f"/saved-trips/{saved_trip_id}",
    )
    assert delete_saved_response.status_code == 200
    assert (await client.get("/saved-trips")).json() == []


@pytest.mark.asyncio
async def test_chat_stream_persists_valid_trip_plan(api_context):
    client, session_factory, user, _ = api_context

    response = await client.post(
        "/chat/stream",
        json={"message": "Plan a one-day trip to Manali"},
    )

    assert response.status_code == 200
    assert "event: session" in response.text
    assert "event: token" in response.text
    assert "event: trip" in response.text
    assert "event: done" in response.text
    assert main.TRIP_JSON_MARKER not in response.text

    async with session_factory() as db:
        conversation = await db.scalar(
            select(Conversation).where(
                Conversation.user_id == user.id
            )
        )
        trip_context = await db.scalar(
            select(SavedTripContext).where(
                SavedTripContext.user_id == user.id
            )
        )

    assert conversation is not None
    assert trip_context is not None
    assert trip_context.context_data["destination"] == "Manali"


@pytest.mark.asyncio
async def test_session_history_sanitizes_raw_structured_response(api_context):
    client, _, user, session_service = api_context

    session_id = "raw-response-session"
    trip_plan = {
        "status": "complete",
        "trip_context": {
            "destination": "Manali",
            "duration_days": 1,
            "travelers": 1,
            "total_budget": 1000,
            "currency": "INR",
        },
        "trip_plan": {
            "destination": "Manali",
            "duration_days": 1,
            "estimated_budget": 1000,
            "currency": "INR",
            "budget_breakdown": {
                "accommodation": 350,
                "food": 200,
                "transportation": 250,
                "activities": 100,
                "emergency_buffer": 100,
            },
            "transport_options": [],
            "itinerary": [
                {
                    "day": 1,
                    "title": "Explore Manali",
                    "activities": ["Visit Hadimba Temple"],
                }
            ],
            "travel_tips": [],
        },
    }
    raw_response = (
        "Here is a concise itinerary for Manali."
        f"\n{main.TRIP_JSON_MARKER}\n"
        f"{json.dumps(trip_plan)}"
    )
    session_service.sessions[(main.APP_NAME, user.id, session_id)] = (
        SimpleNamespace(
            id=session_id,
            events=[
                SimpleNamespace(
                    author="user",
                    content=SimpleNamespace(
                        parts=[SimpleNamespace(text="Plan Manali")]
                    ),
                ),
                SimpleNamespace(
                    author="model",
                    content=SimpleNamespace(
                        parts=[SimpleNamespace(text=raw_response)],
                    ),
                ),
            ],
        )
    )

    response = await client.get(f"/sessions/{session_id}/messages")

    assert response.status_code == 200
    assert response.json()["messages"][1]["message"] == (
        "Here is a concise itinerary for Manali."
    )
    restored_trip = response.json()["messages"][1]["trip_plan"]
    assert restored_trip["status"] == "complete"
    assert restored_trip["trip_plan"]["destination"] == "Manali"
    assert restored_trip["trip_context"]["destination"] == "Manali"


@pytest.mark.asyncio
async def test_chat_stream_accepts_missing_optional_trip_fields(api_context):
    client, _, _, _ = api_context

    payload = {
        "status": "complete",
        "trip_context": {
            "destination": "Manali",
            "duration_days": 1,
            "travelers": 1,
            "total_budget": 1000,
            "currency": "INR",
        },
        "trip_plan": {
            "budget_breakdown": {
                "accommodation": 350,
                "food": 200,
                "transportation": 250,
                "activities": 100,
                "emergency_buffer": 100,
            },
            "transport_options": [
                {
                    "mode": "Private Cab",
                    "provider": "Local operator",
                }
            ],
            "destination": "Manali",
            "duration_days": 1,
            "itinerary": [
                {
                    "day": 1,
                    "title": "Explore Manali",
                    "activities": ["Visit Hadimba Temple"],
                }
            ],
        },
    }

    class PartialFieldsRunner:
        def __init__(self, session_service):
            self.session_service = session_service

        async def run_async(self, **_kwargs):
            yield SimpleNamespace(
                partial=True,
                content=SimpleNamespace(
                    parts=[
                        SimpleNamespace(
                            text=(
                                "Here is your Manali itinerary."
                                f"\n{main.TRIP_JSON_MARKER}\n"
                                f"{json.dumps(payload)}"
                            ),
                            function_call=None,
                        )
                    ]
                ),
            )

    session_service = main.runner.session_service
    main.runner = PartialFieldsRunner(session_service)

    response = await client.post(
        "/chat/stream",
        json={"message": "Plan a one-day trip to Manali"},
    )

    assert response.status_code == 200
    assert "event: trip" in response.text
    assert "event: done" in response.text
    assert "event: error" not in response.text


@pytest.mark.asyncio
async def test_chat_stream_normalizes_richer_model_output(api_context):
    client, _, _, _ = api_context

    payload = {
        "status": "complete",
        "trip_context": {
            "destination": "Manali",
            "duration_days": 2,
            "travelers": 1,
            "total_budget": 80000,
            "currency": "INR",
            "travel_preferences": {
                "pace": "Moderate",
                "style": "Balanced",
                "interests": ["Adventure", "Relaxation"],
            },
        },
        "trip_plan": {
            "budget_breakdown": {
                "accommodation": 28000,
                "food": 16000,
                "transportation": 20000,
                "activities": 10000,
                "emergency_buffer": 6000,
            },
            "transport_options": [],
            "destination": "Manali",
            "duration_days": 2,
            "estimated_budget": 80000,
            "currency": "INR",
            "itinerary": [
                {
                    "day": 1,
                    "title": "Arrival and sightseeing",
                    "activities": [
                        {
                            "time_slot": "Morning",
                            "activity": "Arrive in Manali",
                            "description": "Check in and relax.",
                        }
                    ],
                },
                {
                    "day": 2,
                    "title": "Explore nearby attractions",
                    "activities": [
                        {
                            "time_slot": "Afternoon",
                            "activity": "Visit Solang Valley",
                            "description": "Enjoy mountain views.",
                        }
                    ],
                },
            ],
            "travel_tips": [],
            "travel_preferences": {
                "pace": "Moderate",
                "style": "Balanced",
                "interests": ["Adventure", "Relaxation"],
            },
        },
    }

    class RichOutputRunner:
        def __init__(self, session_service):
            self.session_service = session_service

        async def run_async(self, **_kwargs):
            yield SimpleNamespace(
                partial=True,
                content=SimpleNamespace(
                    parts=[
                        SimpleNamespace(
                            text=(
                                "Here is your Manali itinerary."
                                f"\n{main.TRIP_JSON_MARKER}\n"
                                f"{json.dumps(payload)}"
                            ),
                            function_call=None,
                        )
                    ]
                ),
            )

    session_service = main.runner.session_service
    main.runner = RichOutputRunner(session_service)

    response = await client.post(
        "/chat/stream",
        json={"message": "Plan a two-day Manali trip"},
    )

    assert response.status_code == 200
    assert "event: trip" in response.text
    assert "event: done" in response.text
    assert "event: error" not in response.text


@pytest.mark.asyncio
async def test_chat_stream_normalizes_budget_aliases_and_duration(api_context):
    client, _, _, _ = api_context

    payload = {
        "status": "complete",
        "trip_context": {
            "destination": "Manali",
            "duration_days": 2,
            "travelers": 1,
            "total_budget": 80000,
            "currency": "INR",
        },
        "trip_plan": {
            "budget_breakdown": {
                "total_budget": 80000,
                "stay": 28000,
                "meals": 16000,
                "transport": 20000,
            },
            "transport_options": [],
            "destination": "Manali",
            "estimated_budget": 80000,
            "currency": "INR",
            "itinerary": [
                {
                    "day": 1,
                    "title": "Arrival day",
                    "activities": ["Check in and relax"],
                },
                {
                    "day": 2,
                    "title": "Explore Manali",
                    "activities": ["Visit Hadimba Temple"],
                },
            ],
            "travel_tips": [],
        },
    }

    class AliasedOutputRunner:
        def __init__(self, session_service):
            self.session_service = session_service

        async def run_async(self, **_kwargs):
            yield SimpleNamespace(
                partial=True,
                content=SimpleNamespace(
                    parts=[
                        SimpleNamespace(
                            text=(
                                "Here is your Manali itinerary."
                                f"\n{main.TRIP_JSON_MARKER}\n"
                                f"{json.dumps(payload)}"
                            ),
                            function_call=None,
                        )
                    ]
                ),
            )

    session_service = main.runner.session_service
    main.runner = AliasedOutputRunner(session_service)

    response = await client.post(
        "/chat/stream",
        json={"message": "Plan a two-day Manali trip"},
    )

    assert response.status_code == 200
    assert "event: trip" in response.text
    assert "event: done" in response.text
    assert "event: error" not in response.text


@pytest.mark.asyncio
async def test_chat_stream_reports_runner_failure(api_context, monkeypatch):
    client, _, _, session_service = api_context

    class FailingRunner:
        async def run_async(self, **_kwargs):
            raise RuntimeError("model unavailable")
            yield

    failing_runner = FailingRunner()
    failing_runner.session_service = session_service
    monkeypatch.setattr(main, "runner", failing_runner)

    response = await client.post(
        "/chat/stream",
        json={"message": "Plan a trip"},
    )

    assert response.status_code == 200
    assert "event: error" in response.text
    assert "event: done" not in response.text
    assert "Something went wrong. Please try again." in response.text


@pytest.mark.asyncio
async def test_regenerate_trip_rejects_cross_user_session(api_context):
    client, _, _, session_service = api_context
    session_id = "other-users-session"
    session_service.sessions[
        (main.APP_NAME, "user-2", session_id)
    ] = SimpleNamespace(id=session_id, events=[])

    response = await client.post(
        f"/trips/{session_id}/regenerate",
    )

    assert response.status_code == 404
    assert response.json()["detail"] == "Trip session not found"


@pytest.mark.asyncio
async def test_regenerate_trip_does_not_expose_validation_details(
    api_context,
    monkeypatch,
):
    client, session_factory, user, session_service = api_context
    session_id = "regenerate-session"
    session_service.sessions[(main.APP_NAME, user.id, session_id)] = (
        SimpleNamespace(id=session_id, events=[])
    )

    async with session_factory() as db:
        db.add(
            SavedTripContext(
                id="regenerate-context",
                user_id=user.id,
                session_id=session_id,
                context_data={"destination": "Manali"},
            )
        )
        await db.commit()

    class InvalidRunner:
        async def run_async(self, **_kwargs):
            yield SimpleNamespace(
                is_final_response=lambda: True,
                content=SimpleNamespace(
                    parts=[SimpleNamespace(text="not json")]
                ),
            )

    invalid_runner = InvalidRunner()
    invalid_runner.session_service = session_service
    monkeypatch.setattr(main, "runner", invalid_runner)

    response = await client.post(
        f"/trips/{session_id}/regenerate",
    )

    assert response.status_code == 502
    assert response.json()["detail"] == "Agent returned an invalid trip plan"


@pytest.mark.asyncio
async def test_user_delete_cascades_to_owned_application_records(api_context):
    _, session_factory, user, _ = api_context

    async with session_factory() as db:
        db.add_all(
            [
                Conversation(
                    id="cascade-conversation",
                    user_id=user.id,
                    session_id="cascade-session",
                    title="Cascade trip",
                ),
                SavedTripContext(
                    id="cascade-context",
                    user_id=user.id,
                    session_id="cascade-session",
                    context_data={"destination": "Manali"},
                ),
                SavedTrip(
                    id="cascade-saved-trip",
                    user_id=user.id,
                    title="Manali trip",
                    destination="Manali",
                    trip_data={"trip_plan": {"destination": "Manali"}},
                ),
            ]
        )
        await db.commit()

        await db.delete(user)
        await db.commit()

        conversation = await db.scalar(
            select(Conversation).where(
                Conversation.session_id == "cascade-session"
            )
        )
        trip_context = await db.scalar(
            select(SavedTripContext).where(
                SavedTripContext.session_id == "cascade-session"
            )
        )
        saved_trip = await db.scalar(
            select(SavedTrip).where(
                SavedTrip.id == "cascade-saved-trip"
            )
        )

    assert conversation is None
    assert trip_context is None
    assert saved_trip is None

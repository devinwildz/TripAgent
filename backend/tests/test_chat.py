import json
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app import main


class FakeSessionService:
    def __init__(self, session=None):
        self.session = session

    async def create_session(self, **_kwargs):
        return self.session

    async def get_session(self, **_kwargs):
        return self.session


class FakeRunner:
    def __init__(self, session):
        self.session_service = FakeSessionService(session)

    async def run_async(self, **_kwargs):
        # A clarification response is the smallest valid agent payload and
        # avoids depending on an actual model or search API in these tests.
        payload = {
            "status": "needs_clarification",
            "clarification_question": "How many days is your trip?",
            "trip_context": {"destination": "Manali"},
        }
        event = SimpleNamespace(
            is_final_response=lambda: True,
            content=SimpleNamespace(
                parts=[SimpleNamespace(text=json.dumps(payload))]
            ),
        )
        yield event


@pytest.fixture
def user():
    return SimpleNamespace(id="user-1")


@pytest.fixture
def setup_chat(monkeypatch):
    session = SimpleNamespace(id="session-1")
    monkeypatch.setattr(main, "runner", FakeRunner(session))
    monkeypatch.setattr(main, "get_saved_trip_context", _async_none)
    monkeypatch.setattr(main, "save_trip_context", _async_none)

    titled = []

    async def record_title(**kwargs):
        titled.append(kwargs)

    monkeypatch.setattr(main, "save_conversation_title", record_title)
    return session, titled


async def _async_none(*_args, **_kwargs):
    return None


@pytest.mark.asyncio
async def test_new_chat_saves_conversation_title(setup_chat, user):
    _session, titled = setup_chat

    result = await main.chat(main.ChatRequest(message="Plan a trip to Manali"), user)

    assert result["session_id"] == "session-1"
    assert len(titled) == 1
    assert titled[0]["session_id"] == "session-1"
    assert titled[0]["message"] == "Plan a trip to Manali"


@pytest.mark.asyncio
async def test_unknown_session_returns_404_before_saving_title(monkeypatch, user):
    class MissingSessionService(FakeSessionService):
        async def get_session(self, **_kwargs):
            return None

    runner = FakeRunner(None)
    runner.session_service = MissingSessionService()
    monkeypatch.setattr(main, "runner", runner)

    async def fail_if_called(**_kwargs):
        pytest.fail("title should not be saved for an unknown session")

    monkeypatch.setattr(main, "save_conversation_title", fail_if_called)

    with pytest.raises(HTTPException) as exc_info:
        await main.chat(
            main.ChatRequest(message="Continue", session_id="missing"), user
        )

    assert exc_info.value.status_code == 404


@pytest.mark.asyncio
async def test_invalid_agent_response_returns_502(monkeypatch, setup_chat, user):
    class InvalidRunner(FakeRunner):
        async def run_async(self, **_kwargs):
            yield SimpleNamespace(
                is_final_response=lambda: True,
                content=SimpleNamespace(parts=[SimpleNamespace(text="not json")]),
            )

    monkeypatch.setattr(main, "runner", InvalidRunner(setup_chat[0]))

    with pytest.raises(HTTPException) as exc_info:
        await main.chat(main.ChatRequest(message="Plan a trip"), user)

    assert exc_info.value.status_code == 502
    assert exc_info.value.detail == "Agent returned an invalid trip plan"


@pytest.mark.asyncio
async def test_empty_agent_response_returns_502(monkeypatch, setup_chat, user):
    class EmptyRunner(FakeRunner):
        async def run_async(self, **_kwargs):
            yield SimpleNamespace(
                is_final_response=lambda: True,
                content=SimpleNamespace(parts=[]),
            )

    monkeypatch.setattr(main, "runner", EmptyRunner(setup_chat[0]))

    with pytest.raises(HTTPException) as exc_info:
        await main.chat(main.ChatRequest(message="Plan a trip"), user)

    assert exc_info.value.status_code == 502
    assert exc_info.value.detail == "Agent did not return a response"


@pytest.mark.asyncio
async def test_trip_context_save_failure_returns_distinct_error(
    monkeypatch, setup_chat, user
):
    async def fail_to_save(*_args, **_kwargs):
        raise RuntimeError("database unavailable")

    monkeypatch.setattr(main, "save_trip_context", fail_to_save)

    with pytest.raises(HTTPException) as exc_info:
        await main.chat(main.ChatRequest(message="Plan a trip"), user)

    assert exc_info.value.status_code == 500
    assert exc_info.value.detail == "Trip plan was generated but could not be saved"


@pytest.mark.asyncio
async def test_delete_session_removes_conversation_and_trip_context(
    monkeypatch, user
):
    conversation = SimpleNamespace(
        session_id="session-1",
        user_id=user.id,
    )
    trip_context = SimpleNamespace(
        session_id="session-1",
        user_id=user.id,
    )

    class Result:
        def __init__(self, value):
            self.value = value

        def scalar_one_or_none(self):
            return self.value

    class Database:
        def __init__(self):
            self.results = iter([Result(conversation), Result(trip_context)])
            self.deleted = []
            self.committed = False

        async def __aenter__(self):
            return self

        async def __aexit__(self, *_args):
            return False

        async def execute(self, _statement):
            return next(self.results)

        async def delete(self, entity):
            self.deleted.append(entity)

        async def commit(self):
            self.committed = True

    database = Database()
    monkeypatch.setattr(main, "AsyncSessionLocal", lambda: database)

    class SessionService:
        def __init__(self):
            self.deleted_session = None

        async def delete_session(self, **kwargs):
            self.deleted_session = kwargs

    session_service = SessionService()
    monkeypatch.setattr(main, "session_service", session_service)

    result = await main.delete_session("session-1", user)

    assert result == {"message": "Conversation deleted successfully"}
    assert database.deleted == [trip_context, conversation]
    assert database.committed is True
    assert session_service.deleted_session == {
        "app_name": main.APP_NAME,
        "user_id": user.id,
        "session_id": "session-1",
    }

import asyncio
import json
import logging
import httpx
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from pydantic import BaseModel, Field
from uuid import uuid4
from sqlalchemy import select

from dotenv import load_dotenv

from google.adk.apps import App
from google.adk.runners import Runner
from google.adk.sessions import DatabaseSessionService
from google.genai import types
from google.adk.agents.run_config import RunConfig, StreamingMode

from fastapi.responses import JSONResponse, StreamingResponse
from fastapi import Depends
from alembic import command
from alembic.config import Config

# from app.auth.models import create_user_table

from app.auth.routes import router as auth_router
from app.auth.tokens import (
    purge_expired_revoked_tokens,
    revoked_token_cleanup_worker,
)
from app.auth.schemas import RenameConversationRequest
from app.auth.dependencies import get_current_user
from app.auth.models import (
    User,
    Conversation,
    AsyncSessionLocal,
    SavedTrip,
    SavedTripContext,
)
from app.agents.trip_planner.schemas import TripPlan, TripPlanningResponse, TripContextUpdate
from app.agents.trip_planner.agent import root_agent
from app.config import (
    DATABASE_URL,
    get_cors_origins,
    validate_runtime_config,
)
from app.unsplash import (
    UnsplashNotConfiguredError,
    UnsplashResponseError,
    search_destination_photo,
)


load_dotenv()

logger = logging.getLogger(__name__)

TRIP_JSON_MARKER = "<<<TRIP_JSON>>>"


# 1. Application configuration
APP_NAME = "trip_planner_app"

adk_app = App(
    name=APP_NAME,
    root_agent=root_agent
)

# 2. Create Runner
session_service = DatabaseSessionService(
    db_url=DATABASE_URL
)

runner = Runner(
    app=adk_app,
    session_service=session_service
)

from fastapi.middleware.cors import CORSMiddleware


@asynccontextmanager
async def lifespan(_app: FastAPI):
    validate_runtime_config()
    await session_service.prepare_tables()

    backend_directory = Path(__file__).resolve().parents[1]
    alembic_config = Config(str(backend_directory / "alembic.ini"))
    alembic_config.set_main_option(
        "script_location",
        str(backend_directory / "migrations"),
    )
    alembic_config.set_main_option("sqlalchemy.url", DATABASE_URL)

    await asyncio.to_thread(command.upgrade, alembic_config, "head")

    await purge_expired_revoked_tokens()
    cleanup_task = asyncio.create_task(revoked_token_cleanup_worker())

    try:
        yield
    finally:
        cleanup_task.cancel()

        try:
            await cleanup_task
        except asyncio.CancelledError:
            pass


# 3. FastAPI application
app = FastAPI(
    title="AI Trip Planner API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)


@app.get("/images/destination")
async def get_destination_image(
    destination: str = Query(min_length=1, max_length=100),
    _current_user: User = Depends(get_current_user),
):
    try:
        photo = await search_destination_photo(destination)
    except UnsplashNotConfiguredError as error:
        raise HTTPException(
            status_code=503,
            detail="Destination photos are not configured",
        ) from error
    except httpx.HTTPError as error:
        logger.warning(
            "Unsplash photo search request failed: %s",
            type(error).__name__,
        )
        raise HTTPException(
            status_code=502,
            detail="Unable to load a destination photo",
        ) from error
    except UnsplashResponseError as error:
        logger.warning("Invalid Unsplash photo response: %s", error)
        raise HTTPException(
            status_code=502,
            detail="Unable to load a destination photo",
        ) from error

    return {"photo": photo}


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    _request: Request,
    error: RequestValidationError,
):
    details = []

    for item in error.errors():
        details.append(
            {
                "field": ".".join(
                    str(part)
                    for part in item["loc"]
                    if part != "body"
                ),
                "message": item["msg"],
                "code": item["type"],
            }
        )

    return JSONResponse(
        status_code=422,
        content={
            "code": "validation_error",
            "message": "Request validation failed",
            "details": details,
        },
    )


# 4. Request schema

class ChatRequest(BaseModel):
    message: str = Field(
        min_length=1,
        max_length=5000
    )

    session_id: str | None = None


class SavedTripRequest(BaseModel):
    trip: TripPlanningResponse



async def save_conversation_title(
    user_id: str,
    session_id: str,
    message: str
):
    async with AsyncSessionLocal() as db:

        result = await db.execute(
            select(Conversation).where(
                Conversation.session_id == session_id
            )
        )

        conversation = result.scalar_one_or_none()

        if conversation is None:
            title = " ".join(message.split())[:60]

            conversation = Conversation(
                id=str(uuid4()),
                user_id=user_id,
                session_id=session_id,
                title=title or "New Chat"
            )

            db.add(conversation)
            await db.commit()


async def get_saved_trip_context(
    user_id: str,
    session_id: str
):
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(SavedTripContext).where(
                SavedTripContext.session_id == session_id,
                SavedTripContext.user_id == user_id
            )
        )

        saved_context = result.scalar_one_or_none()

        if saved_context is None:
            return None

        return saved_context.context_data


def build_contextual_message(
    message: str,
    trip_context: dict | None
) -> str:

    if not trip_context:
        return message

    return f"""
CURRENT SAVED TRIP CONTEXT:

The following information was previously collected or updated
by the user. Treat it as the current trip information.

{json.dumps(trip_context, indent=2)}

LATEST USER MESSAGE:

{message}

Instructions:
- Use the saved context when planning the trip.
- The latest user message takes priority if it changes a detail.
- Preserve all other previously collected details.
"""


def split_streamed_agent_response(
    response_text: str,
) -> tuple[str, str]:
    if TRIP_JSON_MARKER not in response_text:
        return response_text.strip(), ""

    display_text, json_text = response_text.split(
        TRIP_JSON_MARKER,
        maxsplit=1,
    )
    return display_text.strip(), json_text.strip()


def extract_streamable_text(
    chunk: str,
    buffer: str,
    json_started: bool,
) -> tuple[str, str, bool]:
    if json_started:
        return "", buffer, True

    candidate = buffer + chunk
    marker_index = candidate.find(TRIP_JSON_MARKER)

    if marker_index >= 0:
        return (
            candidate[:marker_index].strip(),
            "",
            True,
        )

    safe_length = max(
        0,
        len(candidate) - len(TRIP_JSON_MARKER) + 1,
    )
    return (
        candidate[:safe_length],
        candidate[safe_length:],
        False,
    )


async def save_trip_context(
    user_id: str,
    session_id: str,
    context_data: dict
):
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(SavedTripContext).where(
                SavedTripContext.session_id == session_id,
                SavedTripContext.user_id == user_id
            )
        )

        saved_context = result.scalar_one_or_none()

        if saved_context is None:
            saved_context = SavedTripContext(
                id=str(uuid4()),
                user_id=user_id,
                session_id=session_id,
                context_data=context_data
            )
            db.add(saved_context)
        else:
            saved_context.context_data = context_data

        await db.commit()


# 5. Chat endpoint

@app.post("/chat")
async def chat(
    request: ChatRequest,
    current_user: User = Depends(get_current_user)
):

    user_id = current_user.id

    if not request.session_id:
        session = await runner.session_service.create_session(
            app_name=APP_NAME,
            user_id=user_id
        )

    else:
        session = await runner.session_service.get_session(
            app_name=APP_NAME,
            user_id=user_id,
            session_id=request.session_id
        )
        if session is None:
            raise HTTPException(
                status_code=404,
                detail="Session not found"
            )

    # Save metadata only after confirming the session exists. This also records
    # newly created non-streaming chats so they appear in the user's session list.
    await save_conversation_title(
        user_id=user_id,
        session_id=session.id,
        message=request.message
    )

    trip_context = await get_saved_trip_context(
    user_id=current_user.id,
    session_id=session.id
)

    contextual_message = build_contextual_message(
        message=request.message,
        trip_context=trip_context
    )

    user_message = types.Content(
        role="user",
        parts=[
            types.Part.from_text(text=contextual_message)
        ]
    )

    response_text = ""

    async for event in runner.run_async(
        user_id=user_id,
        session_id=session.id,
        new_message=user_message
    ):

        if event.is_final_response() and event.content:
            if event.content.parts:
                response_text = "".join(
                    part.text
                    for part in event.content.parts
                    if part.text
                )

    if not response_text.strip():
        raise HTTPException(
            status_code=502,
            detail="Agent did not return a response"
        )

    try:
        agent_response = TripPlanningResponse.model_validate_json(response_text)
    except Exception as error:
        raise HTTPException(
            status_code=502,
            detail="Agent returned an invalid trip plan"
        ) from error

    try:
        await save_trip_context(
            user_id=user_id,
            session_id=session.id,
            context_data=agent_response.trip_context.model_dump(mode="json")
        )
    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail="Trip plan was generated but could not be saved"
        ) from error

    return {
        "response": agent_response.model_dump(),
        "session_id": session.id
    }



@app.get("/sessions")
async def get_sessions(
    current_user: User = Depends(get_current_user)
):
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(Conversation)
            .where(Conversation.user_id == current_user.id)
            .order_by(Conversation.created_at.desc())
        )

        conversations = result.scalars().all()

        return [
            {
                "session_id": conversation.session_id,
                "title": conversation.title,
                "created_at": conversation.created_at
            }
            for conversation in conversations
        ]


@app.post("/saved-trips")
async def save_trip(
    request: SavedTripRequest,
    response: Response,
    current_user: User = Depends(get_current_user),
):
    trip_plan = request.trip.trip_plan
    if request.trip.status != "complete" or trip_plan is None:
        raise HTTPException(
            status_code=422,
            detail="Only complete trip plans can be saved",
        )

    trip_data = request.trip.model_dump(mode="json")

    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(SavedTrip).where(SavedTrip.user_id == current_user.id)
        )
        saved_trip = next(
            (
                item
                for item in result.scalars()
                if item.trip_data == trip_data
            ),
            None,
        )

        if saved_trip is None:
            saved_trip = SavedTrip(
                id=str(uuid4()),
                user_id=current_user.id,
                title=f"{trip_plan.destination} trip",
                destination=trip_plan.destination,
                trip_data=trip_data,
            )
            db.add(saved_trip)
            await db.commit()
            await db.refresh(saved_trip)
            response.status_code = 201
        else:
            response.status_code = 200

    return {
        "id": saved_trip.id,
        "title": saved_trip.title,
        "destination": saved_trip.destination,
        "trip_data": saved_trip.trip_data,
        "created_at": saved_trip.created_at,
    }


@app.get("/saved-trips")
async def get_saved_trips(
    current_user: User = Depends(get_current_user),
):
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(SavedTrip)
            .where(SavedTrip.user_id == current_user.id)
            .order_by(SavedTrip.created_at.desc())
        )
        saved_trips = result.scalars().all()

        return [
            {
                "id": saved_trip.id,
                "title": saved_trip.title,
                "destination": saved_trip.destination,
                "trip_data": saved_trip.trip_data,
                "created_at": saved_trip.created_at,
            }
            for saved_trip in saved_trips
        ]


@app.delete("/saved-trips/{saved_trip_id}")
async def delete_saved_trip(
    saved_trip_id: str,
    current_user: User = Depends(get_current_user),
):
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(SavedTrip).where(
                SavedTrip.id == saved_trip_id,
                SavedTrip.user_id == current_user.id,
            )
        )
        saved_trip = result.scalar_one_or_none()

        if saved_trip is None:
            raise HTTPException(
                status_code=404,
                detail="Saved trip not found",
            )

        await db.delete(saved_trip)
        await db.commit()

    return {"message": "Saved trip deleted successfully"}


@app.get("/sessions/{session_id}/messages")
async def get_session_messages(
    session_id: str,
    current_user: User = Depends(get_current_user)
):

    session = await session_service.get_session(
        app_name=APP_NAME,
        user_id=current_user.id,
        session_id=session_id
    )

    if session is None:
        raise HTTPException(
            status_code=404,
            detail="Session not found"
        )

    messages = []

    for event in session.events:
        if event.content and event.content.parts:
            text = "".join(
                part.text
                for part in event.content.parts
                if part.text
            )

            if text:
                message = text
                trip_plan = None

                if event.author != "user":
                    display_text, json_text = split_streamed_agent_response(text)

                    if json_text:
                        try:
                            agent_response = (
                                TripPlanningResponse.model_validate_json(
                                    json_text
                                )
                            )
                            message = display_text or "Your trip plan is ready."
                            trip_plan = agent_response.model_dump(mode="json")
                        except Exception:
                            logger.warning(
                                "Could not sanitize stored assistant response",
                                exc_info=True,
                            )
                    elif text.lstrip().startswith("{"):
                        try:
                            agent_response = (
                                TripPlanningResponse.model_validate_json(text)
                            )
                            message = (
                                agent_response.clarification_question
                                or "Your trip plan is ready."
                            )
                            trip_plan = agent_response.model_dump(mode="json")
                        except Exception:
                            logger.warning(
                                "Could not sanitize stored JSON response",
                                exc_info=True,
                            )

                history_message = {
                    "role": event.author,
                    "message": message,
                }
                if event.author != "user":
                    history_message["trip_plan"] = trip_plan

                messages.append(history_message)

    return {
        "session_id": session.id,
        "messages": messages
    }

@app.delete("/sessions/{session_id}")
async def delete_session(
    session_id: str,
    current_user: User = Depends(get_current_user)
):
    # Check conversation ownership
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(Conversation).where(
                Conversation.session_id == session_id,
                Conversation.user_id == current_user.id
            )
        )

        conversation = result.scalar_one_or_none()

        if conversation is None:
            raise HTTPException(
                status_code=404,
                detail="Conversation not found"
            )

        trip_context_result = await db.execute(
            select(SavedTripContext).where(
                SavedTripContext.session_id == session_id,
                SavedTripContext.user_id == current_user.id
            )
        )
        saved_trip_context = trip_context_result.scalar_one_or_none()

        # Delete ADK session
        await session_service.delete_session(
            app_name=APP_NAME,
            user_id=current_user.id,
            session_id=session_id
        )

        # Delete conversation metadata and associated trip context
        if saved_trip_context is not None:
            await db.delete(saved_trip_context)

        await db.delete(conversation)
        await db.commit()

    return {"message": "Conversation deleted successfully"}

@app.post("/chat/stream")
async def chat_stream(
    request: ChatRequest,
    current_user: User = Depends(get_current_user)
):
    if not request.session_id:
        session = await runner.session_service.create_session(
            app_name=APP_NAME,
            user_id=current_user.id
        )
    else:
        session = await runner.session_service.get_session(
            app_name=APP_NAME,
            user_id=current_user.id,
            session_id=request.session_id
        )

        if session is None:
            raise HTTPException(
                status_code=404,
                detail="Session not found"
            )

    await save_conversation_title(
        user_id=current_user.id,
        session_id=session.id,
        message=request.message
    )

    trip_context = await get_saved_trip_context(
    user_id=current_user.id,
    session_id=session.id
)

    contextual_message = build_contextual_message(
        message=request.message,
        trip_context=trip_context
    )

    user_message = types.Content(
        role="user",
        parts=[
            types.Part.from_text(text=contextual_message)
        ]
    )

    async def generate():
        yield (
            f"event: session\n"
            f"data: {json.dumps({'session_id': session.id})}\n\n"
        )

        try:
            config = RunConfig(
                streaming_mode=StreamingMode.SSE
            )

            response_text = ""
            final_response_text = ""
            stream_buffer = ""
            json_started = False
            saw_streamed_text = False

            async for event in runner.run_async(
                user_id=current_user.id,
                session_id=session.id,
                new_message=user_message,
                run_config=config
            ):
                if (
                    getattr(event, "is_final_response", lambda: False)()
                    and event.content
                ):
                    final_response_text = "".join(
                        part.text or ""
                        for part in event.content.parts
                        if part.text
                    )

                if not (
                    event.partial
                    and event.content
                    and event.content.parts
                ):
                    continue

                has_text = any(
                    part.text for part in event.content.parts
                )

                has_function_call = any(
                    part.function_call
                    for part in event.content.parts
                )

                if has_text and not has_function_call:
                    chunk = "".join(
                        part.text or ""
                        for part in event.content.parts
                        if part.text
                    )

                    response_text += chunk
                    saw_streamed_text = True

                    stream_text, stream_buffer, json_started = (
                        extract_streamable_text(
                            chunk,
                            stream_buffer,
                            json_started,
                        )
                    )

                    if stream_text:
                        yield (
                            f"event: token\n"
                            f"data: {json.dumps({'text': stream_text})}\n\n"
                        )

            if final_response_text:
                response_text = final_response_text

                if not saw_streamed_text:
                    display_text, json_text = split_streamed_agent_response(
                        final_response_text
                    )
                    if display_text:
                        yield (
                            f"event: token\n"
                            f"data: {json.dumps({'text': display_text})}\n\n"
                        )

            if not json_started and not response_text.lstrip().startswith("{"):
                if stream_buffer:
                    yield (
                        f"event: token\n"
                        f"data: {json.dumps({'text': stream_buffer})}\n\n"
                    )

            if not response_text.strip():
                yield (
                    "event: error\n"
                    f"data: {json.dumps({'message': 'The agent did not return a response.'})}\n\n"
                )
                return

            display_text, json_text = split_streamed_agent_response(
                response_text
            )

            if not json_text and not response_text.lstrip().startswith("{"):
                yield (
                    "event: error\n"
                    f"data: {json.dumps({'message': 'The agent returned an invalid trip plan.'})}\n\n"
                )
                return

            if not json_text:
                json_text = response_text

            try:
                agent_response = TripPlanningResponse.model_validate_json(
                    json_text
                )
            except Exception as error:
                logger.warning(
                    "Agent returned an invalid trip plan",
                    exc_info=error,
                )
                yield (
                    "event: error\n"
                    f"data: {json.dumps({'message': 'The agent returned an invalid trip plan.'})}\n\n"
                )
                return

            try:
                await save_trip_context(
                    user_id=current_user.id,
                    session_id=session.id,
                    context_data=agent_response.trip_context.model_dump(
                        mode="json"
                    )
                )
            except Exception as error:
                logger.exception(
                    "Failed to persist generated trip context",
                    exc_info=error,
                )
                yield (
                    "event: error\n"
                    f"data: {json.dumps({'message': 'Trip plan was generated but could not be saved.'})}\n\n"
                )
                return

            yield (
                "event: trip\n"
                f"data: {json.dumps({'plan': agent_response.model_dump(mode='json')})}\n\n"
            )

            yield "event: done\ndata: {}\n\n"

        except Exception as error:
            logger.exception(
                "Unexpected error while streaming trip plan",
                exc_info=error,
            )
            yield (
                "event: error\n"
                f"data: {json.dumps({'message': 'Something went wrong. Please try again.'})}\n\n"
            )

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no"
        }
    )


@app.patch("/conversations/{session_id}")
async def rename_conversation(
    session_id: str,
    request: RenameConversationRequest,
    current_user: User = Depends(get_current_user)
):

    async with AsyncSessionLocal() as db:

        result = await db.execute(
            select(Conversation).where(
                Conversation.session_id == session_id,
                Conversation.user_id == current_user.id
            )
        )

        conversation = result.scalar_one_or_none()

        if conversation is None:
            raise HTTPException(
                status_code=404,
                detail="Conversation not found"
            )

        conversation.title = request.title.strip()

        await db.commit()

        return {
            "message": "Conversation renamed successfully",
            "title": conversation.title
        }


@app.get("/trips/{session_id}/context")
async def get_trip_context(
    session_id: str,
    current_user: User = Depends(get_current_user)
):
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(SavedTripContext).where(
                SavedTripContext.session_id == session_id,
                SavedTripContext.user_id == current_user.id
            )
        )

        saved_context = result.scalar_one_or_none()

        if saved_context is None:
            raise HTTPException(
                status_code=404,
                detail="Trip context not found"
            )

        return saved_context.context_data


@app.patch("/trips/{session_id}/context")
async def update_trip_context(
    session_id: str,
    request: TripContextUpdate,
    current_user: User = Depends(get_current_user)
):
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(SavedTripContext).where(
                SavedTripContext.session_id == session_id,
                SavedTripContext.user_id == current_user.id
            )
        )

        saved_context = result.scalar_one_or_none()

        if saved_context is None:
            raise HTTPException(
                status_code=404,
                detail="Trip context not found"
            )

        updates = request.model_dump(exclude_unset=True)

        updated_context = dict(saved_context.context_data)

        for key, value in updates.items():
            if isinstance(value, BaseModel):
                value = value.model_dump(mode="json")

            updated_context[key] = value

        saved_context.context_data = updated_context

        await db.commit()
        await db.refresh(saved_context)

        return {
            "message": "Trip context updated successfully",
            "context": saved_context.context_data
        }


@app.post("/trips/{session_id}/regenerate")
async def regenerate_trip(
    session_id: str,
    current_user: User = Depends(get_current_user)
):
    # 1. Verify that this session belongs to the logged-in user
    session = await runner.session_service.get_session(
        app_name=APP_NAME,
        user_id=current_user.id,
        session_id=session_id
    )

    if session is None:
        raise HTTPException(
            status_code=404,
            detail="Trip session not found"
        )

    # 2. Get the latest saved trip context
    trip_context = await get_saved_trip_context(
        user_id=current_user.id,
        session_id=session_id
    )

    if not trip_context:
        raise HTTPException(
            status_code=404,
            detail="No saved trip context found"
        )

    # 3. Build regeneration instruction using saved context
    message = """
    Regenerate the complete trip plan using the current saved trip context.
    Recalculate the budget breakdown and create a fresh day-wise itinerary.
    Use search tools wherever current travel information is required.
    """

    contextual_message = build_contextual_message(
        message=message,
        trip_context=trip_context
    )

    user_message = types.Content(
        role="user",
        parts=[
            types.Part.from_text(text=contextual_message)
        ]
    )

    # 4. Run the agent
    response_text = ""

    async for event in runner.run_async(
        user_id=current_user.id,
        session_id=session_id,
        new_message=user_message,
        app_name=APP_NAME
    ):
        if event.is_final_response() and event.content:
            response_text = "".join(
                part.text
                for part in event.content.parts
                if part.text
            )

    if not response_text:
        raise HTTPException(
            status_code=502,
            detail="Agent did not return a response"
        )

    # 5. Validate the structured response
    try:
        agent_response = TripPlanningResponse.model_validate_json(
            response_text
        )
    except Exception as error:
        logger.warning(
            "Regeneration returned an invalid trip plan",
            exc_info=error,
        )
        raise HTTPException(
            status_code=502,
            detail="Agent returned an invalid trip plan"
        ) from error

    if agent_response.status != "complete":
        raise HTTPException(
            status_code=422,
            detail=agent_response.clarification_question
        )

    # 6. Save the updated context
    try:
        await save_trip_context(
            user_id=current_user.id,
            session_id=session_id,
            context_data=agent_response.trip_context.model_dump(
                mode="json"
            )
        )
    except Exception as error:
        logger.exception(
            "Failed to persist regenerated trip context",
            exc_info=error,
        )
        raise HTTPException(
            status_code=500,
            detail="Trip plan was regenerated but could not be saved"
        ) from error

    # 7. Return regenerated trip
    return {
        "message": "Trip regenerated successfully",
        "session_id": session_id,
        "response": agent_response.model_dump(mode="json")
    }



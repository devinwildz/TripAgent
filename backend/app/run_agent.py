
import asyncio
from dotenv import load_dotenv

from google.adk.apps import App
from google.adk.runners import InMemoryRunner
from google.genai import types

from app.agents.trip_planner.agent import root_agent

load_dotenv()

APP_NAME = "trip_planner_app"
USER_ID = "user_123"


async def main():

    # 1. Create ADK App
    app = App(
        name=APP_NAME,
        root_agent=root_agent
    )

    # 2. Create Runner
    runner = InMemoryRunner(app=app)

    # 3. Create Session
    session = await runner.session_service.create_session(
        app_name=APP_NAME,
        user_id=USER_ID
    )

    print("Trip Planner is ready!")

    # 4. Send two messages in the same session
    questions = [
        "I want to plan a trip to Manali.",
        "My budget is 20000 rupees for 5 days."
    ]

    for question in questions:

        print(f"\nUser: {question}")
        print("Agent: ", end="")

        async for event in runner.run_async(
            user_id=USER_ID,
            session_id=session.id,
            new_message=types.Content(
                role="user",
                parts=[types.Part.from_text(text=question)]
            )
        ):

            if event.is_final_response():
                if event.content and event.content.parts:
                    for part in event.content.parts:
                        if part.text:
                            print(part.text)

    # 5. Close Runner
    await runner.close()


if __name__ == "__main__":
    asyncio.run(main())

import os
from pathlib import Path

from dotenv import load_dotenv


load_dotenv()

BACKEND_DIR = Path(__file__).resolve().parents[1]
DEFAULT_DATABASE_PATH = BACKEND_DIR / "trip_planner.db"

DATABASE_URL = os.getenv("DATABASE_URL") or (
    f"sqlite+aiosqlite:///{DEFAULT_DATABASE_PATH.as_posix()}"
)


def get_cors_origins() -> list[str]:
    configured_origins = os.getenv("CORS_ORIGINS", "http://localhost:3000")
    origins = [
        origin.strip()
        for origin in configured_origins.split(",")
        if origin.strip()
    ]

    if not origins:
        raise RuntimeError("CORS_ORIGINS must contain at least one origin")

    return origins


def validate_runtime_config() -> None:
    required_settings = (
        "JWT_SECRET_KEY",
        "GOOGLE_API_KEY",
        "TAVILY_API_KEY",
    )
    missing_settings = [
        setting
        for setting in required_settings
        if not os.getenv(setting, "").strip()
    ]

    if missing_settings:
        names = ", ".join(missing_settings)
        raise RuntimeError(
            f"Missing required environment variables: {names}"
        )

import pytest

from app.config import validate_runtime_config


def test_runtime_config_accepts_required_values(monkeypatch):
    monkeypatch.setenv("JWT_SECRET_KEY", "test-secret")
    monkeypatch.setenv("GOOGLE_API_KEY", "test-google-key")
    monkeypatch.setenv("TAVILY_API_KEY", "test-tavily-key")

    validate_runtime_config()


def test_runtime_config_reports_all_missing_values(monkeypatch):
    monkeypatch.delenv("JWT_SECRET_KEY", raising=False)
    monkeypatch.delenv("GOOGLE_API_KEY", raising=False)
    monkeypatch.delenv("TAVILY_API_KEY", raising=False)

    with pytest.raises(RuntimeError) as exc_info:
        validate_runtime_config()

    assert str(exc_info.value) == (
        "Missing required environment variables: "
        "JWT_SECRET_KEY, GOOGLE_API_KEY, TAVILY_API_KEY"
    )

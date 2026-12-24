from app.agents.trip_planner import tools


def test_search_web_requires_api_key(monkeypatch):
    monkeypatch.delenv("TAVILY_API_KEY", raising=False)

    result = tools.search_web("Manali attractions")

    assert result["success"] is False
    assert result["error_code"] == "missing_api_key"
    assert result["results"] == []


def test_search_web_rejects_empty_query(monkeypatch):
    monkeypatch.setenv("TAVILY_API_KEY", "test-key")

    result = tools.search_web("   ")

    assert result["success"] is False
    assert result["error_code"] == "invalid_query"
    assert result["results"] == []


def test_search_web_hides_provider_details(monkeypatch):
    monkeypatch.setenv("TAVILY_API_KEY", "test-key")

    class FailingClient:
        def __init__(self, **_kwargs):
            pass

        def search(self, **_kwargs):
            raise RuntimeError("provider-internal-detail")

    monkeypatch.setattr(tools, "TavilyClient", FailingClient)

    result = tools.search_web("Manali attractions")

    assert result["success"] is False
    assert result["error_code"] == "provider_error"
    assert result["error"] == "Web search is temporarily unavailable"
    assert "provider-internal-detail" not in result["error"]
    assert result["results"] == []


def test_transport_search_requires_origin_and_destination(monkeypatch):
    result = tools.search_transport_options("", "Manali")

    assert result["success"] is False
    assert result["error_code"] == "invalid_route"

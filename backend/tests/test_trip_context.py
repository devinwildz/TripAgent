import pytest
from pydantic import ValidationError

from app.agents.trip_planner.schemas import TripContextUpdate


def test_valid_budget_update():
    update = TripContextUpdate(
        total_budget=30000
    )

    assert update.total_budget == 30000


def test_invalid_budget_update():
    with pytest.raises(ValidationError):
        TripContextUpdate(
            total_budget=0
        )


def test_invalid_duration_update():
    with pytest.raises(ValidationError):
        TripContextUpdate(
            duration_days=0
        )


def test_invalid_travelers_update():
    with pytest.raises(ValidationError):
        TripContextUpdate(
            travelers=0
        )
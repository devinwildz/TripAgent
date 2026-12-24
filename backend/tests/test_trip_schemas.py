import pytest
from pydantic import ValidationError

from app.agents.trip_planner.schemas import (
    TripContext,
    DailyItinerary,
)


def test_valid_daily_itinerary():
    itinerary = DailyItinerary(
        day=1,
        title="Explore Mussoorie",
        activities=["Visit Mall Road", "Visit Kempty Falls"]
    )

    assert itinerary.day == 1
    assert len(itinerary.activities) == 2


def test_invalid_daily_itinerary():
    with pytest.raises(ValidationError):
        DailyItinerary(
            day=0,
            title="Go",
            activities=[]
        )


def test_invalid_trip_duration():
    with pytest.raises(ValidationError):
        TripContext(
            origin="Delhi",
            destination="Manali",
            duration_days=0,
            travelers=2,
            total_budget=20000
        )
from pydantic import BaseModel, Field, model_validator
from typing import Literal


class DailyItinerary(BaseModel):
    day: int = Field(
        ge=1,
        description="Day number, starting from 1"
    )

    title: str = Field(
        min_length=3,
        description="Title of the day"
    )

    activities: list[str] = Field(
        min_length=1,
        description="Activities planned for this day"
    )


class BudgetBreakdown(BaseModel):
    accommodation: float = Field(ge=0)
    food: float = Field(ge=0)
    transportation: float = Field(ge=0)
    activities: float = Field(ge=0)
    emergency_buffer: float = Field(ge=0)


class TransportOption(BaseModel):
    mode: str = Field(
        description="Transport mode, such as bus, train, flight or car"
    )

    provider: str | None = Field(
        default=None,
        description="Transport provider, if found"
    )

    estimated_duration: str = Field(
        description="Approximate journey duration"
    )

    estimated_fare: str | None = Field(
        default=None,
        description="Approximate fare, if reliable information is available"
    )

    booking_url: str | None = Field(
        default=None,
        description="Official booking URL, if found"
    )

    notes: str = Field(
        description="Additional travel information"
    )


class TravelPreferences(BaseModel):
    travel_style: str = Field(
        description="Travel style: budget, luxury, adventure, relaxed or family"
    )

    interests: list[str] = Field(
        default_factory=list,
        description="Interests such as nature, trekking, food, shopping or culture"
    )

    pace: str = Field(
        default="moderate",
        description="Travel pace: relaxed, moderate or packed"
    )

    accommodation_preference: str | None = Field(
        default=None,
        description="Preferred accommodation type"
    )


class TripContext(BaseModel):
    origin: str | None = None

    destination: str | None = None

    duration_days: int | None = Field(
        default=None,
        ge=1
    )

    travel_date: str | None = None

    travelers: int | None = Field(
        default=None,
        ge=1
    )

    total_budget: float | None = Field(
        default=None,
        gt=0
    )

    currency: str = "INR"

    travel_preferences: TravelPreferences | None = None

    @model_validator(mode="before")
    @classmethod
    def normalize_travel_preferences(cls, value):
        if not isinstance(value, dict):
            return value

        normalized = dict(value)
        preferences = normalized.get("travel_preferences")

        if isinstance(preferences, dict):
            normalized_preferences = dict(preferences)
            if "travel_style" not in normalized_preferences:
                normalized_preferences["travel_style"] = (
                    normalized_preferences.get("style")
                    or "balanced"
                )
            normalized["travel_preferences"] = normalized_preferences

        return normalized


class TripPlan(BaseModel):

    budget_breakdown: BudgetBreakdown = Field(
    description="Estimated category-wise budget allocation"
    )

    transport_options: list[TransportOption] = Field(
    default_factory=list,
    description="Research-based transportation options from origin to destination"
    )

    destination: str = Field(
        min_length=2,
        description="Trip destination"
    )

    duration_days: int = Field(
        ge=1,
        description="Total number of trip days"
    )

    estimated_budget: float = Field(
        ge=0,
        description="Estimated total trip budget"
    )

    currency: str = Field(
        min_length=3,
        description="Currency, for example INR"
    )

    itinerary: list[DailyItinerary] = Field(
        min_length=1,
        description="Day-wise travel itinerary"
    )

    travel_tips: list[str] = Field(
        description="Useful travel recommendations"
    )

    travel_preferences: TravelPreferences | None = Field(
    default=None,
    description="User's travel preferences"
)

    @model_validator(mode="before")
    @classmethod
    def fill_optional_output_fields(cls, value):
        if not isinstance(value, dict):
            return value

        normalized = dict(value)

        breakdown = normalized.get("budget_breakdown")
        if isinstance(breakdown, dict):
            normalized_breakdown = dict(breakdown)
            aliases = {
                "accommodation": ("stay", "lodging"),
                "food": ("meals", "dining"),
                "transportation": ("travel", "transport"),
                "activities": ("sightseeing", "experiences"),
                "emergency_buffer": ("buffer", "contingency"),
            }
            for field_name, field_aliases in aliases.items():
                if field_name in normalized_breakdown:
                    continue
                for alias in field_aliases:
                    if alias in normalized_breakdown:
                        normalized_breakdown[field_name] = (
                            normalized_breakdown[alias]
                        )
                        break

            total_budget = normalized_breakdown.get("total_budget")
            if isinstance(total_budget, (int, float)):
                missing_fields = [
                    field_name
                    for field_name in aliases
                    if field_name not in normalized_breakdown
                ]
                if missing_fields:
                    remaining_budget = max(
                        0,
                        float(total_budget)
                        - sum(
                            normalized_breakdown[field_name]
                            for field_name in aliases
                            if field_name in normalized_breakdown
                            and isinstance(
                                normalized_breakdown[field_name],
                                (int, float),
                            )
                        ),
                    )
                    share = remaining_budget / len(missing_fields)
                    for field_name in missing_fields:
                        normalized_breakdown[field_name] = share

            for alias in (
                alias
                for aliases in aliases.values()
                for alias in aliases
            ):
                normalized_breakdown.pop(alias, None)
            normalized_breakdown.pop("total_budget", None)
            normalized["budget_breakdown"] = normalized_breakdown

        transport_options = normalized.get("transport_options")
        if isinstance(transport_options, list):
            normalized["transport_options"] = [
                {
                    **option,
                    "estimated_duration": option.get(
                        "estimated_duration",
                        "Not provided",
                    ),
                    "notes": option.get("notes", "No additional notes."),
                }
                if isinstance(option, dict)
                else option
                for option in transport_options
            ]

        if "travel_tips" not in normalized:
            normalized["travel_tips"] = []

        if "estimated_budget" not in normalized:
            if isinstance(breakdown, dict):
                normalized["estimated_budget"] = sum(
                    amount
                    for amount in breakdown.values()
                    if isinstance(amount, (int, float))
                )

        if "currency" not in normalized:
            normalized["currency"] = "INR"

        itinerary = normalized.get("itinerary")
        if isinstance(itinerary, list):
            normalized_itinerary = []
            for day in itinerary:
                if not isinstance(day, dict):
                    normalized_itinerary.append(day)
                    continue

                normalized_day = dict(day)
                activities = normalized_day.get("activities")
                if isinstance(activities, list):
                    normalized_day["activities"] = [
                        cls._normalize_activity(activity)
                        for activity in activities
                    ]
                normalized_itinerary.append(normalized_day)

            normalized["itinerary"] = normalized_itinerary
            if "duration_days" not in normalized:
                normalized["duration_days"] = len(normalized_itinerary)

        preferences = normalized.get("travel_preferences")
        if isinstance(preferences, dict):
            normalized_preferences = dict(preferences)
            if "travel_style" not in normalized_preferences:
                normalized_preferences["travel_style"] = (
                    normalized_preferences.get("style")
                    or "balanced"
                )
            normalized["travel_preferences"] = normalized_preferences

        return normalized

    @staticmethod
    def _normalize_activity(activity):
        if isinstance(activity, str):
            return activity

        if not isinstance(activity, dict):
            return str(activity)

        time_slot = activity.get("time_slot")
        title = activity.get("activity") or activity.get("title")
        description = activity.get("description")

        parts = []
        if time_slot:
            parts.append(str(time_slot))
        if title:
            parts.append(str(title))
        if description:
            parts.append(str(description))

        return " - ".join(parts) or "Activity not specified"

    @model_validator(mode="after")
    def validate_itinerary(self):
        days = [item.day for item in self.itinerary]

        # No duplicate days
        if len(days) != len(set(days)):
            raise ValueError("Duplicate itinerary days are not allowed")

        # Every trip day must be included
        expected_days = list(range(1, self.duration_days + 1))

        if sorted(days) != expected_days:
            raise ValueError(
                "Itinerary must contain every day from 1 to duration_days"
            )

        # Budget allocation must match total budget
        breakdown_total = sum([
            self.budget_breakdown.accommodation,
            self.budget_breakdown.food,
            self.budget_breakdown.transportation,
            self.budget_breakdown.activities,
            self.budget_breakdown.emergency_buffer
        ])

        if abs(breakdown_total - self.estimated_budget) > 5:
            raise ValueError(
                "Budget breakdown must match the estimated total budget"
            )

        return self


class TripPlanningResponse(BaseModel):
    status: Literal["needs_clarification", "complete"]

    clarification_question: str | None = None

    trip_plan: TripPlan | None = None

    trip_context: TripContext = Field(
    default_factory=TripContext,
    description="All trip details collected from the conversation so far"
    )

    @model_validator(mode="after")
    def validate_response(self):
        if self.status == "needs_clarification":
            if not self.clarification_question:
                raise ValueError(
                    "A clarification question is required"
                )

            if self.trip_plan is not None:
                raise ValueError(
                    "Trip plan must be empty during clarification"
                )

        if self.status == "complete":
            if self.trip_plan is None:
                raise ValueError(
                    "Trip plan is required when status is complete"
                )

            if self.clarification_question is not None:
                raise ValueError(
                    "Clarification question must be empty when complete"
                )

        return self



class TripContextUpdate(BaseModel):
    origin: str | None = None
    destination: str | None = None
    duration_days: int | None = Field(default=None, ge=1)
    travel_date: str | None = None
    travelers: int | None = Field(default=None, ge=1)
    total_budget: float | None = Field(default=None, gt=0)
    currency: str | None = None
    travel_preferences: TravelPreferences | None = None

import os
import logging
from tavily import TavilyClient


logger = logging.getLogger(__name__)


def calculate_trip_budget(
    total_budget: int,
    days: int,
    travelers: int = 1
) -> dict:
    """
    Calculate an estimated trip budget breakdown.
    All amounts are in INR.
    """

    if total_budget <= 0:
        return {
            "success": False,
            "error": "Budget must be greater than zero"
        }

    if days <= 0 or travelers <= 0:
        return {
            "success": False,
            "error": "Days and travelers must be greater than zero"
        }

    categories = {
        "accommodation": 0.35,
        "food": 0.20,
        "transportation": 0.25,
        "activities": 0.10,
        "emergency_buffer": 0.10
    }

    breakdown = {
        category: round(total_budget * percentage)
        for category, percentage in categories.items()
    }

    return {
        "success": True,
        "total_budget": total_budget,
        "currency": "INR",
        "days": days,
        "travelers": travelers,
        "daily_budget": round(total_budget / days),
        "per_person_budget": round(total_budget / travelers),
        "breakdown": breakdown
    }



def get_destination_info(destination: str) -> dict:
    """
    Get basic travel information about a destination.

    Args:
        destination: Name of the travel destination.

    Returns:
        Destination information.
    """

    destinations = {
        "manali": {
            "location": "Himachal Pradesh, India",
            "popular_places": [
                "Solang Valley",
                "Hadimba Temple",
                "Old Manali",
                "Rohtang Pass"
            ],
            "activities": [
                "Paragliding",
                "River rafting",
                "Trekking",
                "Skiing"
            ]
        },
        "jaipur": {
            "location": "Rajasthan, India",
            "popular_places": [
                "Hawa Mahal",
                "Amber Fort",
                "City Palace"
            ],
            "activities": [
                "Heritage tours",
                "Shopping",
                "Photography"
            ]
        }
    }

    result = destinations.get(destination.lower())

    if result:
        return result

    return {
        "error": f"No information available for {destination}"
    }







def search_web(query: str) -> dict:
    """
    Search the web for current travel information.
    Returns relevant results with title, URL and content.
    """

    api_key = os.getenv("TAVILY_API_KEY")

    if not api_key:
        return {
            "success": False,
            "error_code": "missing_api_key",
            "error": "TAVILY_API_KEY is not configured",
            "results": []
        }

    if not query or not query.strip():
        return {
            "success": False,
            "error_code": "invalid_query",
            "error": "Search query cannot be empty",
            "results": []
        }

    try:
        client = TavilyClient(api_key=api_key)

        response = client.search(
            query=query.strip(),
            search_depth="advanced",
            max_results=5,
            include_answer=False
        )

        results = []

        for item in response.get("results", []):
            results.append({
                "title": item.get("title", ""),
                "url": item.get("url", ""),
                "content": item.get("content", ""),
                "score": item.get("score", 0)
            })

        return {
            "success": True,
            "query": query,
            "results": results
        }

    except Exception as error:
        logger.warning(
            "Tavily web search failed",
            exc_info=error,
        )
        return {
            "success": False,
            "error_code": "provider_error",
            "error": "Web search is temporarily unavailable",
            "results": []
        }


def search_transport_options(
    origin: str,
    destination: str,
    travel_date: str = "Not specified"
) -> dict:
    """
    Search transportation options between two destinations.
    Results are informational, not confirmed bookings or fares.
    """

    if not origin.strip() or not destination.strip():
        return {
            "success": False,
            "error_code": "invalid_route",
            "error": "Origin and destination are required",
            "results": []
        }

    query = (
        f"Travel options from {origin} to {destination}. "
        f"Travel date: {travel_date}. "
        "Compare train, bus, flight and road travel options, "
        "including approximate duration and official booking sources."
    )

    return search_web(query)


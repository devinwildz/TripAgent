import os
import time
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

import httpx


UNSPLASH_API_URL = "https://api.unsplash.com/search/photos"
CACHE_TTL_SECONDS = 60 * 60 * 12
_photo_cache: dict[str, tuple[float, dict[str, str] | None]] = {}


class UnsplashNotConfiguredError(Exception):
    pass


class UnsplashResponseError(Exception):
    pass


def _with_attribution_parameters(url: str) -> str:
    parsed_url = urlsplit(url)
    query = dict(parse_qsl(parsed_url.query))
    query.update(utm_source="tripplanner", utm_medium="referral")
    return urlunsplit(
        parsed_url._replace(query=urlencode(query))
    )


async def search_destination_photo(
    destination: str,
) -> dict[str, str] | None:
    access_key = (
        os.getenv("UNSPLASH_ACCESS_KEY", "").strip()
        or os.getenv("ACCESS_KEY", "").strip()
    )
    if not access_key:
        raise UnsplashNotConfiguredError

    cache_key = destination.strip().casefold()
    cached_photo = _photo_cache.get(cache_key)
    if cached_photo and cached_photo[0] > time.monotonic():
        return cached_photo[1]

    async with httpx.AsyncClient(timeout=8) as client:
        response = await client.get(
            UNSPLASH_API_URL,
            headers={
                "Authorization": f"Client-ID {access_key}",
                "Accept-Version": "v1",
            },
            params={
                "query": f"{destination} travel",
                "orientation": "landscape",
                "per_page": 1,
                "content_filter": "high",
            },
        )
        response.raise_for_status()

    try:
        payload = response.json()
    except ValueError as error:
        raise UnsplashResponseError(
            "Unsplash returned invalid JSON"
        ) from error

    results = payload.get("results") if isinstance(payload, dict) else None
    if not isinstance(results, list):
        raise UnsplashResponseError(
            "Unsplash response did not contain photo results"
        )

    photo = results[0] if results else None
    if photo is None:
        _photo_cache[cache_key] = (
            time.monotonic() + CACHE_TTL_SECONDS,
            None,
        )
        return None
    if not isinstance(photo, dict):
        raise UnsplashResponseError(
            "Unsplash returned an invalid photo result"
        )

    urls = photo.get("urls")
    user = photo.get("user")
    links = photo.get("links")
    image_url = urls.get("small") if isinstance(urls, dict) else None
    photographer_name = user.get("name") if isinstance(user, dict) else None
    photographer_url = (
        user.get("links", {}).get("html")
        if isinstance(user, dict) and isinstance(user.get("links"), dict)
        else None
    )
    photo_url = links.get("html") if isinstance(links, dict) else None

    if not all(
        isinstance(value, str) and value.strip()
        for value in (
            image_url,
            photographer_name,
            photographer_url,
            photo_url,
        )
    ):
        raise UnsplashResponseError(
            "Unsplash photo is missing required attribution data"
        )

    image_host = urlsplit(image_url).hostname
    if image_host != "images.unsplash.com":
        raise UnsplashResponseError(
            "Unsplash returned an unexpected image host"
        )
    if (
        urlsplit(image_url).scheme != "https"
        or urlsplit(photographer_url).hostname not in ("unsplash.com", "www.unsplash.com")
        or urlsplit(photo_url).hostname not in ("unsplash.com", "www.unsplash.com")
    ):
        raise UnsplashResponseError(
            "Unsplash returned an unexpected link"
        )

    result = {
        "image_url": image_url,
        "photographer_name": photographer_name,
        "photographer_url": _with_attribution_parameters(photographer_url),
        "photo_url": _with_attribution_parameters(photo_url),
        "unsplash_url": (
            "https://unsplash.com/?utm_source=tripplanner"
            "&utm_medium=referral"
        ),
    }
    _photo_cache[cache_key] = (
        time.monotonic() + CACHE_TTL_SECONDS,
        result,
    )
    return result

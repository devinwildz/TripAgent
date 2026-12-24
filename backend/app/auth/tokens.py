import asyncio
import logging
from datetime import datetime, timezone

from sqlalchemy import delete

from .models import AsyncSessionLocal, RevokedToken


logger = logging.getLogger(__name__)


async def purge_expired_revoked_tokens() -> int:
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            delete(RevokedToken).where(
                RevokedToken.expires_at <= datetime.now(timezone.utc)
            )
        )
        await db.commit()
        return result.rowcount


async def revoked_token_cleanup_worker(interval_seconds: int = 3600) -> None:
    while True:
        try:
            deleted_count = await purge_expired_revoked_tokens()

            if deleted_count:
                logger.info(
                    "Purged %s expired revoked tokens",
                    deleted_count,
                )
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("Failed to purge expired revoked tokens")

        await asyncio.sleep(interval_seconds)

"""How many requests may work at once, for everyone and for one user. Hosted mode only.

Tool endpoints run on a shared pool of 40 threads, and one ffmpeg run can last
minutes. Without a limit, one user could take every thread and every core. A request
waits for its turn here, on the event loop, before it is given a thread.
"""

import asyncio
import logging
import time
from collections import Counter
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager

from fastapi import HTTPException, Request

from app.config import settings
from app.services.auth_service import current_owner

logger = logging.getLogger(__name__)

SERVER_BUSY = "The server is busy. Try again in a minute."
USER_BUSY = "You already have several jobs running. Wait for one to finish, then try again."
#: How long a request waits for its turn, and how many may wait at once.
WAIT_SECONDS = 45
MAX_WAITING = 60
MAX_WAITING_PER_USER = 8
WAIT_STEP_SECONDS = 0.05

#: Quick reads that a page makes while its user is still choosing options.
LOOKUP_TOOLS = {
    "form-fields",
    "instagram-post-info",
    "instagram-reels-info",
    "instagram-story-info",
    "pinterest-info",
    "threads-info",
    "video-frames",
    "youtube-info",
}


class CallerLeft(HTTPException):
    """The page was closed, or lost its connection. 499 is nginx's status for it: nobody reads the reply."""

    def __init__(self):
        super().__init__(499, "The caller left.")


class WorkSlots:
    """A limit on running requests of one kind. Used from the event loop only, so it needs no lock."""

    def __init__(self, total: float, per_user: int):
        self.total = total
        self.per_user = per_user
        self._running: Counter[str] = Counter()
        #: The owner of every waiting request, in order of arrival.
        self._waiting: dict[object, str] = {}

    def _next_in_line(self) -> object | None:
        """The waiting request to start next: the user with the fewest running goes first."""
        ready = [
            ticket for ticket, owner in self._waiting.items() if self._running[owner] < self.per_user
        ]
        return min(ready, key=lambda ticket: self._running[self._waiting[ticket]], default=None)

    def _may_wait(self, owner: str) -> bool:
        """False when the queue, or this user's share of it, is already full."""
        owned = sum(waiting_owner == owner for waiting_owner in self._waiting.values())
        return len(self._waiting) <= MAX_WAITING and owned <= MAX_WAITING_PER_USER

    def _refusal(self, owner: str) -> HTTPException:
        if self._running[owner] >= self.per_user:
            refusal = HTTPException(429, USER_BUSY, {"Retry-After": "30"})
        else:
            refusal = HTTPException(503, SERVER_BUSY, {"Retry-After": "60"})
        logger.warning(
            "Work refused",
            extra={"event": "work.refused", "owner": owner, "status": refusal.status_code},
        )
        return refusal

    async def _take(self, owner: str, has_left: Callable[[], Awaitable[bool]] | None) -> None:
        """Wait for a slot and take it. Raises when none comes free in time, or the caller left."""
        ticket = object()
        self._waiting[ticket] = owner
        give_up_at = time.monotonic() + (WAIT_SECONDS if self._may_wait(owner) else 0)
        try:
            while self._running.total() >= self.total or self._next_in_line() is not ticket:
                if time.monotonic() >= give_up_at:
                    raise self._refusal(owner)
                if has_left is not None and await has_left():
                    raise CallerLeft
                await asyncio.sleep(WAIT_STEP_SECONDS)
            self._running[owner] += 1
        finally:
            del self._waiting[ticket]

    @asynccontextmanager
    async def hold(
        self, owner: str, has_left: Callable[[], Awaitable[bool]] | None = None
    ) -> AsyncIterator[None]:
        await self._take(owner, has_left)
        try:
            yield
        finally:
            self._running[owner] -= 1
            if not self._running[owner]:
                del self._running[owner]


job_slots = WorkSlots(settings.max_parallel_jobs, settings.max_parallel_jobs_per_user)
lookup_slots = WorkSlots(total=8, per_user=4)
#: Held by RequestGuard from before a file arrives until it is stored. A page sends 4 at a time.
#: No limit for everyone together: a few slow uploads would lock the others out.
upload_slots = WorkSlots(total=float("inf"), per_user=8)


async def work_slot(request: Request) -> AsyncIterator[None]:
    """Router dependency: hold a slot while a tool works. Comes after require_user."""
    owner = current_owner.get()
    parent, _, name = request.scope["path"].rpartition("/")
    if owner is None or not parent.endswith("/tools"):
        yield
        return
    slots = lookup_slots if name in LOOKUP_TOOLS else job_slots
    async with slots.hold(owner, request.is_disconnected):
        yield

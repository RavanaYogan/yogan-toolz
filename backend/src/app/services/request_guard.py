"""Checks that run before a request's body is read.

FastAPI reads the whole body before a route's dependencies run, so a check made there
comes after an upload has already reached the disk.
"""

import asyncio
from contextlib import AsyncExitStack

from fastapi import HTTPException, Request
from fastapi.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.config import settings
from app.services.auth_service import authenticate
from app.services.work_slots import CallerLeft, upload_slots

UPLOAD_PATH = "/api/v1/files/upload"
#: No route reads a body sent with these.
BODILESS_METHODS = {"GET", "HEAD", "OPTIONS"}
FOLDER_PATH = "/api/v1/tools/folder-to-zip"
#: Every other request is a JSON document. Only the list of a folder's files is long.
MAX_JSON_BYTES = 1024 * 1024
MAX_FOLDER_JSON_BYTES = 8 * 1024 * 1024
#: What the form around an uploaded file may add to it.
FORM_OVERHEAD_BYTES = 64 * 1024
MEGABYTE = 1024 * 1024
#: A phone that lost its network never says so. The site gives up after 60 seconds itself.
#: The longest silence in an upload, and all the time there is to send a JSON document.
STALLED_SECONDS = 90
STALLED = "The connection was lost while sending. Check it, then try again."


def _file_limit(request: Request) -> int | None:
    if request.query_params.get("kind") == "any":
        return settings.max_unchecked_upload_bytes
    return settings.max_upload_bytes


def _size_limit(request: Request) -> tuple[int | None, str]:
    """The most bytes this request's body may have, or None, and what to say about more."""
    path = request.scope["path"]
    if path != UPLOAD_PATH:
        limit = MAX_FOLDER_JSON_BYTES if path == FOLDER_PATH else MAX_JSON_BYTES
        return limit, "This request is too large."
    file_limit = _file_limit(request)
    if file_limit is None:
        return None, ""
    return file_limit + FORM_OVERHEAD_BYTES, f"File exceeds the {file_limit // MEGABYTE} MB limit."


def _checked_receive(
    receive: Receive, limit: int | None, too_large: str, is_upload: bool
) -> Receive:
    """`receive`, but it raises for a body that grows over `limit` or stops arriving.

    An HTTPException, because FastAPI keeps the unfinished upload open for any other error.
    """
    received = 0
    is_complete = False
    clock = asyncio.get_running_loop().time
    give_up_at = clock() + STALLED_SECONDS

    async def receive_checked() -> Message:
        nonlocal received, is_complete, give_up_at
        if is_complete:
            return await receive()
        if is_upload:
            give_up_at = clock() + STALLED_SECONDS
        try:
            async with asyncio.timeout_at(give_up_at):
                message = await receive()
        except TimeoutError as stalled:
            raise HTTPException(408, STALLED) from stalled
        if message["type"] == "http.disconnect":
            raise CallerLeft
        is_complete = not message.get("more_body", False)
        received += len(message.get("body", b""))
        if limit is not None and received > limit:
            raise HTTPException(413, too_large)
        return message

    return receive_checked


class RequestGuard:
    """Refuses a request without a valid sign-in, or one that is too big, before its body is stored."""

    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or scope["method"] in BODILESS_METHODS:
            await self.app(scope, receive, send)
            return

        if "\n" in scope["path"]:
            # The router ignores a line break at the end, so the comparisons here would miss the route.
            await JSONResponse({"detail": "Not Found"}, 404)(scope, receive, send)
            return

        request = Request(scope)
        async with AsyncExitStack() as held:
            try:
                limit, too_large = await self._admit(request, held)
            except HTTPException as refusal:
                response = JSONResponse({"detail": refusal.detail}, refusal.status_code, refusal.headers)
                await response(scope, receive, send)
                return
            is_upload = scope["path"] == UPLOAD_PATH
            await self.app(scope, _checked_receive(receive, limit, too_large, is_upload), send)

    async def _admit(self, request: Request, held: AsyncExitStack) -> tuple[int | None, str]:
        """Check the sign-in and the declared size, and take an upload's slot. Raises to refuse."""
        owner = None
        if settings.auth_required:
            owner = request.state.owner = await authenticate(request)
        limit, too_large = _size_limit(request)
        declared = request.headers.get("content-length", "")
        if limit is not None and declared.isdecimal() and int(declared) > limit:
            raise HTTPException(413, too_large)
        if owner is not None and request.scope["path"] == UPLOAD_PATH:
            await held.enter_async_context(upload_slots.hold(owner))
        return limit, too_large

import asyncio
import logging
from contextlib import asynccontextmanager, suppress

from botocore.exceptions import ClientError
from fastapi import Depends, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.v1 import admin, files, large_uploads, results, session, shares
from app.api.v1.tools import (
    archive,
    audio,
    convert,
    documents,
    edit,
    edit_more,
    forms,
    images,
    media,
    merge,
    optimize,
    pages,
    security,
    split,
)
from app.config import settings
from app.logging_config import configure_logging
from app.services.auth_service import require_user
from app.services.large_upload_service import (
    STORAGE_DOWN,
    StorageUnavailable,
    large_upload_service,
)
from app.services.request_guard import RequestGuard
from app.services.share_service import share_service
from app.services.validation_service import OutputValidationError, ValidationError
from app.services.work_slots import work_slot
from app.services.workspace_service import workspace_service

logger = logging.getLogger(__name__)

PURGE_INTERVAL_SECONDS = 300


async def _purge_loop() -> None:
    while True:
        await asyncio.sleep(PURGE_INTERVAL_SECONDS)
        try:
            await asyncio.to_thread(workspace_service.purge_expired)
            await asyncio.to_thread(share_service.purge_expired)
            await asyncio.to_thread(large_upload_service.purge_expired)
        except Exception:
            logger.exception("Workspace purge failed")


@asynccontextmanager
async def lifespan(app: FastAPI):
    configure_logging()
    workspace_service.purge_expired()
    share_service.purge_expired()
    task = asyncio.create_task(_purge_loop())
    yield
    task.cancel()
    with suppress(asyncio.CancelledError):
        await task


app = FastAPI(
    title="YOGAN-Toolz",
    version="2.1.0",
    lifespan=lifespan,
    # A hosted API does not publish its own map. Without it, /docs and /redoc are off too.
    openapi_url=None if settings.auth_required else "/openapi.json",
)

# Added before CORS, which then wraps it, so a browser can read why it was refused.
app.add_middleware(RequestGuard)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


@app.exception_handler(RequestValidationError)
async def _request_validation_error(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    """Report schema errors without echoing what was submitted.

    FastAPI's default handler replays the offending value in an "input" field.
    Request bodies here carry passwords, so the value is stripped and only the
    field location and message are returned.
    """
    detail = [
        {key: value for key, value in error.items() if key in ("type", "loc", "msg")}
        for error in exc.errors()
    ]
    return JSONResponse(status_code=422, content={"detail": detail})


@app.exception_handler(ValidationError)
async def _validation_error(request: Request, exc: ValidationError) -> JSONResponse:
    return JSONResponse(status_code=400, content={"detail": str(exc)})


@app.exception_handler(StorageUnavailable)
@app.exception_handler(ClientError)
async def _storage_error(request: Request, exc: Exception) -> JSONResponse:
    logger.error(
        "Upload storage failed",
        extra={"event": "large_upload.storage_failed", "path": request.url.path, "reason": str(exc)},
    )
    return JSONResponse(status_code=503, content={"detail": STORAGE_DOWN})


@app.exception_handler(OutputValidationError)
async def _output_error(request: Request, exc: OutputValidationError) -> JSONResponse:
    logger.error("Output validation failed", extra={"path": request.url.path})
    return JSONResponse(
        status_code=500,
        content={"detail": "Processing produced an invalid file. Please try again."},
    )


# Results authorize themselves: a download link cannot carry a bearer token.
app.include_router(results.router, prefix="/api/v1")
# A share link is opened by people without an account: the random id is the key.
app.include_router(shares.public_router, prefix="/api/v1")

for router in (
    files.router,
    large_uploads.router,
    archive.router,
    merge.router,
    split.router,
    pages.router,
    optimize.router,
    convert.router,
    documents.router,
    edit.router,
    edit_more.router,
    forms.router,
    images.router,
    media.router,
    audio.router,
    security.router,
    session.router,
    shares.router,
    admin.router,
):
    app.include_router(
        router,
        prefix="/api/v1",
        dependencies=[Depends(require_user), Depends(work_slot, scope="function")],
    )


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}

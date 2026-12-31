"""The signed-in caller's session: when an open-seat sign-in ends, and whether they are an admin."""

from fastapi import APIRouter, Request

from app.services.auth_service import is_admin, session_expiry

router = APIRouter(prefix="/session", tags=["session"])


@router.get("")
def read_session(request: Request) -> dict[str, int | bool | None]:
    """Epoch second the sign-in ends, so the site can sign out on time (None: no limit),
    and whether the admin-only tools are open to this user."""
    return {"expires_at": session_expiry(request), "admin": is_admin()}

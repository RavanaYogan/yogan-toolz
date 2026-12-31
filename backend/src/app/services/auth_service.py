"""Hosted-mode identity: who is calling, and which files are theirs.

Off unless `auth_required` is set. Then every /api/v1 request carries a
Supabase access token, and the verified user id becomes the owner that
file_service stamps on uploads and results and checks on every read.

The owner travels in a context variable rather than through every endpoint.
`require_user` is async on purpose: it runs in the request's own task, so the
value it sets is copied into the threadpool that runs the sync endpoints.

Downloads cannot carry a header when the browser follows a link or loads a
preview, so a result can also be fetched with a short-lived signed token that
names the result and its owner.
"""

import asyncio
import hashlib
import hmac
import json
import logging
import os
import secrets
import threading
import time
from collections import defaultdict, deque
from contextvars import ContextVar
from functools import lru_cache

import jwt
from fastapi import HTTPException, Request

from app.config import settings
from app.services.people_service import people_registry

logger = logging.getLogger(__name__)

SIGN_IN_REQUIRED = "Sign in to use this tool."
NOT_INVITED = "This account does not have access yet. Ask the site owner for an invite."
EMAIL_UNCONFIRMED = "Confirm your email address first, with the link in the email you were sent."
TOO_MANY_REQUESTS = "Too many requests. Wait a minute and try again."
RATE_WINDOW_SECONDS = 60

#: The verified user id for the request in flight. None when auth is off.
current_owner: ContextVar[str | None] = ContextVar("current_owner", default=None)
#: The signed-in user's email when it can be trusted for admin rights, else None.
current_admin_email: ContextVar[str | None] = ContextVar("current_admin_email", default=None)

_generated_download_secret = secrets.token_urlsafe(32)


@lru_cache(maxsize=4)
def _jwks_client(jwks_url: str) -> jwt.PyJWKClient:
    return jwt.PyJWKClient(jwks_url, cache_keys=True)


def _issuer() -> str:
    return f"{(settings.supabase_url or '').rstrip('/')}/auth/v1"


class AccessDenied(Exception):
    """A valid sign-in whose email is not on the invite list."""

    detail = NOT_INVITED


class EmailUnconfirmed(AccessDenied):
    """A valid sign-in whose email Supabase marks as not verified."""

    detail = EMAIL_UNCONFIRMED


class SeatExpired(Exception):
    """An open-seat sign-in older than seat_hours: the user must sign in again."""


def _signed_in_at(claims: dict) -> float:
    """When the session behind a token was signed in, from Supabase's amr claim.

    Refreshed tokens keep it, so it only moves on a real sign-in. 0 when absent.
    """
    timestamps = [
        entry.get("timestamp", 0)
        for entry in claims.get("amr") or []
        if isinstance(entry, dict) and isinstance(entry.get("timestamp"), (int, float))
    ]
    return float(max(timestamps, default=0))


def _email_matches(email: str, entries: list[str]) -> bool:
    email = email.strip().lower()
    for entry in entries:
        entry = entry.strip().lower()
        if entry.startswith("@") and email.endswith(entry):
            return True
        if email == entry:
            return True
    return False


def email_allowed(email: str | None) -> bool:
    """True when invites are off, or the email matches an address or @domain entry."""
    if not settings.allowed_emails:
        return True
    if not email:
        return False
    return _email_matches(email, settings.allowed_emails)


def _stored_seat(seat: dict | str) -> dict:
    """A seat record from seats.json. Older formats hold no sign-in time, so count as ended."""
    if isinstance(seat, dict) and "signed_in_at" in seat:
        return seat
    email = seat.get("email") if isinstance(seat, dict) else seat
    return {"email": email, "signed_in_at": 0}


class SeatRegistry:
    """Open seats beyond the invite list, first come, first served, kept on disk."""

    def __init__(self):
        self._lock = threading.Lock()
        self._holders: dict[str, dict] | None = None

    def _load(self) -> dict[str, dict]:
        if self._holders is None:
            try:
                stored = json.loads(settings.seat_file.read_text())
            except FileNotFoundError:
                stored = {}
            self._holders = {owner: _stored_seat(seat) for owner, seat in stored.items()}
        return self._holders

    def _save(self, holders: dict[str, dict]) -> None:
        settings.seat_file.parent.mkdir(parents=True, exist_ok=True)
        staging = settings.seat_file.with_suffix(".tmp")
        descriptor = os.open(staging, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(descriptor, "w") as handle:
            json.dump(holders, handle, indent=1)
        os.replace(staging, settings.seat_file)

    def admit(self, owner: str, email: str | None, signed_in_at: float) -> bool:
        """True when this sign-in holds a live seat, or takes one of those still free.

        Raises SeatExpired once seat_hours have passed since this sign-in.
        """
        if settings.open_seats <= 0 or not email:
            return False
        if settings.seat_emails and not _email_matches(email, settings.seat_emails):
            return False
        now = time.time()
        if now >= sign_in_end(signed_in_at):
            raise SeatExpired(owner)
        with self._lock:
            holders = self._load()
            seat = holders.get(owner)
            if seat is not None and now < sign_in_end(seat["signed_in_at"]):
                if signed_in_at > seat["signed_in_at"]:
                    holders = {**holders, owner: {**seat, "signed_in_at": int(signed_in_at)}}
                    self._save(holders)
                    self._holders = holders
                return True
            seats_used = sum(
                1
                for holder, held in holders.items()
                if holder != owner and now < sign_in_end(held["signed_in_at"])
            )
            if seats_used >= settings.open_seats:
                return False
            holders = {
                **holders,
                owner: {"email": email.strip().lower(), "signed_in_at": int(signed_in_at)},
            }
            self._save(holders)
            self._holders = holders
        logger.info(
            "Open seat taken",
            extra={"event": "auth.seat_taken", "owner": owner, "seats_used": seats_used + 1},
        )
        return True

    def reset(self) -> None:
        with self._lock:
            self._holders = None


seat_registry = SeatRegistry()


def sign_in_end(signed_in_at: float) -> float:
    """When an open-seat sign-in made at signed_in_at stops working."""
    if settings.seat_hours <= 0:
        return float("inf")
    return signed_in_at + settings.seat_hours * 3600


def session_expiry(request: Request) -> int | None:
    """Epoch second the caller's sign-in ends, or None for invited users or no limit.

    Reads the bearer token without checking it: call only after require_user has.
    """
    _, _, token = request.headers.get("authorization", "").partition(" ")
    if not settings.auth_required or not token or settings.seat_hours <= 0:
        return None
    claims = jwt.decode(token.strip(), options={"verify_signature": False})
    if email_allowed(claims.get("email")) or people_registry.role(_admin_email(claims)):
        return None
    return int(sign_in_end(_signed_in_at(claims)))


def verify_access_token(token: str) -> str:
    """Return the user id in a Supabase access token.

    Raises jwt.PyJWTError for a bad token, AccessDenied for an uninvited or unconfirmed
    email and SeatExpired when an open-seat sign-in has run out.
    """
    return verified_user(token)[0]


#: OAuth sign-ins whose provider has checked the email address.
VERIFYING_PROVIDERS = frozenset({"google", "github"})


def _admin_email(claims: dict) -> str | None:
    """The email to check against the admin list: only one known to be the user's.

    Supabase marks an email verified once its link is clicked, and Google and GitHub
    only hand over addresses they have checked. Anything else is not trusted with
    admin rights, even where the invite list would let it in.
    """
    email = str(claims.get("email") or "").strip().lower()
    verified = (claims.get("user_metadata") or {}).get("email_verified") is True
    provider = str((claims.get("app_metadata") or {}).get("provider") or "")
    return email if email and (verified or provider in VERIFYING_PROVIDERS) else None


def verified_user(token: str) -> tuple[str, str | None]:
    """The user id in a Supabase access token, and its email when it can be trusted for admin.

    Raises as verify_access_token.
    """
    if settings.supabase_jwt_secret:
        key = settings.supabase_jwt_secret
        algorithms = ["HS256"]
    else:
        if not settings.supabase_url:
            raise jwt.InvalidTokenError("No Supabase project configured.")
        key = _jwks_client(f"{_issuer()}/.well-known/jwks.json").get_signing_key_from_jwt(
            token
        )
        algorithms = ["RS256", "ES256"]

    claims = jwt.decode(
        token,
        key,
        algorithms=algorithms,
        audience="authenticated",
        issuer=_issuer(),
        options={"require": ["exp", "sub"]},
    )
    email = claims.get("email")
    # What protects the invite list is Supabase's "Confirm email" setting. With it off,
    # Supabase marks every address as verified, and this check finds nothing.
    if (claims.get("user_metadata") or {}).get("email_verified") is False:
        raise EmailUnconfirmed(claims["sub"])
    trusted = _admin_email(claims)
    # Someone on the people list is in, as if invited, before any seat is taken.
    if (
        not email_allowed(email)
        and people_registry.role(trusted) is None
        and not seat_registry.admit(claims["sub"], email, _signed_in_at(claims))
    ):
        raise AccessDenied(claims["sub"])
    return claims["sub"], trusted


def bearer_owner(request: Request) -> str | None:
    """The user id from a valid Authorization header, or None.

    Raises AccessDenied or SeatExpired from verify_access_token.
    """
    header = request.headers.get("authorization", "")
    scheme, _, token = header.partition(" ")
    if scheme.lower() != "bearer" or not token:
        return None
    try:
        owner, email = verified_user(token.strip())
    except jwt.PyJWTError as exc:
        logger.info(
            "Access token rejected",
            extra={"event": "auth.rejected", "reason": type(exc).__name__},
        )
        return None
    request.state.admin_email = email
    return owner


class RateLimiter:
    """Sliding one-minute window per user, in memory. One API instance only."""

    def __init__(self):
        self._lock = threading.Lock()
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._cleaned_at = 0.0

    def _drop_idle(self, now: float) -> None:
        """Forget users with no request in the last window, once per window."""
        if now - self._cleaned_at < RATE_WINDOW_SECONDS:
            return
        self._cleaned_at = now
        for owner in [
            owner
            for owner, hits in self._hits.items()
            if not hits or hits[-1] <= now - RATE_WINDOW_SECONDS
        ]:
            del self._hits[owner]

    def allow(self, owner: str, limit: int) -> bool:
        now = time.monotonic()
        with self._lock:
            self._drop_idle(now)
            hits = self._hits[owner]
            while hits and hits[0] <= now - RATE_WINDOW_SECONDS:
                hits.popleft()
            if len(hits) >= limit:
                return False
            hits.append(now)
            return True

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


rate_limiter = RateLimiter()


async def authenticate(request: Request) -> str:
    """The signed-in user's id. Raises HTTPException when there is none, or for too many requests."""
    # JWKS lookups can hit the network on a key refresh; keep them off the loop.
    try:
        owner = await asyncio.to_thread(bearer_owner, request)
    except AccessDenied as denied:
        logger.warning(
            "Uninvited account refused",
            extra={"event": "auth.not_invited", "owner": str(denied)},
        )
        raise HTTPException(status_code=403, detail=denied.detail) from denied
    except SeatExpired as expired:
        logger.info(
            "Open-seat sign-in ended",
            extra={"event": "auth.seat_expired", "owner": str(expired)},
        )
        raise HTTPException(
            status_code=401,
            detail=SIGN_IN_REQUIRED,
            headers={"WWW-Authenticate": "Bearer"},
        ) from expired
    if owner is None:
        raise HTTPException(
            status_code=401,
            detail=SIGN_IN_REQUIRED,
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not rate_limiter.allow(owner, settings.rate_limit_per_minute):
        logger.warning(
            "Rate limit hit", extra={"event": "auth.rate_limited", "owner": owner}
        )
        raise HTTPException(status_code=429, detail=TOO_MANY_REQUESTS)
    return owner


async def require_user(request: Request) -> None:
    """Router dependency: in hosted mode, insist on a signed-in, unthrottled user.

    RequestGuard has already checked a request that carries a body.
    """
    if not settings.auth_required:
        current_owner.set(None)
        current_admin_email.set(None)
        return
    current_owner.set(getattr(request.state, "owner", None) or await authenticate(request))
    current_admin_email.set(getattr(request.state, "admin_email", None))


ADMINS_ONLY = "This tool is for admins only."


def is_admin() -> bool:
    """True for a signed-in admin, and for everyone when no sign-in is required (your own computer).

    Admins are the owners in admin_emails and whoever an admin made one on the people list.
    """
    if not settings.auth_required:
        return True
    return people_registry.role(current_admin_email.get()) == "admin"


def require_admin() -> None:
    """Refuse anyone but an admin, with 403."""
    if not is_admin():
        logger.warning(
            "Admin tool refused",
            extra={"event": "auth.not_admin", "owner": current_owner.get()},
        )
        raise HTTPException(status_code=403, detail=ADMINS_ONLY)


def _download_secret() -> bytes:
    return (settings.download_token_secret or _generated_download_secret).encode()


def _signature(result_id: str, owner: str | None, expiry: int) -> str:
    message = f"{result_id}:{owner}:{expiry}".encode()
    return hmac.new(_download_secret(), message, hashlib.sha256).hexdigest()


def download_token(result_id: str) -> str | None:
    """A link token for the current owner's result. None when auth is off."""
    if not settings.auth_required:
        return None
    expiry = int(time.time()) + settings.workspace_ttl_seconds
    return f"{expiry}.{_signature(result_id, current_owner.get(), expiry)}"


def verify_download_token(result_id: str, owner: str | None, token: str) -> bool:
    expiry_text, _, signature = token.partition(".")
    try:
        expiry = int(expiry_text)
    except ValueError:
        return False
    if expiry < time.time():
        return False
    return hmac.compare_digest(signature, _signature(result_id, owner, expiry))

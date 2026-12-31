from pathlib import Path

from pydantic import AliasChoices, Field, SecretStr
from pydantic_settings import BaseSettings


def _default_workspace() -> Path:
    """Keep documents out of /tmp, which every user on the box can list."""
    return Path.home() / ".local" / "share" / "yogan-toolz" / "workspace"


class Settings(BaseSettings):
    workspace_root: Path = _default_workspace()
    workspace_ttl_seconds: int = 900
    max_upload_bytes: int = 100 * 1024 * 1024
    cors_origins: list[str] = ["http://localhost:3000"]

    #: Where the audit trail is written. Created 0600. None logs to stdout only.
    audit_log_file: Path | None = _default_workspace().parent / "audit.log"

    #: Off by default: a filename like "Q4_Redundancies.pdf" is itself sensitive,
    #: and logs get copied around. When off, logs carry a short digest instead.
    log_filenames: bool = False

    #: Hosted mode. Off by default, so a self-hosted install needs no account:
    #: on, every /api/v1 request must carry a Supabase access token, and each
    #: user only ever sees the files they uploaded.
    auth_required: bool = False
    #: The Supabase project URL, e.g. https://abcd.supabase.co. Tokens must be
    #: issued by it, and its JWKS endpoint verifies them.
    supabase_url: str | None = None
    #: Legacy HS256 JWT secret. When unset, tokens are verified against the
    #: project's published signing keys instead.
    supabase_jwt_secret: str | None = None
    #: Requests per user per minute in hosted mode. Downloads do not count.
    rate_limit_per_minute: int = 60
    #: Tool runs at once, for everyone and for one signed-in user. The rest wait their turn.
    max_parallel_jobs: int = Field(default=4, ge=1)
    max_parallel_jobs_per_user: int = Field(default=2, ge=1)
    #: The Pinterest and Instagram downloaders are the only networked tools.
    #: One flag turns them all off. YOGAN_ENABLE_YOUTUBE is still read so
    #: existing deployments keep their setting.
    enable_downloads: bool = Field(
        default=True,
        validation_alias=AliasChoices("YOGAN_ENABLE_DOWNLOADS", "YOGAN_ENABLE_YOUTUBE"),
    )
    #: Cap for kind=any uploads (Folder to ZIP). None keeps them unlimited,
    #: which only makes sense on your own machine.
    max_unchecked_upload_bytes: int | None = None
    #: Cloudflare R2, for videos over max_upload_bytes: the browser sends them
    #: there in parts. All four are needed; without them such videos are refused.
    r2_endpoint_url: str | None = None
    r2_bucket: str | None = None
    r2_access_key_id: str | None = None
    r2_secret_access_key: SecretStr | None = None
    large_video_max_bytes: int = 500 * 1024 * 1024
    #: The Cloudflare Worker in cloudflare/pinterest-relay.js, so the browser gets a
    #: pin's video from there and not from this server. Both are needed.
    pinterest_relay_url: str | None = None
    pinterest_relay_secret: SecretStr | None = None
    #: Tools with their own limit, by slug, as JSON:
    #: YOGAN_LARGE_VIDEO_TOOL_LIMITS='{"compress-video": 314572800}'.
    #: Reverse holds every frame in memory, so it stays at the ordinary limit.
    large_video_tool_limits: dict[str, int] = {"reverse-video": 100 * 1024 * 1024}
    #: Most pages one OCR PDF run will recognise, at about 3 s a page on a laptop
    #: CPU. None means 30 in hosted mode, so one request cannot hold a small
    #: server for minutes, and no limit on your own machine.
    ocr_max_pages: int | None = None
    #: Signs short-lived download links. A random one is made at startup when
    #: unset, which only invalidates links that were live during a restart.
    download_token_secret: str | None = None
    #: Invite-only access in hosted mode. Empty lets every signed-in user in.
    #: Entries are exact addresses or "@domain.com" for a whole domain, given as
    #: a JSON list: YOGAN_ALLOWED_EMAILS='["a@x.com", "@team.org"]'.
    allowed_emails: list[str] = []
    #: Seats beyond allowed_emails, taken first come, first served, for emails
    #: matching seat_emails (same format; empty means any). 0 turns them off.
    open_seats: int = 0
    seat_emails: list[str] = []
    #: Hours an open-seat sign-in lasts, counted from the sign-in. After that the
    #: user must sign in again and takes a fresh seat if one is free. 0: no limit.
    seat_hours: int = 24
    #: Who holds an open seat, so seats survive restarts. Created 0600.
    seat_file: Path = _default_workspace().parent / "seats.json"
    #: Hosted mode: the owners, always admins. Admins may use the admin-only tools
    #: (YouTube download and Instagram Story download) and manage people_file from
    #: the site. Exact addresses only, as a JSON list:
    #: YOGAN_ADMIN_EMAILS='["a@x.com", "b@y.com"]'. Kept on the server, never in the
    #: site. Without sign-in (on your own computer) every tool is open.
    admin_emails: list[str] = []
    #: Who admins have made a normal user or an admin from the site. Created 0600.
    people_file: Path = _default_workspace().parent / "people.json"
    #: Instagram Story download signs in with this cookies.txt (Netscape format) from
    #: an Instagram account. Unset turns the tool off. Read only for that tool, and
    #: copied first, so yt-dlp never writes to it.
    instagram_cookies_file: Path | None = None

    model_config = {"env_prefix": "YOGAN_"}


settings = Settings()

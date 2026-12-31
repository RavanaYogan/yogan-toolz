"""Admin-only tools: YouTube download and Instagram Story download.

Hosted mode signs every request in. Admins are the addresses in YOGAN_ADMIN_EMAILS,
and only when the token shows the address is the user's own. YouTube to MP3 stays
open to every signed-in user. Hermetic: the lookups are stubbed.
"""

import json
import time
from pathlib import Path

import jwt
import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.main import app
from app.services import auth_service, social_video_service, youtube_service
from app.services.validation_service import ValidationError

SUPABASE_URL = "https://example.supabase.co"
JWT_SECRET = "test-secret-that-is-at-least-32-bytes-long"
ADMIN = "boss@example.com"
VIDEO = "https://www.youtube.com/watch?v=abcdefghijk"
STORY = "https://www.instagram.com/stories/someone/3456789012345678901/"


def _headers(email: str | None, *, verified: bool | None = True, provider: str = "email") -> dict:
    claims = {
        "sub": f"user-{email}",
        "aud": "authenticated",
        "iss": f"{SUPABASE_URL}/auth/v1",
        "exp": int(time.time()) + 3600,
        "app_metadata": {"provider": provider},
        "user_metadata": {} if verified is None else {"email_verified": verified},
    }
    if email:
        claims["email"] = email
    return {"Authorization": f"Bearer {jwt.encode(claims, JWT_SECRET, algorithm='HS256')}"}


@pytest.fixture
def hosted(monkeypatch):
    monkeypatch.setattr(settings, "auth_required", True)
    monkeypatch.setattr(settings, "supabase_url", SUPABASE_URL)
    monkeypatch.setattr(settings, "supabase_jwt_secret", JWT_SECRET)
    monkeypatch.setattr(settings, "download_token_secret", "download-secret")
    monkeypatch.setattr(settings, "admin_emails", [ADMIN, "Second@Example.com"])
    auth_service.rate_limiter.reset()
    yield
    auth_service.rate_limiter.reset()


@pytest.fixture
def client(workspace):
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def lookups_reached(monkeypatch):
    """Every lookup stops with a 400 that says it was reached, so no network is needed."""

    def reached(*args, **kwargs):
        raise ValidationError("lookup reached")

    monkeypatch.setattr(youtube_service, "probe", reached)
    monkeypatch.setattr(social_video_service, "probe_post", reached)


# --- Who is an admin ---


@pytest.mark.parametrize(
    "headers, admin",
    [
        (_headers(ADMIN), True),
        (_headers("BOSS@example.com"), True),
        (_headers("second@example.com"), True),
        (_headers(ADMIN, verified=None, provider="google"), True),
        (_headers(ADMIN, verified=None, provider="github"), True),
        # An address nobody has shown to be theirs is never an admin.
        (_headers(ADMIN, verified=None), False),
        (_headers("someone@example.com"), False),
        (_headers(None), False),
    ],
)
def test_the_session_says_who_is_an_admin(hosted, client, headers, admin):
    response = client.get("/api/v1/session", headers=headers)

    assert response.status_code == 200
    assert response.json()["admin"] is admin


def test_a_domain_entry_makes_nobody_an_admin(hosted, client, monkeypatch):
    monkeypatch.setattr(settings, "admin_emails", ["@example.com"])

    assert client.get("/api/v1/session", headers=_headers(ADMIN)).json()["admin"] is False


def test_everyone_is_an_admin_without_sign_in(client):
    assert client.get("/api/v1/session").json()["admin"] is True


# --- What each tool lets in ---


@pytest.mark.parametrize(
    "path, body",
    [
        ("youtube-download", {"url": VIDEO, "height": 1080}),
        ("instagram-story-info", {"url": STORY}),
        ("instagram-story-download", {"url": STORY}),
    ],
)
def test_admin_tools_refuse_other_users(hosted, client, lookups_reached, path, body):
    response = client.post(f"/api/v1/tools/{path}", json=body, headers=_headers("someone@example.com"))

    assert response.status_code == 403
    assert response.json() == {"detail": auth_service.ADMINS_ONLY}


@pytest.mark.parametrize(
    "path, body",
    [
        ("youtube-download", {"url": VIDEO, "height": 1080}),
        ("instagram-story-info", {"url": STORY}),
        ("instagram-story-download", {"url": STORY}),
    ],
)
def test_admin_tools_let_admins_in(hosted, client, lookups_reached, path, body):
    response = client.post(f"/api/v1/tools/{path}", json=body, headers=_headers(ADMIN))

    assert response.status_code == 400
    assert response.json() == {"detail": "lookup reached"}


@pytest.mark.parametrize(
    "path, body",
    [("youtube-info", {"url": VIDEO}), ("youtube-mp3", {"url": VIDEO, "kbps": 320})],
)
def test_youtube_to_mp3_is_open_to_every_signed_in_user(hosted, client, lookups_reached, path, body):
    response = client.post(f"/api/v1/tools/{path}", json=body, headers=_headers("someone@example.com"))

    assert response.json() == {"detail": "lookup reached"}


def test_youtube_to_mp3_still_needs_a_sign_in(hosted, client, lookups_reached):
    response = client.post("/api/v1/tools/youtube-mp3", json={"url": VIDEO})

    assert response.status_code == 401


# --- Story links and the Instagram sign-in ---


@pytest.mark.parametrize(
    "url",
    [
        STORY,
        "https://www.instagram.com/stories/someone/",
        "https://instagram.com/stories/highlights/18090946048123978/",
    ],
)
def test_story_links_are_accepted(url):
    assert social_video_service.validate_story_url(url).startswith("https://")


@pytest.mark.parametrize(
    "url, message",
    [
        ("https://www.instagram.com/p/abc/", "not an Instagram Story link"),
        ("https://www.instagram.com/stories/highlights/", "not an Instagram Story link"),
        ("https://instagram.com.evil.test/stories/someone/1/", "Only Instagram links"),
    ],
)
def test_other_links_are_not_stories(url, message):
    with pytest.raises(ValidationError, match=message):
        social_video_service.validate_story_url(url)


def test_stories_are_off_until_the_server_has_instagram_cookies(monkeypatch):
    monkeypatch.setattr(settings, "instagram_cookies_file", None)

    with pytest.raises(ValidationError, match="not set up"):
        social_video_service.probe_post(STORY, story=True)


class FakeYDL:
    options: dict = {}
    cookies_seen = ""

    def __init__(self, options):
        type(self).options = options

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        # yt-dlp writes its cookie jar back to the file it was given.
        Path(type(self).options["cookiefile"]).write_text("rewritten")
        return False

    def urlopen(self, request):
        raise AssertionError("The stand-in never opens an address.")

    def extract_info(self, url, download=False):
        type(self).cookies_seen = Path(type(self).options["cookiefile"]).read_text()
        return {
            "title": "Story by someone",
            "uploader": "Some One",
            "_type": "playlist",
            "entries": [
                {"formats": [{"url": "https://scontent.cdninstagram.com/v/1.mp4", "height": 1280, "width": 720}]},
            ],
        }


def test_stories_sign_in_with_a_copy_of_the_cookies(tmp_path, monkeypatch):
    import yt_dlp

    cookies = tmp_path / "instagram-cookies.txt"
    cookies.write_text("# Netscape HTTP Cookie File\n")
    monkeypatch.setattr(settings, "instagram_cookies_file", cookies)
    monkeypatch.setattr(yt_dlp, "YoutubeDL", FakeYDL)
    monkeypatch.setattr(social_video_service, "_peek", lambda url: (1000, 5))
    social_video_service._kept_metadata.clear()

    info = social_video_service.probe_post(STORY, story=True)

    assert [item.kind for item in info.items] == ["video"]
    assert FakeYDL.options["allowed_extractors"] == [social_video_service.STORY_EXTRACTOR]
    assert FakeYDL.cookies_seen.startswith("# Netscape")
    assert FakeYDL.options["cookiefile"] != str(cookies)
    assert cookies.read_text() == "# Netscape HTTP Cookie File\n"


def test_the_story_extractor_name_exists_in_yt_dlp():
    from yt_dlp.extractor import gen_extractor_classes

    names = {extractor.IE_NAME.lower() for extractor in gen_extractor_classes()}
    assert social_video_service.STORY_EXTRACTOR in names


@pytest.mark.parametrize(
    "error, expected",
    [
        ("You need to log in to access this content", "sign-in"),
        ("This content is unreachable", "sign-in"),
        ("HTTP Error 404: Not Found", "Stories last 24 hours"),
        ("something else", "could not be read"),
    ],
)
def test_story_failures_become_readable(error, expected):
    assert expected in str(social_video_service._story_error(Exception(error)))


# --- Manage people: admins name normal users and admins ---

PEOPLE = "/api/v1/admin/people"


def test_only_admins_see_or_change_the_people_list(hosted, client):
    someone = _headers("someone@example.com")

    assert client.get(PEOPLE, headers=someone).status_code == 403
    assert client.put(PEOPLE, json={"email": "a@example.com", "role": "admin"}, headers=someone).status_code == 403
    assert client.post(f"{PEOPLE}/remove", json={"email": "a@example.com"}, headers=someone).status_code == 403
    assert client.get(PEOPLE).status_code == 401


def test_owners_are_listed_and_cannot_be_changed_from_the_site(hosted, client):
    listed = client.get(PEOPLE, headers=_headers(ADMIN)).json()

    assert listed == {
        "people": [
            {"email": ADMIN, "role": "admin", "owner": True},
            {"email": "second@example.com", "role": "admin", "owner": True},
        ],
        "you": ADMIN,
    }
    for call in (
        lambda: client.put(PEOPLE, json={"email": "Second@Example.com", "role": "user"}, headers=_headers(ADMIN)),
        lambda: client.post(f"{PEOPLE}/remove", json={"email": "second@example.com"}, headers=_headers(ADMIN)),
    ):
        response = call()
        assert response.status_code == 400
        assert "YOGAN_ADMIN_EMAILS" in response.json()["detail"]


def test_an_admin_made_on_the_site_is_an_admin(hosted, client):
    newcomer = _headers("new@example.com")
    assert client.get("/api/v1/session", headers=newcomer).json()["admin"] is False

    response = client.put(PEOPLE, json={"email": " New@Example.com ", "role": "admin"}, headers=_headers(ADMIN))

    assert response.status_code == 200
    assert {"email": "new@example.com", "role": "admin", "owner": False} in response.json()["people"]
    assert client.get("/api/v1/session", headers=newcomer).json()["admin"] is True
    # The new admin can manage people too, and set others back to normal users.
    client.put(PEOPLE, json={"email": "third@example.com", "role": "admin"}, headers=newcomer)
    demoted = client.put(PEOPLE, json={"email": "third@example.com", "role": "user"}, headers=newcomer)
    assert {"email": "third@example.com", "role": "user", "owner": False} in demoted.json()["people"]
    assert client.get("/api/v1/session", headers=_headers("third@example.com")).json()["admin"] is False


def test_a_normal_user_on_the_list_gets_no_admin_tools(hosted, client, lookups_reached):
    client.put(PEOPLE, json={"email": "user@example.com", "role": "user"}, headers=_headers(ADMIN))

    response = client.post(
        "/api/v1/tools/youtube-download",
        json={"url": VIDEO, "height": 1080},
        headers=_headers("user@example.com"),
    )

    assert response.status_code == 403


def test_an_unconfirmed_address_on_the_list_is_not_an_admin(hosted, client):
    client.put(PEOPLE, json={"email": "new@example.com", "role": "admin"}, headers=_headers(ADMIN))

    session = client.get("/api/v1/session", headers=_headers("new@example.com", verified=None))

    assert session.json()["admin"] is False


def test_admins_cannot_change_their_own_access(hosted, client):
    client.put(PEOPLE, json={"email": "new@example.com", "role": "admin"}, headers=_headers(ADMIN))
    newcomer = _headers("new@example.com")

    demote = client.put(PEOPLE, json={"email": "new@example.com", "role": "user"}, headers=newcomer)
    remove = client.post(f"{PEOPLE}/remove", json={"email": "new@example.com"}, headers=newcomer)

    assert demote.status_code == remove.status_code == 400
    assert "your own access" in demote.json()["detail"]
    assert client.get("/api/v1/session", headers=newcomer).json()["admin"] is True


def test_removing_someone_takes_their_role_away(hosted, client):
    client.put(PEOPLE, json={"email": "new@example.com", "role": "admin"}, headers=_headers(ADMIN))

    response = client.post(f"{PEOPLE}/remove", json={"email": "NEW@example.com"}, headers=_headers(ADMIN))

    assert response.status_code == 200
    assert [person["email"] for person in response.json()["people"]] == [ADMIN, "second@example.com"]
    assert client.get("/api/v1/session", headers=_headers("new@example.com")).json()["admin"] is False
    again = client.post(f"{PEOPLE}/remove", json={"email": "new@example.com"}, headers=_headers(ADMIN))
    assert again.status_code == 400


@pytest.mark.parametrize("email", ["@example.com", "not-an-address", "a@b", "two@example.com three@example.com", ""])
def test_only_full_addresses_go_on_the_list(hosted, client, email):
    response = client.put(PEOPLE, json={"email": email, "role": "user"}, headers=_headers(ADMIN))

    assert response.status_code == 400
    assert "full email address" in response.json()["detail"]


def test_only_the_two_roles_exist(hosted, client):
    response = client.put(PEOPLE, json={"email": "a@example.com", "role": "owner"}, headers=_headers(ADMIN))

    assert response.status_code == 422


def test_the_list_lets_its_people_in_on_an_invite_only_site(hosted, client, monkeypatch):
    monkeypatch.setattr(settings, "allowed_emails", [ADMIN])
    guest = _headers("guest@example.com")
    assert client.get("/api/v1/session", headers=guest).status_code == 403

    client.put(PEOPLE, json={"email": "guest@example.com", "role": "user"}, headers=_headers(ADMIN))

    assert client.get("/api/v1/session", headers=guest).json() == {"expires_at": None, "admin": False}
    client.post(f"{PEOPLE}/remove", json={"email": "guest@example.com"}, headers=_headers(ADMIN))
    assert client.get("/api/v1/session", headers=guest).status_code == 403


def test_the_list_survives_a_restart_and_is_private(hosted, client):
    from app.services.people_service import people_registry

    client.put(PEOPLE, json={"email": "new@example.com", "role": "admin"}, headers=_headers(ADMIN))
    people_registry.reset()

    assert client.get("/api/v1/session", headers=_headers("new@example.com")).json()["admin"] is True
    # Owners stay in the server setting, never in the file.
    assert list(json.loads(settings.people_file.read_text())) == ["new@example.com"]


def test_an_unreadable_list_is_kept_and_grants_nothing(hosted, client):
    from app.services.people_service import people_registry

    settings.people_file.write_text("{ not json")
    people_registry.reset()

    assert client.get("/api/v1/session", headers=_headers("new@example.com")).json()["admin"] is False
    response = client.put(PEOPLE, json={"email": "new@example.com", "role": "admin"}, headers=_headers(ADMIN))
    assert response.status_code == 400
    assert settings.people_file.read_text() == "{ not json"


def test_there_is_no_people_list_without_sign_in(client):
    assert client.get(PEOPLE).status_code == 404

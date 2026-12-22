"""Uploads: retries without duplicates, and the size limit the site also checks."""

import re
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import jwt
import pytest
from fastapi.testclient import TestClient

from app.config import Settings, settings
from app.main import app
from app.services import auth_service

SITE_CONFIG = Path(__file__).parents[2] / "frontend" / "lib" / "site.ts"
SUPABASE_URL = "https://example.supabase.co"
JWT_SECRET = "test-secret-that-is-at-least-32-bytes-long"


@pytest.fixture
def client(workspace):
    with TestClient(app) as test_client:
        yield test_client


def _send(client, content, *, key=None, kind="any", headers=None):
    params = {"kind": kind}
    if key:
        params["upload_key"] = key
    return client.post(
        "/api/v1/files/upload",
        params=params,
        files={"file": ("notes.txt", content, "text/plain")},
        headers=headers or {},
    )


def _stored_uploads(workspace) -> int:
    return len(list((workspace.root / "uploads").iterdir()))


def test_retry_with_the_same_key_keeps_one_copy(client, workspace):
    key = str(uuid.uuid4())
    first = _send(client, b"hello", key=key)
    second = _send(client, b"hello", key=key)
    assert first.status_code == second.status_code == 200
    assert first.json() == second.json()
    assert _stored_uploads(workspace) == 1


def test_simultaneous_retries_keep_one_copy(client, workspace):
    key = str(uuid.uuid4())
    with ThreadPoolExecutor(max_workers=4) as pool:
        replies = list(pool.map(lambda _: _send(client, b"hello" * 100_000, key=key), range(4)))
    assert {reply.status_code for reply in replies} == {200}
    assert len({reply.json()["file_id"] for reply in replies}) == 1
    assert _stored_uploads(workspace) == 1


def test_uploads_without_a_key_or_with_another_key_stay_separate(client):
    replies = [
        _send(client, b"hello"),
        _send(client, b"hello"),
        _send(client, b"hello", key=str(uuid.uuid4())),
        _send(client, b"hello", key=str(uuid.uuid4())),
    ]
    assert len({reply.json()["file_id"] for reply in replies}) == 4


def test_a_rejected_upload_can_be_retried_with_its_key(client, workspace):
    key = str(uuid.uuid4())
    assert _send(client, b"", key=key, kind="zip").status_code == 400
    assert _stored_uploads(workspace) == 0
    assert _send(client, b"fine", key=key).status_code == 200


def test_an_unfinished_leftover_is_replaced(client, workspace):
    key = str(uuid.uuid4())
    file_id = _send(client, b"hello", key=key).json()["file_id"]
    (workspace.root / "uploads" / file_id / "meta.json").unlink()
    assert _send(client, b"hello", key=key).json()["file_id"] == file_id
    assert _stored_uploads(workspace) == 1


def test_a_malformed_key_is_refused(client):
    assert _send(client, b"hello", key="../../etc").status_code == 422


def test_two_users_with_the_same_key_never_share_a_file(client, monkeypatch):
    monkeypatch.setattr(settings, "auth_required", True)
    monkeypatch.setattr(settings, "supabase_url", SUPABASE_URL)
    monkeypatch.setattr(settings, "supabase_jwt_secret", JWT_SECRET)
    auth_service.rate_limiter.reset()

    def headers(user):
        claims = {
            "sub": user,
            "aud": "authenticated",
            "iss": f"{SUPABASE_URL}/auth/v1",
            "exp": int(time.time()) + 600,
        }
        return {"Authorization": f"Bearer {jwt.encode(claims, JWT_SECRET, algorithm='HS256')}"}

    key = str(uuid.uuid4())
    first = _send(client, b"mine", key=key, headers=headers("user-a"))
    second = _send(client, b"theirs", key=key, headers=headers("user-b"))
    assert first.status_code == second.status_code == 200
    assert first.json()["file_id"] != second.json()["file_id"]


@pytest.mark.parametrize("kind", ["text", "any"])
def test_limit_accepts_the_last_byte_and_refuses_the_next(client, monkeypatch, kind):
    limit = 2 * 1024 * 1024
    monkeypatch.setattr(settings, "max_upload_bytes", limit)
    monkeypatch.setattr(settings, "max_unchecked_upload_bytes", limit)
    assert _send(client, b"a" * limit, kind=kind).status_code == 200
    refused = _send(client, b"a" * (limit + 1), kind=kind)
    assert refused.status_code == 400
    assert refused.json() == {"detail": "File exceeds the 2 MB limit."}


def test_site_and_server_ship_the_same_default_limit():
    if not SITE_CONFIG.is_file():
        pytest.skip("The frontend is not part of this checkout.")
    default = re.search(r"NEXT_PUBLIC_MAX_UPLOAD_MB\) \|\| (\d+);", SITE_CONFIG.read_text())
    assert default is not None
    assert Settings.model_fields["max_upload_bytes"].default == int(default[1]) * 1024 * 1024

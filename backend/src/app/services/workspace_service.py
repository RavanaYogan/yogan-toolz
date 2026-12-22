"""Owns the on-disk layout for uploads and results, plus TTL cleanup.

Layout:
    <root>/uploads/<file_id>/{payload, meta.json}
    <root>/results/<result_id>/{payload, meta.json}

Everything here is created owner-only (dirs 0700, files 0600). Documents passing
through this app may be confidential, and the default umask would otherwise make
them readable by every account on the machine.
"""

import json
import logging
import os
import shutil
import time
import uuid
from pathlib import Path

from app.config import settings

logger = logging.getLogger(__name__)

UPLOADS = "uploads"
RESULTS = "results"
META_NAME = "meta.json"

DIR_MODE = 0o700
FILE_MODE = 0o600


class WorkspaceService:
    def __init__(self, root: Path | None = None, ttl_seconds: int | None = None):
        self.root = root or settings.workspace_root
        self.ttl_seconds = (
            ttl_seconds if ttl_seconds is not None else settings.workspace_ttl_seconds
        )

    def _bucket(self, kind: str) -> Path:
        path = self.root / kind
        # mkdir's mode is masked by umask, so set it explicitly afterwards.
        path.mkdir(parents=True, exist_ok=True)
        for directory in (self.root, path):
            directory.chmod(DIR_MODE)
        return path

    def create_entry(self, kind: str, entry_id: str | None = None) -> tuple[str, Path]:
        entry_id = entry_id or uuid.uuid4().hex
        path = self._bucket(kind) / entry_id
        path.mkdir()
        path.chmod(DIR_MODE)
        return entry_id, path

    def entry_path(self, kind: str, entry_id: str, touch: bool = True) -> Path | None:
        """Resolve an entry directory, refusing ids that escape the bucket.

        Touching on access makes the TTL mean "unused for N seconds" rather than
        "created N seconds ago". Without it, a file is purged while the user is
        still working with it — reordering a long document or typing a page
        range easily outlasts the TTL.
        """
        bucket = self._bucket(kind).resolve()
        candidate = (bucket / entry_id).resolve()
        if candidate.parent != bucket or not candidate.is_dir():
            return None
        if touch:
            os.utime(candidate, None)
        return candidate

    def write_meta(self, entry_dir: Path, meta: dict) -> None:
        target = entry_dir / META_NAME
        # Swapped in whole, so a reader never sees half a file.
        staging = entry_dir / f"{META_NAME}.tmp"
        staging.write_text(json.dumps(meta, default=str))
        staging.chmod(FILE_MODE)
        os.replace(staging, target)

    def read_meta(self, entry_dir: Path) -> dict | None:
        try:
            return json.loads((entry_dir / META_NAME).read_text())
        except FileNotFoundError:
            return None

    def delete_entry(self, entry_dir: Path) -> None:
        shutil.rmtree(entry_dir, ignore_errors=True)

    def secure_open(self, path: Path):
        """Open a file for writing that no other account can read.

        Creating then chmod-ing leaves a window where the file exists with the
        umask's permissions; O_CREAT with the mode closes it.
        """
        descriptor = os.open(
            path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, FILE_MODE
        )
        return os.fdopen(descriptor, "wb")

    def purge_expired(self) -> int:
        """Delete entry dirs older than the TTL. Returns count removed."""
        cutoff = time.time() - self.ttl_seconds
        removed = 0
        for kind in (UPLOADS, RESULTS):
            for entry in self._bucket(kind).iterdir():
                if not entry.is_dir() or entry.stat().st_mtime >= cutoff:
                    continue
                shutil.rmtree(entry, ignore_errors=True)
                removed += 1
        if removed:
            logger.info(
                "Purged expired workspace entries",
                extra={"event": "workspace.purged", "removed": removed},
            )
        return removed


workspace_service = WorkspaceService()

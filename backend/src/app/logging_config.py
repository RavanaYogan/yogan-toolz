"""Structured logging and the audit trail.

Every record is one JSON object. Records carry an `event` name so the trail can
be filtered: upload.stored, tool.started, tool.completed, tool.failed,
result.downloaded, unlock.rejected, workspace.purged.

Two things never appear in a log, by rule:
  * passwords — see the processors; none pass a password to a logger
  * document contents

Filenames are redacted to a digest unless YOGAN_LOG_FILENAMES=true, because a
name like "Q4_Redundancies.pdf" is itself the sensitive part.
"""

import hashlib
import json
import logging
import os
import re
import sys
from pathlib import Path

from app.config import settings

_RESERVED = set(
    logging.LogRecord("", 0, "", 0, "", (), None).__dict__
) | {"message", "asctime", "taskName"}

#: Never let these reach a log, whatever a caller passes in `extra`.
_FORBIDDEN_KEYS = {"password", "passwd", "pwd", "secret", "token", "api_key"}

AUDIT_FILE_MODE = 0o600
_LINK_TOKEN = re.compile(r"\btoken=[^&\s]+")


def file_label(name: str | None) -> str:
    """How a filename is written to a log.

    Returns the name itself only if the operator opted in; otherwise a stable
    short digest plus the extension, which is enough to correlate records
    without disclosing what the document is.
    """
    if not name:
        return "unknown"
    if settings.log_filenames:
        return name
    digest = hashlib.sha256(name.encode("utf-8", "replace")).hexdigest()[:8]
    return f"{digest}{Path(name).suffix}"


class HideLinkTokens(logging.Filter):
    """Blanks the download token in the addresses that uvicorn's access log prints."""

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.args, tuple):
            record.args = tuple(
                _LINK_TOKEN.sub("token=[hidden]", value) if isinstance(value, str) else value
                for value in record.args
            )
        return True


_hide_link_tokens = HideLinkTokens()


class JSONFormatter(logging.Formatter):
    """Emits one JSON object per record, merging `extra` fields into the payload."""

    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "timestamp": self.formatTime(record),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        for key, value in record.__dict__.items():
            if key in _RESERVED:
                continue
            if key.lower() in _FORBIDDEN_KEYS:
                # Belt and braces: nothing should send these, but if a future
                # change does, the value must not reach the file.
                payload[key] = "[redacted]"
                continue
            payload[key] = value
        if record.exc_info:
            payload["exception"] = self.formatException(record.exc_info)
        return json.dumps(payload, default=str)


def _audit_handler(path: Path) -> logging.Handler:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.parent.chmod(0o700)
    # Create the file owner-only before the handler opens it, so it never
    # exists with the umask's permissions.
    if not path.exists():
        os.close(os.open(path, os.O_CREAT | os.O_WRONLY, AUDIT_FILE_MODE))
    path.chmod(AUDIT_FILE_MODE)

    handler = logging.FileHandler(path, encoding="utf-8")
    handler.setFormatter(JSONFormatter())
    return handler


def configure_logging(level: int = logging.INFO) -> None:
    # Every file this process writes is owner-only: uploaded documents, results,
    # and the audit log. Set once here rather than chmod-ing after each create,
    # which would leave a readable window.
    os.umask(0o077)

    handlers: list[logging.Handler] = [logging.StreamHandler(sys.stdout)]
    handlers[0].setFormatter(JSONFormatter())

    if settings.audit_log_file is not None:
        handlers.append(_audit_handler(settings.audit_log_file))

    root = logging.getLogger()
    root.handlers = handlers
    root.setLevel(level)
    logging.getLogger("uvicorn.access").addFilter(_hide_link_tokens)

"""The people list: who an admin has made a normal user or an admin, kept on disk.

Hosted mode only. Admins manage it from the site (Manage people, in the account
menu). The addresses in YOGAN_ADMIN_EMAILS are the owners: always admins and
never on this list, so the site can never lock them out. An entry of either role
also lets its address in when the site is invite-only, as an invite would.
"""

import json
import logging
import os
import re
import threading
import time
from typing import Literal

from app.config import settings
from app.services.validation_service import ValidationError

logger = logging.getLogger(__name__)

Role = Literal["user", "admin"]
ROLES: tuple[Role, ...] = ("user", "admin")
#: A guard against an endless file, far above any real list.
MAX_PEOPLE = 500
EMAIL = re.compile(r"[^@\s]+@[^@\s]+\.[^@\s]+")
UNREADABLE = "The people list on the server cannot be read. Fix or remove people.json there."


def normalise_email(email: str) -> str:
    """One full address in lower case. A domain entry like "@x.com" is not an address."""
    email = email.strip().lower()
    if len(email) > 254 or not EMAIL.fullmatch(email):
        raise ValidationError("Enter one full email address, like name@example.com.")
    return email


def owners() -> set[str]:
    """The admins named on the server, which the site cannot change."""
    return {entry.strip().lower() for entry in settings.admin_emails if entry.strip()}


class PeopleRegistry:
    """Roles by email, in memory and in settings.people_file (0600)."""

    def __init__(self):
        self._lock = threading.Lock()
        self._people: dict[str, dict] | None = None

    def _load(self) -> dict[str, dict]:
        if self._people is None:
            try:
                stored = json.loads(settings.people_file.read_text())
            except FileNotFoundError:
                stored = {}
            except ValueError as exc:
                # Refuse rather than start empty: the next save would erase the list.
                logger.error("People list unreadable", extra={"event": "people.unreadable"})
                raise ValidationError(UNREADABLE) from exc
            if not isinstance(stored, dict):
                raise ValidationError(UNREADABLE)
            self._people = {
                email: entry
                for email, entry in stored.items()
                if isinstance(entry, dict) and entry.get("role") in ROLES
            }
        return self._people

    def _save(self, people: dict[str, dict]) -> None:
        settings.people_file.parent.mkdir(parents=True, exist_ok=True)
        staging = settings.people_file.with_suffix(".tmp")
        descriptor = os.open(staging, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(descriptor, "w") as handle:
            json.dump(people, handle, indent=1)
        os.replace(staging, settings.people_file)
        self._people = people

    def role(self, email: str | None) -> Role | None:
        """The role of a trusted email, or None. Owners are admins. Unreadable list: None."""
        if not email:
            return None
        if email in owners():
            return "admin"
        try:
            with self._lock:
                entry = self._load().get(email)
        except ValidationError:
            return None
        return entry["role"] if entry else None

    def listing(self) -> list[dict]:
        """Owners first, then everyone on the list, each in address order."""
        with self._lock:
            people = dict(self._load())
        server = owners()
        return [{"email": email, "role": "admin", "owner": True} for email in sorted(server)] + [
            {"email": email, "role": entry["role"], "owner": False}
            for email, entry in sorted(people.items())
            if email not in server
        ]

    def set_role(self, email: str, role: Role, changed_by: str | None) -> None:
        with self._lock:
            people = self._load()
            if email not in people and len(people) >= MAX_PEOPLE:
                raise ValidationError(f"The list is full at {MAX_PEOPLE} people. Remove someone first.")
            added_at = people.get(email, {}).get("added_at", int(time.time()))
            self._save(
                {**people, email: {"role": role, "added_at": added_at, "changed_by": changed_by}}
            )

    def remove(self, email: str) -> bool:
        """False when the address was not on the list."""
        with self._lock:
            people = self._load()
            if email not in people:
                return False
            self._save({key: entry for key, entry in people.items() if key != email})
        return True

    def reset(self) -> None:
        with self._lock:
            self._people = None


people_registry = PeopleRegistry()

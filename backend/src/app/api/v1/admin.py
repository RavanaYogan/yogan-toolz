"""Manage people: admins say who is a normal user and who is an admin.

Hosted mode only, and admins only. Owners (YOGAN_ADMIN_EMAILS) are shown but can
only be changed on the server, and nobody can change their own access here, so
the list can never lose its last admin.
"""

import logging
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.config import settings
from app.services.auth_service import current_admin_email, current_owner, require_admin
from app.services.people_service import normalise_email, owners, people_registry
from app.services.validation_service import ValidationError

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/admin", tags=["admin"])

NO_ACCOUNTS = "Sign-in is off on this server, so there are no accounts to manage."


class Person(BaseModel):
    email: str
    role: Literal["user", "admin"]
    #: Named on the server (YOGAN_ADMIN_EMAILS): shown, but not changeable here.
    owner: bool


class PeopleResponse(BaseModel):
    people: list[Person]
    #: The signed-in admin's own address, which the site does not let them change.
    you: str | None


class PersonRequest(BaseModel):
    email: str = Field(max_length=320)
    role: Literal["user", "admin"]


class RemovePersonRequest(BaseModel):
    email: str = Field(max_length=320)


def _admins_only() -> None:
    if not settings.auth_required:
        raise HTTPException(status_code=404, detail=NO_ACCOUNTS)
    require_admin()


def _changeable(email: str) -> str:
    email = normalise_email(email)
    if email in owners():
        raise ValidationError(
            "This admin is set on the server (YOGAN_ADMIN_EMAILS) and can only be changed there."
        )
    if email == current_admin_email.get():
        raise ValidationError("You cannot change your own access. Ask another admin.")
    return email


def _people() -> PeopleResponse:
    return PeopleResponse(
        people=[Person(**row) for row in people_registry.listing()],
        you=current_admin_email.get(),
    )


@router.get("/people", response_model=PeopleResponse)
def list_people() -> PeopleResponse:
    _admins_only()
    return _people()


@router.put("/people", response_model=PeopleResponse)
def set_person(request: PersonRequest) -> PeopleResponse:
    """Add someone, or change their role."""
    _admins_only()
    email = _changeable(request.email)
    people_registry.set_role(email, request.role, current_owner.get())
    # The acting admin's id and the role, never the address.
    logger.info(
        "Person set",
        extra={"event": "admin.person_set", "owner": current_owner.get(), "role": request.role},
    )
    return _people()


@router.post("/people/remove", response_model=PeopleResponse)
def remove_person(request: RemovePersonRequest) -> PeopleResponse:
    """A POST with the address in the body, so it never lands in an access log."""
    _admins_only()
    email = _changeable(request.email)
    if not people_registry.remove(email):
        raise ValidationError("That address is not on the list.")
    logger.info(
        "Person removed", extra={"event": "admin.person_removed", "owner": current_owner.get()}
    )
    return _people()

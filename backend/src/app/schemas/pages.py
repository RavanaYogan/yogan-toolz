from typing import Annotated

from pydantic import BaseModel, FailFast, Field


class PageSelectionRequest(BaseModel):
    """Shared by Remove pages and Extract pages."""

    file_id: str
    #: Page range syntax, e.g. "1-5, 8, 10-15".
    pages: str = Field(min_length=1)


class OrganizeRequest(BaseModel):
    file_id: str
    #: 1-based page numbers in the order they should appear. Omitted pages are dropped.
    #: Stops at the first bad number: an error for each would use gigabytes.
    order: Annotated[list[int], FailFast()] = Field(min_length=1)

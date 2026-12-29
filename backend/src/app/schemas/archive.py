from typing import Annotated

from pydantic import BaseModel, FailFast, Field


class FolderEntry(BaseModel):
    file_id: str
    #: Where the file sits inside the folder, e.g. "photos/2024/a.jpg".
    path: str = Field(min_length=1, max_length=4096)


class FolderToZipRequest(BaseModel):
    #: Stops at the first bad entry: an error for each would use gigabytes.
    entries: Annotated[list[FolderEntry], FailFast()] = Field(min_length=1)
    output_filename: str = "folder.zip"

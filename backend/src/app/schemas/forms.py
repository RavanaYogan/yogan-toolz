from pydantic import BaseModel, Field, field_validator

from app.processors.redact_pdf import MAX_BOXES, MAX_TERMS
from app.processors.sign_pdf import MAX_PLACEMENTS

MAX_FORM_VALUES = 10_000


class SignPlacement(BaseModel):
    #: 1-based page number.
    page: int = Field(ge=1)
    #: Left edge, top edge and width as fractions of the page as it is seen.
    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)
    width: float = Field(gt=0, le=1)


class SignRequest(BaseModel):
    file_id: str
    #: The signature picture, uploaded as an image (a transparent PNG from the page).
    signature_id: str
    placements: list[SignPlacement] = Field(min_length=1, max_length=MAX_PLACEMENTS)


class FormFieldsRequest(BaseModel):
    file_id: str


class FormFieldModel(BaseModel):
    name: str
    kind: str
    value: str | bool
    options: list[str] = []
    multiline: bool = False
    max_length: int | None = None


class FormFieldsResponse(BaseModel):
    fields: list[FormFieldModel]


class FillFormRequest(BaseModel):
    file_id: str
    #: Field name to value: text for text, radio and choice fields, true or false for checkboxes.
    values: dict[str, str | bool]
    #: Bake the answers into the page so they can no longer be changed.
    flatten: bool = False

    @field_validator("values", mode="before")
    @classmethod
    def _limit_values(cls, values: object) -> object:
        """Counted before the values are checked: an error for each would use gigabytes."""
        if isinstance(values, dict) and len(values) > MAX_FORM_VALUES:
            raise ValueError(f"A form can have at most {MAX_FORM_VALUES:,} answers.")
        return values


class RedactBox(BaseModel):
    page: int = Field(ge=1)
    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)
    width: float = Field(gt=0, le=1)
    height: float = Field(gt=0, le=1)


class RedactRequest(BaseModel):
    file_id: str
    boxes: list[RedactBox] = Field(default=[], max_length=MAX_BOXES)
    terms: list[str] = Field(default=[], max_length=MAX_TERMS)
    match_case: bool = False

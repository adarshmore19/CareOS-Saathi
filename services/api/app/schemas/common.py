"""Common API envelope, metadata, and error response schemas."""

from typing import Generic, Literal, TypeVar

from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel

T = TypeVar("T")


class BaseSchema(BaseModel):
    """Base schema enforcing camelCase JSON serialization and strict population."""

    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        from_attributes=True,
    )


class ApiMeta(BaseSchema):
    """Metadata attached to every API response."""

    version: str
    environment: str
    timestamp: str


class ApiEnvelope(BaseSchema, Generic[T]):
    """Standard success response wrapper."""

    status: Literal["success", "error"] = "success"
    data: T
    meta: ApiMeta


class ApiErrorDetail(BaseSchema):
    """Safe client-facing error descriptor."""

    code: str
    message: str
    request_id: str | None = None


class ApiErrorResponse(BaseSchema):
    """Standard error response wrapper."""

    status: Literal["error"] = "error"
    error: ApiErrorDetail
    meta: ApiMeta

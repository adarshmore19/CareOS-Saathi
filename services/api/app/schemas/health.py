"""Health, readiness, and API v1 metadata schemas."""

from typing import Literal

from app.schemas.common import BaseSchema

ServiceStatus = Literal["ok", "degraded", "unavailable"]


class HealthData(BaseSchema):
    """Liveness response payload."""

    service: str
    healthy: bool


class DependencyCheck(BaseSchema):
    """Individual dependency probe result."""

    status: ServiceStatus
    latency_ms: float | None = None


class ReadinessDependencies(BaseSchema):
    """Infrastructure dependencies checked during readiness probes."""

    database: DependencyCheck
    redis: DependencyCheck


class ReadinessData(BaseSchema):
    """Readiness response payload."""

    service: str
    ready: bool
    dependencies: ReadinessDependencies


class ApiMetadataData(BaseSchema):
    """API v1 metadata payload."""

    name: str
    version: str
    environment: str
    supported_languages: list[Literal["mr", "hi", "en"]]
    domains: list[str]

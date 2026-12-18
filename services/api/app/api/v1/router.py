"""API v1 router factory and metadata endpoint."""

from typing import Annotated

from fastapi import APIRouter, Depends

from app.api.deps import get_app_settings
from app.api.v1.endpoints import (
    admin,
    applications,
    auth,
    care,
    documents,
    elders,
    invitations,
    notifications,
    profiles,
    schemes,
    voice,
)
from app.core.config import Settings
from app.schemas.common import ApiEnvelope
from app.schemas.health import ApiMetadataData
from app.services.health_service import build_api_meta, get_api_metadata


def create_v1_router() -> APIRouter:
    """Create a fresh API v1 router with metadata and all domain routers."""
    router = APIRouter(prefix="/api/v1", tags=["metadata"])

    @router.get("", response_model=ApiEnvelope[ApiMetadataData])
    async def api_v1_metadata(
        settings: Annotated[Settings, Depends(get_app_settings)],
    ) -> ApiEnvelope[ApiMetadataData]:
        """Return API v1 capabilities, supported languages, and domain modules."""
        return ApiEnvelope(
            status="success",
            data=get_api_metadata(settings),
            meta=build_api_meta(settings),
        )

    for domain_router in (
        auth.router,
        profiles.router,
        elders.router,
        invitations.router,
        care.router,
        documents.router,
        schemes.router,
        applications.router,
        notifications.router,
        voice.router,
        admin.router,
    ):
        router.include_router(domain_router)

    return router

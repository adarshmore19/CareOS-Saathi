"""Module G restricted ADMIN endpoints for scheme governance, overview, and non-PHI audit logs."""

from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_app_settings, get_db_session, require_admin_user
from app.core.config import Settings
from app.core.security import AuthenticatedPrincipal
from app.models.documents import ElderDocument
from app.models.identity import AuditLog, ElderProfile, Profile
from app.models.schemes import BenefitApplication, GovernmentScheme
from app.schemas.common import ApiEnvelope, BaseSchema
from app.schemas.schemes import SchemeCreateRequest, SchemeResponse, SchemeUpdateRequest
from app.services import scheme_service
from app.services.health_service import build_api_meta

router = APIRouter(prefix="/admin", tags=["admin"])


class AdminOverviewResponse(BaseSchema):
    """Aggregate system counts and provider status for administrators (no PHI)."""

    total_profiles: int
    total_elders: int
    total_documents: int
    total_schemes: int
    verified_schemes: int
    total_applications: int
    storage_mode: str
    ocr_provider: str
    voice_provider: str
    email_provider: str


class AdminAuditLogItem(BaseSchema):
    """Non-PHI security audit log entry."""

    id: UUID
    actor_user_id: UUID | None = None
    action: str
    resource_type: str
    resource_id: UUID | None = None
    created_at: datetime


@router.get("/overview", response_model=ApiEnvelope[AdminOverviewResponse])
async def read_admin_overview(
    _admin: Annotated[AuthenticatedPrincipal, Depends(require_admin_user)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[AdminOverviewResponse]:
    """Return aggregate operational counts without exposing elder PHI."""
    total_profiles = int(await session.scalar(select(func.count()).select_from(Profile)) or 0)
    total_elders = int(await session.scalar(select(func.count()).select_from(ElderProfile)) or 0)
    total_docs = int(await session.scalar(select(func.count()).select_from(ElderDocument)) or 0)
    total_schemes = int(
        await session.scalar(select(func.count()).select_from(GovernmentScheme)) or 0
    )
    verified_schemes = int(
        await session.scalar(
            select(func.count())
            .select_from(GovernmentScheme)
            .where(GovernmentScheme.is_verified.is_(True))
        )
        or 0
    )
    total_apps = int(
        await session.scalar(select(func.count()).select_from(BenefitApplication)) or 0
    )
    return ApiEnvelope(
        status="success",
        data=AdminOverviewResponse(
            total_profiles=total_profiles,
            total_elders=total_elders,
            total_documents=total_docs,
            total_schemes=total_schemes,
            verified_schemes=verified_schemes,
            total_applications=total_apps,
            storage_mode=settings.document_storage_mode,
            ocr_provider=settings.ocr_provider,
            voice_provider=settings.voice_provider,
            email_provider=settings.email_provider,
        ),
        meta=build_api_meta(settings),
    )


@router.get("/schemes", response_model=ApiEnvelope[list[SchemeResponse]])
async def admin_list_all_schemes(
    admin: Annotated[AuthenticatedPrincipal, Depends(require_admin_user)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[list[SchemeResponse]]:
    """List all active and inactive schemes for administrator governance."""
    data = await scheme_service.list_schemes(session, user_id=admin.user_id, include_inactive=True)
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.post(
    "/schemes",
    response_model=ApiEnvelope[SchemeResponse],
    status_code=status.HTTP_201_CREATED,
)
async def admin_create_scheme(
    payload: SchemeCreateRequest,
    admin: Annotated[AuthenticatedPrincipal, Depends(require_admin_user)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[SchemeResponse]:
    """Create a curated or verified government welfare scheme."""
    data = await scheme_service.admin_create_scheme(
        session, admin_user_id=admin.user_id, payload=payload
    )
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.patch("/schemes/{scheme_id}", response_model=ApiEnvelope[SchemeResponse])
async def admin_update_scheme(
    scheme_id: UUID,
    payload: SchemeUpdateRequest,
    admin: Annotated[AuthenticatedPrincipal, Depends(require_admin_user)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[SchemeResponse]:
    """Update scheme rules, verification status, or active visibility."""
    data = await scheme_service.admin_update_scheme(
        session, admin_user_id=admin.user_id, scheme_id=scheme_id, payload=payload
    )
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.get("/audit-logs", response_model=ApiEnvelope[list[AdminAuditLogItem]])
async def admin_list_audit_logs(
    _admin: Annotated[AuthenticatedPrincipal, Depends(require_admin_user)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
) -> ApiEnvelope[list[AdminAuditLogItem]]:
    """Review recent system audit events (strictly non-PHI)."""
    stmt = select(AuditLog).order_by(desc(AuditLog.created_at)).limit(limit)
    rows = list(await session.scalars(stmt))
    items = [
        AdminAuditLogItem(
            id=row.id,
            actor_user_id=row.actor_user_id,
            action=row.action,
            resource_type=row.resource_type,
            resource_id=row.resource_id,
            created_at=(
                row.created_at.replace(tzinfo=UTC)
                if row.created_at.tzinfo is None
                else row.created_at.astimezone(UTC)
            ),
        )
        for row in rows
    ]
    return ApiEnvelope(status="success", data=items, meta=build_api_meta(settings))

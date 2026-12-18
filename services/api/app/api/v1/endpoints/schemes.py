"""Modules B and C government scheme discovery, bookmarking, compare, and eligibility endpoints."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import (
    get_app_settings,
    get_current_principal,
    get_db_session,
    require_elder_access,
)
from app.core.config import Settings
from app.core.security import AuthenticatedPrincipal, ElderAccessContext, Permission
from app.schemas.common import ApiEnvelope
from app.schemas.schemes import (
    EligibilityEvaluationRequest,
    EligibilityEvaluationResponse,
    SavedSchemeResponse,
    SaveSchemeRequest,
    SchemeCompareResponse,
    SchemeResponse,
)
from app.services import scheme_service
from app.services.health_service import build_api_meta

router = APIRouter(tags=["schemes"])


@router.get("/schemes", response_model=ApiEnvelope[list[SchemeResponse]])
async def list_schemes(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
    category: str | None = None,
    authority_level: str | None = None,
    state_code: str | None = None,
    q: str | None = None,
) -> ApiEnvelope[list[SchemeResponse]]:
    """Browse, search, and filter active government welfare schemes."""
    data = await scheme_service.list_schemes(
        session,
        user_id=principal.user_id,
        category=category,
        authority_level=authority_level,
        state_code=state_code,
        query=q,
    )
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.get("/schemes/saved", response_model=ApiEnvelope[list[SavedSchemeResponse]])
async def list_saved_schemes(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[list[SavedSchemeResponse]]:
    """List government schemes bookmarked by the authenticated user."""
    data = await scheme_service.list_user_saved_schemes(session, user_id=principal.user_id)
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.get("/schemes/compare", response_model=ApiEnvelope[SchemeCompareResponse])
async def compare_schemes(
    ids: Annotated[list[UUID], Query(...)],
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[SchemeCompareResponse]:
    """Compare 2 to 4 government schemes side-by-side."""
    data = await scheme_service.compare_schemes(session, scheme_ids=ids, user_id=principal.user_id)
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.get("/schemes/{scheme_id}", response_model=ApiEnvelope[SchemeResponse])
async def get_scheme_detail(
    scheme_id: UUID,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[SchemeResponse]:
    """Return full details, rules, and official source for a single scheme."""
    data = await scheme_service.get_scheme(session, scheme_id=scheme_id, user_id=principal.user_id)
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.post(
    "/schemes/{scheme_id}/save",
    response_model=ApiEnvelope[SavedSchemeResponse],
    status_code=status.HTTP_201_CREATED,
)
async def save_scheme(
    scheme_id: UUID,
    payload: SaveSchemeRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[SavedSchemeResponse]:
    """Bookmark a scheme for the authenticated user."""
    data = await scheme_service.save_scheme_for_user(
        session, user_id=principal.user_id, scheme_id=scheme_id, payload=payload
    )
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.delete(
    "/schemes/{scheme_id}/save",
    response_model=ApiEnvelope[dict[str, str]],
)
async def remove_saved_scheme(
    scheme_id: UUID,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[dict[str, str]]:
    """Remove a scheme bookmark for the authenticated user."""
    await scheme_service.unsave_scheme_for_user(
        session, user_id=principal.user_id, scheme_id=scheme_id
    )
    return ApiEnvelope(
        status="success",
        data={"removed": str(scheme_id)},
        meta=build_api_meta(settings),
    )


@router.post(
    "/elders/{elder_id}/schemes/{scheme_id}/evaluate",
    response_model=ApiEnvelope[EligibilityEvaluationResponse],
    status_code=status.HTTP_201_CREATED,
)
async def evaluate_scheme_eligibility(
    elder_id: UUID,
    scheme_id: UUID,
    payload: EligibilityEvaluationRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    _access: Annotated[ElderAccessContext, Depends(require_elder_access(Permission.VIEW_CARE))],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> ApiEnvelope[EligibilityEvaluationResponse]:
    """Evaluate indicative eligibility for one elder and scheme with rule-level explanations."""
    data = await scheme_service.evaluate_elder_for_scheme(
        session,
        elder_id=elder_id,
        scheme_id=scheme_id,
        actor_user_id=principal.user_id,
        payload=payload,
    )
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))


@router.get(
    "/elders/{elder_id}/eligibility-evaluations",
    response_model=ApiEnvelope[list[EligibilityEvaluationResponse]],
)
async def list_elder_eligibility_evaluations(
    elder_id: UUID,
    _access: Annotated[ElderAccessContext, Depends(require_elder_access(Permission.VIEW_CARE))],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    settings: Annotated[Settings, Depends(get_app_settings)],
    scheme_id: UUID | None = None,
) -> ApiEnvelope[list[EligibilityEvaluationResponse]]:
    """List past persisted eligibility evaluations for an authorized elder."""
    data = await scheme_service.list_elder_evaluations(
        session, elder_id=elder_id, scheme_id=scheme_id
    )
    return ApiEnvelope(status="success", data=data, meta=build_api_meta(settings))

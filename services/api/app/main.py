"""FastAPI application factory and entrypoint for CareOS Saathi."""

from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from uuid import uuid4

import structlog
from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware

from app.api.health import router as health_router
from app.api.v1.router import create_v1_router
from app.core.config import Settings, get_settings
from app.core.database import create_db_engine, create_session_factory
from app.core.exceptions import register_exception_handlers
from app.core.logging import configure_logging
from app.core.rate_limit import RateLimiter
from app.core.redis import create_redis_client
from app.core.security import build_jwks_provider

logger = structlog.get_logger(__name__)


def create_app(settings: Settings | None = None) -> FastAPI:
    """Create and configure the CareOS Saathi FastAPI application."""
    resolved_settings = settings or get_settings()
    configure_logging(resolved_settings.log_level, resolved_settings.app_env)

    @asynccontextmanager
    async def lifespan(application: FastAPI) -> AsyncIterator[None]:
        db_engine = create_db_engine(resolved_settings)
        redis_client = create_redis_client(resolved_settings)
        application.state.settings = resolved_settings
        application.state.db_engine = db_engine
        application.state.session_factory = create_session_factory(db_engine)
        application.state.redis_client = redis_client
        application.state.rate_limiter = RateLimiter(redis_client)
        application.state.jwks_provider = build_jwks_provider(resolved_settings)
        logger.info(
            "api_startup",
            env=resolved_settings.app_env,
            version=resolved_settings.api_version,
        )
        try:
            yield
        finally:
            await redis_client.aclose()
            await db_engine.dispose()
            logger.info("api_shutdown")

    is_prod = resolved_settings.app_env == "production"
    application = FastAPI(
        title=resolved_settings.app_name,
        version=resolved_settings.api_version,
        description="CareOS Saathi backend API for elderly care and benefits assistance.",
        docs_url=None if is_prod else "/docs",
        redoc_url=None if is_prod else "/redoc",
        openapi_url=None if is_prod else "/openapi.json",
        lifespan=lifespan,
    )

    application.state.settings = resolved_settings

    application.add_middleware(
        CORSMiddleware,
        allow_origins=resolved_settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
    )

    @application.middleware("http")
    async def bind_request_context(
        request: Request,
        call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        request_id = request.headers.get("X-Request-ID") or str(uuid4())
        request.state.request_id = request_id
        structlog.contextvars.clear_contextvars()
        structlog.contextvars.bind_contextvars(
            request_id=request_id,
            method=request.method,
            path=request.url.path,
        )
        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        return response

    register_exception_handlers(application, resolved_settings)
    application.include_router(health_router)
    application.include_router(create_v1_router())

    return application


app = create_app()

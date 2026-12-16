"""Centralized application exceptions and safe HTTP error handlers."""

from datetime import UTC, datetime

import structlog
from fastapi import FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.core.config import Settings
from app.schemas.common import ApiErrorDetail, ApiErrorResponse, ApiMeta

logger = structlog.get_logger(__name__)


class AppError(Exception):
    """Base application error mapped to a safe client-facing response."""

    def __init__(self, code: str, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


def _build_error_response(
    settings: Settings,
    request: Request,
    status_code: int,
    code: str,
    message: str,
) -> JSONResponse:
    request_id = getattr(request.state, "request_id", None)
    payload = ApiErrorResponse(
        error=ApiErrorDetail(code=code, message=message, request_id=request_id),
        meta=ApiMeta(
            version=settings.api_version,
            environment=settings.app_env,
            timestamp=datetime.now(UTC).isoformat(),
        ),
    )
    return JSONResponse(status_code=status_code, content=payload.model_dump(by_alias=True))


def register_exception_handlers(app: FastAPI, settings: Settings) -> None:
    """Attach safe exception handlers that never leak stack traces or internals."""

    @app.exception_handler(AppError)
    async def handle_app_error(request: Request, exc: AppError) -> JSONResponse:
        logger.warning("application_error", code=exc.code, status_code=exc.status_code)
        return _build_error_response(settings, request, exc.status_code, exc.code, exc.message)

    @app.exception_handler(HTTPException)
    async def handle_http_exception(request: Request, exc: HTTPException) -> JSONResponse:
        detail = exc.detail if isinstance(exc.detail, str) else "Request could not be processed."
        return _build_error_response(settings, request, exc.status_code, "HTTP_ERROR", detail)

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(
        request: Request, _exc: RequestValidationError
    ) -> JSONResponse:
        return _build_error_response(
            settings,
            request,
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "VALIDATION_ERROR",
            "Request validation failed.",
        )

    @app.exception_handler(Exception)
    async def handle_unexpected_error(request: Request, exc: Exception) -> JSONResponse:
        logger.exception("unhandled_exception", exc_type=type(exc).__name__)
        return _build_error_response(
            settings,
            request,
            status.HTTP_500_INTERNAL_SERVER_ERROR,
            "INTERNAL_SERVER_ERROR",
            "An unexpected internal error occurred.",
        )

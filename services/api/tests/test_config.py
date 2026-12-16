"""Tests for environment configuration validation and log redaction."""

import pytest
from app.core.config import Settings
from app.core.logging import redact_sensitive_fields
from app.main import create_app
from pydantic import ValidationError


def test_invalid_cors_wildcard_is_rejected() -> None:
    """Wildcard CORS origins are rejected at startup."""
    with pytest.raises(ValidationError, match="wildcard"):
        Settings(_env_file=None, cors_origins="*")


def test_invalid_database_url_is_rejected() -> None:
    """Non-PostgreSQL database URLs fail validation."""
    with pytest.raises(ValidationError, match="PostgreSQL"):
        Settings(_env_file=None, database_url="sqlite+aiosqlite:///./test.db")


def test_invalid_redis_url_is_rejected() -> None:
    """Non-Redis schemes fail validation."""
    with pytest.raises(ValidationError, match="redis://"):
        Settings(_env_file=None, redis_url="http://localhost:6379")


def test_invalid_supabase_url_is_rejected() -> None:
    """Malformed Supabase URLs fail validation."""
    with pytest.raises(ValidationError, match="http://"):
        Settings(_env_file=None, supabase_url="ftp://supabase.local")


def test_invalid_app_env_is_rejected() -> None:
    """Unknown APP_ENV values fail validation."""
    with pytest.raises(ValidationError):
        Settings(_env_file=None, app_env="invalid_env")  # type: ignore[arg-type]


def test_secrets_are_masked_in_settings_repr() -> None:
    """Service role key and JWT secret are SecretStr and not printed in repr."""
    settings = Settings(
        _env_file=None,
        supabase_service_role_key="super-secret-role-key",
        supabase_jwt_secret="super-secret-jwt",
    )
    rendered = repr(settings)
    assert "super-secret-role-key" not in rendered
    assert "super-secret-jwt" not in rendered


def test_log_redaction_scrubs_sensitive_keys() -> None:
    """Structured log processor redacts tokens, passwords, and secrets."""
    event = {
        "event": "test_event",
        "authorization": "Bearer abc.def.ghi",
        "supabase_service_role_key": "secret-value",
        "user_password": "password123",
        "request_id": "req-42",
    }
    cleaned = redact_sensitive_fields(None, "info", event)
    assert cleaned["authorization"] == "[REDACTED]"
    assert cleaned["supabase_service_role_key"] == "[REDACTED]"
    assert cleaned["user_password"] == "[REDACTED]"
    assert cleaned["request_id"] == "req-42"


def test_production_rejects_placeholder_secrets_and_disables_openapi_docs() -> None:
    """Production mode rejects placeholder credentials, dev_preview email, and disables /docs."""
    with pytest.raises(ValidationError, match="SUPABASE_SERVICE_ROLE_KEY"):
        Settings(_env_file=None, app_env="production", email_provider="disabled")

    with pytest.raises(ValidationError, match="dev_preview"):
        Settings(
            _env_file=None,
            app_env="production",
            supabase_service_role_key="real-service-role-key",
            supabase_jwt_secret="real-jwt-secret",
            email_provider="dev_preview",
        )

    with pytest.raises(ValidationError, match="SMTP_HOST"):
        Settings(_env_file=None, app_env="test", email_provider="smtp")

    prod_settings = Settings(
        _env_file=None,
        app_env="production",
        supabase_service_role_key="real-service-role-key",
        supabase_jwt_secret="real-jwt-secret",
        email_provider="disabled",
    )
    app = create_app(prod_settings)
    assert app.docs_url is None
    assert app.redoc_url is None
    assert app.openapi_url is None

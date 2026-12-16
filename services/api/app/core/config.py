"""Validated application settings loaded from environment variables."""

from functools import lru_cache
from typing import Annotated, Literal

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

AppEnvironment = Literal["development", "test", "staging", "production"]
LogLevel = Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"]
EmailProvider = Literal["dev_preview", "smtp", "disabled"]


class Settings(BaseSettings):
    """Centralized, validated backend configuration."""

    model_config = SettingsConfigDict(
        env_file=(".env", "../../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = Field(default="CareOS Saathi API", min_length=1)
    app_env: AppEnvironment = Field(default="development")
    api_version: str = Field(default="0.1.0", min_length=1)
    log_level: LogLevel = Field(default="INFO")

    api_host: str = Field(default="127.0.0.1")
    api_port: int = Field(default=8000, ge=1, le=65535)
    cors_origins: Annotated[list[str], NoDecode] = Field(default=["http://localhost:3000"])

    database_url: str = Field(
        default="postgresql+asyncpg://postgres:postgres@127.0.0.1:54322/postgres",
        min_length=1,
    )
    db_pool_size: int = Field(default=5, ge=1, le=50)
    db_max_overflow: int = Field(default=10, ge=0, le=100)
    db_echo: bool = Field(default=False)

    redis_url: str = Field(default="redis://127.0.0.1:6379/0", min_length=1)

    supabase_url: str = Field(default="http://127.0.0.1:54321", min_length=1)
    supabase_anon_key: str = Field(default="replace-with-local-supabase-anon-key", min_length=1)
    supabase_service_role_key: SecretStr = Field(
        default=SecretStr("replace-with-local-supabase-service-role-key")
    )
    supabase_jwt_secret: SecretStr = Field(
        default=SecretStr("replace-with-local-supabase-jwt-secret")
    )
    jwt_algorithm: str = Field(default="HS256", min_length=1)
    jwt_audience: str = Field(default="authenticated", min_length=1)
    jwt_verify_issuer: bool = Field(default=True)
    supabase_jwks_url: str | None = Field(default=None)

    invitation_expiry_hours: int = Field(default=72, ge=1, le=720)
    invitation_rate_limit_max: int = Field(default=10, ge=1, le=100)
    invitation_rate_limit_window_seconds: int = Field(default=900, ge=60, le=86400)

    email_provider: EmailProvider = Field(default="dev_preview")
    email_from_address: str = Field(default="no-reply@careos-saathi.example", min_length=3)
    smtp_host: str | None = Field(default=None)
    smtp_port: int = Field(default=587, ge=1, le=65535)
    smtp_username: str | None = Field(default=None)
    smtp_password: SecretStr | None = Field(default=None)
    smtp_use_tls: bool = Field(default=True)
    app_base_url: str = Field(default="http://localhost:3000", min_length=1)

    @field_validator("cors_origins", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: str | list[str]) -> list[str]:
        """Parse comma-separated CORS origins and reject wildcard origins."""
        if isinstance(value, str):
            origins = [origin.strip() for origin in value.split(",") if origin.strip()]
        else:
            origins = [origin.strip() for origin in value if origin.strip()]

        if not origins:
            raise ValueError("CORS_ORIGINS must specify at least one explicit origin.")
        if "*" in origins:
            raise ValueError("CORS_ORIGINS must not contain wildcard '*'.")
        return origins

    @field_validator("database_url")
    @classmethod
    def validate_database_url(cls, value: str) -> str:
        """Require an async PostgreSQL connection string."""
        if not value.startswith(("postgresql+asyncpg://", "postgresql://")):
            raise ValueError("DATABASE_URL must be a PostgreSQL connection URL.")
        return value

    @field_validator("redis_url")
    @classmethod
    def validate_redis_url(cls, value: str) -> str:
        """Require a valid Redis scheme."""
        if not value.startswith(("redis://", "rediss://")):
            raise ValueError("REDIS_URL must start with redis:// or rediss://.")
        return value

    @field_validator("supabase_url")
    @classmethod
    def validate_supabase_url(cls, value: str) -> str:
        """Require an HTTP(S) Supabase URL."""
        if not value.startswith(("http://", "https://")):
            raise ValueError("SUPABASE_URL must start with http:// or https://.")
        return value.rstrip("/")

    @model_validator(mode="after")
    def validate_production_constraints(self) -> "Settings":
        """Reject placeholder secrets and incomplete SMTP settings in production."""
        if self.app_env == "production":
            if self.supabase_service_role_key.get_secret_value().startswith("replace-with-"):
                raise ValueError("Production requires a real SUPABASE_SERVICE_ROLE_KEY.")
            if (
                self.jwt_algorithm == "HS256"
                and self.supabase_jwt_secret.get_secret_value().startswith("replace-with-")
            ):
                raise ValueError("Production HS256 mode requires a real SUPABASE_JWT_SECRET.")
            if self.email_provider == "dev_preview":
                raise ValueError("Production must not use EMAIL_PROVIDER=dev_preview.")
        if self.email_provider == "smtp" and not (self.smtp_host and self.smtp_host.strip()):
            raise ValueError("SMTP_HOST is required when EMAIL_PROVIDER=smtp.")
        return self


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached validated application settings."""
    return Settings()

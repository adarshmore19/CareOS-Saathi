"""Supabase JWT verification (HS256 & JWKS) and permission-based access control."""

import asyncio
import hashlib
import secrets
from dataclasses import dataclass
from enum import StrEnum
from time import monotonic
from typing import Any
from uuid import UUID

import httpx
import jwt
from jwt import InvalidTokenError, PyJWK

from app.core.config import Settings
from app.core.exceptions import AppError

ALLOWED_JWT_ALGORITHMS = frozenset({"HS256", "RS256", "ES256"})
ASYMMETRIC_JWT_ALGORITHMS = frozenset({"RS256", "ES256"})


class Permission(StrEnum):
    """Fine-grained authorization capabilities over an elder profile."""

    VIEW_PROFILE = "VIEW_PROFILE"
    EDIT_PROFILE = "EDIT_PROFILE"
    VIEW_CARE = "VIEW_CARE"
    MANAGE_CARE = "MANAGE_CARE"
    VIEW_DOCUMENTS = "VIEW_DOCUMENTS"
    MANAGE_DOCUMENTS = "MANAGE_DOCUMENTS"
    MANAGE_FAMILY = "MANAGE_FAMILY"
    MANAGE_APPLICATIONS = "MANAGE_APPLICATIONS"


ELDER_OWNER_PERMISSIONS: frozenset[Permission] = frozenset(Permission)

FAMILY_PERMISSION_MAP: dict[str, frozenset[Permission]] = {
    "VIEW_ONLY": frozenset(
        {
            Permission.VIEW_PROFILE,
            Permission.VIEW_CARE,
            Permission.VIEW_DOCUMENTS,
        }
    ),
    "CARE_MANAGER": frozenset(
        {
            Permission.VIEW_PROFILE,
            Permission.EDIT_PROFILE,
            Permission.VIEW_CARE,
            Permission.MANAGE_CARE,
            Permission.VIEW_DOCUMENTS,
            Permission.MANAGE_DOCUMENTS,
            Permission.MANAGE_APPLICATIONS,
        }
    ),
    "FULL_GUARDIAN": frozenset(Permission),
}

CARETAKER_PERMISSION_MAP: dict[str, frozenset[Permission]] = {
    "VIEW_ONLY": frozenset(
        {
            Permission.VIEW_PROFILE,
            Permission.VIEW_CARE,
        }
    ),
    "CARE_ASSISTANT": frozenset(
        {
            Permission.VIEW_PROFILE,
            Permission.VIEW_CARE,
            Permission.MANAGE_CARE,
            Permission.VIEW_DOCUMENTS,
        }
    ),
}


@dataclass(frozen=True, slots=True)
class AuthenticatedPrincipal:
    """Verified Supabase Auth user identity."""

    user_id: UUID
    email: str | None
    role: str
    audience: str


@dataclass(frozen=True, slots=True)
class ElderAccessContext:
    """Resolved authorization context for a user accessing an elder profile."""

    elder_id: UUID
    access_role: str
    permission_level: str
    permissions: frozenset[Permission]


class JWKSKeyProvider:
    """Async cached JWKS resolver for Supabase asymmetric JWT verification (RS256/ES256)."""

    def __init__(self, jwks_url: str, ttl_seconds: int = 300) -> None:
        self._jwks_url = jwks_url
        self._ttl_seconds = ttl_seconds
        self._keys_by_kid: dict[str, Any] = {}
        self._expires_at: float = 0.0
        self._lock = asyncio.Lock()

    async def get_signing_key(self, kid: str | None) -> Any:
        """Return the public signing key matching `kid`, refreshing JWKS when needed."""
        now = monotonic()
        if now < self._expires_at and (kid is None or kid in self._keys_by_kid):
            return self._select_key(kid)

        async with self._lock:
            now = monotonic()
            if now >= self._expires_at or (kid is not None and kid not in self._keys_by_kid):
                await self._refresh_keys()
            return self._select_key(kid)

    def _select_key(self, kid: str | None) -> Any:
        if kid is not None:
            key = self._keys_by_kid.get(kid)
            if key is None:
                raise AppError("UNAUTHORIZED", "Signing key could not be verified.", 401)
            return key
        if len(self._keys_by_kid) == 1:
            return next(iter(self._keys_by_kid.values()))
        raise AppError("UNAUTHORIZED", "JWT header missing key identifier.", 401)

    async def _refresh_keys(self) -> None:
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                response = await client.get(self._jwks_url)
                response.raise_for_status()
                body = response.json()
        except Exception as exc:
            raise AppError("UNAUTHORIZED", "Unable to verify authentication token.", 401) from exc

        keys: dict[str, Any] = {}
        for jwk_dict in body.get("keys", []):
            jwk_kid = jwk_dict.get("kid")
            if isinstance(jwk_kid, str) and jwk_kid:
                keys[jwk_kid] = PyJWK.from_dict(jwk_dict).key

        if not keys:
            raise AppError("UNAUTHORIZED", "No valid verification keys available.", 401)

        self._keys_by_kid = keys
        self._expires_at = monotonic() + self._ttl_seconds


def build_jwks_provider(settings: Settings) -> JWKSKeyProvider:
    """Construct the JWKS provider from configured Supabase URL or explicit override."""
    jwks_url = (
        settings.supabase_jwks_url or f"{settings.supabase_url}/auth/v1/.well-known/jwks.json"
    )
    return JWKSKeyProvider(jwks_url=jwks_url)


async def verify_supabase_jwt(
    token: str,
    settings: Settings,
    jwks_provider: JWKSKeyProvider | None = None,
) -> AuthenticatedPrincipal:
    """Verify a Supabase Auth JWT supporting both JWKS (RS256/ES256) and HS256."""
    if not token or token.count(".") != 2:
        raise AppError("UNAUTHORIZED", "Authentication token is malformed.", 401)

    try:
        header = jwt.get_unverified_header(token)
    except InvalidTokenError as exc:
        raise AppError("UNAUTHORIZED", "Authentication token header is invalid.", 401) from exc

    alg = header.get("alg")
    if not isinstance(alg, str) or alg not in ALLOWED_JWT_ALGORITHMS:
        raise AppError("UNAUTHORIZED", "Unsupported authentication token algorithm.", 401)

    if alg in ASYMMETRIC_JWT_ALGORITHMS:
        provider = jwks_provider or build_jwks_provider(settings)
        kid = header.get("kid")
        key: Any = await provider.get_signing_key(kid if isinstance(kid, str) else None)
    else:
        key = settings.supabase_jwt_secret.get_secret_value()

    expected_issuer = f"{settings.supabase_url}/auth/v1" if settings.jwt_verify_issuer else None
    decode_options = {
        "require": ["sub", "exp", "aud"],
        "verify_signature": True,
        "verify_exp": True,
        "verify_aud": True,
        "verify_iss": settings.jwt_verify_issuer,
    }

    try:
        claims = jwt.decode(
            token,
            key=key,
            algorithms=[alg],
            audience=settings.jwt_audience,
            issuer=expected_issuer,
            options=decode_options,
        )
    except InvalidTokenError as exc:
        raise AppError(
            "UNAUTHORIZED", "Authentication credentials are invalid or expired.", 401
        ) from exc

    try:
        user_id = UUID(str(claims["sub"]))
    except (KeyError, ValueError) as exc:
        raise AppError("UNAUTHORIZED", "Token subject is invalid.", 401) from exc

    email = claims.get("email")
    normalized_email = email.strip().lower() if isinstance(email, str) and email.strip() else None
    role = str(claims.get("role", "authenticated"))
    audience = str(claims.get("aud", settings.jwt_audience))

    return AuthenticatedPrincipal(
        user_id=user_id,
        email=normalized_email,
        role=role,
        audience=audience,
    )


def generate_invitation_token() -> tuple[str, str]:
    """Generate a cryptographically secure raw token and its SHA-256 hex digest."""
    raw_token = secrets.token_urlsafe(32)
    return raw_token, hash_invitation_token(raw_token)


def hash_invitation_token(raw_token: str) -> str:
    """Compute SHA-256 hex digest of a raw invitation token."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()

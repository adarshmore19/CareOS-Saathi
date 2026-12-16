"""Email delivery abstraction with development preview and SMTP provider support."""

import asyncio
import smtplib
from email.message import EmailMessage
from typing import Protocol
from urllib.parse import urlencode

import structlog

from app.core.config import Settings
from app.core.exceptions import AppError

logger = structlog.get_logger(__name__)


class EmailDeliveryService(Protocol):
    """Contract for sending invitation notifications."""

    async def send_invitation_email(
        self,
        *,
        invitation_id: str,
        recipient_email: str,
        intended_role: str,
        raw_token: str,
    ) -> str | None:
        """Deliver an invitation notification and optionally return a dev-only preview token."""


def _build_invitation_message(
    *,
    from_address: str,
    recipient_email: str,
    intended_role: str,
    app_base_url: str,
    raw_token: str,
) -> EmailMessage:
    query = urlencode({"token": raw_token})
    accept_url = f"{app_base_url.rstrip('/')}/onboarding?{query}"
    role_label = "Family Member" if intended_role == "FAMILY" else "Caretaker"

    msg = EmailMessage()
    msg["Subject"] = f"CareOS Saathi Invitation ({role_label})"
    msg["From"] = from_address
    msg["To"] = recipient_email
    msg.set_content(
        "\n".join(
            [
                f"You have been invited to join CareOS Saathi as a {role_label}.",
                "",
                "Sign in with this email address and accept your single-use invitation:",
                accept_url,
                "",
                "Or enter this invitation token in your dashboard:",
                raw_token,
                "",
                "If you did not expect this invitation, you can safely ignore this message.",
            ]
        )
    )
    return msg


class DevInvitationDeliveryService:
    """Development/test invitation delivery that never logs raw tokens."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    async def send_invitation_email(
        self,
        *,
        invitation_id: str,
        recipient_email: str,
        intended_role: str,
        raw_token: str,
    ) -> str | None:
        logger.info(
            "invitation_dispatched",
            invitation_id=invitation_id,
            intended_role=intended_role,
            mode="dev_preview" if self._settings.app_env in ("development", "test") else "noop",
        )
        if self._settings.app_env in ("development", "test"):
            return raw_token
        return None


class DisabledEmailDeliveryService:
    """No-op provider used when outbound email is intentionally disabled."""

    async def send_invitation_email(
        self,
        *,
        invitation_id: str,
        recipient_email: str,
        intended_role: str,
        raw_token: str,
    ) -> str | None:
        logger.info(
            "invitation_dispatched",
            invitation_id=invitation_id,
            intended_role=intended_role,
            mode="disabled",
        )
        return None


class SMTPInvitationDeliveryService:
    """SMTP email provider with STARTTLS support, bounded retries, and safe logging."""

    def __init__(self, settings: Settings, max_retries: int = 2) -> None:
        self._settings = settings
        self._max_retries = max_retries

    def _send_sync(self, msg: EmailMessage) -> None:
        assert self._settings.smtp_host is not None
        with smtplib.SMTP(
            host=self._settings.smtp_host,
            port=self._settings.smtp_port,
            timeout=10,
        ) as client:
            if self._settings.smtp_use_tls:
                client.starttls()
            if self._settings.smtp_username and self._settings.smtp_password is not None:
                client.login(
                    self._settings.smtp_username,
                    self._settings.smtp_password.get_secret_value(),
                )
            client.send_message(msg)

    async def send_invitation_email(
        self,
        *,
        invitation_id: str,
        recipient_email: str,
        intended_role: str,
        raw_token: str,
    ) -> str | None:
        msg = _build_invitation_message(
            from_address=self._settings.email_from_address,
            recipient_email=recipient_email,
            intended_role=intended_role,
            app_base_url=self._settings.app_base_url,
            raw_token=raw_token,
        )

        last_exc: Exception | None = None
        for attempt in range(self._max_retries + 1):
            try:
                await asyncio.to_thread(self._send_sync, msg)
                logger.info(
                    "invitation_dispatched",
                    invitation_id=invitation_id,
                    intended_role=intended_role,
                    mode="smtp",
                    attempt=attempt + 1,
                )
                return None
            except (OSError, smtplib.SMTPException) as exc:
                last_exc = exc
                logger.warning(
                    "invitation_smtp_retry",
                    invitation_id=invitation_id,
                    attempt=attempt + 1,
                    error_type=type(exc).__name__,
                )
                if attempt < self._max_retries:
                    await asyncio.sleep(0.1 * (attempt + 1))

        logger.error(
            "invitation_smtp_failed",
            invitation_id=invitation_id,
            error_type=type(last_exc).__name__ if last_exc else "UnknownError",
        )
        raise AppError(
            "EMAIL_DELIVERY_FAILED",
            "Invitation could not be delivered via email right now. Please try again.",
            502,
        )


def build_email_delivery_service(settings: Settings) -> EmailDeliveryService:
    """Instantiate the configured invitation email delivery provider."""
    if settings.email_provider == "smtp":
        return SMTPInvitationDeliveryService(settings)
    if settings.email_provider == "disabled":
        return DisabledEmailDeliveryService()
    return DevInvitationDeliveryService(settings)

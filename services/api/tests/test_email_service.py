"""Tests for invitation email provider abstraction against an in-process SMTP server."""

import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import pytest
from app.core.config import Settings
from app.core.exceptions import AppError
from app.services.email_service import (
    DisabledEmailDeliveryService,
    SMTPInvitationDeliveryService,
    build_email_delivery_service,
)


@asynccontextmanager
async def run_local_smtp_server(
    *, fail_first_attempts: int = 0
) -> AsyncIterator[tuple[str, int, list[str]]]:
    """Start a minimal local asyncio SMTP server for real socket verification."""
    received_messages: list[str] = []
    attempt_counter = {"count": 0}

    async def handle_client(reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        attempt_counter["count"] += 1
        current_attempt = attempt_counter["count"]
        writer.write(b"220 careos-test-smtp ESMTP\r\n")
        await writer.drain()

        if current_attempt <= fail_first_attempts:
            writer.write(b"421 Temporary service failure\r\n")
            await writer.drain()
            writer.close()
            await writer.wait_closed()
            return

        in_data = False
        data_lines: list[str] = []
        try:
            while not reader.at_eof():
                raw = await reader.readline()
                if not raw:
                    break
                line = raw.decode("utf-8", errors="replace").rstrip("\r\n")
                if in_data:
                    if line == ".":
                        received_messages.append("\n".join(data_lines))
                        in_data = False
                        data_lines = []
                        writer.write(b"250 OK message queued\r\n")
                    else:
                        data_lines.append(line)
                elif line.upper().startswith(("EHLO", "HELO")):
                    writer.write(b"250-careos-test-smtp\r\n250 OK\r\n")
                elif line.upper().startswith(("MAIL FROM:", "RCPT TO:")):
                    writer.write(b"250 OK\r\n")
                elif line.upper() == "DATA":
                    in_data = True
                    writer.write(b"354 End data with <CR><LF>.<CR><LF>\r\n")
                elif line.upper() == "QUIT":
                    writer.write(b"221 Bye\r\n")
                    await writer.drain()
                    break
                else:
                    writer.write(b"250 OK\r\n")
                await writer.drain()
        finally:
            writer.close()
            await writer.wait_closed()

    server = await asyncio.start_server(handle_client, "127.0.0.1", 0)
    host, port = server.sockets[0].getsockname()[:2]
    try:
        yield host, port, received_messages
    finally:
        server.close()
        await server.wait_closed()


async def test_smtp_delivery_succeeds_and_retries_transient_error() -> None:
    """SMTPInvitationDeliveryService retries transient 421 failure and delivers message."""
    async with run_local_smtp_server(fail_first_attempts=1) as (host, port, messages):
        settings = Settings(
            _env_file=None,
            app_env="production",
            supabase_service_role_key="real-prod-service-key",
            supabase_jwt_secret="real-prod-jwt-secret-with-32-chars",
            email_provider="smtp",
            email_from_address="noreply@careos-saathi.example",
            smtp_host=host,
            smtp_port=port,
            smtp_use_tls=False,
        )
        service = build_email_delivery_service(settings)
        assert isinstance(service, SMTPInvitationDeliveryService)

        preview = await service.send_invitation_email(
            invitation_id="inv-123",
            recipient_email="priya@example.com",
            intended_role="FAMILY",
            raw_token="secret-raw-invite-token-xyz",
        )

        # Production SMTP mode never returns raw token in API payload
        assert preview is None
        assert len(messages) == 1
        assert "To: priya@example.com" in messages[0]
        assert "CareOS Saathi Invitation (Family Member)" in messages[0]
        assert "secret-raw-invite-token-xyz" in messages[0]


async def test_smtp_delivery_raises_safe_502_after_exhausting_retries() -> None:
    """Persistent SMTP failures raise safe 502 AppError without exposing credentials."""
    async with run_local_smtp_server(fail_first_attempts=5) as (host, port, _messages):
        settings = Settings(
            _env_file=None,
            app_env="test",
            email_provider="smtp",
            smtp_host=host,
            smtp_port=port,
            smtp_use_tls=False,
        )
        service = SMTPInvitationDeliveryService(settings, max_retries=1)
        with pytest.raises(AppError) as exc_info:
            await service.send_invitation_email(
                invitation_id="inv-456",
                recipient_email="kiran@example.com",
                intended_role="CARETAKER",
                raw_token="raw-token-abc",
            )
        assert exc_info.value.status_code == 502
        assert exc_info.value.code == "EMAIL_DELIVERY_FAILED"


async def test_disabled_email_provider_returns_none() -> None:
    """Disabled provider returns None without sending or returning preview tokens."""
    settings = Settings(_env_file=None, app_env="test", email_provider="disabled")
    service = build_email_delivery_service(settings)
    assert isinstance(service, DisabledEmailDeliveryService)
    res = await service.send_invitation_email(
        invitation_id="inv-789",
        recipient_email="user@example.com",
        intended_role="FAMILY",
        raw_token="raw-token",
    )
    assert res is None

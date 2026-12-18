"""Tests for Module A document storage, validation, real local OCR, verification, and authz."""

import shutil
from collections.abc import AsyncIterator
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from uuid import UUID, uuid4

import httpx
import jwt
import pytest
from app.core.config import Settings
from app.core.rate_limit import RateLimiter
from app.main import create_app
from app.models import Base, ElderProfile, Profile, UserRole
from app.services.ocr_service import _run_cli, build_ocr_provider
from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

JWT_SECRET = "test-jwt-secret-at-least-32-bytes-long"


def _auth_headers(user_id: UUID, email: str) -> dict[str, str]:
    now = datetime.now(UTC)
    token = jwt.encode(
        {
            "sub": str(user_id),
            "email": email,
            "role": "authenticated",
            "aud": "authenticated",
            "iss": "http://127.0.0.1:54321/auth/v1",
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(minutes=30)).timestamp()),
        },
        JWT_SECRET,
        algorithm="HS256",
    )
    return {"Authorization": f"Bearer {token}"}


def _build_minimal_pdf(text: str) -> bytes:
    """Create a valid minimal PDF 1.4 containing one text stream readable by pdftotext."""
    escaped = text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
    stream_body = f"BT\n/F1 14 Tf\n72 720 Td\n({escaped}) Tj\nET\n".encode("latin-1")
    objects = [
        b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
        (
            b"3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
            b"/Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n"
        ),
        (
            f"4 0 obj\n<< /Length {len(stream_body)} >>\nstream\n".encode("latin-1")
            + stream_body
            + b"endstream\nendobj\n"
        ),
        b"5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    ]
    header = b"%PDF-1.4\n"
    offsets: list[int] = []
    body = bytearray(header)
    for obj in objects:
        offsets.append(len(body))
        body.extend(obj)
    xref_pos = len(body)
    body.extend(f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode("latin-1"))
    for off in offsets:
        body.extend(f"{off:010d} 00000 n \n".encode("latin-1"))
    body.extend(
        f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\n"
        f"startxref\n{xref_pos}\n%%EOF\n".encode("latin-1")
    )
    return bytes(body)


@pytest.fixture
async def docs_app(
    tmp_path: Path,
) -> AsyncIterator[tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession], UUID, UUID, UUID]]:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")

    @event.listens_for(engine.sync_engine, "connect")
    def _enable_fks(dbapi_connection: object, _record: object) -> None:
        cursor = dbapi_connection.cursor()  # type: ignore[attr-defined]
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(bind=engine, class_=AsyncSession, expire_on_commit=False)
    settings = Settings(
        _env_file=None,
        app_env="test",
        api_version="0.1.0-test",
        log_level="WARNING",
        cors_origins=["http://localhost:3000"],
        database_url="postgresql+asyncpg://postgres:postgres@127.0.0.1:54322/postgres",
        redis_url="redis://127.0.0.1:6379/0",
        supabase_url="http://127.0.0.1:54321",
        supabase_jwt_secret=JWT_SECRET,
        document_storage_mode="local",
        document_local_dir=str(tmp_path / "vault"),
        ocr_provider="tesseract_local",
    )
    app = create_app(settings)
    app.state.db_engine = engine
    app.state.session_factory = session_factory
    app.state.rate_limiter = RateLimiter(None)

    elder_user = uuid4()
    outsider_user = uuid4()
    elder_id = uuid4()

    async with session_factory() as session:
        session.add_all(
            [
                Profile(
                    id=elder_user,
                    full_name="Elder Owner",
                    email="elder-doc@example.com",
                    preferred_language="en",
                    onboarding_completed=True,
                ),
                Profile(
                    id=outsider_user,
                    full_name="Outsider User",
                    email="outsider-doc@example.com",
                    preferred_language="en",
                    onboarding_completed=True,
                ),
            ]
        )
        await session.flush()
        session.add_all(
            [
                UserRole(user_id=elder_user, role="ELDER"),
                UserRole(user_id=outsider_user, role="ELDER"),
                ElderProfile(
                    id=elder_id,
                    user_id=elder_user,
                    created_by_user_id=elder_user,
                    full_name="Elder Owner",
                    date_of_birth=date(1955, 1, 1),
                    preferred_language="en",
                ),
            ]
        )
        await session.commit()

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as async_client:
        yield async_client, session_factory, elder_id, elder_user, outsider_user

    await engine.dispose()


async def test_document_upload_real_ocr_manual_verification_preview_and_idor(
    docs_app: tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession], UUID, UUID, UUID],
) -> None:
    client, _sf, elder_id, elder_user, outsider_user = docs_app
    headers = _auth_headers(elder_user, "elder-doc@example.com")
    outsider_headers = _auth_headers(outsider_user, "outsider-doc@example.com")

    pdf_bytes = _build_minimal_pdf("Maharashtra Income Certificate Rs 18500 PIN 411001")
    expiry = (date.today() + timedelta(days=15)).isoformat()

    upload_resp = await client.post(
        f"/api/v1/elders/{elder_id}/documents",
        headers=headers,
        data={
            "title": "Tehsildar Income Certificate",
            "category": "INCOME_CERTIFICATE",
            "expiry_date": expiry,
            "run_ocr": "true",
        },
        files={"file": ("income.pdf", pdf_bytes, "application/pdf")},
    )
    assert upload_resp.status_code == 201
    doc = upload_resp.json()["data"]
    doc_id = doc["id"]
    assert doc["ocrStatus"] == "COMPLETED"
    assert "18500" in (doc["ocrRawText"] or "")
    assert doc["ocrExtractedFields"]["income_amount_detected"] == 18500
    assert doc["ocrExtractedFields"]["pin_code"] == "411001"
    assert doc["isExpiringSoon"] is True
    assert doc["isVerifiedByUser"] is False

    # Manual verification must preserve raw extracted text intact
    verify_resp = await client.patch(
        f"/api/v1/elders/{elder_id}/documents/{doc_id}/verify-fields",
        headers=headers,
        json={
            "verifiedFields": {"incomeAmountInr": 18500, "stateCode": "MH"},
            "markVerified": True,
        },
    )
    assert verify_resp.status_code == 200
    verified_doc = verify_resp.json()["data"]
    assert verified_doc["isVerifiedByUser"] is True
    assert verified_doc["verifiedFields"]["incomeAmountInr"] == 18500
    assert "18500" in (verified_doc["ocrRawText"] or "")
    assert len(verified_doc["history"]) >= 3

    # Search & expiry filters
    list_resp = await client.get(
        f"/api/v1/elders/{elder_id}/documents",
        headers=headers,
        params={"category": "INCOME_CERTIFICATE", "q": "Tehsildar", "expiring_within_days": 30},
    )
    assert list_resp.status_code == 200
    assert len(list_resp.json()["data"]) == 1

    # Binary content streaming with nosniff
    content_resp = await client.get(
        f"/api/v1/elders/{elder_id}/documents/{doc_id}/content",
        headers=headers,
    )
    assert content_resp.status_code == 200
    assert content_resp.headers["x-content-type-options"] == "nosniff"
    assert content_resp.content == pdf_bytes

    # Cross-elder IDOR must be rejected
    idor_resp = await client.get(
        f"/api/v1/elders/{elder_id}/documents/{doc_id}",
        headers=outsider_headers,
    )
    assert idor_resp.status_code == 403

    # Delete removes record and binary content
    del_resp = await client.delete(
        f"/api/v1/elders/{elder_id}/documents/{doc_id}",
        headers=headers,
    )
    assert del_resp.status_code == 200
    after_resp = await client.get(
        f"/api/v1/elders/{elder_id}/documents/{doc_id}",
        headers=headers,
    )
    assert after_resp.status_code == 404


async def test_document_rejects_unsupported_and_spoofed_magic_bytes(
    docs_app: tuple[httpx.AsyncClient, async_sessionmaker[AsyncSession], UUID, UUID, UUID],
) -> None:
    client, _sf, elder_id, elder_user, _out = docs_app
    headers = _auth_headers(elder_user, "elder-doc@example.com")

    unsupported = await client.post(
        f"/api/v1/elders/{elder_id}/documents",
        headers=headers,
        data={"title": "Bad script", "category": "OTHER_GOVERNMENT_DOCUMENT"},
        files={"file": ("script.html", b"<script>alert(1)</script>", "text/html")},
    )
    assert unsupported.status_code == 415

    spoofed = await client.post(
        f"/api/v1/elders/{elder_id}/documents",
        headers=headers,
        data={"title": "Fake PDF", "category": "PAN"},
        files={"file": ("fake.pdf", b"NOT_A_REAL_PDF_HEADER", "application/pdf")},
    )
    assert spoofed.status_code == 422


async def test_multilingual_devanagari_hindi_marathi_and_english_ocr(
    tmp_path: Path,
) -> None:
    """Verify real Tesseract OCR extracts synthetic Hindi, Marathi, and English text."""
    tesseract_bin = shutil.which("tesseract")
    pango_bin = shutil.which("pango-view")
    if not tesseract_bin or not pango_bin:
        pytest.skip("Tesseract or pango-view binary unavailable on this host.")

    rc, stdout_bytes, _stderr = await _run_cli([tesseract_bin, "--list-langs"])
    if rc != 0:
        pytest.skip("Unable to inspect Tesseract installed languages.")
    available_langs = {
        line.strip() for line in stdout_bytes.decode("utf-8", "replace").splitlines()
    }
    if not {"eng", "hin", "mar"}.issubset(available_langs):
        pytest.skip("Required Tesseract eng/hin/mar packs unavailable on this host.")

    sample_png = tmp_path / "synthetic_devanagari.png"
    sample_text = (
        "CareOS Saathi Synthetic Test\n"
        "वरिष्ठ नागरिक स्वास्थ्य पत्र\n"
        "माझे नाव आणि औषध वेळापत्रक\n"
        "Income 24000 PIN 411001"
    )
    render_rc, _out, _err = await _run_cli(
        [
            pango_bin,
            "-q",
            "--font=Noto Sans Devanagari 28",
            "--margin=40",
            "--background=white",
            "--foreground=black",
            f"--text={sample_text}",
            "-o",
            str(sample_png),
        ]
    )
    if render_rc != 0 or not sample_png.exists():
        pytest.skip("Unable to render synthetic Devanagari PNG with pango-view.")

    settings = Settings(_env_file=None, ocr_tesseract_lang="eng+hin+mar")
    provider = build_ocr_provider(settings)
    result = await provider.extract(
        file_bytes=sample_png.read_bytes(),
        mime_type="image/png",
        category="INCOME_CERTIFICATE",
    )

    assert result.status == "COMPLETED"
    assert result.raw_text is not None
    assert "CareOS Saathi" in result.raw_text
    assert "वरिष्ठ नागरिक" in result.raw_text
    assert "माझे नाव" in result.raw_text
    assert result.extracted_fields.get("pin_code") == "411001"

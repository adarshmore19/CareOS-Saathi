"""Modular OCR extraction service supporting local PDF text, scanned PDFs, and images."""

import asyncio
import os
import re
import shutil
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Protocol

import structlog

from app.core.config import Settings

logger = structlog.get_logger(__name__)

SUPPORTED_OCR_MIME_TYPES = frozenset(
    {
        "application/pdf",
        "image/jpeg",
        "image/png",
        "image/webp",
    }
)

OCR_DISCLAIMER = (
    "Extracted automatically via OCR. Please review and manually confirm all values before use."
)

_PIN_RE = re.compile(r"\b([1-9]\d{5})\b")
_DATE_RE = re.compile(r"\b(\d{2}[/-]\d{2}[/-]\d{4}|\d{4}-\d{2}-\d{2})\b")
_PAN_RE = re.compile(r"\b([A-Z]{5}\d{4}[A-Z])\b")
_AADHAAR_RE = re.compile(r"\b(\d{4})[\s-]?(\d{4})[\s-]?(\d{4})\b")
_PERCENT_RE = re.compile(r"\b(100|[1-9]?\d)\s*%")
_INCOME_RE = re.compile(
    r"(?:income|rs\.?|inr|₹)\s*[:\-]?\s*([0-9][0-9,]{2,9})",
    re.IGNORECASE,
)


class UnsupportedOcrFormatError(Exception):
    """Raised when a document format is not supported by OCR."""


@dataclass(frozen=True)
class OcrExtractionResult:
    """Result returned by an OCR provider."""

    status: str
    provider: str
    raw_text: str | None
    extracted_fields: dict[str, Any]
    error_message: str | None = None


class OcrProvider(Protocol):
    """Modular provider contract for document OCR."""

    provider_name: str

    async def extract(
        self,
        *,
        file_bytes: bytes,
        mime_type: str,
        category: str,
    ) -> OcrExtractionResult:
        """Extract raw text and structured hints from uploaded document bytes."""


def extract_structured_fields(raw_text: str, category: str) -> dict[str, Any]:
    """Parse deterministic structured hints from real extracted text without fabricating data."""
    cleaned = raw_text.strip()
    if not cleaned:
        return {
            "word_count": 0,
            "line_count": 0,
            "category_hint": category,
            "disclaimer": OCR_DISCLAIMER,
        }

    fields: dict[str, Any] = {
        "word_count": len(cleaned.split()),
        "line_count": len([line for line in cleaned.splitlines() if line.strip()]),
        "category_hint": category,
        "disclaimer": OCR_DISCLAIMER,
    }

    dates = _DATE_RE.findall(cleaned)
    if dates:
        fields["detected_dates"] = list(dict.fromkeys(dates))[:5]

    pins = _PIN_RE.findall(cleaned)
    if pins:
        fields["pin_code"] = pins[0]

    pan_match = _PAN_RE.search(cleaned)
    if pan_match:
        pan = pan_match.group(1)
        fields["pan_masked"] = f"XXXXX{pan[5:]}"

    aadhaar_match = _AADHAAR_RE.search(cleaned)
    if aadhaar_match:
        fields["aadhaar_last4"] = aadhaar_match.group(3)

    percent_match = _PERCENT_RE.search(cleaned)
    if percent_match and category in ("DISABILITY_CERTIFICATE", "MEDICAL_REPORT"):
        fields["disability_percent_detected"] = int(percent_match.group(1))

    income_match = _INCOME_RE.search(cleaned)
    if income_match and category in ("INCOME_CERTIFICATE", "PENSION_DOCUMENT"):
        digits = income_match.group(1).replace(",", "")
        if digits.isdigit():
            fields["income_amount_detected"] = int(digits)

    return fields


async def _run_cli(cmd: list[str], *, timeout_seconds: float = 25.0) -> tuple[int, bytes, bytes]:
    proc = await asyncio.create_subprocess_exec(
        *cmd,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )
    try:
        stdout, stderr = await asyncio.wait_for(proc.communicate(), timeout=timeout_seconds)
        return proc.returncode or 0, stdout, stderr
    except TimeoutError as exc:
        proc.kill()
        await proc.wait()
        raise RuntimeError("OCR command timed out.") from exc


class LocalCliOcrProvider:
    """Real local OCR engine powered by poppler (`pdftotext`/`pdftoppm`) and Tesseract."""

    provider_name = "tesseract_local"

    def __init__(self, tesseract_lang: str | None = None) -> None:
        self._tesseract_lang = tesseract_lang

    async def extract(
        self,
        *,
        file_bytes: bytes,
        mime_type: str,
        category: str,
    ) -> OcrExtractionResult:
        if mime_type not in SUPPORTED_OCR_MIME_TYPES:
            return OcrExtractionResult(
                status="UNSUPPORTED",
                provider=self.provider_name,
                raw_text=None,
                extracted_fields={},
                error_message=f"Unsupported format for OCR: {mime_type}.",
            )

        tmp_dir = Path(tempfile.mkdtemp(prefix="careos_ocr_"))
        try:
            if mime_type == "application/pdf":
                text = await self._extract_pdf_text(tmp_dir, file_bytes)
            else:
                ext = {
                    "image/jpeg": ".jpg",
                    "image/png": ".png",
                    "image/webp": ".webp",
                }[mime_type]
                img_path = tmp_dir / f"document{ext}"
                img_path.write_bytes(file_bytes)
                text = await self._run_tesseract(img_path)

            normalized = text.strip()
            return OcrExtractionResult(
                status="COMPLETED",
                provider=self.provider_name,
                raw_text=normalized,
                extracted_fields=extract_structured_fields(normalized, category),
                error_message=None,
            )
        except UnsupportedOcrFormatError as exc:
            return OcrExtractionResult(
                status="UNSUPPORTED",
                provider=self.provider_name,
                raw_text=None,
                extracted_fields={},
                error_message=str(exc),
            )
        except Exception as exc:
            logger.warning(
                "ocr_extraction_failed", provider=self.provider_name, reason=type(exc).__name__
            )
            return OcrExtractionResult(
                status="FAILED",
                provider=self.provider_name,
                raw_text=None,
                extracted_fields={},
                error_message=(
                    "Unable to extract text from this document. "
                    "You can still enter fields manually."
                ),
            )
        finally:
            shutil.rmtree(tmp_dir, ignore_errors=True)

    async def _extract_pdf_text(self, tmp_dir: Path, file_bytes: bytes) -> str:
        pdf_path = tmp_dir / "document.pdf"
        pdf_path.write_bytes(file_bytes)

        pdftotext_bin = shutil.which("pdftotext")
        if pdftotext_bin:
            rc, stdout, _stderr = await _run_cli([pdftotext_bin, "-layout", str(pdf_path), "-"])
            if rc == 0:
                decoded = stdout.decode("utf-8", errors="replace").strip()
                if decoded:
                    return decoded

        # Scanned PDF fallback: render up to first 3 pages and run Tesseract
        pdftoppm_bin = shutil.which("pdftoppm")
        if not pdftoppm_bin:
            raise RuntimeError("PDF rendering tool (pdftoppm) is unavailable on this host.")

        prefix = tmp_dir / "page"
        rc, _out, _err = await _run_cli(
            [pdftoppm_bin, "-png", "-r", "200", "-f", "1", "-l", "3", str(pdf_path), str(prefix)]
        )
        if rc != 0:
            raise RuntimeError("PDF rasterization failed.")

        pages = sorted(tmp_dir.glob("page-*.png"))
        if not pages:
            return ""
        chunks: list[str] = []
        for page_path in pages:
            page_text = await self._run_tesseract(page_path)
            if page_text.strip():
                chunks.append(page_text.strip())
        return "\n\n".join(chunks)

    async def _run_tesseract(self, image_path: Path) -> str:
        tesseract_bin = shutil.which("tesseract")
        if not tesseract_bin:
            raise RuntimeError("Tesseract binary is unavailable on this host.")

        # Respect explicit env override or validated Settings value without inventing missing packs
        lang = os.environ.get("OCR_TESSERACT_LANG") or self._tesseract_lang or "eng"
        rc, stdout, _stderr = await _run_cli(
            [tesseract_bin, str(image_path), "stdout", "-l", lang, "--oem", "3", "--psm", "6"]
        )
        if rc != 0:
            raise RuntimeError("Tesseract execution failed.")
        return stdout.decode("utf-8", errors="replace")


class DisabledOcrProvider:
    """Explicit disabled OCR provider returning clear operational status."""

    provider_name = "disabled"

    async def extract(
        self,
        *,
        file_bytes: bytes,
        mime_type: str,
        category: str,
    ) -> OcrExtractionResult:
        _ = (file_bytes, mime_type, category)
        return OcrExtractionResult(
            status="FAILED",
            provider=self.provider_name,
            raw_text=None,
            extracted_fields={},
            error_message="OCR processing is disabled by configuration.",
        )


def build_ocr_provider(settings: Settings) -> OcrProvider:
    """Factory returning the configured OCR provider."""
    if settings.ocr_provider == "disabled":
        return DisabledOcrProvider()
    return LocalCliOcrProvider(tesseract_lang=settings.ocr_tesseract_lang)

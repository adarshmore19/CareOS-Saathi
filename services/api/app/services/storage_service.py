"""Private document storage abstraction supporting local dev storage and Supabase Storage."""

import hashlib
import re
from pathlib import Path
from typing import Protocol
from uuid import UUID

import httpx

from app.core.config import Settings
from app.core.exceptions import AppError

ALLOWED_DOCUMENT_MIME_TYPES: dict[str, str] = {
    "application/pdf": ".pdf",
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}

_SAFE_NAME_RE = re.compile(r"[^A-Za-z0-9._-]+")


def sanitize_filename(file_name: str, mime_type: str) -> str:
    """Normalize uploaded filename to safe characters with canonical extension."""
    stem = Path(file_name).stem or "document"
    safe_stem = _SAFE_NAME_RE.sub("_", stem).strip("._")[:80] or "document"
    ext = ALLOWED_DOCUMENT_MIME_TYPES.get(mime_type, "")
    return f"{safe_stem}{ext}"


def validate_upload_bytes(
    *,
    content: bytes,
    declared_mime_type: str,
    max_bytes: int,
) -> tuple[str, str]:
    """Validate upload size, allowed MIME type, magic bytes, and return (mime_type, sha256)."""
    if not content:
        raise AppError("EMPTY_FILE", "Uploaded document cannot be empty.", 400)
    if len(content) > max_bytes:
        raise AppError(
            "FILE_TOO_LARGE",
            f"Document exceeds maximum allowed size of {max_bytes // (1024 * 1024)} MiB.",
            413,
        )

    mime = declared_mime_type.split(";")[0].strip().lower()
    if mime not in ALLOWED_DOCUMENT_MIME_TYPES:
        raise AppError(
            "UNSUPPORTED_MEDIA_TYPE",
            "Only PDF, JPEG, PNG, and WEBP documents are supported.",
            415,
        )

    if not _matches_magic_bytes(content, mime):
        raise AppError(
            "INVALID_DOCUMENT_FORMAT",
            "File contents do not match the declared document format.",
            422,
        )

    sha256 = hashlib.sha256(content).hexdigest()
    return mime, sha256


def _matches_magic_bytes(content: bytes, mime_type: str) -> bool:
    if mime_type == "application/pdf":
        return content.startswith(b"%PDF-")
    if mime_type == "image/jpeg":
        return content.startswith(b"\xff\xd8\xff")
    if mime_type == "image/png":
        return content.startswith(b"\x89PNG\r\n\x1a\n")
    if mime_type == "image/webp":
        return len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP"
    return False


def build_storage_object_path(elder_id: UUID, document_id: UUID, safe_file_name: str) -> str:
    """Build bucket object key matching Supabase Storage RLS helper path convention."""
    return f"{elder_id}/{document_id}/{safe_file_name}"


class DocumentStorageBackend(Protocol):
    """Contract for reading and writing encrypted/private elder documents."""

    async def put_bytes(
        self, *, bucket: str, object_path: str, data: bytes, mime_type: str
    ) -> None:
        """Store object bytes."""

    async def get_bytes(self, *, bucket: str, object_path: str) -> bytes:
        """Load object bytes."""

    async def delete_object(self, *, bucket: str, object_path: str) -> None:
        """Delete object bytes if present."""


class LocalDocumentStorageBackend:
    """Local filesystem storage backend used in native dev/test environments."""

    def __init__(self, root_dir: str | Path) -> None:
        self._root = Path(root_dir).resolve()

    def _resolve_safe_path(self, bucket: str, object_path: str) -> Path:
        base = (self._root / bucket).resolve()
        candidate = (base / object_path).resolve()
        if base not in candidate.parents:
            raise AppError("INVALID_PATH", "Invalid storage path requested.", 400)
        return candidate

    async def put_bytes(
        self, *, bucket: str, object_path: str, data: bytes, mime_type: str
    ) -> None:
        _ = mime_type
        target = self._resolve_safe_path(bucket, object_path)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)

    async def get_bytes(self, *, bucket: str, object_path: str) -> bytes:
        target = self._resolve_safe_path(bucket, object_path)
        if not target.is_file():
            raise AppError("DOCUMENT_FILE_NOT_FOUND", "Stored document file was not found.", 404)
        return target.read_bytes()

    async def delete_object(self, *, bucket: str, object_path: str) -> None:
        target = self._resolve_safe_path(bucket, object_path)
        if target.is_file():
            target.unlink()


class SupabaseDocumentStorageBackend:
    """Server-side Supabase Storage REST backend keeping service-role key strictly backend."""

    def __init__(self, settings: Settings) -> None:
        self._base_url = settings.supabase_url.rstrip("/")
        self._service_key = settings.supabase_service_role_key.get_secret_value()

    def _headers(self, extra: dict[str, str] | None = None) -> dict[str, str]:
        headers = {
            "Authorization": f"Bearer {self._service_key}",
            "apikey": self._service_key,
        }
        if extra:
            headers.update(extra)
        return headers

    async def put_bytes(
        self, *, bucket: str, object_path: str, data: bytes, mime_type: str
    ) -> None:
        url = f"{self._base_url}/storage/v1/object/{bucket}/{object_path}"
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                url,
                content=data,
                headers=self._headers({"Content-Type": mime_type, "x-upsert": "true"}),
            )
        if resp.status_code not in (200, 201):
            raise AppError(
                "STORAGE_UPLOAD_FAILED", "Failed to store document in Supabase Storage.", 502
            )

    async def get_bytes(self, *, bucket: str, object_path: str) -> bytes:
        url = f"{self._base_url}/storage/v1/object/{bucket}/{object_path}"
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.get(url, headers=self._headers())
        if resp.status_code == 404:
            raise AppError("DOCUMENT_FILE_NOT_FOUND", "Stored document file was not found.", 404)
        if resp.status_code != 200:
            raise AppError(
                "STORAGE_READ_FAILED", "Failed to read document from Supabase Storage.", 502
            )
        return resp.content

    async def delete_object(self, *, bucket: str, object_path: str) -> None:
        url = f"{self._base_url}/storage/v1/object/{bucket}/{object_path}"
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.delete(url, headers=self._headers())
        if resp.status_code not in (200, 204, 404):
            raise AppError(
                "STORAGE_DELETE_FAILED", "Failed to remove document from Supabase Storage.", 502
            )


def build_storage_backend(settings: Settings) -> DocumentStorageBackend:
    """Select local or Supabase Storage backend based on validated configuration."""
    if settings.document_storage_mode == "supabase":
        return SupabaseDocumentStorageBackend(settings)
    return LocalDocumentStorageBackend(settings.document_local_dir)

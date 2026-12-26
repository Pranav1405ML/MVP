from __future__ import annotations

import mimetypes
from pathlib import Path
from typing import Dict, List, Tuple

from fastapi import HTTPException, UploadFile

from ..config import Settings
from ..database import new_id
from ..models import MemoryMediaItem

MAX_MEDIA_FILES = 6
MAX_MEDIA_BYTES = 15 * 1024 * 1024  # 15 MB per file

ALLOWED_MEDIA_TYPES: Dict[str, Tuple[str, str]] = {
    "image/jpeg": ("image", ".jpg"),
    "image/png": ("image", ".png"),
    "image/webp": ("image", ".webp"),
    "image/gif": ("image", ".gif"),
    "video/mp4": ("video", ".mp4"),
    "video/webm": ("video", ".webm"),
    "video/quicktime": ("video", ".mov"),
    "audio/mpeg": ("audio", ".mp3"),
    "audio/wav": ("audio", ".wav"),
    "audio/x-wav": ("audio", ".wav"),
    "audio/webm": ("audio", ".webm"),
    "audio/ogg": ("audio", ".ogg"),
    "audio/mp4": ("audio", ".m4a"),
    "application/pdf": ("document", ".pdf"),
    "text/plain": ("document", ".txt"),
    "text/csv": ("document", ".csv"),
    "application/msword": ("document", ".doc"),
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": (
        "document",
        ".docx",
    ),
    "application/vnd.ms-excel": ("document", ".xls"),
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": (
        "document",
        ".xlsx",
    ),
}

ALLOWED_EXT_FALLBACK: Dict[str, Tuple[str, str, str]] = {
    ".jpg": ("image", ".jpg", "image/jpeg"),
    ".jpeg": ("image", ".jpg", "image/jpeg"),
    ".png": ("image", ".png", "image/png"),
    ".webp": ("image", ".webp", "image/webp"),
    ".gif": ("image", ".gif", "image/gif"),
    ".mp4": ("video", ".mp4", "video/mp4"),
    ".webm": ("video", ".webm", "video/webm"),
    ".mov": ("video", ".mov", "video/quicktime"),
    ".mp3": ("audio", ".mp3", "audio/mpeg"),
    ".wav": ("audio", ".wav", "audio/wav"),
    ".ogg": ("audio", ".ogg", "audio/ogg"),
    ".m4a": ("audio", ".m4a", "audio/mp4"),
    ".pdf": ("document", ".pdf", "application/pdf"),
    ".txt": ("document", ".txt", "text/plain"),
    ".csv": ("document", ".csv", "text/csv"),
    ".doc": ("document", ".doc", "application/msword"),
    ".docx": (
        "document",
        ".docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ),
    ".xls": ("document", ".xls", "application/vnd.ms-excel"),
    ".xlsx": (
        "document",
        ".xlsx",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ),
}


def media_storage_dir(settings: Settings) -> Path:
    path = Path(settings.database_path).resolve().parent / "memory_media"
    path.mkdir(parents=True, exist_ok=True)
    return path


async def save_uploaded_files(
    files: List[UploadFile], settings: Settings
) -> List[MemoryMediaItem]:
    if not files:
        raise HTTPException(status_code=400, detail="Please select at least one file.")
    if len(files) > MAX_MEDIA_FILES:
        raise HTTPException(
            status_code=400,
            detail=f"You can upload up to {MAX_MEDIA_FILES} files at a time.",
        )

    storage = media_storage_dir(settings)
    saved: List[MemoryMediaItem] = []

    for upload in files:
        raw_ct = (upload.content_type or "").split(";")[0].strip().lower()
        ext = Path(upload.filename or "").suffix.lower()

        if raw_ct in ALLOWED_MEDIA_TYPES:
            media_type, default_ext = ALLOWED_MEDIA_TYPES[raw_ct]
            content_type = raw_ct
        elif ext in ALLOWED_EXT_FALLBACK:
            media_type, default_ext, content_type = ALLOWED_EXT_FALLBACK[ext]
        else:
            guessed, _ = mimetypes.guess_type(upload.filename or "")
            if guessed and guessed in ALLOWED_MEDIA_TYPES:
                media_type, default_ext = ALLOWED_MEDIA_TYPES[guessed]
                content_type = guessed
            else:
                raise HTTPException(
                    status_code=400,
                    detail=f"Unsupported file type: {raw_ct or ext or 'unknown'}. Allowed: images, videos, audio, PDF, DOCX, XLSX, TXT, CSV.",
                )

        raw = await upload.read()
        if not raw:
            raise HTTPException(status_code=400, detail="Uploaded file is empty.")
        if len(raw) > MAX_MEDIA_BYTES:
            raise HTTPException(
                status_code=400,
                detail=f"File '{upload.filename or 'upload'}' exceeds the 15 MB limit.",
            )

        media_id = new_id("med")
        safe_name = f"{media_id}{default_ext}"
        dest = (storage / safe_name).resolve()
        if dest.parent != storage:
            raise HTTPException(status_code=400, detail="Invalid file path.")
        dest.write_bytes(raw)

        original_name = Path(upload.filename or safe_name).name[:120]
        saved.append(
            MemoryMediaItem(
                id=media_id,
                filename=original_name,
                url=f"/api/memories/media/{safe_name}",
                content_type=content_type,
                media_type=media_type,  # type: ignore[arg-type]
                size_bytes=len(raw),
            )
        )
    return saved

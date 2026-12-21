"""Downloader for Google Drive (gdown) and direct PDF URLs."""

from __future__ import annotations

import hashlib
import inspect
import logging
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

import requests

from config import (
    DOWNLOADS_DIR,
    MAX_PDF_SIZE_MB,
    MIN_PDF_SIZE_BYTES,
    REQUEST_TIMEOUT,
    USER_AGENT,
    PaperConfig,
)
from scraper import ScrapedLink

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class DownloadResult:
    success: bool
    file_path: Optional[Path] = None
    size_bytes: int = 0
    sha256: Optional[str] = None
    error: Optional[str] = None


def build_output_path(paper: PaperConfig, date_str: str, base_dir: Path = DOWNLOADS_DIR) -> Path:
    """Return /downloads/<Language>/<PaperName>/<PaperName>_YYYY-MM-DD.pdf."""
    filename = f"{paper.folder_name}_{date_str}.pdf"
    return base_dir / paper.language / paper.folder_name / filename


def is_valid_pdf(path: Path) -> bool:
    """Verify file exists, meets size threshold, and starts with %PDF-."""
    if not path.exists():
        return False
    size = path.stat().st_size
    if size < MIN_PDF_SIZE_BYTES or size > MAX_PDF_SIZE_MB * 1024 * 1024:
        return False
    try:
        with path.open("rb") as fh:
            header = fh.read(5)
        return header == b"%PDF-"
    except OSError:
        return False


def compute_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


class PdfDownloader:
    """Downloads complete newspaper PDFs into the Next.js public downloads folder."""

    def __init__(self, downloads_dir: Path = DOWNLOADS_DIR, timeout: int = REQUEST_TIMEOUT) -> None:
        self.downloads_dir = downloads_dir
        self.timeout = timeout

    def download(self, link: ScrapedLink, date_str: str) -> DownloadResult:
        output_path = build_output_path(link.paper, date_str, self.downloads_dir)
        output_path.parent.mkdir(parents=True, exist_ok=True)
        temp_path = output_path.with_suffix(".pdf.part")

        if link.kind == "gdrive" and link.drive_id:
            result = self._download_gdrive(link.drive_id, temp_path)
        else:
            result = self._download_direct(link.download_url, temp_path)

        if not result.success:
            temp_path.unlink(missing_ok=True)
            return result

        if not is_valid_pdf(temp_path):
            size = temp_path.stat().st_size if temp_path.exists() else 0
            temp_path.unlink(missing_ok=True)
            return DownloadResult(
                success=False,
                error=f"Downloaded file failed PDF validation (size={size} bytes).",
            )

        temp_path.replace(output_path)
        return DownloadResult(
            success=True,
            file_path=output_path,
            size_bytes=output_path.stat().st_size,
            sha256=compute_sha256(output_path),
        )

    def _download_gdrive(self, drive_id: str, temp_path: Path) -> DownloadResult:
        try:
            import gdown
        except ImportError:
            return DownloadResult(
                success=False,
                error="gdown is not installed. Run `pip install -r requirements.txt`.",
            )

        try:
            kwargs: dict[str, object] = {
                "id": drive_id,
                "output": str(temp_path),
                "quiet": False,
            }
            if "clobber" in inspect.signature(gdown.download).parameters:
                kwargs["clobber"] = True
            out = gdown.download(**kwargs)  # type: ignore[arg-type]
            if not out or not temp_path.exists():
                return DownloadResult(success=False, error="gdown returned no file.")
            return DownloadResult(success=True, file_path=temp_path)
        except Exception as exc:  # noqa: BLE001
            logger.error("gdown failed for Drive ID %s: %s", drive_id, exc)
            return DownloadResult(success=False, error=str(exc))

    def _download_direct(self, url: str, temp_path: Path) -> DownloadResult:
        headers = {"User-Agent": USER_AGENT}
        max_bytes = MAX_PDF_SIZE_MB * 1024 * 1024
        try:
            with requests.get(
                url,
                headers=headers,
                stream=True,
                timeout=self.timeout,
                allow_redirects=True,
            ) as response:
                if response.status_code in (403, 429):
                    return DownloadResult(
                        success=False,
                        error=f"Remote host declined request (HTTP {response.status_code}).",
                    )
                response.raise_for_status()
                written = 0
                with temp_path.open("wb") as fh:
                    for chunk in response.iter_content(chunk_size=65536):
                        if not chunk:
                            continue
                        written += len(chunk)
                        if written > max_bytes:
                            return DownloadResult(
                                success=False,
                                error=f"PDF exceeded max size limit ({MAX_PDF_SIZE_MB} MB).",
                            )
                        fh.write(chunk)
            return DownloadResult(success=True, file_path=temp_path, size_bytes=written)
        except requests.RequestException as exc:
            logger.error("Direct PDF download failed for %s: %s", url, exc)
            return DownloadResult(success=False, error=str(exc))

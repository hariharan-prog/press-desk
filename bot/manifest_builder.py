"""Scans web/public/downloads and builds web/public/data/manifest.json."""

from __future__ import annotations

import json
import logging
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from config import ALL_PAPERS, DOWNLOADS_DIR, MANIFEST_PATH, PaperConfig

logger = logging.getLogger(__name__)

DATE_PATTERN = re.compile(r"_(\d{4}-\d{2}-\d{2})\.pdf$", re.IGNORECASE)


def _slugify(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")


def _match_paper(language: str, folder_name: str) -> Optional[PaperConfig]:
    folder_norm = folder_name.strip().lower()
    lang_norm = language.strip().lower()
    for paper in ALL_PAPERS:
        if paper.language.lower() == lang_norm and (
            paper.folder_name.lower() == folder_norm
            or paper.name.lower() == folder_norm
            or paper.slug == _slugify(folder_name)
        ):
            return paper
    return None


def _get_page_count(pdf_path: Path) -> Optional[int]:
    try:
        from pypdf import PdfReader

        reader = PdfReader(str(pdf_path))
        return len(reader.pages)
    except Exception as exc:  # noqa: BLE001
        logger.debug("Could not read page count for %s: %s", pdf_path, exc)
        return None


def build_manifest(
    downloads_dir: Path = DOWNLOADS_DIR,
    manifest_path: Path = MANIFEST_PATH,
) -> Dict[str, Any]:
    """Scan downloaded PDFs and atomically write manifest.json."""
    editions: List[Dict[str, Any]] = []
    papers_index: Dict[str, Dict[str, Any]] = {}

    # Cache previously computed page counts by (fileName, fileSizeBytes) so live rebuilds are instant.
    cached_page_counts: Dict[tuple[str, int], int] = {}
    if manifest_path.exists():
        try:
            existing = json.loads(manifest_path.read_text(encoding="utf-8"))
            for prev in existing.get("editions", []):
                pc = prev.get("pageCount")
                if isinstance(pc, int) and pc > 0:
                    cached_page_counts[(prev.get("fileName", ""), prev.get("fileSizeBytes", -1))] = pc
        except (json.JSONDecodeError, OSError):
            pass

    if downloads_dir.exists():
        for pdf_path in sorted(downloads_dir.rglob("*.pdf")):
            try:
                rel = pdf_path.relative_to(downloads_dir)
            except ValueError:
                continue
            parts = rel.parts
            if len(parts) < 3:
                # Expected structure: <Language>/<PaperName>/<PaperName>_YYYY-MM-DD.pdf
                continue

            language, folder_name = parts[0], parts[1]
            filename = pdf_path.name
            match = DATE_PATTERN.search(filename)
            stat = pdf_path.stat()
            updated_at = datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).isoformat()
            edition_date = match.group(1) if match else updated_at[:10]

            matched_paper = _match_paper(language, folder_name)
            slug = matched_paper.slug if matched_paper else _slugify(folder_name)
            paper_name = matched_paper.name if matched_paper else folder_name

            web_url = "/downloads/" + "/".join(parts)
            cache_key = (filename, stat.st_size)
            page_count = cached_page_counts.get(cache_key)
            if page_count is None:
                page_count = _get_page_count(pdf_path)

            edition_entry = {
                "id": f"{slug}-{edition_date}",
                "paperSlug": slug,
                "paperName": paper_name,
                "language": language,
                "date": edition_date,
                "pdfUrl": web_url,
                "fileName": filename,
                "fileSizeBytes": stat.st_size,
                "pageCount": page_count,
                "updatedAt": updated_at,
                "source": "live",
            }
            editions.append(edition_entry)

            paper_bucket = papers_index.setdefault(
                slug,
                {
                    "slug": slug,
                    "name": paper_name,
                    "language": language,
                    "latestDate": edition_date,
                    "latestPdfUrl": web_url,
                    "editionCount": 0,
                    "dates": [],
                },
            )
            paper_bucket["editionCount"] += 1
            if edition_date not in paper_bucket["dates"]:
                paper_bucket["dates"].append(edition_date)
            if edition_date >= paper_bucket["latestDate"]:
                paper_bucket["latestDate"] = edition_date
                paper_bucket["latestPdfUrl"] = web_url

    editions.sort(key=lambda item: (item["date"], item["paperName"]), reverse=True)
    for bucket in papers_index.values():
        bucket["dates"].sort(reverse=True)

    available_dates = sorted({e["date"] for e in editions}, reverse=True)
    languages = sorted({e["language"] for e in editions})

    manifest: Dict[str, Any] = {
        "version": 1,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "totalEditions": len(editions),
        "totalPapers": len(papers_index),
        "availableDates": available_dates,
        "languages": languages,
        "papers": list(papers_index.values()),
        "editions": editions,
    }

    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = manifest_path.with_suffix(".tmp")
    tmp_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    tmp_path.replace(manifest_path)

    logger.info(
        "Manifest updated at %s (%d editions across %d papers).",
        manifest_path,
        manifest["totalEditions"],
        manifest["totalPapers"],
    )
    return manifest


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
    build_manifest()

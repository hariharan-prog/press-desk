#!/usr/bin/env python3
"""
Gemini Vision Parallel PDF Processor (Option 2 + Option 3).

Skips slow/noisy Tesseract OCR completely:
- Renders the top main news pages (default: pages 1-3) of each daily PDF to JPEG
- Sends each page image straight to Gemini Vision (`gemini-3-flash-preview` with
  automatic model fallback) to OCR + translate to English + categorize in ONE call
- Deduplicates headlines per paper and syncs INCREMENTALLY to Supabase public.articles
  after every single paper so progress is never lost
- Designed to run in parallel GitHub Actions matrix jobs grouped by language
  (finishes all 13 languages in ~5-8 minutes instead of 45-90 minutes).
"""

from __future__ import annotations

import argparse
import base64
import difflib
import hashlib
import json
import logging
import os
import re
import sys
import tempfile
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import requests
from dotenv import load_dotenv

PIPELINE_DIR = Path(__file__).resolve().parent
if str(PIPELINE_DIR) not in sys.path:
    sys.path.insert(0, str(PIPELINE_DIR))

load_dotenv(PIPELINE_DIR / ".env")

import processor  # noqa: E402

LOG = logging.getLogger("vision_processor")
IST = timezone(timedelta(hours=5, minutes=30))

VALID_CATEGORIES = (
    "Politics",
    "Business",
    "Sports",
    "Cinema",
    "Technology",
    "Editorial",
    "National",
    "World",
    "Education",
    "Health",
    "Local News",
)

VISION_PROMPT = """You are reading page {page_number} of an Indian daily newspaper ({paper_name}, language: {language}).
Extract EVERY clearly legible news article visible on this page, ignoring classifieds, tiny ads, masthead watermarks, weather/TV listing tables, tenders, legal notices, obituaries, and IPO/investor prospectus advertisements (e.g., ASBA, Basis for Offer Price, Indicative Timetable for the Offer, Listing of Equity Shares on BSE/NSE, Additional Information for Investors).

For each article:
- Translate from {language} into clear, accurate English news prose.
- Preserve ALL proper nouns, numbers, dates, locations, and quotes accurately.
- Classify `category` strictly as ONE of:
  Politics, Business, Sports, Cinema, Technology, Editorial, National, World, Education, Health, Local News

Return ONLY a valid JSON array (no markdown fences) where each element has exactly these keys:
- "original_headline": string (headline in original script, or English if English paper)
- "english_headline": string (clear English headline)
- "english_summary": string (2-4 crisp sentences summarizing the story)
- "english_content": string (full translated article text visible on the page)
- "category": string (one of the 11 allowed categories above)
- "page_number": integer ({page_number})

If no legible news articles appear on this page, return []."""

_STATE_LOCK = threading.Lock()
_GEMINI_DISABLED_UNTIL = 0.0


def _render_pdf_page_jpeg(pdf_path: Path, page_index: int, dpi: int = 160, max_width: int = 1800) -> bytes:
    """Render a single PDF page to a crisp JPEG byte buffer bounded to max_width."""
    import fitz  # PyMuPDF

    doc = fitz.open(str(pdf_path))
    try:
        page = doc[page_index]
        scale = dpi / 72.0
        # Guard width so broadsheet pages stay fast & within Gemini payload sweet spot
        if page.rect.width * scale > max_width:
            scale = max_width / max(page.rect.width, 1.0)
        mat = fitz.Matrix(scale, scale)
        pix = page.get_pixmap(matrix=mat, colorspace=fitz.csRGB, alpha=False)
        return pix.tobytes("jpeg", jpg_quality=82)
    finally:
        doc.close()


def _extract_articles_with_gemini_vision(
    jpeg_bytes: bytes,
    paper_name: str,
    language: str,
    page_number: int,
) -> list[dict[str, Any]]:
    """Send one page JPEG straight to Gemini Vision for OCR + translation + categorization."""
    global _GEMINI_DISABLED_UNTIL
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is not set.")

    with _STATE_LOCK:
        if time.monotonic() < _GEMINI_DISABLED_UNTIL:
            return []

    configured = os.getenv("GEMINI_MODEL", "gemini-3-flash-preview").strip() or "gemini-3-flash-preview"
    models_to_try = list(
        dict.fromkeys(
            [
                configured,
                "gemini-3-flash-preview",
                "gemini-3.1-flash-lite-preview",
                "gemini-flash-latest",
                "gemini-3.5-flash",
            ]
        )
    )

    prompt = VISION_PROMPT.format(
        page_number=page_number,
        paper_name=paper_name,
        language=language,
    )
    img_b64 = base64.b64encode(jpeg_bytes).decode("ascii")
    payload = {
        "contents": [
            {
                "parts": [
                    {"text": prompt},
                    {"inline_data": {"mime_type": "image/jpeg", "data": img_b64}},
                ]
            }
        ],
        "generationConfig": {
            "temperature": 0.1,
            "responseMimeType": "application/json",
        },
    }

    for model in models_to_try:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        try:
            resp = requests.post(url, params={"key": api_key}, json=payload, timeout=90)
            if resp.status_code in (401, 403):
                LOG.error("Gemini API HTTP %d — disabling Gemini Vision for this job.", resp.status_code)
                with _STATE_LOCK:
                    _GEMINI_DISABLED_UNTIL = time.monotonic() + 3600
                return []
            if resp.status_code == 404:
                LOG.warning("[%s p.%d] Model '%s' returned 404 — trying next.", paper_name, page_number, model)
                continue
            if resp.status_code in (429, 503):
                LOG.warning("[%s p.%d] Model '%s' HTTP %d — trying next.", paper_name, page_number, model, resp.status_code)
                time.sleep(2.0)
                continue
            resp.raise_for_status()

            data = resp.json()
            candidates = data.get("candidates") or []
            if not candidates:
                continue
            raw_text = candidates[0].get("content", {}).get("parts", [{}])[0].get("text", "").strip()
            if raw_text.startswith("```"):
                raw_text = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw_text, flags=re.IGNORECASE).strip()
            parsed = json.loads(raw_text)
            if isinstance(parsed, list):
                return [item for item in parsed if isinstance(item, dict)]
            LOG.warning("[%s p.%d] Unexpected JSON type %s from %s.", paper_name, page_number, type(parsed).__name__, model)
        except Exception as exc:  # noqa: BLE001
            LOG.warning("[%s p.%d] Model '%s' failed: %s", paper_name, page_number, model, exc)
    return []


def _stable_id(epaper_id: str, pub_date: str, page_number: int, headline: str) -> str:
    h = hashlib.sha1(f"vis|{epaper_id}|{pub_date}|{page_number}|{headline.lower().strip()}".encode("utf-8")).hexdigest()[:16]
    return f"vis-{h}"


_JUNK_AD_REGEX = re.compile(
    r"\b("
    r"asba:\s*a\s+simple|"
    r"basis\s+for\s+offer\s+price|"
    r"indicative\s+timetable\s+for\s+the\s+offer|"
    r"listing\s+of\s+equity\s+shares\s+on\s+bse|"
    r"additional\s+information\s+for\s+investors|"
    r"red\s+herring\s+prospectus|"
    r"notice\s+inviting\s+tender|"
    r"corrigendum\s+to\s+(?:the\s+)?(?:drhp|rhp|tender)|"
    r"public\s+notice\s+under\s+section"
    r")\b",
    re.IGNORECASE,
)


def _normalize_article(raw: dict[str, Any], paper: dict[str, Any], target_date: str, default_page: int) -> dict[str, Any] | None:
    en_head = str(raw.get("english_headline") or "").strip()
    en_body = str(raw.get("english_content") or "").strip()
    en_sum = str(raw.get("english_summary") or "").strip()
    orig_head = str(raw.get("original_headline") or en_head).strip()

    if len(en_head) < 12 or (len(en_body) < 30 and len(en_sum) < 30):
        return None
    if _JUNK_AD_REGEX.search(en_head) or _JUNK_AD_REGEX.search(en_sum[:200]):
        return None
    if not en_body:
        en_body = en_sum
    if not en_sum:
        en_sum = processor.build_summary(en_body, max_chars=420)

    cat = str(raw.get("category") or "").strip()
    if cat not in VALID_CATEGORIES:
        cat = processor.classify_category(en_head, en_body)

    try:
        page_no = max(1, int(raw.get("page_number") or default_page))
    except Exception:  # noqa: BLE001
        page_no = default_page

    return {
        "id": _stable_id(paper["id"], target_date, page_no, en_head),
        "epaper_id": paper["id"],
        "published_date": target_date,
        "original_language": paper["language"],
        "original_headline": orig_head[:300],
        "original_content": en_body[:4000],
        "english_headline": en_head[:300],
        "english_summary": en_sum[:500],
        "english_content": en_body[:4000],
        "category": cat,
        "page_number": page_no,
    }


def _deduplicate_rows(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    kept: list[dict[str, Any]] = []
    for row in rows:
        norm = re.sub(r"[^a-z0-9]+", " ", row["english_headline"].lower()).strip()
        if not norm:
            continue
        is_dup = False
        for idx, existing in enumerate(kept):
            ex_norm = re.sub(r"[^a-z0-9]+", " ", existing["english_headline"].lower()).strip()
            if difflib.SequenceMatcher(None, norm, ex_norm).ratio() >= 0.78:
                if len(row["english_content"]) > len(existing["english_content"]):
                    kept[idx] = row
                is_dup = True
                break
        if not is_dup:
            kept.append(row)
    return kept


def process_paper_vision(
    paper: dict[str, Any],
    target_date: str,
    max_pages: int,
    dpi: int,
    local_dir: Path | None = None,
) -> list[dict[str, Any]]:
    """Download one paper into a temp dir, run Gemini Vision on pages 1..max_pages, clean up."""
    import fitz

    name = paper["name"]
    lang = paper["language"]
    with tempfile.TemporaryDirectory(prefix="epaper_vis_") as tmp:
        pdf_path: Path | None = processor.find_local_pdf(local_dir, paper, target_date)
        if pdf_path is None:
            try:
                dl_url, kind, _detected_date = processor.scrape_pdf_link(paper, target_date)
                if not dl_url or not kind:
                    LOG.warning("[%s] No PDF link found for today.", name)
                    return []
                dest = Path(tmp) / f"{paper['id']}.pdf"
                ok = processor.download_pdf(dl_url, kind, dest)
                if not ok:
                    LOG.warning("[%s] PDF download returned False.", name)
                    return []
                pdf_path = dest
            except Exception as exc:  # noqa: BLE001
                LOG.warning("[%s] Download failed: %s", name, exc)
                return []

        if not pdf_path or not pdf_path.exists():
            return []

        try:
            doc = fitz.open(str(pdf_path))
            page_count = len(doc)
            doc.close()
        except Exception as exc:  # noqa: BLE001
            LOG.warning("[%s] Failed to open PDF: %s", name, exc)
            return []

        pages_to_read = min(page_count, max_pages) if max_pages > 0 else page_count
        LOG.info("[%s | %s] Running Gemini Vision on %d/%d page(s)...", name, lang, pages_to_read, page_count)

        rows: list[dict[str, Any]] = []
        for idx in range(pages_to_read):
            page_no = idx + 1
            try:
                jpeg = _render_pdf_page_jpeg(pdf_path, idx, dpi=dpi)
                extracted = _extract_articles_with_gemini_vision(jpeg, name, lang, page_no)
                for item in extracted:
                    norm_row = _normalize_article(item, paper, target_date, page_no)
                    if norm_row:
                        rows.append(norm_row)
                LOG.info("[%s p.%d] Extracted %d article(s).", name, page_no, len(extracted))
                time.sleep(0.5)
            except Exception as exc:  # noqa: BLE001
                LOG.warning("[%s p.%d] Vision page error: %s", name, page_no, exc)

        deduped = _deduplicate_rows(rows)
        LOG.info("[%s] Total unique articles: %d", name, len(deduped))
        return deduped


def get_already_synced_paper_ids(target_date: str) -> set[str]:
    """Return epaper_ids that already have at least one article stored for target_date."""
    sb_url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    key = (
        os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
        or os.getenv("SUPABASE_PUBLISHABLE_KEY", "").strip()
    )
    if not sb_url or not key:
        return set()
    synced: set[str] = set()
    page_size = 1000
    offset = 0
    try:
        while True:
            resp = requests.get(
                f"{sb_url}/rest/v1/articles",
                params={
                    "select": "epaper_id",
                    "published_date": f"eq.{target_date}",
                    "order": "epaper_id.asc",
                    "limit": str(page_size),
                    "offset": str(offset),
                },
                headers={"apikey": key, "Authorization": f"Bearer {key}"},
                timeout=20,
            )
            if not resp.ok:
                break
            rows = resp.json() or []
            for r in rows:
                if r.get("epaper_id"):
                    synced.add(str(r["epaper_id"]))
            if len(rows) < page_size:
                break
            offset += page_size
        return synced
    except Exception as exc:  # noqa: BLE001
        LOG.warning("Could not query already-synced paper IDs: %s", exc)
        return synced


def main() -> int:
    parser = argparse.ArgumentParser(description="Gemini Vision Parallel ePaper Processor")
    parser.add_argument("--date", default=datetime.now(IST).strftime("%Y-%m-%d"))
    parser.add_argument("--language", help="Language filter for matrix sharding (e.g. Tamil, Hindi)")
    parser.add_argument("--paper", help="Optional single paper slug")
    parser.add_argument("--max-papers", type=int, default=0)
    parser.add_argument("--max-pages", type=int, default=3, help="Main news pages per PDF (default: 3)")
    parser.add_argument("--dpi", type=int, default=160, help="Render DPI for Gemini Vision JPEG (default: 160)")
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--keep-days", type=int, default=1)
    parser.add_argument("--only-missing", action="store_true", help="Skip papers already synced for --date (fast dynamic catch-up)")
    parser.add_argument("--local-dir", type=Path)
    parser.add_argument("--dispatch-emails", action="store_true")
    args = parser.parse_args()

    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s", datefmt="%H:%M:%S")

    papers = processor.load_active_epapers(language_filter=args.language, paper_filter=args.paper)
    if args.only_missing and papers:
        synced_ids = get_already_synced_paper_ids(args.date)
        before = len(papers)
        papers = [p for p in papers if p["id"] not in synced_ids]
        LOG.info(
            "Dynamic catch-up (%s): %d/%d paper(s) already synced, %d missing.",
            args.language or "ALL",
            before - len(papers),
            before,
            len(papers),
        )
        if not papers:
            LOG.info("All active ePapers for %s are already synced — nothing to do!", args.language or "ALL")
            return 0
    if args.max_papers > 0:
        papers = papers[: args.max_papers]
    if not papers:
        LOG.warning("No matching active ePapers found (language=%s).", args.language)
        return 0

    LOG.info(
        "Starting Gemini Vision pipeline | lang=%s | papers=%d | max_pages=%d | dpi=%d",
        args.language or "ALL",
        len(papers),
        args.max_pages,
        args.dpi,
    )

    total_upserted = 0
    last_row: dict[str, Any] | None = None
    sync_lock = threading.Lock()

    with ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        futures = {
            pool.submit(process_paper_vision, p, args.date, args.max_pages, args.dpi, args.local_dir): p
            for p in papers
        }
        for future in as_completed(futures):
            paper = futures[future]
            try:
                rows = future.result()
            except Exception as exc:  # noqa: BLE001
                LOG.error("[%s] Unhandled vision error: %s", paper.get("name"), exc)
                continue
            if not rows:
                continue
            last_row = rows[-1]
            with sync_lock:
                try:
                    summary = processor.upsert_articles_to_supabase(rows, keep_days=0)
                    if summary:
                        total_upserted += int(summary.get("upserted") or 0)
                        LOG.info("[%s] Synced %d article(s) to Supabase (job total=%d).", paper.get("name"), len(rows), total_upserted)
                except Exception as exc:  # noqa: BLE001
                    LOG.error("[%s] Supabase sync failed: %s", paper.get("name"), exc)

    if last_row is not None and args.keep_days > 0:
        try:
            processor.upsert_articles_to_supabase([last_row], keep_days=args.keep_days)
        except Exception as exc:  # noqa: BLE001
            LOG.warning("Retention prune failed: %s", exc)

    LOG.info("Vision job finished | language=%s | total_upserted=%d", args.language or "ALL", total_upserted)

    if args.dispatch_emails and total_upserted > 0:
        try:
            processor.trigger_email_dispatch()
        except Exception as exc:  # noqa: BLE001
            LOG.error("Auto email dispatch failed: %s", exc)

    return 0


if __name__ == "__main__":
    sys.exit(main())

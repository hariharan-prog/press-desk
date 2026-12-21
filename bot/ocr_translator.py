#!/usr/bin/env python3
"""
High-DPI Overlapping Tiled OCR & English Translation Pipeline for PressDesk.

Features:
- Renders each PDF page at 350-400 DPI (bounded by MAX_WIDTH = 4200px) using PyMuPDF (fitz).
- Enhances tiny regional print characters with grayscale conversion, CLAHE contrast stretch,
  and mild unsharp masking via OpenCV / Pillow.
- Slices each broadsheet page into 4 overlapping quadrants (2x2 grid, 15% overlap) so no
  column or headline is split across tile boundaries.
- Sends each tile individually to Gemini Multimodal (google-genai) using GEMINI_API_KEY
  from bot/.env, with optional pytesseract fallback when GEMINI_API_KEY is absent.
- Deduplicates overlapping cross-tile articles per page via difflib.SequenceMatcher (>= 0.78),
  keeping the longer, more complete version.
- Persists incremental per-page progress in bot/ocr_state.json for safe resume after interruption.
- Retries transient/rate-limit errors with exponential backoff (max 3 attempts) and runs
  with configurable MAX_WORKERS (default 2).
- Atomically writes final structured feed to ../web/public/data/smart-news-feed.json.
"""

from __future__ import annotations

import argparse
import difflib
import hashlib
import io
import json
import logging
import os
import re
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from dotenv import load_dotenv

BOT_DIR = Path(__file__).resolve().parent
PLATFORM_DIR = BOT_DIR.parent
WEB_PUBLIC_DIR = PLATFORM_DIR / "web" / "public"
MANIFEST_PATH = WEB_PUBLIC_DIR / "data" / "manifest.json"
FEED_OUTPUT_PATH = WEB_PUBLIC_DIR / "data" / "smart-news-feed.json"
STATE_PATH = BOT_DIR / "ocr_state.json"

load_dotenv(BOT_DIR / ".env")

# Strict category enum matching Smart News UI
ALLOWED_CATEGORIES: tuple[str, ...] = (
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

CATEGORY_LOOKUP: dict[str, str] = {c.lower(): c for c in ALLOWED_CATEGORIES}
CATEGORY_LOOKUP.update(
    {
        "tech": "Technology",
        "science": "Technology",
        "finance": "Business",
        "economy": "Business",
        "markets": "Business",
        "entertainment": "Cinema",
        "movies": "Cinema",
        "opinion": "Editorial",
        "regional": "Local News",
        "local": "Local News",
        "city": "Local News",
        "state": "Local News",
        "international": "World",
        "india": "National",
    }
)

TESSERACT_LANG_MAP: dict[str, str] = {
    "English": "eng",
    "Hindi": "hin+eng",
    "Tamil": "tam+eng",
    "Telugu": "tel+eng",
    "Malayalam": "mal+eng",
    "Kannada": "kan+eng",
    "Marathi": "mar+eng",
    "Bengali": "ben+eng",
    "Gujarati": "guj+eng",
    "Punjabi": "pan+eng",
    "Odia": "ori+eng",
    "Assamese": "asm+eng",
    "Urdu": "urd+eng",
}

DEFAULT_DPI = 380
MIN_DPI = 350
MAX_DPI = 400
MAX_PAGE_WIDTH_PX = 4200
TILE_OVERLAP_RATIO = 0.15
DEDUP_SIMILARITY_THRESHOLD = 0.78
MAX_RETRIES = 3

STATE_LOCK = threading.Lock()
LOG = logging.getLogger("pressdesk.ocr")


def configure_logging(verbose: bool = False) -> None:
    level = logging.DEBUG if verbose else logging.INFO
    logging.basicConfig(
        level=level,
        format="%(asctime)s [%(levelname)s] %(message)s",
        datefmt="%H:%M:%S",
    )


def normalize_category(raw: Any) -> str:
    if not isinstance(raw, str):
        return "National"
    cleaned = raw.strip().lower()
    return CATEGORY_LOOKUP.get(cleaned, "National")


def normalize_headline(text: str) -> str:
    cleaned = re.sub(r"[^a-z0-9\u0900-\u0fff\s]+", " ", (text or "").lower())
    return re.sub(r"\s+", " ", cleaned).strip()


def make_article_id(paper_slug: str, edition_date: str, page_number: int, headline: str) -> str:
    raw = f"{paper_slug}|{edition_date}|{page_number}|{normalize_headline(headline)}"
    digest = hashlib.sha1(raw.encode("utf-8")).hexdigest()[:12]
    return f"sn-{paper_slug}-{edition_date}-p{page_number}-{digest}"


def atomic_write_json(target: Path, payload: Any) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = target.with_suffix(target.suffix + f".{os.getpid()}.tmp")
    with tmp_path.open("w", encoding="utf-8") as handle:
        json.dump(payload, handle, ensure_ascii=False, indent=2)
    os.replace(tmp_path, target)


def load_ocr_state() -> dict[str, Any]:
    if not STATE_PATH.exists():
        return {"version": 1, "pages": {}}
    try:
        data = json.loads(STATE_PATH.read_text(encoding="utf-8"))
        if isinstance(data, dict) and isinstance(data.get("pages"), dict):
            return data
    except (json.JSONDecodeError, OSError) as exc:
        LOG.warning("Could not read ocr_state.json (%s); starting fresh cache.", exc)
    return {"version": 1, "pages": {}}


def save_ocr_state(state: dict[str, Any]) -> None:
    with STATE_LOCK:
        state["updatedAt"] = datetime.now(timezone.utc).isoformat()
        atomic_write_json(STATE_PATH, state)


def page_cache_key(paper_slug: str, edition_date: str, file_size: int, page_number: int) -> str:
    return f"{paper_slug}|{edition_date}|{file_size}|{page_number}"


def load_manifest_targets(
    date_filter: str | None = None,
    language_filter: str | None = None,
    paper_filter: str | None = None,
    max_papers: int | None = None,
) -> list[dict[str, Any]]:
    if not MANIFEST_PATH.exists():
        LOG.error("Manifest not found at %s", MANIFEST_PATH)
        return []

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    papers = manifest.get("papers", [])
    editions = manifest.get("editions", [])

    # Build lookup by (slug, date) so we can honor --date cleanly
    editions_by_slug: dict[str, list[dict[str, Any]]] = {}
    for ed in editions:
        slug = ed.get("paperSlug")
        if slug:
            editions_by_slug.setdefault(slug, []).append(ed)

    targets: list[dict[str, Any]] = []
    for paper in papers:
        slug = paper.get("slug", "")
        name = paper.get("name", slug)
        language = paper.get("language", "English")

        if language_filter and language.lower() != language_filter.lower():
            continue
        if paper_filter and paper_filter.lower() not in slug.lower() and paper_filter.lower() not in name.lower():
            continue

        paper_editions = sorted(
            editions_by_slug.get(slug, []),
            key=lambda item: item.get("date", ""),
            reverse=True,
        )

        chosen: dict[str, Any] | None = None
        if date_filter:
            chosen = next((e for e in paper_editions if e.get("date") == date_filter), None)
        elif paper_editions:
            chosen = paper_editions[0]

        pdf_rel = (chosen.get("pdfUrl") if chosen else paper.get("latestPdfUrl")) or ""
        edition_date = (chosen.get("date") if chosen else paper.get("latestDate")) or ""

        if not pdf_rel or pdf_rel.startswith("http"):
            continue

        pdf_path = WEB_PUBLIC_DIR / pdf_rel.lstrip("/")
        if not pdf_path.exists():
            LOG.warning("Skipping %s: PDF missing at %s", name, pdf_path)
            continue

        targets.append(
            {
                "slug": slug,
                "name": name,
                "language": language,
                "date": edition_date,
                "pdf_path": pdf_path,
                "file_size": pdf_path.stat().st_size,
            }
        )

    targets.sort(key=lambda item: (item["language"], item["name"]))
    if max_papers and max_papers > 0:
        targets = targets[:max_papers]
    return targets


def enhance_page_image(rgb_bytes: bytes, width: int, height: int) -> tuple[Any, int, int]:
    """
    Convert rendered RGB bytes into crisp grayscale enhanced for tiny regional print:
    1. Grayscale conversion
    2. CLAHE adaptive contrast stretch (clipLimit=2.0, tileGridSize=8x8)
    3. Mild unsharp mask to sharpen small glyphs without ink bleeding
    """
    import cv2
    import numpy as np

    arr = np.frombuffer(rgb_bytes, dtype=np.uint8).reshape((height, width, 3))
    gray = cv2.cvtColor(arr, cv2.COLOR_RGB2GRAY)

    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    contrasted = clahe.apply(gray)

    blurred = cv2.GaussianBlur(contrasted, (0, 0), sigmaX=1.0)
    sharpened = cv2.addWeighted(contrasted, 1.35, blurred, -0.35, 0)
    return sharpened, sharpened.shape[1], sharpened.shape[0]


def slice_overlapping_tiles(
    image: Any,
    overlap_ratio: float = TILE_OVERLAP_RATIO,
) -> list[tuple[str, Any]]:
    """Slice a 2D/3D numpy image into 4 overlapping 2x2 quadrants."""
    height, width = image.shape[:2]
    half_w = width / 2.0
    half_h = height / 2.0
    ov_x = int(round(width * overlap_ratio * 0.5))
    ov_y = int(round(height * overlap_ratio * 0.5))

    x_split_left_end = min(width, int(round(half_w)) + ov_x)
    x_split_right_start = max(0, int(round(half_w)) - ov_x)
    y_split_top_end = min(height, int(round(half_h)) + ov_y)
    y_split_bottom_start = max(0, int(round(half_h)) - ov_y)

    boxes = (
        ("top_left", 0, 0, x_split_left_end, y_split_top_end),
        ("top_right", x_split_right_start, 0, width, y_split_top_end),
        ("bottom_left", 0, y_split_bottom_start, x_split_left_end, height),
        ("bottom_right", x_split_right_start, y_split_bottom_start, width, height),
    )

    tiles: list[tuple[str, Any]] = []
    for label, x0, y0, x1, y1 in boxes:
        tiles.append((label, image[y0:y1, x0:x1]))
    return tiles


def encode_tile_jpeg(tile_gray: Any, quality: int = 92) -> bytes:
    from PIL import Image

    pil_img = Image.fromarray(tile_gray, mode="L")
    buf = io.BytesIO()
    pil_img.save(buf, format="JPEG", quality=quality, optimize=True)
    return buf.getvalue()


def build_extraction_prompt(
    paper_name: str,
    language: str,
    edition_date: str,
    page_number: int,
    tile_label: str,
) -> str:
    categories_csv = ", ".join(ALLOWED_CATEGORIES)
    return f"""You are an expert Indian regional newspaper OCR & English translation editor.
Inspect this high-resolution overlapping quadrant tile ({tile_label}) from:
- Newspaper: {paper_name}
- Language: {language}
- Edition Date: {edition_date}
- Page Number: {page_number}

Strict extraction rules:
1. Extract ONLY complete or clearly legible news articles present in this tile.
2. Ignore tiny classified ads, stock ticker tables, page headers/footers, crossword puzzles,
   masthead logos, watermarks, and severely cut-off partial snippets whose body is mostly outside this tile.
3. Translate accurately from {language} script to crisp, natural English while preserving exact
   proper nouns (people, parties, places, institutions), numbers, dates, currencies, and direct quotes.
4. Choose "category" strictly from: [{categories_csv}].
5. Write "summary_en" as 3 to 5 concise, factual English sentences.
6. If this tile contains NO complete legible news articles, return [].

Output ONLY a valid JSON array (no markdown fences, no commentary). Each object must have:
{{
  "headline_en": "Accurate English headline",
  "summary_en": "3-5 crisp factual sentences in English",
  "full_text_en": "Complete English translation of the legible article body",
  "original_headline": "Headline as printed in {language}",
  "category": "One of the allowed categories",
  "page_number": {page_number}
}}"""


def parse_json_array(raw_text: str) -> list[dict[str, Any]]:
    text = (raw_text or "").strip()
    if not text:
        return []
    # Strip markdown code fences if model included them
    text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.IGNORECASE)
    text = re.sub(r"\s*```$", "", text)
    text = text.strip()

    try:
        parsed = json.loads(text)
    except json.JSONDecodeError:
        match = re.search(r"\[[\s\S]*\]", text)
        if not match:
            return []
        try:
            parsed = json.loads(match.group(0))
        except json.JSONDecodeError:
            return []

    if isinstance(parsed, dict):
        parsed = [parsed]
    if not isinstance(parsed, list):
        return []
    return [item for item in parsed if isinstance(item, dict)]


def sanitize_extracted_item(item: dict[str, Any], page_number: int) -> dict[str, Any] | None:
    headline_en = str(item.get("headline_en") or "").strip()
    summary_en = str(item.get("summary_en") or "").strip()
    full_text_en = str(item.get("full_text_en") or summary_en).strip()
    original_headline = str(item.get("original_headline") or headline_en).strip()

    if len(headline_en) < 8:
        return None
    if len(summary_en) < 25 and len(full_text_en) < 40:
        return None

    return {
        "headline_en": headline_en,
        "summary_en": summary_en if summary_en else full_text_en[:420],
        "full_text_en": full_text_en if full_text_en else summary_en,
        "original_headline": original_headline,
        "category": normalize_category(item.get("category")),
        "page_number": page_number,
    }


def extract_tile_with_gemini(
    client: Any,
    model_name: str,
    tile_bytes: bytes,
    paper: dict[str, Any],
    page_number: int,
    tile_label: str,
) -> list[dict[str, Any]]:
    from google.genai import types

    prompt = build_extraction_prompt(
        paper_name=paper["name"],
        language=paper["language"],
        edition_date=paper["date"],
        page_number=page_number,
        tile_label=tile_label,
    )

    last_error: Exception | None = None
    for attempt in range(1, MAX_RETRIES + 1):
        try:
            response = client.models.generate_content(
                model=model_name,
                contents=[
                    types.Part.from_bytes(data=tile_bytes, mime_type="image/jpeg"),
                    prompt,
                ],
                config=types.GenerateContentConfig(
                    temperature=0.1,
                    response_mime_type="application/json",
                ),
            )
            raw_items = parse_json_array(getattr(response, "text", "") or "")
            cleaned = [
                c
                for c in (sanitize_extracted_item(item, page_number) for item in raw_items)
                if c is not None
            ]
            return cleaned
        except Exception as exc:  # noqa: BLE001
            last_error = exc
            if attempt < MAX_RETRIES:
                delay = 2.0 ** attempt
                LOG.warning(
                    "Gemini retry %d/%d for %s p%d (%s) after %.1fs: %s",
                    attempt,
                    MAX_RETRIES,
                    paper["slug"],
                    page_number,
                    tile_label,
                    delay,
                    exc,
                )
                time.sleep(delay)

    LOG.error(
        "Gemini failed on %s p%d (%s) after %d attempts: %s",
        paper["slug"],
        page_number,
        tile_label,
        MAX_RETRIES,
        last_error,
    )
    return []


def extract_tile_with_tesseract(
    tile_gray: Any,
    paper: dict[str, Any],
    page_number: int,
) -> list[dict[str, Any]]:
    """Optional offline fallback when GEMINI_API_KEY is not configured."""
    try:
        import pytesseract
        from PIL import Image
    except ImportError:
        LOG.error("pytesseract or Pillow not installed; cannot run offline fallback.")
        return []

    lang_code = TESSERACT_LANG_MAP.get(paper["language"], "eng")
    pil_img = Image.fromarray(tile_gray, mode="L")
    try:
        text = pytesseract.image_to_string(pil_img, lang=lang_code, config="--oem 3 --psm 3")
    except Exception as exc:  # noqa: BLE001
        LOG.warning("Tesseract failed (%s); falling back to English model.", exc)
        try:
            text = pytesseract.image_to_string(pil_img, lang="eng", config="--oem 3 --psm 3")
        except Exception as inner_exc:  # noqa: BLE001
            LOG.error("Tesseract offline OCR failed on %s p%d: %s", paper["slug"], page_number, inner_exc)
            return []

    paragraphs = [
        re.sub(r"\s+", " ", block).strip()
        for block in re.split(r"\n{2,}", text or "")
        if len(block.strip()) >= 90
    ]
    extracted: list[dict[str, Any]] = []
    for block in paragraphs[:6]:
        first_sentence = re.split(r"(?<=[.!?])\s+", block)[0][:140].strip()
        if len(first_sentence) < 12:
            continue
        extracted.append(
            {
                "headline_en": first_sentence,
                "summary_en": block[:420],
                "full_text_en": block,
                "original_headline": first_sentence,
                "category": "Local News" if paper["language"] != "English" else "National",
                "page_number": page_number,
            }
        )
    return extracted


def article_completeness_score(article: dict[str, Any]) -> int:
    return len(article.get("full_text_en", "")) + len(article.get("summary_en", ""))


def deduplicate_page_articles(
    articles: list[dict[str, Any]],
    threshold: float = DEDUP_SIMILARITY_THRESHOLD,
) -> list[dict[str, Any]]:
    """
    Deduplicate articles extracted from overlapping 2x2 tiles on the same page
    using SequenceMatcher similarity on normalized English and original headlines.
    Keeps the longer, more complete version when duplicates overlap.
    """
    kept: list[dict[str, Any]] = []
    for candidate in articles:
        cand_en = normalize_headline(candidate.get("headline_en", ""))
        cand_orig = normalize_headline(candidate.get("original_headline", ""))
        matched_index: int | None = None

        for idx, existing in enumerate(kept):
            ex_en = normalize_headline(existing.get("headline_en", ""))
            ex_orig = normalize_headline(existing.get("original_headline", ""))

            sim_en = difflib.SequenceMatcher(None, cand_en, ex_en).ratio() if cand_en and ex_en else 0.0
            sim_orig = (
                difflib.SequenceMatcher(None, cand_orig, ex_orig).ratio()
                if cand_orig and ex_orig
                else 0.0
            )
            if max(sim_en, sim_orig) >= threshold:
                matched_index = idx
                break

        if matched_index is None:
            kept.append(candidate)
        elif article_completeness_score(candidate) > article_completeness_score(kept[matched_index]):
            kept[matched_index] = candidate

    return kept


def render_page_rgb(page: Any, target_dpi: int) -> tuple[bytes, int, int, int]:
    """Render a PyMuPDF page at target_dpi, capping pixel width at MAX_PAGE_WIDTH_PX."""
    import fitz

    rect = page.rect
    base_width_pt = max(float(rect.width), 1.0)
    zoom = target_dpi / 72.0
    if base_width_pt * zoom > MAX_PAGE_WIDTH_PX:
        zoom = MAX_PAGE_WIDTH_PX / base_width_pt

    effective_dpi = int(round(zoom * 72.0))
    matrix = fitz.Matrix(zoom, zoom)
    pix = page.get_pixmap(matrix=matrix, colorspace=fitz.csRGB, alpha=False)
    return pix.samples, pix.width, pix.height, effective_dpi


def process_single_paper(
    paper: dict[str, Any],
    state: dict[str, Any],
    gemini_client: Any | None,
    model_name: str,
    target_dpi: int,
    max_pages: int | None,
    force: bool,
    dry_run: bool,
) -> list[dict[str, Any]]:
    pdf_path: Path = paper["pdf_path"]
    paper_articles: list[dict[str, Any]] = []
    engine_label = f"gemini:{model_name}" if gemini_client is not None else "tesseract-fallback"

    if dry_run:
        LOG.info(
            "[DRY-RUN] Would OCR %s (%s, %s, %.1f MB) at ~%d DPI (2x2 tiles, 15%% overlap) [%s]",
            paper["name"],
            paper["language"],
            paper["date"],
            paper["file_size"] / (1024 * 1024),
            target_dpi,
            engine_label,
        )
        return []

    try:
        import fitz
    except ImportError:
        LOG.error("PyMuPDF (pymupdf) is not installed. Run: pip install -r bot/requirements.txt")
        return []

    try:
        doc = fitz.open(str(pdf_path))
    except Exception as exc:  # noqa: BLE001
        LOG.error("Could not open PDF %s: %s", pdf_path, exc)
        return []

    try:
        total_pages = len(doc)
        limit = min(total_pages, max_pages) if max_pages and max_pages > 0 else total_pages
        LOG.info(
            "Processing %s (%s, %s) — %d/%d pages [%s]",
            paper["name"],
            paper["language"],
            paper["date"],
            limit,
            total_pages,
            engine_label,
        )

        for page_idx in range(limit):
            page_number = page_idx + 1
            key = page_cache_key(paper["slug"], paper["date"], paper["file_size"], page_number)

            with STATE_LOCK:
                cached = state["pages"].get(key)

            if cached and not force:
                cached_articles = cached.get("articles", [])
                if isinstance(cached_articles, list):
                    paper_articles.extend(cached_articles)
                    continue

            try:
                page = doc.load_page(page_idx)
                rgb_bytes, width, height, effective_dpi = render_page_rgb(page, target_dpi)
                enhanced, enh_w, enh_h = enhance_page_image(rgb_bytes, width, height)
                tiles = slice_overlapping_tiles(enhanced, overlap_ratio=TILE_OVERLAP_RATIO)

                raw_page_articles: list[dict[str, Any]] = []
                for tile_label, tile_gray in tiles:
                    if gemini_client is not None:
                        tile_bytes = encode_tile_jpeg(tile_gray, quality=92)
                        raw_page_articles.extend(
                            extract_tile_with_gemini(
                                client=gemini_client,
                                model_name=model_name,
                                tile_bytes=tile_bytes,
                                paper=paper,
                                page_number=page_number,
                                tile_label=tile_label,
                            )
                        )
                    else:
                        raw_page_articles.extend(
                            extract_tile_with_tesseract(tile_gray, paper, page_number)
                        )

                deduped = deduplicate_page_articles(raw_page_articles)
                enriched: list[dict[str, Any]] = []
                now_iso = datetime.now(timezone.utc).isoformat()
                for art in deduped:
                    enriched.append(
                        {
                            "id": make_article_id(paper["slug"], paper["date"], page_number, art["headline_en"]),
                            "paperSlug": paper["slug"],
                            "paperName": paper["name"],
                            "language": paper["language"],
                            "editionDate": paper["date"],
                            "pageNumber": page_number,
                            "headlineEn": art["headline_en"],
                            "summaryEn": art["summary_en"],
                            "fullTextEn": art["full_text_en"],
                            "originalHeadline": art["original_headline"],
                            "category": art["category"],
                            "engine": engine_label,
                            "effectiveDpi": effective_dpi,
                            "extractedAt": now_iso,
                        }
                    )

                with STATE_LOCK:
                    state["pages"][key] = {
                        "paperSlug": paper["slug"],
                        "editionDate": paper["date"],
                        "pageNumber": page_number,
                        "widthPx": enh_w,
                        "heightPx": enh_h,
                        "effectiveDpi": effective_dpi,
                        "rawCount": len(raw_page_articles),
                        "dedupCount": len(enriched),
                        "articles": enriched,
                        "processedAt": now_iso,
                    }
                save_ocr_state(state)

                LOG.info(
                    "  %s p%d: %dx%d @ %d DPI -> %d raw, %d deduped",
                    paper["slug"],
                    page_number,
                    enh_w,
                    enh_h,
                    effective_dpi,
                    len(raw_page_articles),
                    len(enriched),
                )
                paper_articles.extend(enriched)
            except Exception as exc:  # noqa: BLE001
                LOG.error("Failed page %d of %s: %s", page_number, paper["slug"], exc)
                continue
    finally:
        doc.close()

    return paper_articles


def build_feed_payload(articles: list[dict[str, Any]], target_dpi: int, engine_name: str) -> dict[str, Any]:
    sorted_articles = sorted(
        articles,
        key=lambda a: (a.get("editionDate", ""), a.get("paperName", ""), a.get("pageNumber", 0)),
        reverse=True,
    )
    paper_slugs = sorted({a["paperSlug"] for a in sorted_articles if a.get("paperSlug")})
    languages = sorted({a["language"] for a in sorted_articles if a.get("language")})
    categories = sorted({a["category"] for a in sorted_articles if a.get("category")})

    return {
        "version": 1,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "pipeline": {
            "mode": "tiled-high-dpi-ocr",
            "targetDpi": target_dpi,
            "maxPageWidthPx": MAX_PAGE_WIDTH_PX,
            "tileGrid": "2x2",
            "tileOverlapRatio": TILE_OVERLAP_RATIO,
            "dedupThreshold": DEDUP_SIMILARITY_THRESHOLD,
            "engine": engine_name,
        },
        "totalPapers": len(paper_slugs),
        "totalArticles": len(sorted_articles),
        "languages": languages,
        "categories": categories,
        "articles": sorted_articles,
    }


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="High-DPI overlapping tiled OCR & English translation pipeline for PressDesk."
    )
    parser.add_argument("--date", help="Process only editions for YYYY-MM-DD")
    parser.add_argument("--language", help="Filter by language (e.g., Tamil, Hindi)")
    parser.add_argument("--paper", help="Filter by paper slug or name substring")
    parser.add_argument("--max-papers", type=int, help="Maximum number of papers to process")
    parser.add_argument("--max-pages", type=int, help="Maximum pages per PDF to process")
    parser.add_argument(
        "--dpi",
        type=int,
        default=DEFAULT_DPI,
        help=f"Target render DPI ({MIN_DPI}-{MAX_DPI}, default: {DEFAULT_DPI})",
    )
    parser.add_argument(
        "--workers",
        type=int,
        default=int(os.getenv("MAX_WORKERS", "2") or "2"),
        help="Concurrent paper workers (default: MAX_WORKERS env or 2)",
    )
    parser.add_argument(
        "--model",
        default=os.getenv("GEMINI_MODEL", "gemini-2.5-flash"),
        help="Gemini multimodal model name (default: gemini-2.5-flash)",
    )
    parser.add_argument("--force", action="store_true", help="Reprocess pages already cached in ocr_state.json")
    parser.add_argument("--dry-run", action="store_true", help="List matched PDFs/pages without running OCR")
    parser.add_argument("--keep-days", type=int, default=2, help="Days of OCR articles to retain in Supabase")
    parser.add_argument(
        "--dispatch-emails",
        action="store_true",
        help="Trigger personalized email delivery after syncing OCR articles to Supabase",
    )
    parser.add_argument("--verbose", action="store_true", help="Enable debug logging")
    return parser.parse_args()


def sync_articles_to_supabase(articles: list[dict[str, Any]], keep_days: int = 2) -> dict[str, Any] | None:
    """Push ALL OCR-extracted English-translated articles to Supabase public.smart_news_articles."""
    import requests

    supabase_url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    supabase_key = os.getenv("SUPABASE_PUBLISHABLE_KEY", "").strip()
    sync_token = os.getenv("HARVEST_SYNC_TOKEN", "").strip()

    if not supabase_url or not supabase_key or not sync_token:
        LOG.info("Supabase sync env vars not set in bot/.env — skipping cloud article upload.")
        return None
    if not articles:
        LOG.info("No OCR articles to upload to Supabase.")
        return None

    headers = {
        "apikey": supabase_key,
        "Authorization": f"Bearer {supabase_key}",
        "Content-Type": "application/json",
    }

    total_upserted = 0
    total_deleted = 0
    batch_size = 100
    for start in range(0, len(articles), batch_size):
        chunk = articles[start : start + batch_size]
        rows = [
            {
                "id": a["id"],
                "paper_slug": a["paperSlug"],
                "paper_name": a["paperName"],
                "language": a["language"],
                "edition_date": a["editionDate"],
                "page_number": int(a.get("pageNumber") or 1),
                "headline_en": a["headlineEn"],
                "summary_en": a["summaryEn"],
                "full_text_en": a["fullTextEn"],
                "original_headline": a.get("originalHeadline") or "",
                "category": a["category"],
                "engine": a.get("engine") or "gemini",
                "effective_dpi": a.get("effectiveDpi"),
                "extracted_at": a.get("extractedAt"),
            }
            for a in chunk
        ]
        is_last = start + batch_size >= len(articles)
        resp = requests.post(
            f"{supabase_url}/rest/v1/rpc/sync_smart_news_articles",
            headers=headers,
            json={
                "p_token": sync_token,
                "p_rows": rows,
                "p_keep_days": keep_days if is_last else 0,
            },
            timeout=45,
        )
        resp.raise_for_status()
        summary = resp.json() or {}
        total_upserted += int(summary.get("upserted") or 0)
        total_deleted += int(summary.get("deleted") or 0)

    LOG.info("Synced %d OCR article(s) to Supabase (deleted %d older rows).", total_upserted, total_deleted)
    return {"upserted": total_upserted, "deleted": total_deleted}


def trigger_email_dispatch() -> None:
    """Call Vercel /api/smart-news/dispatch-all to email all subscribers."""
    import requests

    site_url = os.getenv("PRESSDESK_SITE_URL", "https://pressdesk-epaper.vercel.app").strip().rstrip("/")
    sync_token = os.getenv("HARVEST_SYNC_TOKEN", "").strip()
    if not sync_token:
        LOG.info("HARVEST_SYNC_TOKEN not set — skipping automatic email dispatch.")
        return

    resp = requests.post(
        f"{site_url}/api/smart-news/dispatch-all",
        headers={"Authorization": f"Bearer {sync_token}", "Content-Type": "application/json"},
        json={},
        timeout=60,
    )
    LOG.info("Auto email dispatch response (%s): %s", resp.status_code, resp.text[:300])


def main() -> int:
    args = parse_args()
    configure_logging(args.verbose)

    target_dpi = max(MIN_DPI, min(MAX_DPI, args.dpi))
    max_workers = max(1, args.workers)

    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    gemini_client = None
    engine_name = "tesseract-fallback"

    if api_key:
        try:
            from google import genai

            gemini_client = genai.Client(api_key=api_key)
            engine_name = f"gemini:{args.model}"
            LOG.info("Initialized Gemini Multimodal client (%s).", args.model)
        except Exception as exc:  # noqa: BLE001
            LOG.warning("Could not initialize google-genai (%s); falling back to pytesseract.", exc)
    else:
        LOG.info("GEMINI_API_KEY not set in bot/.env — using optional pytesseract offline fallback.")

    targets = load_manifest_targets(
        date_filter=args.date,
        language_filter=args.language,
        paper_filter=args.paper,
        max_papers=args.max_papers,
    )

    if not targets:
        LOG.warning("No matching local PDFs found in %s.", MANIFEST_PATH)
        return 0

    LOG.info(
        "Queued %d paper(s) | dpi=%d (max_w=%dpx) | tiles=2x2 (15%% overlap) | workers=%d",
        len(targets),
        target_dpi,
        MAX_PAGE_WIDTH_PX,
        max_workers,
    )

    state = load_ocr_state()
    all_articles: list[dict[str, Any]] = []

    with ThreadPoolExecutor(max_workers=max_workers) as executor:
        futures = {
            executor.submit(
                process_single_paper,
                paper,
                state,
                gemini_client,
                args.model,
                target_dpi,
                args.max_pages,
                args.force,
                args.dry_run,
            ): paper
            for paper in targets
        }
        for future in as_completed(futures):
            paper = futures[future]
            try:
                all_articles.extend(future.result())
            except Exception as exc:  # noqa: BLE001
                LOG.error("Worker crashed on %s: %s", paper["name"], exc)

    if args.dry_run:
        LOG.info("Dry run completed cleanly for %d paper(s).", len(targets))
        return 0

    # Also include any cached articles from other papers/runs in smart-news-feed.json
    feed_by_id: dict[str, dict[str, Any]] = {}
    for entry in state.get("pages", {}).values():
        for art in entry.get("articles", []):
            art_id = art.get("id")
            if art_id:
                feed_by_id[art_id] = art
    for art in all_articles:
        art_id = art.get("id")
        if art_id:
            feed_by_id[art_id] = art

    feed = build_feed_payload(list(feed_by_id.values()), target_dpi, engine_name)
    atomic_write_json(FEED_OUTPUT_PATH, feed)
    LOG.info(
        "Wrote %d deduplicated articles from %d paper(s) -> %s",
        feed["totalArticles"],
        feed["totalPapers"],
        FEED_OUTPUT_PATH,
    )

    try:
        sync_articles_to_supabase(feed["articles"], keep_days=args.keep_days)
    except Exception as exc:  # noqa: BLE001
        LOG.error("Supabase article sync failed: %s", exc)

    auto_dispatch = args.dispatch_emails or os.getenv("AUTO_DISPATCH_EMAILS", "").lower() in ("1", "true", "yes")
    if auto_dispatch:
        try:
            trigger_email_dispatch()
        except Exception as exc:  # noqa: BLE001
            LOG.error("Automatic email dispatch failed: %s", exc)

    return 0


if __name__ == "__main__":
    sys.exit(main())

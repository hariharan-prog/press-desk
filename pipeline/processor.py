#!/usr/bin/env python3
"""
Standalone Free-Tier ePaper Ingestion, OCR, Translation & Categorization Worker.

Runs completely OUTSIDE Vercel (via GitHub Actions or local scheduler) so the
Next.js deployment stays tiny and fast on Vercel Free Tier.

Stack (100% free tier):
- Ingestion: requests + BeautifulSoup + gdown (downloads into temp dir, auto-cleaned)
- OCR: PyMuPDF (fitz) + OpenCV enhancement + 2x2 overlapping tiled Tesseract OCR
  (uses embedded PDF text automatically when clean text layer already exists)
- Translation: deep-translator (GoogleTranslator) with chunked batching & rate-limit backoff
- Categorization: Zero-cost weighted keyword classifier across 11 news categories
- Storage: Upserts pre-processed records straight into Supabase Postgres (public.articles)
"""

from __future__ import annotations

import argparse
import difflib
import hashlib
import json
import logging
import os
import re
import shutil
import sys
import tempfile
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urljoin, urlparse

import requests
from bs4 import BeautifulSoup
from dotenv import load_dotenv

PIPELINE_DIR = Path(__file__).resolve().parent
REPO_ROOT = PIPELINE_DIR.parent
STATE_PATH = PIPELINE_DIR / "ocr_state.json"

load_dotenv(PIPELINE_DIR / ".env")

IST = timezone(timedelta(hours=5, minutes=30))
LOG = logging.getLogger("pressdesk.pipeline")
STATE_LOCK = threading.Lock()

USER_AGENT = "Mozilla/5.0 (compatible; PressDeskPipeline/1.0)"
REQUEST_TIMEOUT = 25
MAX_DOWNLOAD_MB = 150
MIN_PDF_BYTES = 10_240
MIN_EMBEDDED_TEXT_CHARS = 260
DEFAULT_DPI = int(os.getenv("PIPELINE_DPI", "250") or "250")
MAX_PAGE_WIDTH_PX = 3600
TILE_OVERLAP_RATIO = 0.15
DEDUP_THRESHOLD = 0.78
TRANSLATE_CHUNK_CHARS = 4000
MAX_RETRIES = 3

# Fallback catalog matching supabase/schema.sql (used if Supabase fetch is unavailable)
DEFAULT_EPAPERS: list[dict[str, str]] = [
    {"id": "business-standard", "name": "Business Standard", "language": "English", "region_state": "Maharashtra", "source_url": "https://dailyepaper.in/business-standard-epaper-feb-2026/"},
    {"id": "deccan-herald", "name": "Deccan Herald", "language": "English", "region_state": "Karnataka", "source_url": "https://dailyepaper.in/deccan-herald-epaper-feb-2026/"},
    {"id": "hindustan-times", "name": "Hindustan Times", "language": "English", "region_state": "Delhi", "source_url": "https://dailyepaper.in/hindustan-times-epaper-download-2026/"},
    {"id": "economic-times", "name": "The Economic Times", "language": "English", "region_state": "Maharashtra", "source_url": "https://dailyepaper.in/economic-times-newspaper-today-2026/"},
    {"id": "times-of-india", "name": "The Times of India", "language": "English", "region_state": "National", "source_url": "https://dailyepaper.in/times-of-india-epaper-pdf-free-download-2026/"},
    {"id": "amar-ujala", "name": "Amar Ujala", "language": "Hindi", "region_state": "Uttar Pradesh", "source_url": "https://dailyepaper.in/amar-ujala-newspaper-free-download-2026/"},
    {"id": "dainik-bhaskar", "name": "Dainik Bhaskar", "language": "Hindi", "region_state": "Madhya Pradesh", "source_url": "https://dailyepaper.in/dainik-bhaskar-epaper-free-downlaod-2026/"},
    {"id": "dainik-jagran", "name": "Dainik Jagran", "language": "Hindi", "region_state": "Uttar Pradesh", "source_url": "https://dailyepaper.in/dainik-jagran-newspaper-free-download-2026/"},
    {"id": "hindustan-hindi", "name": "Hindustan Hindi", "language": "Hindi", "region_state": "Delhi", "source_url": "https://dailyepaper.in/hindustan-epaper-2025/"},
    {"id": "navbharat-times", "name": "Navbharat Times", "language": "Hindi", "region_state": "Delhi", "source_url": "https://dailyepaper.in/navbharat-times-epaper-free-download-2026/"},
    {"id": "dina-thanthi", "name": "Dina Thanthi", "language": "Tamil", "region_state": "Tamil Nadu", "source_url": "https://dailyepaper.in/daily-thanthi-epaper-pdf/"},
    {"id": "dinakaran", "name": "Dinakaran", "language": "Tamil", "region_state": "Tamil Nadu", "source_url": "https://dailyepaper.in/dinakaran-epaper-free-download-2026/"},
    {"id": "dinamani", "name": "Dinamani", "language": "Tamil", "region_state": "Tamil Nadu", "source_url": "https://dailyepaper.in/dinamani-epaper-free-download-2026/"},
    {"id": "the-hindu-tamil", "name": "Hindu Tamil Thisai", "language": "Tamil", "region_state": "Tamil Nadu", "source_url": "https://dailyepaper.in/the-hindu-tamil-epaper-free-download-2026/"},
    {"id": "andhra-jyothy", "name": "Andhra Jyothy", "language": "Telugu", "region_state": "Telangana", "source_url": "https://dailyepaper.in/andhra-jyothi-epaper-free-download-2026/"},
    {"id": "eenadu", "name": "Eenadu", "language": "Telugu", "region_state": "Telangana", "source_url": "https://dailyepaper.in/eenadu-epaper-free-download-2026/"},
    {"id": "namasthe-telangana", "name": "Namasthe Telangana", "language": "Telugu", "region_state": "Telangana", "source_url": "https://dailyepaper.in/namasthe-telangana-epaper-free-download-2026/"},
    {"id": "sakshi", "name": "Sakshi", "language": "Telugu", "region_state": "Andhra Pradesh", "source_url": "https://dailyepaper.in/sakshi-epaper-free-download-2026/"},
    {"id": "visalaandhra", "name": "Visalaandhra", "language": "Telugu", "region_state": "Andhra Pradesh", "source_url": "https://dailyepaper.in/visalaandhra-epaper-free-download-2026/"},
    {"id": "chandrika", "name": "Chandrika", "language": "Malayalam", "region_state": "Kerala", "source_url": "https://dailyepaper.in/chandrika-epaper-free-download-2026/"},
    {"id": "janmabhumi", "name": "Janmabhumi", "language": "Malayalam", "region_state": "Kerala", "source_url": "https://dailyepaper.in/janmabhumi-epaper-free-download-2026/"},
    {"id": "madhyamam", "name": "Madhyamam", "language": "Malayalam", "region_state": "Kerala", "source_url": "https://dailyepaper.in/madhyamam-epaper-free-download-2026/"},
    {"id": "malayala-manorama", "name": "Malayala Manorama", "language": "Malayalam", "region_state": "Kerala", "source_url": "https://dailyepaper.in/malayala-manorama-epaper-today-download-2026/"},
    {"id": "suprabhaatham", "name": "Suprabhaatham", "language": "Malayalam", "region_state": "Kerala", "source_url": "https://dailyepaper.in/suprabhaatham-epaper-free-download-2026/"},
    {"id": "kannada-prabha", "name": "Kannada Prabha", "language": "Kannada", "region_state": "Karnataka", "source_url": "https://dailyepaper.in/kannada-prabha-epaper-free-download-2026/"},
    {"id": "prajavani", "name": "Prajavani", "language": "Kannada", "region_state": "Karnataka", "source_url": "https://dailyepaper.in/prajavani-epaper-free-download-2026/"},
    {"id": "udayavani", "name": "Udayavani", "language": "Kannada", "region_state": "Karnataka", "source_url": "https://dailyepaper.in/udayavani-epaper-free-download-2026/"},
    {"id": "vartha-bharati", "name": "Vartha Bharati", "language": "Kannada", "region_state": "Karnataka", "source_url": "https://dailyepaper.in/vartha-bharati-epaper-free-download-2026/"},
    {"id": "vijaya-karnataka", "name": "Vijaya Karnataka", "language": "Kannada", "region_state": "Karnataka", "source_url": "https://dailyepaper.in/vijay-karnataka-epaper-free-download-2026/"},
    {"id": "divya-marathi", "name": "Divya Marathi", "language": "Marathi", "region_state": "Maharashtra", "source_url": "https://dailyepaper.in/divya-marathi-epaper-free-download-2026/"},
    {"id": "lokmat", "name": "Lokmat", "language": "Marathi", "region_state": "Maharashtra", "source_url": "https://dailyepaper.in/lokmat-epaper-download-2026/"},
    {"id": "loksatta", "name": "Loksatta", "language": "Marathi", "region_state": "Maharashtra", "source_url": "https://dailyepaper.in/loksatta-newspaper-free-download-2026/"},
    {"id": "maharashtra-times", "name": "Maharashtra Times", "language": "Marathi", "region_state": "Maharashtra", "source_url": "https://dailyepaper.in/maharashtra-times-epaper-free-download-2026/"},
    {"id": "pudhari", "name": "Pudhari", "language": "Marathi", "region_state": "Maharashtra", "source_url": "https://dailyepaper.in/pudhari-epaper-free-download-2026/"},
    {"id": "anandabazar-patrika", "name": "Anandabazar Patrika", "language": "Bengali", "region_state": "West Bengal", "source_url": "https://dailyepaper.in/anandabazar-patrika-epaper-free-download-2026/"},
    {"id": "ei-samay", "name": "Ei Samay", "language": "Bengali", "region_state": "West Bengal", "source_url": "https://dailyepaper.in/ei-samay-epaper-free-download-2026/"},
    {"id": "sangbad-pratidin", "name": "Sangbad Pratidin", "language": "Bengali", "region_state": "West Bengal", "source_url": "https://dailyepaper.in/sangbad-pratidin-epaper-free-download-2026/"},
    {"id": "divya-bhaskar", "name": "Divya Bhaskar", "language": "Gujarati", "region_state": "Gujarat", "source_url": "https://dailyepaper.in/divya-bhaskar-epaper-today-download-2026/"},
    {"id": "gujarat-samachar", "name": "Gujarat Samachar", "language": "Gujarati", "region_state": "Gujarat", "source_url": "https://dailyepaper.in/gujarat-samachar-epaper-free-download-2026/"},
    {"id": "navgujarat-samay", "name": "NavGujarat Samay", "language": "Gujarati", "region_state": "Gujarat", "source_url": "https://dailyepaper.in/navgujarat-samay-epaper-free-download-2026/"},
    {"id": "sandesh", "name": "Sandesh", "language": "Gujarati", "region_state": "Gujarat", "source_url": "https://dailyepaper.in/sandesh-epaper-free-download-2026/"},
    {"id": "ajit", "name": "Ajit", "language": "Punjabi", "region_state": "Punjab", "source_url": "https://dailyepaper.in/ajit-punjabi-epaper-pdf-free-download-2026/"},
    {"id": "jag-bani", "name": "Jag Bani", "language": "Punjabi", "region_state": "Punjab", "source_url": "https://dailyepaper.in/jagbani-epaper-free-download-2026/"},
    {"id": "punjabi-jagran", "name": "Punjabi Jagran", "language": "Punjabi", "region_state": "Punjab", "source_url": "https://dailyepaper.in/punjabi-jagran-epaper-free-download-2026/"},
    {"id": "pragativadi", "name": "Pragativadi", "language": "Odia", "region_state": "Odisha", "source_url": "https://dailyepaper.in/pragativadi-epaper-free-download-2026/"},
    {"id": "prameya", "name": "Prameya", "language": "Odia", "region_state": "Odisha", "source_url": "https://dailyepaper.in/prameya-epaper-free-download-2026/"},
    {"id": "samaja", "name": "Samaja", "language": "Odia", "region_state": "Odisha", "source_url": "https://dailyepaper.in/the-samaja-epaper-free-download-2026/"},
    {"id": "sambad", "name": "Sambad", "language": "Odia", "region_state": "Odisha", "source_url": "https://dailyepaper.in/sambad-epaper-free-download-2026/"},
    {"id": "asomiya-pratidin", "name": "Asomiya Pratidin", "language": "Assamese", "region_state": "Assam", "source_url": "https://dailyepaper.in/asomiya-pratidin-epaper-free-download-2026/"},
    {"id": "dainik-janambhumi", "name": "Dainik Janambhumi", "language": "Assamese", "region_state": "Assam", "source_url": "https://dailyepaper.in/dainik-janambhumi-epaper-free-download-2026/"},
    {"id": "inquilab", "name": "Inquilab", "language": "Urdu", "region_state": "Maharashtra", "source_url": "https://dailyepaper.in/inquilab-epaper-free-download-2026/"},
    {"id": "siasat-daily", "name": "Siasat Daily", "language": "Urdu", "region_state": "Telangana", "source_url": "https://dailyepaper.in/siasat-daily-epaper-free-download-2026/"},
]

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

TRANSLATOR_LANG_MAP: dict[str, str] = {
    "English": "en",
    "Hindi": "hi",
    "Tamil": "ta",
    "Telugu": "te",
    "Malayalam": "ml",
    "Kannada": "kn",
    "Marathi": "mr",
    "Bengali": "bn",
    "Gujarati": "gu",
    "Punjabi": "pa",
    "Odia": "or",
    "Assamese": "as",
    "Urdu": "ur",
}

# Zero-cost weighted keyword taxonomy matching all 11 Smart News categories
CATEGORY_KEYWORDS: dict[str, tuple[str, ...]] = {
    "Politics": (
        "parliament", "assembly", "election", "minister", "chief minister", "prime minister",
        "modi", "bjp", "congress", "dmk", "aiadmk", "aap", "tmc", "cabinet", "bill",
        "vote", "poll", "party", "governor", "mla", "mp", "coalition", "opposition", "policy",
    ),
    "Business": (
        "market", "sensex", "nifty", "stock", "share", "rbi", "inflation", "gdp", "bank",
        "rupee", "export", "import", "profit", "revenue", "startup", "investment", "crore",
        "tax", "gst", "budget", "industry", "trade", "bond", "economy", "finance", "company",
    ),
    "Sports": (
        "cricket", "test", "odi", "t20", "ipl", "wicket", "century", "match", "tournament",
        "football", "fifa", "hockey", "badminton", "tennis", "olympic", "athlete", "coach",
        "goal", "medal", "stadium", "championship", "player", "score", "win", "defeated",
    ),
    "Cinema": (
        "film", "movie", "cinema", "actor", "actress", "director", "box office", "trailer",
        "release", "kollywood", "bollywood", "tollywood", "mollywood", "sandalwood", "ott",
        "netflix", "song", "music", "award", "celebrity", "theatre", "festival", "shoot",
    ),
    "Technology": (
        "ai", "artificial intelligence", "software", "chip", "semiconductor", "startup", "app",
        "google", "microsoft", "apple", "meta", "cyber", "cloud", "data", "smartphone", "5g",
        "satellite", "isro", "space", "ev", "electric vehicle", "robot", "digital", "tech",
    ),
    "Editorial": (
        "editorial", "opinion", "commentary", "column", "perspective", "democracy", "reform",
        "analysis", "debate", "readers", "letter to", "viewpoint", "must rethink", "essay",
    ),
    "World": (
        "united states", "us ", "china", "russia", "ukraine", "europe", "israel", "gaza",
        "un ", "united nations", "global", "international", "foreign", "summit", "treaty",
        "embassy", "president", "war", "diplomacy", "pakistan", "bangladesh", "dubai", "gulf",
    ),
    "Education": (
        "school", "college", "university", "student", "exam", "neet", "jee", "upsc", "cbse",
        "syllabus", "teacher", "scholarship", "admission", "degree", "campus", "education",
        "literacy", "research", "results", "board exam",
    ),
    "Health": (
        "hospital", "doctor", "health", "vaccine", "medicine", "disease", "virus", "fever",
        "dengue", "cancer", "diabetes", "clinic", "mental health", "nutrition", "who ",
        "medical", "patient", "surgery", "pharmacy", "covid",
    ),
    "Local News": (
        "municipal", "corporation", "panchayat", "collector", "traffic", "metro", "bus",
        "water supply", "power cut", "rain", "flood", "weather", "police", "arrest", "accident",
        "road", "bridge", "flyover", "district", "ward", "civic", "fire", "temple", "market yard",
    ),
    "National": (
        "india", "supreme court", "high court", "railway", "highway", "defence", "army",
        "navy", "air force", "ministry", "scheme", "national", "centre", "state government",
    ),
}

DRIVE_ID_PATTERNS = [
    re.compile(r"drive\.google\.com/file/d/([a-zA-Z0-9_-]{15,})"),
    re.compile(r"drive\.google\.com/open\?[^#]*id=([a-zA-Z0-9_-]{15,})"),
    re.compile(r"drive\.google\.com/uc\?[^#]*id=([a-zA-Z0-9_-]{15,})"),
]

MONTHS = {
    "jan": "01", "january": "01", "feb": "02", "february": "02",
    "mar": "03", "march": "03", "apr": "04", "april": "04",
    "may": "05", "jun": "06", "june": "06", "jul": "07", "july": "07",
    "aug": "08", "august": "08", "sep": "09", "sept": "09", "september": "09",
    "oct": "10", "october": "10", "nov": "11", "november": "11",
    "dec": "12", "december": "12",
}


def today_ist() -> str:
    return datetime.now(IST).strftime("%Y-%m-%d")


def normalize_headline(text: str) -> str:
    cleaned = re.sub(r"[^a-z0-9\u0900-\u0fff\s]+", " ", (text or "").lower())
    return re.sub(r"\s+", " ", cleaned).strip()


def make_article_id(epaper_id: str, published_date: str, page_number: int, headline: str) -> str:
    digest = hashlib.sha1(
        f"{epaper_id}|{published_date}|{page_number}|{normalize_headline(headline)}".encode("utf-8")
    ).hexdigest()[:14]
    return f"art-{epaper_id}-{published_date}-p{page_number}-{digest}"


def parse_date_from_text(text: str) -> str | None:
    iso = re.search(r"\b(\d{4}-\d{2}-\d{2})\b", text)
    if iso:
        return iso.group(1)
    named = re.search(r"\b(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})\b", text)
    if named:
        day = named.group(1).zfill(2)
        month = MONTHS.get(named.group(2).lower())
        year = named.group(3)
        if month:
            return f"{year}-{month}-{day}"
    return None


def extract_drive_id(url: str) -> str | None:
    for pattern in DRIVE_ID_PATTERNS:
        m = pattern.search(url)
        if m:
            return m.group(1)
    parsed = urlparse(url)
    if "drive.google.com" in parsed.netloc:
        ids = parse_qs(parsed.query).get("id")
        if ids and len(ids[0]) >= 15:
            return ids[0]
    return None


def load_state() -> dict[str, Any]:
    if not STATE_PATH.exists():
        return {"version": 1, "processed": {}}
    try:
        data = __import__("json").loads(STATE_PATH.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {"version": 1, "processed": {}}
    except Exception:
        return {"version": 1, "processed": {}}


def save_state(state: dict[str, Any]) -> None:
    import json

    tmp = STATE_PATH.with_suffix(".tmp")
    tmp.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, STATE_PATH)


def load_active_epapers(language_filter: str | None = None, paper_filter: str | None = None) -> list[dict[str, str]]:
    """Fetch active e-papers from Supabase public.epapers, falling back to DEFAULT_EPAPERS."""
    papers = DEFAULT_EPAPERS
    sb_url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    sb_key = (
        os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
        or os.getenv("SUPABASE_PUBLISHABLE_KEY", "").strip()
    )
    if sb_url and sb_key:
        try:
            resp = requests.get(
                f"{sb_url}/rest/v1/epapers?is_active=eq.true&select=id,name,language,region_state,source_url&order=language.asc,name.asc",
                headers={"apikey": sb_key, "Authorization": f"Bearer {sb_key}"},
                timeout=15,
            )
            if resp.ok:
                rows = resp.json()
                if isinstance(rows, list) and rows:
                    papers = rows
                    LOG.info("Loaded %d active ePapers from Supabase.", len(papers))
        except Exception as exc:  # noqa: BLE001
            LOG.warning("Could not load epapers from Supabase (%s); using built-in list.", exc)

    if language_filter:
        key = language_filter.strip().lower()
        papers = [p for p in papers if p["language"].lower() == key]
    if paper_filter:
        key = paper_filter.strip().lower()
        papers = [p for p in papers if p["id"].lower() == key]
    return papers


def scrape_pdf_link(paper: dict[str, str], target_date: str) -> tuple[str | None, str | None, str]:
    """Return (download_url, kind, edition_date) where kind is 'gdrive' or 'direct'."""
    url = paper["source_url"]
    try:
        resp = requests.get(
            url,
            headers={"User-Agent": USER_AGENT, "Accept": "text/html,application/xhtml+xml"},
            timeout=REQUEST_TIMEOUT,
        )
        if not resp.ok:
            LOG.warning("[%s] HTTP %s fetching %s", paper["name"], resp.status_code, url)
            return None, None, target_date
    except requests.RequestException as exc:
        LOG.warning("[%s] Scrape failed: %s", paper["name"], exc)
        return None, None, target_date

    soup = BeautifulSoup(resp.text, "html.parser")
    container = soup.find("div", class_="entry-content") or soup.find("article") or soup
    best: tuple[tuple[int, str, int], str, str, str] | None = None

    for el in container.find_all(["a", "iframe"]):
        raw = el.get("href") or el.get("src")
        if not raw:
            continue
        href = urljoin(url, raw.strip())
        drive_id = extract_drive_id(href)
        is_pdf = urlparse(href).path.lower().endswith(".pdf")
        if not (drive_id or is_pdf):
            continue

        parent_txt = " ".join(el.parent.get_text(" ", strip=True).split()) if el.parent else ""
        ctx = f"{el.get_text(' ', strip=True)} {parent_txt}"
        parsed_date = parse_date_from_text(ctx) or parse_date_from_text(href) or ""
        score = (1 if parsed_date == target_date else 0, parsed_date or "0000-00-00", 40 if drive_id else 30)
        kind = "gdrive" if drive_id else "direct"
        dl_url = f"https://drive.google.com/uc?id={drive_id}" if drive_id else href
        if best is None or score > best[0]:
            best = (score, dl_url, kind, parsed_date or target_date)

    if not best:
        return None, None, target_date
    return best[1], best[2], best[3]


def download_pdf(download_url: str, kind: str, dest: Path) -> bool:
    """Download PDF into a temporary path."""
    try:
        if kind == "gdrive":
            import gdown

            out = gdown.download(download_url, str(dest), quiet=True)
            if not out or not dest.exists():
                return False
        else:
            with requests.get(
                download_url,
                headers={"User-Agent": USER_AGENT},
                stream=True,
                timeout=REQUEST_TIMEOUT,
            ) as resp:
                resp.raise_for_status()
                total = 0
                with dest.open("wb") as handle:
                    for chunk in resp.iter_content(chunk_size=1024 * 256):
                        if not chunk:
                            continue
                        total += len(chunk)
                        if total > MAX_DOWNLOAD_MB * 1024 * 1024:
                            LOG.warning("Aborting oversized PDF (> %d MB).", MAX_DOWNLOAD_MB)
                            return False
                        handle.write(chunk)
        size = dest.stat().st_size
        if size < MIN_PDF_BYTES:
            return False
        with dest.open("rb") as f:
            return f.read(4) == b"%PDF"
    except Exception as exc:  # noqa: BLE001
        LOG.warning("Download failed (%s): %s", download_url, exc)
        return False


def enhance_and_ocr_page(page: Any, language: str, target_dpi: int) -> str:
    """High-DPI 2x2 overlapping tiled Tesseract OCR with OpenCV enhancement."""
    import cv2
    import fitz
    import numpy as np
    import pytesseract
    from PIL import Image

    rect = page.rect
    dpi = target_dpi
    if rect.width > 0 and (rect.width * dpi / 72.0) > MAX_PAGE_WIDTH_PX:
        dpi = max(150, int(MAX_PAGE_WIDTH_PX * 72.0 / rect.width))

    zoom = dpi / 72.0
    pix = page.get_pixmap(matrix=fitz.Matrix(zoom, zoom), alpha=False)
    img = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
    gray = cv2.cvtColor(img, cv2.COLOR_RGB2GRAY) if pix.n >= 3 else img

    # Contrast stretch (CLAHE) + mild unsharp mask for tiny regional print
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    enhanced = clahe.apply(gray)
    blurred = cv2.GaussianBlur(enhanced, (0, 0), sigmaX=1.1)
    sharpened = cv2.addWeighted(enhanced, 1.35, blurred, -0.35, 0)

    h, w = sharpened.shape
    ov_x = int(w * TILE_OVERLAP_RATIO)
    ov_y = int(h * TILE_OVERLAP_RATIO)
    mid_x, mid_y = w // 2, h // 2

    tiles = [
        sharpened[0 : min(h, mid_y + ov_y), 0 : min(w, mid_x + ov_x)],
        sharpened[0 : min(h, mid_y + ov_y), max(0, mid_x - ov_x) : w],
        sharpened[max(0, mid_y - ov_y) : h, 0 : min(w, mid_x + ov_x)],
        sharpened[max(0, mid_y - ov_y) : h, max(0, mid_x - ov_x) : w],
    ]

    tess_cmd = shutil.which("tesseract")
    if not tess_cmd:
        for candidate in (
            r"C:\Program Files\Tesseract-OCR\tesseract.exe",
            r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
        ):
            if Path(candidate).exists():
                pytesseract.pytesseract.tesseract_cmd = candidate
                break

    tess_lang = TESSERACT_LANG_MAP.get(language, "eng")
    texts: list[str] = []
    for tile in tiles:
        pil_tile = Image.fromarray(tile)
        try:
            chunk = pytesseract.image_to_string(pil_tile, lang=tess_lang, config="--oem 3 --psm 6")
        except pytesseract.TesseractError:
            chunk = pytesseract.image_to_string(pil_tile, lang="eng", config="--oem 3 --psm 6")
        if chunk.strip():
            texts.append(chunk.strip())
    return "\n\n".join(texts)


def segment_text_into_articles(raw_text: str) -> list[dict[str, str]]:
    """Split noisy OCR/PDF page text into headline + body article blocks."""
    cleaned = re.sub(r"[ \t]+", " ", raw_text or "")
    blocks = [b.strip() for b in re.split(r"\n\s*\n+", cleaned) if len(b.strip()) >= 80]
    articles: list[dict[str, str]] = []

    for block in blocks:
        lines = [ln.strip() for ln in block.splitlines() if len(ln.strip()) >= 3]
        if not lines:
            continue
        headline = lines[0][:200].strip(" -|•:;")
        body = " ".join(lines[1:]).strip() if len(lines) > 1 else block
        if len(headline) < 12 or len(body) < 60:
            continue
        # Ignore mostly-punctuation OCR artifacts
        alpha_ratio = sum(1 for c in body if c.isalnum()) / max(1, len(body))
        if alpha_ratio < 0.45:
            continue
        articles.append({"original_headline": headline, "original_content": body[:4500]})

    # Cap per-page segments to keep Free Tier DB lean and fast
    return articles[:12]


def deduplicate_articles(articles: list[dict[str, Any]]) -> list[dict[str, Any]]:
    kept: list[dict[str, Any]] = []
    for candidate in articles:
        norm = normalize_headline(candidate["original_headline"])
        if not norm:
            continue
        matched_idx = None
        for idx, existing in enumerate(kept):
            ratio = difflib.SequenceMatcher(
                None, norm, normalize_headline(existing["original_headline"])
            ).ratio()
            if ratio >= DEDUP_THRESHOLD:
                matched_idx = idx
                break
        if matched_idx is None:
            kept.append(candidate)
        elif len(candidate["original_content"]) > len(kept[matched_idx]["original_content"]):
            kept[matched_idx] = candidate
    return kept


_TRANSLATOR_LOCK = threading.Lock()
_DEEP_TRANSLATOR_FAILS = 0
_DEEP_TRANSLATOR_DISABLED_UNTIL = 0.0
_GEMINI_DISABLED_UNTIL = 0.0


def _translate_via_gemini(items: list[str], source_lang: str) -> list[str] | None:
    """Translate a batch of strings via Gemini REST API when GEMINI_API_KEY is configured."""
    global _GEMINI_DISABLED_UNTIL
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key or not items:
        return None

    with _TRANSLATOR_LOCK:
        if time.monotonic() < _GEMINI_DISABLED_UNTIL:
            return None

    configured_model = os.getenv("GEMINI_MODEL", "gemini-3-flash-preview").strip() or "gemini-3-flash-preview"
    fallback_models = [
        configured_model,
        "gemini-3-flash-preview",
        "gemini-3.1-flash-lite-preview",
        "gemini-flash-latest",
        "gemini-3.5-flash",
    ]
    # Deduplicate while preserving order
    models_to_try = list(dict.fromkeys(fallback_models))
    prompt = (
        f"Translate each string in the following JSON array from {source_lang} into clear, "
        "accurate English news prose. Preserve all proper nouns, numbers, dates, locations, "
        "and quotes. Return ONLY a JSON array of translated strings with the exact same length "
        "and order as the input array.\n\n"
        f"{json.dumps(items, ensure_ascii=False)}"
    )
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": 0.1,
            "responseMimeType": "application/json",
        },
    }

    for model in models_to_try:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        try:
            resp = requests.post(
                url,
                params={"key": api_key},
                json=payload,
                timeout=60,
            )
            if resp.status_code in (401, 403):
                LOG.warning("Gemini API returned HTTP %d — disabling Gemini for this run.", resp.status_code)
                with _TRANSLATOR_LOCK:
                    _GEMINI_DISABLED_UNTIL = time.monotonic() + 3600
                return None
            if resp.status_code == 404:
                LOG.warning("Gemini model '%s' returned 404 — trying next fallback model.", model)
                continue
            if resp.status_code in (429, 503):
                LOG.warning("Gemini model '%s' returned HTTP %d — trying next fallback model.", model, resp.status_code)
                time.sleep(1.0)
                continue
            resp.raise_for_status()
            data = resp.json()
            candidates = data.get("candidates") or []
            if not candidates:
                continue
            raw_text = (
                candidates[0].get("content", {}).get("parts", [{}])[0].get("text", "").strip()
            )
            if raw_text.startswith("```"):
                raw_text = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw_text, flags=re.IGNORECASE).strip()
            parsed = json.loads(raw_text)
            if isinstance(parsed, list) and len(parsed) == len(items):
                return [str(x).strip() if x is not None else items[i] for i, x in enumerate(parsed)]
            LOG.warning(
                "Gemini model '%s' returned mismatched batch length (%s vs %d) — falling back.",
                model,
                len(parsed) if isinstance(parsed, list) else type(parsed).__name__,
                len(items),
            )
            return None
        except Exception as exc:  # noqa: BLE001
            LOG.warning("Gemini model '%s' failed: %s", model, exc)
    return None


def translate_batch_to_english(texts: list[str], source_lang: str) -> list[str]:
    """Batch-translate strings via Gemini REST API (if configured) or deep-translator with circuit breaker."""
    global _DEEP_TRANSLATOR_FAILS, _DEEP_TRANSLATOR_DISABLED_UNTIL
    src_code = TRANSLATOR_LANG_MAP.get(source_lang, "auto")
    if src_code == "en" or not texts:
        return texts

    out: list[str] = []
    sep = "\n<<<SN_SEP>>>\n"
    batch: list[str] = []
    batch_len = 0

    def flush(items: list[str]) -> None:
        global _DEEP_TRANSLATOR_FAILS, _DEEP_TRANSLATOR_DISABLED_UNTIL
        if not items:
            return

        # 1. Preferred on cloud runners: Gemini REST API (no scraping IP blocks)
        gemini_out = _translate_via_gemini(items, source_lang)
        if gemini_out is not None:
            out.extend(gemini_out)
            time.sleep(0.25)
            return

        # 2. Free fallback: deep-translator with fail-fast circuit breaker
        with _TRANSLATOR_LOCK:
            if time.monotonic() < _DEEP_TRANSLATOR_DISABLED_UNTIL:
                out.extend(items)
                return

        from deep_translator import GoogleTranslator

        translator = GoogleTranslator(source=src_code, target="en")
        joined = sep.join(items)
        for attempt in range(1, 3):
            try:
                translated = translator.translate(joined) or joined
                parts = translated.split("<<<SN_SEP>>>")
                with _TRANSLATOR_LOCK:
                    _DEEP_TRANSLATOR_FAILS = 0
                if len(parts) == len(items):
                    out.extend([p.strip() for p in parts])
                    time.sleep(0.3)
                    return
                for item in items:
                    out.append((translator.translate(item[:4500]) or item).strip())
                    time.sleep(0.2)
                return
            except Exception as exc:  # noqa: BLE001
                wait = 1.0 * attempt
                LOG.warning("Translation retry %d/2 (%s) — sleeping %.1fs", attempt, exc, wait)
                time.sleep(wait)

        with _TRANSLATOR_LOCK:
            _DEEP_TRANSLATOR_FAILS += 1
            if _DEEP_TRANSLATOR_FAILS >= 3:
                _DEEP_TRANSLATOR_DISABLED_UNTIL = time.monotonic() + 600
                LOG.warning(
                    "deep-translator failed %d batches in a row — circuit breaker open for 10 min (skipping blocked retries).",
                    _DEEP_TRANSLATOR_FAILS,
                )
        out.extend(items)

    for text in texts:
        clipped = text[:TRANSLATE_CHUNK_CHARS]
        if batch and batch_len + len(clipped) + len(sep) > TRANSLATE_CHUNK_CHARS:
            flush(batch)
            batch = []
            batch_len = 0
        batch.append(clipped)
        batch_len += len(clipped) + len(sep)
    flush(batch)
    return out


def build_summary(english_content: str, max_chars: int = 420) -> str:
    sentences = re.split(r"(?<=[.!?])\s+", (english_content or "").strip())
    summary = " ".join(sentences[:3]).strip()
    if len(summary) > max_chars:
        summary = summary[: max_chars - 1].rsplit(" ", 1)[0] + "…"
    return summary or english_content[:max_chars]


def classify_category(english_headline: str, english_content: str) -> str:
    """Zero-cost deterministic word-boundary keyword classifier across the 11 Smart News categories."""
    head_l = (english_headline or "").lower()
    body_l = (english_content or "")[:1500].lower()
    best_cat = "National"
    best_score = 0

    for category, keywords in CATEGORY_KEYWORDS.items():
        score = 0
        for kw in keywords:
            pattern = r"\b" + re.escape(kw) + r"\b"
            if re.search(pattern, head_l):
                score += 3
            elif re.search(pattern, body_l):
                score += 1
        if score > best_score:
            best_score = score
            best_cat = category
    return best_cat


def upsert_articles_to_supabase(rows: list[dict[str, Any]], keep_days: int = 2) -> dict[str, Any] | None:
    """Upsert pre-processed articles into public.articles on Supabase Free Tier."""
    if not rows:
        return {"upserted": 0, "deleted": 0}

    sb_url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    service_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    pub_key = os.getenv("SUPABASE_PUBLISHABLE_KEY", "").strip()
    sync_token = os.getenv("HARVEST_SYNC_TOKEN", "").strip()

    if not sb_url:
        LOG.info("SUPABASE_URL not set — skipping database upsert.")
        return None

    total_upserted = 0
    total_deleted = 0
    batch_size = 100

    # Preferred: token-gated SECURITY DEFINER RPC (works with publishable key)
    if pub_key and sync_token:
        headers = {
            "apikey": pub_key,
            "Authorization": f"Bearer {pub_key}",
            "Content-Type": "application/json",
        }
        for start in range(0, len(rows), batch_size):
            chunk = rows[start : start + batch_size]
            is_last = start + batch_size >= len(rows)
            resp = requests.post(
                f"{sb_url}/rest/v1/rpc/sync_pipeline_articles",
                headers=headers,
                json={
                    "p_token": sync_token,
                    "p_rows": chunk,
                    "p_keep_days": keep_days if is_last else 0,
                },
                timeout=45,
            )
            resp.raise_for_status()
            data = resp.json() or {}
            total_upserted += int(data.get("upserted") or 0)
            total_deleted += int(data.get("deleted") or 0)
        return {"upserted": total_upserted, "deleted": total_deleted}

    # Alternative: direct REST upsert with SUPABASE_SERVICE_ROLE_KEY
    if service_key:
        headers = {
            "apikey": service_key,
            "Authorization": f"Bearer {service_key}",
            "Content-Type": "application/json",
            "Prefer": "resolution=merge-duplicates",
        }
        for start in range(0, len(rows), batch_size):
            chunk = rows[start : start + batch_size]
            resp = requests.post(
                f"{sb_url}/rest/v1/articles",
                headers=headers,
                json=chunk,
                timeout=45,
            )
            resp.raise_for_status()
            total_upserted += len(chunk)

        if keep_days > 0:
            cutoff = (datetime.now(IST).date() - timedelta(days=keep_days - 1)).strftime("%Y-%m-%d")
            del_resp = requests.delete(
                f"{sb_url}/rest/v1/articles?published_date=lt.{cutoff}",
                headers=headers,
                timeout=20,
            )
            if del_resp.ok:
                LOG.info("Pruned public.articles older than %s.", cutoff)
        return {"upserted": total_upserted, "deleted": total_deleted}

    LOG.warning("No Supabase write credentials set (HARVEST_SYNC_TOKEN or SUPABASE_SERVICE_ROLE_KEY).")
    return None


def find_local_pdf(local_dir: Path | None, paper: dict[str, str], target_date: str) -> Path | None:
    if not local_dir or not local_dir.exists():
        return None
    lang_dir = local_dir / paper["language"] / paper["name"]
    if not lang_dir.exists():
        return None
    exact = lang_dir / f"{paper['name']}_{target_date}.pdf"
    if exact.exists():
        return exact
    pdfs = sorted(lang_dir.glob("*.pdf"), reverse=True)
    return pdfs[0] if pdfs else None


def process_paper(
    paper: dict[str, str],
    target_date: str,
    state: dict[str, Any],
    dpi: int,
    max_pages: int,
    force: bool,
    dry_run: bool,
    local_dir: Path | None,
) -> list[dict[str, Any]]:
    paper_id = paper["id"]
    paper_name = paper["name"]
    language = paper["language"]

    local_pdf = find_local_pdf(local_dir, paper, target_date)
    edition_date = target_date

    if dry_run:
        dl_url, kind, detected_date = (str(local_pdf), "local", target_date) if local_pdf else scrape_pdf_link(paper, target_date)
        LOG.info("[DRY-RUN] %-24s | %-10s | date=%s | kind=%s | found=%s", paper_name, language, detected_date, kind, bool(dl_url))
        return []

    import fitz

    tmp_dir: Path | None = None
    pdf_path: Path | None = local_pdf

    try:
        if pdf_path is None:
            dl_url, kind, detected_date = scrape_pdf_link(paper, target_date)
            if not dl_url or not kind:
                LOG.info("[%s] No downloadable PDF link found today.", paper_name)
                return []
            edition_date = detected_date
            tmp_dir = Path(tempfile.mkdtemp(prefix=f"epaper_{paper_id}_"))
            pdf_path = tmp_dir / f"{paper_id}_{edition_date}.pdf"
            LOG.info("[%s] Downloading %s (%s)...", paper_name, edition_date, kind)
            if not download_pdf(dl_url, kind, pdf_path):
                LOG.warning("[%s] Failed to download valid PDF.", paper_name)
                return []

        doc = fitz.open(str(pdf_path))
        page_count = len(doc)
        limit = min(page_count, max_pages) if max_pages > 0 else page_count
        LOG.info("[%s] Processing %d/%d page(s) (%s)...", paper_name, limit, page_count, language)

        paper_articles: list[dict[str, Any]] = []
        for idx in range(limit):
            page_num = idx + 1
            state_key = f"{paper_id}:{edition_date}:p{page_num}"
            if not force and state_key in state.get("processed", {}):
                continue

            page = doc[idx]
            embedded_text = (page.get_text("text") or "").strip()
            if len(embedded_text) >= MIN_EMBEDDED_TEXT_CHARS:
                raw_text = embedded_text
            else:
                raw_text = enhance_and_ocr_page(page, language, dpi)

            segments = segment_text_into_articles(raw_text)
            deduped = deduplicate_articles(segments)

            if deduped:
                headlines = [s["original_headline"] for s in deduped]
                bodies = [s["original_content"] for s in deduped]
                en_headlines = translate_batch_to_english(headlines, language)
                en_bodies = translate_batch_to_english(bodies, language)

                now_iso = datetime.now(timezone.utc).isoformat()
                for seg, en_h, en_b in zip(deduped, en_headlines, en_bodies):
                    en_h_clean = (en_h or seg["original_headline"]).strip()
                    en_b_clean = (en_b or seg["original_content"]).strip()
                    category = classify_category(en_h_clean, en_b_clean)
                    paper_articles.append(
                        {
                            "id": make_article_id(paper_id, edition_date, page_num, seg["original_headline"]),
                            "epaper_id": paper_id,
                            "published_date": edition_date,
                            "original_language": language,
                            "original_headline": seg["original_headline"],
                            "original_content": seg["original_content"],
                            "english_headline": en_h_clean,
                            "english_summary": build_summary(en_b_clean),
                            "english_content": en_b_clean,
                            "category": category,
                            "page_number": page_num,
                            "created_at": now_iso,
                        }
                    )

            with STATE_LOCK:
                state.setdefault("processed", {})[state_key] = len(deduped)
                save_state(state)

        doc.close()
        LOG.info("[%s] Extracted %d article(s).", paper_name, len(paper_articles))
        return paper_articles
    except Exception as exc:  # noqa: BLE001
        LOG.error("[%s] Processing failed: %s", paper_name, exc)
        return []
    finally:
        if tmp_dir and tmp_dir.exists():
            shutil.rmtree(tmp_dir, ignore_errors=True)


def trigger_email_dispatch() -> None:
    site_url = os.getenv("PRESSDESK_SITE_URL", "https://pressdesk-epaper.vercel.app").strip().rstrip("/")
    sync_token = os.getenv("HARVEST_SYNC_TOKEN", "").strip()
    if not sync_token:
        LOG.info("HARVEST_SYNC_TOKEN missing — skipping auto email dispatch.")
        return
    resp = requests.post(
        f"{site_url}/api/smart-news/dispatch-all",
        headers={"Authorization": f"Bearer {sync_token}", "Content-Type": "application/json"},
        json={},
        timeout=60,
    )
    LOG.info("Email dispatch triggered (%s): %s", resp.status_code, resp.text[:200])


def main() -> int:
    parser = argparse.ArgumentParser(description="Standalone Free-Tier ePaper OCR & Translation Pipeline")
    parser.add_argument("--date", default=today_ist(), help="Target edition date YYYY-MM-DD (default: today IST)")
    parser.add_argument("--language", help="Optional single language filter")
    parser.add_argument("--paper", help="Optional single paper slug filter")
    parser.add_argument("--max-papers", type=int, default=0, help="Limit number of papers (0 = all)")
    parser.add_argument("--max-pages", type=int, default=int(os.getenv("PIPELINE_MAX_PAGES_PER_PAPER", "0") or "0"), help="Limit pages per PDF (0 = all)")
    parser.add_argument("--dpi", type=int, default=DEFAULT_DPI, help="OCR render DPI (default: 250)")
    parser.add_argument("--workers", type=int, default=int(os.getenv("PIPELINE_MAX_WORKERS", "2") or "2"))
    parser.add_argument("--keep-days", type=int, default=int(os.getenv("PIPELINE_KEEP_DAYS", "2") or "2"))
    parser.add_argument("--local-dir", type=Path, help="Optional local PDF directory (e.g., web/public/downloads)")
    parser.add_argument("--force", action="store_true", help="Reprocess pages already recorded in ocr_state.json")
    parser.add_argument("--dry-run", action="store_true", help="Check available PDF links without OCR/upload")
    parser.add_argument("--dispatch-emails", action="store_true", help="Trigger email digest dispatch after DB upsert")
    args = parser.parse_args()

    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s", datefmt="%H:%M:%S")

    papers = load_active_epapers(language_filter=args.language, paper_filter=args.paper)
    if args.max_papers > 0:
        papers = papers[: args.max_papers]

    if not papers:
        LOG.warning("No matching active ePapers found.")
        return 0

    LOG.info("Starting pipeline for %d ePaper(s) | date=%s | dpi=%d | workers=%d", len(papers), args.date, args.dpi, args.workers)
    state = load_state()
    total_extracted = 0
    total_upserted = 0
    last_row: dict[str, Any] | None = None
    sync_lock = threading.Lock()

    with ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        futures = {
            pool.submit(
                process_paper,
                paper,
                args.date,
                state,
                args.dpi,
                args.max_pages,
                args.force,
                args.dry_run,
                args.local_dir,
            ): paper
            for paper in papers
        }
        for future in as_completed(futures):
            paper = futures[future]
            try:
                rows = future.result()
            except Exception as exc:  # noqa: BLE001
                LOG.error("[%s] Unhandled paper error: %s", paper.get("name"), exc)
                continue
            if not rows or args.dry_run:
                continue
            total_extracted += len(rows)
            last_row = rows[-1]
            # Incremental sync after EVERY paper so progress is never lost
            with sync_lock:
                try:
                    summary = upsert_articles_to_supabase(rows, keep_days=0)
                    if summary:
                        total_upserted += int(summary.get("upserted") or 0)
                        LOG.info("[%s] Synced %d article(s) to Supabase (total=%d).", paper.get("name"), len(rows), total_upserted)
                except Exception as exc:  # noqa: BLE001
                    LOG.error("[%s] Supabase incremental sync failed: %s", paper.get("name"), exc)

    if args.dry_run:
        LOG.info("Dry run finished for %d ePaper(s).", len(papers))
        return 0

    LOG.info("Total extracted=%d | total upserted=%d", total_extracted, total_upserted)
    if last_row is not None and args.keep_days > 0:
        try:
            prune_summary = upsert_articles_to_supabase([last_row], keep_days=args.keep_days)
            LOG.info("Supabase retention prune summary: %s", prune_summary)
        except Exception as exc:  # noqa: BLE001
            LOG.warning("Supabase retention prune failed: %s", exc)

    auto_dispatch = args.dispatch_emails or os.getenv("AUTO_DISPATCH_EMAILS", "").lower() in ("1", "true", "yes")
    if auto_dispatch and total_upserted > 0:
        try:
            trigger_email_dispatch()
        except Exception as exc:  # noqa: BLE001
            LOG.error("Auto email dispatch failed: %s", exc)

    return 0


if __name__ == "__main__":
    sys.exit(main())

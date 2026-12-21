"""Scraper that extracts today's PDF or Google Drive link from dailyepaper.in."""

from __future__ import annotations

import logging
import re
import time
from dataclasses import dataclass
from datetime import datetime
from typing import Optional
from urllib.parse import parse_qs, urljoin, urlparse

import requests
from bs4 import BeautifulSoup

from config import MAX_RETRIES, REQUEST_TIMEOUT, USER_AGENT, PaperConfig

logger = logging.getLogger(__name__)

DRIVE_ID_PATTERNS = [
    re.compile(r"drive\.google\.com/file/d/([a-zA-Z0-9_-]{15,})"),
    re.compile(r"drive\.google\.com/open\?[^#]*id=([a-zA-Z0-9_-]{15,})"),
    re.compile(r"drive\.google\.com/uc\?[^#]*id=([a-zA-Z0-9_-]{15,})"),
    re.compile(r"drive\.usercontent\.google\.com/download\?[^#]*id=([a-zA-Z0-9_-]{15,})"),
]

BLOCK_MARKERS = (
    "cf-browser-verification",
    "attention required",
    "verify you are human",
    "captcha",
    "access denied",
)


TEXT_DATE_PATTERNS = [
    (re.compile(r"\b(\d{4}-\d{2}-\d{2})\b"), "%Y-%m-%d"),
    (re.compile(r"\b(\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})\b"), None),
    (re.compile(r"\b(\d{1,2}[-/]\d{1,2}[-/]\d{4})\b"), None),
]


def parse_date_from_text(text: str) -> Optional[str]:
    """Extract YYYY-MM-DD from common newspaper date strings (e.g. '19 Dec 2026')."""
    if not text:
        return None
    for pattern, fmt in TEXT_DATE_PATTERNS:
        match = pattern.search(text)
        if not match:
            continue
        raw = re.sub(r"\s+", " ", match.group(1).strip())
        formats = [fmt] if fmt else ["%d %b %Y", "%d %B %Y", "%d-%m-%Y", "%d/%m/%Y"]
        for candidate_fmt in formats:
            try:
                return datetime.strptime(raw, candidate_fmt).strftime("%Y-%m-%d")
            except ValueError:
                continue
    return None


@dataclass(frozen=True)
class ScrapedLink:
    paper: PaperConfig
    source_url: str
    download_url: str
    kind: str  # "gdrive" | "direct"
    drive_id: Optional[str] = None
    label: str = ""
    edition_date: Optional[str] = None


def extract_drive_id(url: str) -> Optional[str]:
    """Extract a Google Drive file ID from common Drive link formats."""
    for pattern in DRIVE_ID_PATTERNS:
        match = pattern.search(url)
        if match:
            return match.group(1)

    parsed = urlparse(url)
    if "drive.google.com" in parsed.netloc:
        qs = parse_qs(parsed.query)
        if "id" in qs and qs["id"]:
            candidate = qs["id"][0]
            if len(candidate) >= 15:
                return candidate
    return None


def _is_direct_pdf_url(url: str) -> bool:
    parsed = urlparse(url)
    return parsed.path.lower().endswith(".pdf")


def _looks_blocked(response: requests.Response) -> bool:
    if response.status_code in (403, 429):
        return True
    sample = (response.text or "")[:2000].lower()
    return any(marker in sample for marker in BLOCK_MARKERS)


class DailyEpaperScraper:
    """Fetches newspaper landing pages and extracts the latest PDF/Drive link."""

    def __init__(self, timeout: int = REQUEST_TIMEOUT, max_retries: int = MAX_RETRIES) -> None:
        self.timeout = timeout
        self.max_retries = max_retries
        self.session = requests.Session()
        self.session.headers.update(
            {
                "User-Agent": USER_AGENT,
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                "Accept-Language": "en-IN,en;q=0.9",
            }
        )

    def _fetch(self, url: str) -> Optional[requests.Response]:
        for attempt in range(1, self.max_retries + 2):
            try:
                response = self.session.get(
                    url,
                    timeout=self.timeout,
                    allow_redirects=True,
                )
                if _looks_blocked(response):
                    logger.warning("Access gated or blocked (%s) for %s — skipping.", response.status_code, url)
                    return None
                if response.status_code == 404:
                    logger.info("Page not found (404): %s", url)
                    return None
                response.raise_for_status()
                return response
            except requests.RequestException as exc:
                if attempt <= self.max_retries:
                    wait = 1.5 * attempt
                    logger.warning("Fetch failed for %s (attempt %d): %s. Retrying in %.1fs", url, attempt, exc, wait)
                    time.sleep(wait)
                else:
                    logger.error("Giving up on %s after %d attempts: %s", url, attempt, exc)
                    return None
        return None

    def _resolve_redirect_target(self, url: str) -> str:
        """Follow lightweight HEAD/GET redirects for intermediary download links."""
        try:
            resp = self.session.head(url, timeout=self.timeout, allow_redirects=True)
            if resp.url and resp.url != url:
                return resp.url
        except requests.RequestException:
            pass
        return url

    def _extract_candidates(
        self, html: str, page_url: str, target_date: str
    ) -> list[tuple[tuple[int, str, int], str, str, Optional[str]]]:
        """Score anchor/iframe/meta links using parent-block date context.

        Returns sorted list of ((has_target_date, parsed_date, base_score), href, label, parsed_date).
        """
        soup = BeautifulSoup(html, "html.parser")
        container = soup.find("div", class_="entry-content") or soup.find("article") or soup
        candidates: list[tuple[tuple[int, str, int], str, str, Optional[str]]] = []

        elements = container.find_all(["a", "iframe", "button"])
        for el in elements:
            raw_href = el.get("href") or el.get("src") or el.get("data-url") or el.get("data-href")
            if not raw_href:
                continue
            href = urljoin(page_url, raw_href.strip())
            if href.startswith(("javascript:", "mailto:", "tel:", "#")):
                continue

            label = " ".join(el.get_text(" ", strip=True).split())
            parent_text = (
                " ".join(el.parent.get_text(" ", strip=True).split())
                if el.parent is not None
                else ""
            )
            context = f"{label} {parent_text}".strip()
            lower_href = href.lower()
            lower_ctx = context.lower()

            drive_id = extract_drive_id(href)
            is_pdf = _is_direct_pdf_url(href)

            if not (drive_id or is_pdf):
                continue

            parsed_date = parse_date_from_text(context) or parse_date_from_text(href)
            is_exact_target = 1 if parsed_date == target_date else 0

            base_score = 0
            if drive_id:
                base_score += 40
            if is_pdf:
                base_score += 35
            if "download" in lower_ctx or "pdf" in lower_ctx or "all city" in lower_ctx:
                base_score += 15
            if "all city" in lower_ctx or "full" in lower_ctx:
                base_score += 10
            if "today" in lower_ctx:
                base_score += 5
            if any(old in lower_ctx for old in ("yesterday", "archive", "previous")):
                base_score -= 10
            if "hindi" in lower_ctx and el.find_parent() and "english" in lower_href:
                base_score -= 5

            candidates.append(
                ((is_exact_target, parsed_date or "0000-00-00", base_score), href, context[:120], parsed_date)
            )

        candidates.sort(key=lambda item: item[0], reverse=True)
        return candidates

    def find_edition_link(self, paper: PaperConfig, target_date: str) -> Optional[ScrapedLink]:
        """Return the newest Google Drive or direct PDF link for the newspaper."""
        logger.info("[%s] Checking %s", paper.name, paper.url)
        response = self._fetch(paper.url)
        if not response:
            return None

        candidates = self._extract_candidates(response.text, response.url, target_date)
        for _rank, href, label, parsed_date in candidates[:6]:
            drive_id = extract_drive_id(href)
            if drive_id:
                return ScrapedLink(
                    paper=paper,
                    source_url=paper.url,
                    download_url=f"https://drive.google.com/uc?id={drive_id}",
                    kind="gdrive",
                    drive_id=drive_id,
                    label=label,
                    edition_date=parsed_date,
                )

            if _is_direct_pdf_url(href):
                return ScrapedLink(
                    paper=paper,
                    source_url=paper.url,
                    download_url=href,
                    kind="direct",
                    label=label,
                    edition_date=parsed_date,
                )

            resolved = self._resolve_redirect_target(href)
            resolved_drive_id = extract_drive_id(resolved)
            if resolved_drive_id:
                return ScrapedLink(
                    paper=paper,
                    source_url=paper.url,
                    download_url=f"https://drive.google.com/uc?id={resolved_drive_id}",
                    kind="gdrive",
                    drive_id=resolved_drive_id,
                    label=label,
                    edition_date=parsed_date,
                )
            if _is_direct_pdf_url(resolved):
                return ScrapedLink(
                    paper=paper,
                    source_url=paper.url,
                    download_url=resolved,
                    kind="direct",
                    label=label,
                    edition_date=parsed_date,
                )

        if "t.me/" in response.text.lower() or "subscriptions/" in response.text.lower():
            logger.warning(
                "[%s] No direct PDF or Google Drive link found — page appears to route downloads through Telegram / paid subscriptions instead.",
                paper.name,
            )
        else:
            logger.info("[%s] No downloadable PDF or Drive link found on page.", paper.name)
        return None

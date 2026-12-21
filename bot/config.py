"""Configuration for the Daily ePaper Harvester bot.

Contains 52 main verified live Indian daily newspapers (up to 5 per language) across 13 languages
that expose downloadable Google Drive / PDF links on dailyepaper.in.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List

from dotenv import load_dotenv

BOT_DIR = Path(__file__).resolve().parent
REPO_ROOT = BOT_DIR.parent
WEB_DIR = REPO_ROOT / "web"

load_dotenv(BOT_DIR / ".env")

DOWNLOADS_DIR = Path(os.getenv("EPAPER_DOWNLOADS_DIR", str(WEB_DIR / "public" / "downloads")))
MANIFEST_PATH = Path(
    os.getenv("EPAPER_MANIFEST_PATH", str(WEB_DIR / "public" / "data" / "manifest.json"))
)
STATE_PATH = Path(os.getenv("EPAPER_STATE_PATH", str(BOT_DIR / "state.json")))

REQUEST_TIMEOUT = int(os.getenv("EPAPER_REQUEST_TIMEOUT", "25"))
REQUEST_DELAY_SECONDS = float(os.getenv("EPAPER_REQUEST_DELAY", "1.0"))
MAX_RETRIES = int(os.getenv("EPAPER_MAX_RETRIES", "2"))
MAX_PDF_SIZE_MB = int(os.getenv("EPAPER_MAX_PDF_SIZE_MB", "150"))
MIN_PDF_SIZE_BYTES = int(os.getenv("EPAPER_MIN_PDF_SIZE_BYTES", "10240"))

USER_AGENT = os.getenv(
    "EPAPER_USER_AGENT",
    "Mozilla/5.0 (compatible; PressDeskHarvester/1.0; +https://dailyepaper.in/)",
)

BASE_URL = "https://dailyepaper.in"

LANGUAGE_INDEX_URLS: Dict[str, str] = {
    "English": f"{BASE_URL}/english-newspapers/",
    "Hindi": f"{BASE_URL}/hindi-newspapers/",
    "Tamil": f"{BASE_URL}/tamil-newspapers/",
    "Telugu": f"{BASE_URL}/telugu-newspapers/",
    "Malayalam": f"{BASE_URL}/malyalam-newspapers/",
    "Kannada": f"{BASE_URL}/kannad-newspapers/",
    "Marathi": f"{BASE_URL}/marathi-newspapers/",
    "Bengali": f"{BASE_URL}/bengali-newspapers/",
    "Gujarati": f"{BASE_URL}/gujrati-newspapers/",
    "Punjabi": f"{BASE_URL}/punjabi-newspapers/",
    "Odia": f"{BASE_URL}/odia-newspapers/",
    "Assamese": f"{BASE_URL}/assam-newspapers/",
    "Urdu": f"{BASE_URL}/urdu-newspapers/",
}


@dataclass(frozen=True)
class PaperConfig:
    slug: str
    name: str
    language: str
    url: str
    folder_name: str
    city_focus: str = "National"
    enabled: bool = True


def _p(slug: str, name: str, language: str, path: str, city_focus: str = "National") -> PaperConfig:
    safe_folder = name.replace("/", "-").replace(":", "").strip()
    return PaperConfig(
        slug=slug,
        name=name,
        language=language,
        url=f"{BASE_URL}/{path.strip("/")}/",
        folder_name=safe_folder,
        city_focus=city_focus,
    )


NEWSPAPERS_BY_LANGUAGE: Dict[str, List[PaperConfig]] = {
    "English": [
        _p("business-standard", "Business Standard", "English", "business-standard-epaper-feb-2026", "Mumbai / Business"),
        _p("deccan-herald", "Deccan Herald", "English", "deccan-herald-epaper-feb-2026", "Bengaluru"),
        _p("hindustan-times", "Hindustan Times", "English", "hindustan-times-epaper-download-2026", "New Delhi"),
        _p("economic-times", "The Economic Times", "English", "economic-times-newspaper-today-2026", "Mumbai / Business"),
        _p("times-of-india", "The Times of India", "English", "times-of-india-epaper-pdf-free-download-2026", "Mumbai / National"),
    ],
    "Hindi": [
        _p("amar-ujala", "Amar Ujala", "Hindi", "amar-ujala-newspaper-free-download-2026", "Noida / North"),
        _p("dainik-bhaskar", "Dainik Bhaskar", "Hindi", "dainik-bhaskar-epaper-free-downlaod-2026", "Bhopal / National"),
        _p("dainik-jagran", "Dainik Jagran", "Hindi", "dainik-jagran-newspaper-free-download-2026", "Kanpur / North"),
        _p("hindustan-hindi", "Hindustan Hindi", "Hindi", "hindustan-epaper-2025", "New Delhi / North"),
        _p("navbharat-times", "Navbharat Times", "Hindi", "navbharat-times-epaper-free-download-2026", "Delhi / Mumbai"),
    ],
    "Tamil": [
        _p("dina-thanthi", "Dina Thanthi", "Tamil", "daily-thanthi-epaper-pdf", "Chennai"),
        _p("dinakaran", "Dinakaran", "Tamil", "dinakaran-epaper-free-download-2026", "Chennai"),
        _p("dinamani", "Dinamani", "Tamil", "dinamani-epaper-free-download-2026", "Chennai / Coimbatore"),
        _p("the-hindu-tamil", "Hindu Tamil Thisai", "Tamil", "the-hindu-tamil-epaper-free-download-2026", "Chennai"),
    ],
    "Telugu": [
        _p("andhra-jyothy", "Andhra Jyothy", "Telugu", "andhra-jyothi-epaper-free-download-2026", "Hyderabad"),
        _p("eenadu", "Eenadu", "Telugu", "eenadu-epaper-free-download-2026", "Hyderabad"),
        _p("namasthe-telangana", "Namasthe Telangana", "Telugu", "namasthe-telangana-epaper-free-download-2026", "Hyderabad"),
        _p("sakshi", "Sakshi", "Telugu", "sakshi-epaper-free-download-2026", "Hyderabad / Amaravati"),
        _p("visalaandhra", "Visalaandhra", "Telugu", "visalaandhra-epaper-free-download-2026", "Vijayawada"),
    ],
    "Malayalam": [
        _p("chandrika", "Chandrika", "Malayalam", "chandrika-epaper-free-download-2026", "Kozhikode"),
        _p("janmabhumi", "Janmabhumi", "Malayalam", "janmabhumi-epaper-free-download-2026", "Kochi"),
        _p("madhyamam", "Madhyamam", "Malayalam", "madhyamam-epaper-free-download-2026", "Kozhikode"),
        _p("malayala-manorama", "Malayala Manorama", "Malayalam", "malayala-manorama-epaper-today-download-2026", "Kottayam"),
        _p("suprabhaatham", "Suprabhaatham", "Malayalam", "suprabhaatham-epaper-free-download-2026", "Kozhikode"),
    ],
    "Kannada": [
        _p("kannada-prabha", "Kannada Prabha", "Kannada", "kannada-prabha-epaper-free-download-2026", "Bengaluru"),
        _p("prajavani", "Prajavani", "Kannada", "prajavani-epaper-free-download-2026", "Bengaluru"),
        _p("udayavani", "Udayavani", "Kannada", "udayavani-epaper-free-download-2026", "Manipal / Bengaluru"),
        _p("vartha-bharati", "Vartha Bharati", "Kannada", "vartha-bharati-epaper-free-download-2026", "Mangaluru / Bengaluru"),
        _p("vijaya-karnataka", "Vijaya Karnataka", "Kannada", "vijay-karnataka-epaper-free-download-2026", "Bengaluru"),
    ],
    "Marathi": [
        _p("divya-marathi", "Divya Marathi", "Marathi", "divya-marathi-epaper-free-download-2026", "Aurangabad / Nashik"),
        _p("lokmat", "Lokmat", "Marathi", "lokmat-epaper-download-2026", "Nagpur / Mumbai"),
        _p("loksatta", "Loksatta", "Marathi", "loksatta-newspaper-free-download-2026", "Mumbai"),
        _p("maharashtra-times", "Maharashtra Times", "Marathi", "maharashtra-times-epaper-free-download-2026", "Mumbai"),
        _p("pudhari", "Pudhari", "Marathi", "pudhari-epaper-free-download-2026", "Kolhapur"),
    ],
    "Bengali": [
        _p("anandabazar-patrika", "Anandabazar Patrika", "Bengali", "anandabazar-patrika-epaper-free-download-2026", "Kolkata"),
        _p("ei-samay", "Ei Samay", "Bengali", "ei-samay-epaper-free-download-2026", "Kolkata"),
        _p("sangbad-pratidin", "Sangbad Pratidin", "Bengali", "sangbad-pratidin-epaper-free-download-2026", "Kolkata"),
    ],
    "Gujarati": [
        _p("divya-bhaskar", "Divya Bhaskar", "Gujarati", "divya-bhaskar-epaper-today-download-2026", "Ahmedabad / Surat"),
        _p("gujarat-samachar", "Gujarat Samachar", "Gujarati", "gujarat-samachar-epaper-free-download-2026", "Ahmedabad"),
        _p("navgujarat-samay", "NavGujarat Samay", "Gujarati", "navgujarat-samay-epaper-free-download-2026", "Ahmedabad"),
        _p("sandesh", "Sandesh", "Gujarati", "sandesh-epaper-free-download-2026", "Ahmedabad"),
    ],
    "Punjabi": [
        _p("ajit", "Ajit", "Punjabi", "ajit-punjabi-epaper-pdf-free-download-2026", "Jalandhar"),
        _p("jag-bani", "Jag Bani", "Punjabi", "jagbani-epaper-free-download-2026", "Jalandhar"),
        _p("punjabi-jagran", "Punjabi Jagran", "Punjabi", "punjabi-jagran-epaper-free-download-2026", "Jalandhar"),
    ],
    "Odia": [
        _p("pragativadi", "Pragativadi", "Odia", "pragativadi-epaper-free-download-2026", "Bhubaneswar"),
        _p("prameya", "Prameya", "Odia", "prameya-epaper-free-download-2026", "Bhubaneswar"),
        _p("samaja", "Samaja", "Odia", "the-samaja-epaper-free-download-2026", "Cuttack"),
        _p("sambad", "Sambad", "Odia", "sambad-epaper-free-download-2026", "Bhubaneswar"),
    ],
    "Assamese": [
        _p("asomiya-pratidin", "Asomiya Pratidin", "Assamese", "asomiya-pratidin-epaper-free-download-2026", "Guwahati"),
        _p("dainik-janambhumi", "Dainik Janambhumi", "Assamese", "dainik-janambhumi-epaper-free-download-2026", "Jorhat / Guwahati"),
    ],
    "Urdu": [
        _p("inquilab", "Inquilab", "Urdu", "inquilab-epaper-free-download-2026", "Mumbai / Delhi"),
        _p("siasat-daily", "Siasat Daily", "Urdu", "siasat-daily-epaper-free-download-2026", "Hyderabad"),
    ],
}

ALL_PAPERS: List[PaperConfig] = [
    paper for papers in NEWSPAPERS_BY_LANGUAGE.values() for paper in papers
]

PAPERS_BY_SLUG: Dict[str, PaperConfig] = {paper.slug: paper for paper in ALL_PAPERS}


def get_papers(
    language: str | None = None,
    paper_slug: str | None = None,
    enabled_only: bool = True,
) -> List[PaperConfig]:
    """Filter configured newspapers by optional language and slug."""
    papers = ALL_PAPERS
    if enabled_only:
        papers = [p for p in papers if p.enabled]
    if language:
        lang_key = language.strip().lower()
        papers = [p for p in papers if p.language.lower() == lang_key]
    if paper_slug:
        slug_key = paper_slug.strip().lower()
        papers = [p for p in papers if p.slug.lower() == slug_key]
    return papers

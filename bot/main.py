"""Entry point for the Daily ePaper Harvester bot.

Usage examples:
  python main.py
  python main.py --language Tamil --dry-run
  python main.py --paper the-hindu --force
  python main.py --manifest-only
"""

from __future__ import annotations

import argparse
import logging
import re
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

from config import DOWNLOADS_DIR, REQUEST_DELAY_SECONDS, get_papers
from downloader import PdfDownloader, build_output_path
from manifest_builder import build_manifest
from scraper import DailyEpaperScraper
from tracker import DownloadTracker

IST = timezone(timedelta(hours=5, minutes=30))
FILENAME_DATE_RE = re.compile(r"_(\d{4}-\d{2}-\d{2})\.pdf$", re.IGNORECASE)


def prune_old_editions(
    keep_days: int,
    reference_date: str,
    tracker: DownloadTracker,
    downloads_dir: Path = DOWNLOADS_DIR,
    logger: logging.Logger | None = None,
) -> int:
    """Delete downloaded PDFs older than `keep_days` (inclusive) and prune state.json."""
    log = logger or logging.getLogger("harvester")
    if keep_days <= 0 or not downloads_dir.exists():
        return 0

    try:
        ref = datetime.strptime(reference_date, "%Y-%m-%d").date()
    except ValueError:
        ref = datetime.now(IST).date()

    cutoff = ref - timedelta(days=keep_days - 1)
    cutoff_str = cutoff.strftime("%Y-%m-%d")
    removed = 0
    freed_bytes = 0

    for pdf_path in list(downloads_dir.rglob("*.pdf")):
        match = FILENAME_DATE_RE.search(pdf_path.name)
        if not match:
            continue
        file_date_str = match.group(1)
        if file_date_str < cutoff_str:
            try:
                freed_bytes += pdf_path.stat().st_size
                pdf_path.unlink()
                removed += 1
            except OSError as exc:
                log.warning("Could not remove old PDF %s: %s", pdf_path, exc)

    # Clean up empty paper & language folders
    for folder in sorted(downloads_dir.rglob("*"), key=lambda p: len(p.parts), reverse=True):
        if folder.is_dir():
            try:
                if not any(folder.iterdir()):
                    folder.rmdir()
            except OSError:
                pass

    # Prune state.json entries whose date is older than cutoff or whose file no longer exists
    state_changed = False
    for key, entry in list(tracker.state.get("editions", {}).items()):
        entry_date = entry.get("date", "")
        entry_path = Path(entry.get("file_path", "")) if entry.get("file_path") else None
        if (entry_date and entry_date < cutoff_str) or (entry_path and not entry_path.exists()):
            del tracker.state["editions"][key]
            state_changed = True

    for drive_id, entry in list(tracker.state.get("drive_ids", {}).items()):
        entry_date = entry.get("date", "")
        entry_path = Path(entry.get("file_path", "")) if entry.get("file_path") else None
        if (entry_date and entry_date < cutoff_str) or (entry_path and not entry_path.exists()):
            del tracker.state["drive_ids"][drive_id]
            state_changed = True

    if state_changed:
        tracker.save()

    if removed > 0:
        log.info(
            "Retention cleanup (keep_days=%d, cutoff=%s): removed %d PDF(s), freed %.1f MB.",
            keep_days,
            cutoff_str,
            removed,
            freed_bytes / (1024 * 1024),
        )
    else:
        log.info("Retention cleanup (keep_days=%d, cutoff=%s): no old PDFs to remove.", keep_days, cutoff_str)
    return removed


def parse_args() -> argparse.Namespace:
    today_ist = datetime.now(IST).strftime("%Y-%m-%d")
    parser = argparse.ArgumentParser(description="Harvest daily regional ePapers into web/public/downloads.")
    parser.add_argument("--date", default=today_ist, help=f"Edition date YYYY-MM-DD (default: {today_ist} IST)")
    parser.add_argument("--language", default=None, help="Only process newspapers in this language")
    parser.add_argument("--paper", default=None, help="Only process a single newspaper slug (e.g. the-hindu)")
    parser.add_argument("--limit", type=int, default=None, help="Max number of newspapers to check")
    parser.add_argument("--dry-run", action="store_true", help="Scrape links without downloading PDFs")
    parser.add_argument("--force", action="store_true", help="Re-download even if tracked in state.json")
    parser.add_argument("--manifest-only", action="store_true", help="Only rebuild manifest.json from local PDFs")
    parser.add_argument(
        "--keep-days",
        type=int,
        default=None,
        help="Delete downloaded PDFs older than N days (inclusive) and prune state.json",
    )
    parser.add_argument("--verbose", action="store_true", help="Enable debug logging")
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )
    logger = logging.getLogger("harvester")

    tracker = DownloadTracker()

    if args.manifest_only:
        if args.keep_days is not None and not args.dry_run:
            prune_old_editions(args.keep_days, args.date, tracker, logger=logger)
        build_manifest()
        return 0

    papers = get_papers(language=args.language, paper_slug=args.paper)
    if args.limit is not None:
        papers = papers[: args.limit]

    if not papers:
        logger.warning("No matching newspapers found (language=%s, paper=%s).", args.language, args.paper)
        return 1

    logger.info("Starting harvest for %s — %d newspaper(s) queued.", args.date, len(papers))

    scraper = DailyEpaperScraper()
    downloader = PdfDownloader()

    downloaded = 0
    skipped = 0
    unavailable = 0
    failed = 0

    for idx, paper in enumerate(papers, start=1):
        if idx > 1 and REQUEST_DELAY_SECONDS > 0:
            time.sleep(REQUEST_DELAY_SECONDS)

        output_path = build_output_path(paper, args.date)
        if not args.force and tracker.is_duplicate(paper.slug, args.date, output_path=output_path):
            logger.info("[%d/%d] %s — already downloaded for %s, skipping.", idx, len(papers), paper.name, args.date)
            skipped += 1
            continue

        link = scraper.find_edition_link(paper, args.date)
        if not link:
            unavailable += 1
            continue

        edition_date = link.edition_date or args.date
        edition_output_path = build_output_path(paper, edition_date)

        if not args.force and tracker.is_duplicate(
            paper.slug, edition_date, drive_id=link.drive_id, output_path=edition_output_path
        ):
            logger.info(
                "[%d/%d] %s — edition %s (Drive ID %s) already tracked, skipping.",
                idx,
                len(papers),
                paper.name,
                edition_date,
                link.drive_id or "direct",
            )
            skipped += 1
            continue

        if args.dry_run:
            logger.info(
                "[%d/%d] DRY RUN %s [%s] -> %s (%s) | %s",
                idx,
                len(papers),
                paper.name,
                edition_date,
                link.download_url,
                link.kind,
                link.label,
            )
            downloaded += 1
            continue

        result = downloader.download(link, edition_date)
        if result.success and result.file_path:
            tracker.record(
                slug=paper.slug,
                date_str=edition_date,
                file_path=result.file_path,
                source_url=link.source_url,
                drive_id=link.drive_id,
                sha256=result.sha256,
            )
            downloaded += 1
            logger.info(
                "[%d/%d] Saved %s (%.2f MB)",
                idx,
                len(papers),
                result.file_path.name,
                result.size_bytes / (1024 * 1024),
            )
            # Rebuild manifest right after each completed download so the web bridge stays fresh.
            build_manifest()
        else:
            failed += 1
            logger.warning("[%d/%d] Failed %s: %s", idx, len(papers), paper.name, result.error)

    if not args.dry_run:
        if args.keep_days is not None:
            prune_old_editions(args.keep_days, args.date, tracker, logger=logger)
        build_manifest()
        try:
            from supabase_sync import sync_editions_to_supabase

            sync_editions_to_supabase(keep_days=args.keep_days or 2)
        except Exception as exc:  # noqa: BLE001
            logger.warning("Optional Supabase sync skipped: %s", exc)

    logger.info(
        "Harvest finished — downloaded=%d skipped=%d unavailable=%d failed=%d",
        downloaded,
        skipped,
        unavailable,
        failed,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

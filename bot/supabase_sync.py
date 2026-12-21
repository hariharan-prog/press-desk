"""Syncs daily Google Drive Preview edition links into Supabase Postgres (0 MB PDF storage).

Usage:
  1. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in bot/.env (or GitHub Secrets).
  2. Run: python supabase_sync.py --keep-days 1
     - Pushes all tracked Drive-based editions from manifest.json + state.json to public.editions
     - Deletes editions older than --keep-days from Supabase automatically
"""

from __future__ import annotations

import argparse
import json
import logging
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests
from dotenv import load_dotenv

from config import BOT_DIR, MANIFEST_PATH, STATE_PATH

load_dotenv(BOT_DIR / ".env")
logger = logging.getLogger("supabase_sync")
IST = timezone(timedelta(hours=5, minutes=30))


def sync_editions_to_supabase(
    keep_days: int = 1,
    manifest_path: Path = MANIFEST_PATH,
    state_path: Path = STATE_PATH,
) -> int:
    supabase_url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    service_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    if not supabase_url or not service_key:
        logger.warning(
            "SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY not set — skipping cloud sync."
        )
        return 0

    if not manifest_path.exists() or not state_path.exists():
        logger.warning("manifest.json or state.json missing — nothing to sync.")
        return 0

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    state = json.loads(state_path.read_text(encoding="utf-8"))
    ed_state = state.get("editions", {})

    rows = []
    for ed in manifest.get("editions", []):
        key = f"{ed['paperSlug']}:{ed['date']}"
        drive_id = (ed_state.get(key) or {}).get("drive_id")
        if not drive_id:
            continue
        rows.append(
            {
                "id": ed["id"],
                "paper_slug": ed["paperSlug"],
                "paper_name": ed["paperName"],
                "language": ed["language"],
                "edition_date": ed["date"],
                "pdf_url": f"https://drive.google.com/file/d/{drive_id}/preview",
                "download_url": f"https://drive.google.com/uc?export=download&id={drive_id}",
                "drive_id": drive_id,
                "file_name": ed["fileName"],
                "file_size_bytes": int(ed.get("fileSizeBytes") or 0),
                "page_count": ed.get("pageCount"),
                "updated_at": ed.get("updatedAt") or datetime.now(timezone.utc).isoformat(),
            }
        )

    headers = {
        "apikey": service_key,
        "Authorization": f"Bearer {service_key}",
        "Content-Type": "application/json",
        "Prefer": "resolution=merge-duplicates",
    }

    if rows:
        resp = requests.post(
            f"{supabase_url}/rest/v1/editions",
            headers=headers,
            json=rows,
            timeout=30,
        )
        resp.raise_for_status()
        logger.info("Upserted %d edition(s) into Supabase public.editions.", len(rows))

    if keep_days > 0:
        cutoff = (datetime.now(IST).date() - timedelta(days=keep_days - 1)).strftime("%Y-%m-%d")
        del_resp = requests.delete(
            f"{supabase_url}/rest/v1/editions?edition_date=lt.{cutoff}",
            headers=headers,
            timeout=20,
        )
        if del_resp.ok:
            logger.info("Cleaned up Supabase editions older than %s (keep_days=%d).", cutoff, keep_days)

    return len(rows)


def main() -> int:
    parser = argparse.ArgumentParser(description="Sync Google Drive Preview editions to Supabase.")
    parser.add_argument("--keep-days", type=int, default=2, help="Keep only the newest N days in Supabase")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
    sync_editions_to_supabase(keep_days=args.keep_days)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

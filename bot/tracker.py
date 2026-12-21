"""Persistent download tracker (state.json) to avoid duplicate PDF downloads."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, Optional

from config import STATE_PATH


class DownloadTracker:
    """Tracks downloaded Google Drive file IDs, source URLs, and dates."""

    def __init__(self, state_path: Path = STATE_PATH) -> None:
        self.state_path = state_path
        self.state: Dict[str, Any] = self._load()

    def _load(self) -> Dict[str, Any]:
        if not self.state_path.exists():
            return {"version": 1, "drive_ids": {}, "editions": {}}
        try:
            data = json.loads(self.state_path.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                data.setdefault("version", 1)
                data.setdefault("drive_ids", {})
                data.setdefault("editions", {})
                return data
        except (json.JSONDecodeError, OSError):
            pass
        return {"version": 1, "drive_ids": {}, "editions": {}}

    def save(self) -> None:
        self.state_path.parent.mkdir(parents=True, exist_ok=True)
        tmp_path = self.state_path.with_suffix(".tmp")
        tmp_path.write_text(
            json.dumps(self.state, indent=2, sort_keys=True),
            encoding="utf-8",
        )
        tmp_path.replace(self.state_path)

    def has_drive_id(self, drive_id: str) -> bool:
        return bool(drive_id and drive_id in self.state["drive_ids"])

    def has_edition(self, slug: str, date_str: str) -> bool:
        key = f"{slug}:{date_str}"
        return key in self.state["editions"]

    def is_duplicate(
        self,
        slug: str,
        date_str: str,
        drive_id: Optional[str] = None,
        output_path: Optional[Path] = None,
    ) -> bool:
        if drive_id and self.has_drive_id(drive_id):
            existing = self.state["drive_ids"][drive_id]
            existing_path = Path(existing.get("file_path", "")) if existing.get("file_path") else None
            if existing_path and existing_path.exists():
                return True
        if self.has_edition(slug, date_str):
            if output_path is None or output_path.exists():
                return True
        return False

    def record(
        self,
        slug: str,
        date_str: str,
        file_path: Path,
        source_url: str,
        drive_id: Optional[str] = None,
        sha256: Optional[str] = None,
    ) -> None:
        now = datetime.now(timezone.utc).isoformat()
        entry = {
            "slug": slug,
            "date": date_str,
            "file_path": str(file_path),
            "source_url": source_url,
            "drive_id": drive_id,
            "sha256": sha256,
            "downloaded_at": now,
        }
        self.state["editions"][f"{slug}:{date_str}"] = entry
        if drive_id:
            self.state["drive_ids"][drive_id] = entry
        self.save()

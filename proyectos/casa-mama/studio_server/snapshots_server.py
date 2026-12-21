from __future__ import annotations

import json
import shutil
from datetime import datetime, timezone
from pathlib import Path

from paths_server import ROOT, SNAPSHOTS, TRACKED


def create_snapshot(discipline: str, label: str | None = None) -> dict:
    SNAPSHOTS.mkdir(parents=True, exist_ok=True)
    sid = f"snap_{int(datetime.now(timezone.utc).timestamp() * 1000)}"
    dest = SNAPSHOTS / sid
    dest.mkdir(parents=True)
    for rel in TRACKED:
        src = ROOT / rel
        if src.is_file():
            out = dest / rel.replace("/", "__")
            out.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, out)
    meta = {
        "id": sid,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "disciplina": discipline,
        "label": label or f"Antes de IA — {discipline}",
    }
    (dest / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    return meta


def list_snapshots() -> list[dict]:
    if not SNAPSHOTS.is_dir():
        return []
    out: list[dict] = []
    for d in SNAPSHOTS.iterdir():
        if not d.is_dir():
            continue
        meta_path = d / "meta.json"
        if meta_path.is_file():
            out.append(json.loads(meta_path.read_text(encoding="utf-8")))
    out.sort(key=lambda m: m.get("timestamp", ""), reverse=True)
    return out


def restore_snapshot(snapshot_id: str) -> None:
    src_dir = SNAPSHOTS / snapshot_id
    if not src_dir.is_dir():
        raise FileNotFoundError("Snapshot no encontrado")
    for rel in TRACKED:
        src = src_dir / rel.replace("/", "__")
        if src.is_file():
            dest = ROOT / rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dest)
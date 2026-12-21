from __future__ import annotations

import json
import shutil
from datetime import datetime, timezone
from pathlib import Path

from paths_server import TRACKED
from projects_server import ProjectPaths


def create_snapshot(paths: ProjectPaths, discipline: str, label: str | None = None) -> dict:
    snap_root = paths.data / "snapshots"
    snap_root.mkdir(parents=True, exist_ok=True)
    sid = f"snap_{int(datetime.now(timezone.utc).timestamp() * 1000)}"
    dest = snap_root / sid
    dest.mkdir(parents=True)
    for rel in TRACKED:
        src = paths.root / rel
        if src.is_file():
            out = dest / rel.replace("/", "__")
            out.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, out)
        elif rel.startswith("data/"):
            alt = paths.data / rel.removeprefix("data/")
            if alt.is_file():
                out = dest / rel.replace("/", "__")
                shutil.copy2(alt, out)
    meta = {
        "id": sid,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "disciplina": discipline,
        "label": label or f"Antes de IA — {discipline}",
    }
    (dest / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    return meta


def list_snapshots(paths: ProjectPaths) -> list[dict]:
    snap_root = paths.data / "snapshots"
    if not snap_root.is_dir():
        return []
    out: list[dict] = []
    for d in snap_root.iterdir():
        if not d.is_dir():
            continue
        meta_path = d / "meta.json"
        if meta_path.is_file():
            out.append(json.loads(meta_path.read_text(encoding="utf-8")))
    out.sort(key=lambda m: m.get("timestamp", ""), reverse=True)
    return out


def restore_snapshot(paths: ProjectPaths, snapshot_id: str) -> None:
    src_dir = paths.data / "snapshots" / snapshot_id
    if not src_dir.is_dir():
        raise FileNotFoundError("Snapshot no encontrado")
    for rel in TRACKED:
        src = src_dir / rel.replace("/", "__")
        if not src.is_file():
            continue
        dest = paths.root / rel
        if rel.startswith("data/"):
            dest = paths.data / rel.removeprefix("data/")
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dest)

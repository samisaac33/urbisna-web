"""Borrador arquitectónico (A01): config y salida separadas del proyecto oficial."""

from __future__ import annotations

import json
import shutil
from datetime import datetime, timezone
from pathlib import Path

from core.geometry import ProjectGeometry
from core.schema import ProjectBundle
from modules import arquitectura_cad
from modules.ai_apply import apply_arquitectura_patch

ROOT = Path(__file__).resolve().parents[2]
OFFICIAL_CONFIG = ROOT / "config"
DRAFT_ROOT = ROOT / "data" / "draft_arquitectura"
DRAFT_CONFIG = DRAFT_ROOT / "config"
DRAFT_OUT = DRAFT_ROOT / "output"
META_PATH = DRAFT_ROOT / "meta.json"

A01_FILES = (
    "A01_planta_arquitectonica.svg",
    "A01_planta_arquitectonica.pdf",
    "A01_planta_arquitectonica.dxf",
    "A01_planta_arquitectonica.png",
)


def _official_config_dir() -> Path:
    return OFFICIAL_CONFIG


def sync_draft_config_from_official() -> None:
    """Copia config oficial al borrador (mantiene terreno + arquitectura alineados)."""
    DRAFT_CONFIG.mkdir(parents=True, exist_ok=True)
    for name in ("terreno.yaml", "arquitectura.yaml"):
        src = _official_config_dir() / name
        dest = DRAFT_CONFIG / name
        if src.is_file():
            shutil.copy2(src, dest)


def reset_draft() -> None:
    if DRAFT_ROOT.exists():
        shutil.rmtree(DRAFT_ROOT)
    DRAFT_ROOT.mkdir(parents=True, exist_ok=True)
    sync_draft_config_from_official()
    DRAFT_OUT.mkdir(parents=True, exist_ok=True)
    _write_meta(active=True, note="Borrador reiniciado desde oficial")


def discard_draft() -> None:
    if DRAFT_ROOT.exists():
        shutil.rmtree(DRAFT_ROOT)


def _write_meta(**extra: object) -> None:
    DRAFT_ROOT.mkdir(parents=True, exist_ok=True)
    meta: dict = {"updatedAt": datetime.now(timezone.utc).isoformat(), "active": True}
    meta.update(extra)
    META_PATH.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")


def draft_status() -> dict:
    active = META_PATH.is_file() and (DRAFT_CONFIG / "arquitectura.yaml").is_file()
    files = [f for f in A01_FILES if (DRAFT_OUT / f).is_file()] if active else []
    meta = {}
    if META_PATH.is_file():
        meta = json.loads(META_PATH.read_text(encoding="utf-8"))
    return {
        "active": active and len(files) > 0,
        "files": files,
        "meta": meta,
    }


def apply_draft_payload(payload: dict) -> None:
    """Cada aplicación parte del config oficial (original intacto hasta promote)."""
    reset_draft()
    apply_arquitectura_patch(payload, config_dir=DRAFT_CONFIG)
    _write_meta(lastApplyOk=True, accion=payload.get("accion"))


def build_draft_a01() -> dict:
    if not (DRAFT_CONFIG / "arquitectura.yaml").is_file():
        raise FileNotFoundError("No hay borrador arquitectónico")
    bundle = ProjectBundle.load(DRAFT_CONFIG)
    geom = ProjectGeometry(bundle)
    DRAFT_OUT.mkdir(parents=True, exist_ok=True)
    arquitectura_cad.generate(geom, DRAFT_OUT)
    built = [f for f in A01_FILES if (DRAFT_OUT / f).is_file()]
    _write_meta(buildA01=True, builtFiles=built, area_cubierta_m2=geom.area_cubierta_m2)
    return {"ok": True, "files": built, "area_cubierta_m2": geom.area_cubierta_m2}


def verify_draft() -> dict:
    bundle = ProjectBundle.load(DRAFT_CONFIG)
    geom = ProjectGeometry(bundle)
    from modules import estructura, mep  # noqa: WPS433

    alerts: list[dict] = []
    alerts.extend(estructura.verify(geom))
    alerts.extend(mep.verify_electrico(geom))
    alerts.extend(mep.verify_hidrosanitario(geom))
    errs = [a for a in alerts if a.get("nivel") == "error"]
    return {"ok": len(errs) == 0, "alertas": alerts}


def promote_draft_to_official() -> None:
    src = DRAFT_CONFIG / "arquitectura.yaml"
    if not src.is_file():
        raise FileNotFoundError("Borrador sin arquitectura.yaml")
    dest = _official_config_dir() / "arquitectura.yaml"
    shutil.copy2(src, dest)
    discard_draft()
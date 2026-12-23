"""Borrador arquitectónico (A01): config y salida separadas del proyecto oficial."""

from __future__ import annotations

import json
import shutil
from datetime import datetime, timezone
from pathlib import Path

import yaml

from core.geometry import ProjectGeometry
from core.project_paths import config_dir, data_dir
from core.schema import ProjectBundle
from modules import arquitectura_cad
from modules.ai_apply import apply_arquitectura_patch
from modules import export_web


def _draft_root() -> Path:
    return data_dir() / "draft_arquitectura"


def _official_config_dir() -> Path:
    return config_dir()


def _draft_config() -> Path:
    return _draft_root() / "config"


def _draft_out() -> Path:
    return _draft_root() / "output"


def _meta_path() -> Path:
    return _draft_root() / "meta.json"


A01_FILES = (
    "A01_planta_arquitectonica.svg",
    "A01_planta_arquitectonica.pdf",
    "A01_planta_arquitectonica.dxf",
    "A01_planta_arquitectonica.png",
)


def sync_draft_config_from_official() -> None:
    """Copia config oficial al borrador (mantiene terreno + arquitectura alineados)."""
    cfg = _draft_config()
    cfg.mkdir(parents=True, exist_ok=True)
    for name in ("terreno.yaml", "arquitectura.yaml"):
        src = _official_config_dir() / name
        dest = cfg / name
        if src.is_file():
            shutil.copy2(src, dest)


def reset_draft() -> None:
    root = _draft_root()
    if root.exists():
        shutil.rmtree(root)
    root.mkdir(parents=True, exist_ok=True)
    sync_draft_config_from_official()
    _draft_out().mkdir(parents=True, exist_ok=True)
    _write_meta(active=True, note="Borrador reiniciado desde oficial")


def discard_draft() -> None:
    root = _draft_root()
    if root.exists():
        shutil.rmtree(root)


def _write_meta(**extra: object) -> None:
    _draft_root().mkdir(parents=True, exist_ok=True)
    meta: dict = {"updatedAt": datetime.now(timezone.utc).isoformat(), "active": True}
    meta.update(extra)
    _meta_path().write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")


def _draft_is_seeded(cfg: Path) -> bool:
    """Hay un borrador con edificación (p. ej. kickoff), no solo plantilla oficial."""
    arq_path = cfg / "arquitectura.yaml"
    if not arq_path.is_file():
        return False
    with arq_path.open(encoding="utf-8") as f:
        arq = yaml.safe_load(f) or {}
    plano = arq.get("plano") or {}
    if not plano.get("mostrar_edificacion"):
        return False
    if len(arq.get("ambientes") or []) >= 1:
        return True
    ed = arq.get("edificacion") or {}
    return bool(ed.get("huella_vertices_m") or arq.get("huella_vertices_m"))


def draft_status() -> dict:
    meta_path = _meta_path()
    draft_cfg = _draft_config()
    draft_out = _draft_out()
    active = meta_path.is_file() and (draft_cfg / "arquitectura.yaml").is_file()
    files = [f for f in A01_FILES if (draft_out / f).is_file()] if active else []
    meta = {}
    if meta_path.is_file():
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
    return {
        "active": active and len(files) > 0,
        "files": files,
        "meta": meta,
    }


def apply_draft_payload(payload: dict) -> None:
    """Aplica IA sobre el borrador activo (kickoff); solo reinicia si no hay planta implantada."""
    cfg = _draft_config()
    if not _draft_is_seeded(cfg):
        reset_draft()
    else:
        _draft_root().mkdir(parents=True, exist_ok=True)
        _draft_out().mkdir(parents=True, exist_ok=True)
    apply_arquitectura_patch(payload, config_dir=cfg)
    _write_meta(lastApplyOk=True, accion=payload.get("accion"))


def build_draft_a01() -> dict:
    draft_cfg = _draft_config()
    draft_out = _draft_out()
    if not (draft_cfg / "arquitectura.yaml").is_file():
        raise FileNotFoundError("No hay borrador arquitectónico")
    bundle = ProjectBundle.load(draft_cfg)
    geom = ProjectGeometry(bundle)
    draft_out.mkdir(parents=True, exist_ok=True)
    arquitectura_cad.generate(geom, draft_out)
    export_web.generate(geom, draft_out / "project_data.json")
    built = [f for f in A01_FILES if (draft_out / f).is_file()]
    _write_meta(buildA01=True, builtFiles=built, area_cubierta_m2=geom.area_cubierta_m2)
    return {"ok": True, "files": built, "area_cubierta_m2": geom.area_cubierta_m2}


def verify_draft() -> dict:
    bundle = ProjectBundle.load(_draft_config())
    geom = ProjectGeometry(bundle)
    from modules import coordinacion, estructura, mep  # noqa: WPS433

    alerts: list[dict] = []

    alerts.extend(estructura.verify(geom))
    alerts.extend(mep.verify_electrico(geom))
    alerts.extend(mep.verify_hidrosanitario(geom))
    alerts.extend(coordinacion.verify(geom))
    from modules.planta_gate import verify as verify_planta  # noqa: WPS433

    alerts.extend(verify_planta(geom))
    errs = [a for a in alerts if a.get("nivel") == "error"]
    return {"ok": len(errs) == 0, "alertas": alerts}


def promote_draft_to_official() -> None:
    src = _draft_config() / "arquitectura.yaml"
    if not src.is_file():
        raise FileNotFoundError("Borrador sin arquitectura.yaml")
    dest = _official_config_dir() / "arquitectura.yaml"
    shutil.copy2(src, dest)
    discard_draft()
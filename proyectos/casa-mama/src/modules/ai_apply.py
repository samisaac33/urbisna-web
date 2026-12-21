"""Aplica parches JSON de Gemini sobre config YAML (arquitectura)."""

from __future__ import annotations

import json
import shutil
from pathlib import Path

import yaml
from shapely.geometry import Polygon

from core.implantacion import house_local_frame
from core.schema import ProjectBundle


def _local_to_global(bundle: ProjectBundle, ox: float, oy: float) -> tuple[float, float]:
    fr = house_local_frame(bundle)
    origin, u, n = fr["origin"], fr["u"], fr["n"]
    return (
        origin[0] + u[0] * ox + n[0] * oy,
        origin[1] + u[1] * ox + n[1] * oy,
    )


def apply_arquitectura_patch(payload: dict, config_dir: Path | None = None) -> None:
    root = Path(__file__).resolve().parents[2]
    cfg = config_dir or (root / "config")
    arq_path = cfg / "arquitectura.yaml"
    bundle = ProjectBundle.load(cfg)

    with arq_path.open(encoding="utf-8") as f:
        arq = yaml.safe_load(f)

    elim_amb = set(payload.get("ambientes_eliminar") or [])
    if elim_amb:
        arq["ambientes"] = [a for a in arq.get("ambientes", []) if a.get("id") not in elim_amb]

    elim_vanos = set(payload.get("vanos_eliminar") or [])
    if elim_vanos:
        arq["vanos"] = [v for v in arq.get("vanos", []) if v.get("id") not in elim_vanos]

    amb_by_id = {a["id"]: a for a in arq.get("ambientes", [])}
    for patch in payload.get("ambientes", []):
        aid = patch.get("id")
        verts = patch.get("vertices_local_m")
        if aid not in amb_by_id or not verts:
            continue
        ring = [_local_to_global(bundle, float(p[0]), float(p[1])) for p in verts]
        poly = Polygon(ring)
        if not poly.is_valid or poly.area < 0.5:
            raise ValueError(f"Geometría inválida para ambiente {aid}")
        amb_by_id[aid]["vertices_m"] = [
            [round(x, 3), round(y, 3)] for x, y in ring
        ]

    vano_by_id = {v["id"]: v for v in arq.get("vanos", [])}
    for patch in payload.get("vanos", []):
        vid = patch.get("id")
        if vid not in vano_by_id:
            continue
        if "ancho_m" in patch:
            vano_by_id[vid]["ancho_m"] = round(float(patch["ancho_m"]), 3)

    import tempfile

    from core.geometry import ProjectGeometry  # noqa: WPS433

    with tempfile.TemporaryDirectory() as tmp:
        tmp_cfg = Path(tmp)
        for name in ("terreno.yaml", "arquitectura.yaml"):
            src = cfg / name
            if src.is_file():
                shutil.copy2(src, tmp_cfg / name)
        with (tmp_cfg / "arquitectura.yaml").open("w", encoding="utf-8") as f:
            yaml.dump(arq, f, allow_unicode=True, sort_keys=False, default_flow_style=None, width=100)
        ProjectGeometry(ProjectBundle.load(tmp_cfg))

    with arq_path.open("w", encoding="utf-8") as f:
        yaml.dump(arq, f, allow_unicode=True, sort_keys=False, default_flow_style=None, width=100)
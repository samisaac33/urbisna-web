"""Aplica parches JSON de Gemini sobre config YAML (arquitectura).

Planta completa (ambientes + pasillo) reemplaza el packing del kickoff.
Operaciones menores: fusionar / quitar hoja / cubrir. Si pedís pasillo y
Neon no trae geometría, se talla un corredor al costado de la zona privada.
"""

from __future__ import annotations

import shutil
from pathlib import Path

import yaml
from shapely.geometry import Point, Polygon
from shapely.ops import unary_union

from core.local_frame import local_to_global
from core.schema import ProjectBundle
from modules.ia_layout import (
    actualizar_programa,
    carve_pasillo,
    payload_es_planta_completa,
    planta_desde_payload,
    rebuild_vanos,
)

OP_REDISTRIBUIR = {"redistribuir_planta", "redistribuir", "planta_completa", "anadir_pasillo", "añadir_pasillo"}

OP_QUITAR_HOJA = {
    "quitar_hoja_puerta",
    "eliminar_hoja",
    "quitar_puerta",
    "eliminar_puerta",
    "vanos_eliminar",
    "eliminar_vano",
}
OP_FUSIONAR = {"fusionar_ambientes", "fusionar_ambiente", "abrir_ambiente"}
OP_CUBRIR = {"cubrir_exteriores", "cubrir_exterior", "cubierta_exterior"}
OP_DESCUBRIR = {"descubrir_exteriores", "descubrir_exterior"}
OP_ELIMINAR_AMB = {"eliminar_ambiente", "ambientes_eliminar"}


def _huella_poly(arq: dict) -> Polygon | None:
    ed = arq.get("edificacion") or {}
    verts = ed.get("huella_vertices_m") or arq.get("huella_vertices_m")
    if not verts:
        return None
    poly = Polygon(verts)
    if poly.is_empty or not poly.is_valid:
        poly = poly.buffer(0) if not poly.is_empty else None
    return poly if poly is not None and not poly.is_empty else None


def _clip_ambiente_a_huella(ring: list[tuple[float, float]], huella: Polygon, tol: float = 0.02) -> Polygon | None:
    poly = Polygon(ring)
    if poly.is_empty or not poly.is_valid:
        poly = poly.buffer(0)
    clipped = poly.intersection(huella.buffer(tol))
    if clipped.is_empty:
        return None
    if clipped.geom_type == "MultiPolygon":
        clipped = max(clipped.geoms, key=lambda g: g.area)
    elif clipped.geom_type != "Polygon":
        return None
    if clipped.area < 0.5:
        return None
    if not clipped.within(huella.buffer(tol)):
        return None
    return clipped


def _poly_of(amb: dict) -> Polygon:
    return Polygon(amb["vertices_m"])


def _set_ring(amb: dict, poly: Polygon) -> None:
    coords = list(poly.exterior.coords)[:-1]
    amb["vertices_m"] = [[round(float(x), 3), round(float(y), 3)] for x, y in coords]


def _to_paso(vano: dict) -> None:
    vano["tipo"] = "paso"
    vano["subtipo"] = "hueco"


def _apply_quitar_hoja(arq: dict, ids: list[str]) -> None:
    """Quita la hoja (arco) y deja el hueco: no se tapa el muro."""
    wanted = set(ids)
    for v in arq.get("vanos", []):
        if v.get("id") in wanted and v.get("tipo") == "puerta":
            _to_paso(v)


def _apply_fusionar(arq: dict, origen_id: str, destino_id: str) -> None:
    ambs = arq.get("ambientes", [])
    by_id = {a["id"]: a for a in ambs}
    if origen_id not in by_id or destino_id not in by_id or origen_id == destino_id:
        raise ValueError(f"No se puede fusionar {origen_id} → {destino_id}")
    orig = _poly_of(by_id[origen_id])
    dest = _poly_of(by_id[destino_id])
    merged = unary_union([orig, dest])
    if merged.geom_type == "MultiPolygon":
        merged = max(merged.geoms, key=lambda g: g.area)
    if not merged.is_valid or merged.area < 0.5:
        raise ValueError(f"Unión inválida {origen_id}+{destino_id}")
    _set_ring(by_id[destino_id], merged.simplify(0.02, preserve_topology=True))
    arq["ambientes"] = [a for a in ambs if a.get("id") != origen_id]
    drop: set[str] = set()
    for v in arq.get("vanos", []):
        if v.get("tipo") not in ("puerta", "paso"):
            continue
        p1 = v.get("posicion_m")
        p2 = v.get("hasta_m") or p1
        mid = Point((float(p1[0]) + float(p2[0])) / 2.0, (float(p1[1]) + float(p2[1])) / 2.0)
        if orig.distance(mid) < 0.35:
            drop.add(v["id"])
    if drop:
        arq["vanos"] = [v for v in arq.get("vanos", []) if v.get("id") not in drop]


def _implantacion_valida(imp: object) -> bool:
    if not isinstance(imp, dict):
        return False
    return bool(imp.get("fachada_principal")) and "fachada_ancho_m" in imp and "profundidad_edificio_m" in imp


def _apply_cubrir(arq: dict, ids: list[str], on: bool) -> None:
    wanted = set(ids)
    for a in arq.get("areas_exteriores", []):
        if a.get("id") in wanted:
            a["cubierta"] = "metalica_liviana" if on else False
    if on and wanted:
        est = (
            "2 vehículos en batería junto a P2, cubierta metálica liviana sobre "
            "estacionamiento_suv y estacionamiento_compacto"
        )
        imp = arq.get("implantacion")
        if _implantacion_valida(imp):
            merged = dict(imp)
            merged["estacionamiento"] = est
            arq["implantacion"] = merged


def _operaciones_from_payload(payload: dict) -> list[dict]:
    ops = list(payload.get("operaciones") or [])
    for vid in payload.get("vanos_eliminar") or []:
        ops.append({"tipo": "quitar_hoja_puerta", "ids": [vid]})
    for aid in payload.get("ambientes_eliminar") or []:
        ops.append({"tipo": "fusionar_ambientes", "ids": [aid], "destino_id": "dormitorio_master"})
    return ops


def apply_operaciones(arq: dict, ops: list[dict]) -> None:
    for op in ops:
        tipo = str(op.get("tipo") or "").strip().lower().replace(" ", "_")
        ids = [str(x) for x in (op.get("ids") or []) if x]
        if tipo in OP_QUITAR_HOJA:
            apply_ids = ids or ([op["id"]] if op.get("id") else [])
            _apply_quitar_hoja(arq, apply_ids)
        elif tipo in OP_FUSIONAR:
            origen = (ids[0] if ids else None) or op.get("origen_id")
            destino = op.get("destino_id") or (ids[1] if len(ids) > 1 else "dormitorio_master")
            if origen:
                _apply_fusionar(arq, str(origen), str(destino))
        elif tipo in OP_CUBRIR:
            cover_ids = ids or ["estacionamiento_suv", "estacionamiento_compacto"]
            _apply_cubrir(arq, cover_ids, True)
        elif tipo in OP_DESCUBRIR:
            _apply_cubrir(arq, ids or ["estacionamiento_suv", "estacionamiento_compacto"], False)
        elif tipo in OP_ELIMINAR_AMB:
            arq["ambientes"] = [a for a in arq.get("ambientes", []) if a.get("id") not in set(ids)]


def apply_arquitectura_patch(payload: dict, config_dir: Path | None = None) -> None:
    from core.project_paths import config_dir as default_config_dir

    cfg = config_dir or default_config_dir()
    arq_path = cfg / "arquitectura.yaml"
    bundle = ProjectBundle.load(cfg)

    with arq_path.open(encoding="utf-8") as f:
        arq = yaml.safe_load(f)

    ops = _operaciones_from_payload(payload)
    full_layout = payload_es_planta_completa(payload)
    want_pasillo = any(
        str(op.get("tipo") or "").strip().lower().replace(" ", "_") in OP_REDISTRIBUIR
        for op in ops
    )
    blob = f"{payload.get('accion') or ''} {payload.get('notas') or ''}".lower()
    if any(x in blob for x in ("pasillo", "circula", "no atravies", "redistribu", "primer_borrador")):
        want_pasillo = True
    ids_now = {str(a.get("id") or "") for a in arq.get("ambientes") or []}
    if "volumen_silueta" in ids_now:
        want_pasillo = False
    if full_layout or want_pasillo:
        ops = [
            op
            for op in ops
            if str(op.get("tipo") or "").strip().lower().replace(" ", "_")
            in OP_CUBRIR | OP_DESCUBRIR | OP_QUITAR_HOJA
        ]
    apply_operaciones(arq, ops)

    huella = _huella_poly(arq)
    applied_full = False
    if full_layout and huella is not None:
        laid = planta_desde_payload(payload, bundle=bundle, huella=huella)
        if laid is not None:
            ambientes, vanos_int = laid
            exteriores = [
                v
                for v in (arq.get("vanos") or [])
                if v.get("subtipo") in ("corredizo", "peatonal")
                or str(v.get("id") or "").startswith("porton")
            ]
            arq["ambientes"] = ambientes
            arq["vanos"] = exteriores + vanos_int
            actualizar_programa(arq)
            arq["ia_notas"] = (payload.get("notas") or "Planta redistribuida por Estudio IA.").strip()
            applied_full = True
        else:
            arq["ia_notas"] = (
                "Planta IA incompleta o fuera de huella; se conservó el borrador kickoff."
            )

    if not applied_full and want_pasillo and huella is not None:
        if carve_pasillo(arq, huella, bundle):
            rebuild_vanos(arq, bundle, huella)
            actualizar_programa(arq)
            prev = arq.get("ia_notas") or ""
            arq["ia_notas"] = f"{prev} Pasillo de circulación tallado sobre el kickoff.".strip()
            applied_full = True

    layout_ops = [
        op
        for op in ops
        if str(op.get("tipo") or "").strip().lower().replace(" ", "_")
        not in OP_QUITAR_HOJA | OP_CUBRIR | OP_DESCUBRIR
    ]
    has_layout_ops = bool(layout_ops)
    amb_patches = list(payload.get("ambientes", []) or [])
    if amb_patches and not has_layout_ops and not applied_full and not full_layout:
        amb_by_id = {a["id"]: a for a in arq.get("ambientes", [])}
        skipped: list[str] = []
        for patch in amb_patches:
            aid = patch.get("id")
            verts = patch.get("vertices_local_m")
            if aid not in amb_by_id or not verts:
                continue
            ring = [local_to_global(bundle, float(p[0]), float(p[1])) for p in verts]
            if huella is not None:
                clipped = _clip_ambiente_a_huella(ring, huella)
                if clipped is None:
                    skipped.append(str(aid))
                    continue
                _set_ring(amb_by_id[aid], clipped)
            else:
                poly = Polygon(ring)
                if not poly.is_valid or poly.area < 0.5:
                    skipped.append(str(aid))
                    continue
                amb_by_id[aid]["vertices_m"] = [[round(x, 3), round(y, 3)] for x, y in ring]
        if skipped:
            note = payload.get("notas") or ""
            payload_note = (
                f"Parches omitidos (fuera de huella o inválidos): {', '.join(skipped)}."
            )
            arq["ia_notas"] = f"{note} {payload_note}".strip()

        vano_by_id = {v["id"]: v for v in arq.get("vanos", [])}
        for patch in payload.get("vanos", []) or []:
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

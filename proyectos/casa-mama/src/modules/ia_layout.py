"""Aplica una planta completa de Estudio IA dentro de la huella del kickoff.

Gemini redibuja tabiques (pasillo, dormitorios, vanos). Python recorta a la
huella, rellena residual como circulación y regenera puertas.
"""

from __future__ import annotations

from shapely.geometry import Polygon
from shapely.ops import unary_union

from core.kickoff_implant import (
    RoomSpec,
    _as_poly,
    _bbox_tn,
    _build_vanos,
    _rect_poly,
    _ring,
    street_frame,
)
from core.local_frame import local_to_global
from core.schema import ProjectBundle

PASILLO_IDS = frozenset({"pasillo", "circulacion", "circulación", "hall", "vestibulo", "vestíbulo"})
WET_PREFIX = ("bano", "baño", "lavadero", "lavanderia", "lavandería")
BED_PREFIX = ("dormitorio", "habitacion", "habitación")


def _tipo_from_id(aid: str, fallback: str | None = None) -> str:
    a = (aid or "").lower()
    if fallback in ("habitacion", "social", "servicio"):
        return fallback
    if any(a.startswith(p) or p in a for p in BED_PREFIX):
        return "habitacion"
    if a in PASILLO_IDS or any(x in a for x in ("pasillo", "circul", "hall", "vestib")):
        return "servicio"
    if any(x in a for x in ("sala", "estar", "comedor")):
        return "social"
    return "servicio"


def _nombre_from_id(aid: str, fallback: str | None = None) -> str:
    if fallback:
        return fallback
    names = {
        "pasillo": "Pasillo",
        "circulacion": "Circulación",
        "sala_comedor": "Sala — comedor",
        "sala": "Sala",
        "cocina": "Cocina",
        "dormitorio_master": "Dormitorio máster",
        "bano_social": "Baño social",
        "bano_master": "Baño máster",
        "lavanderia": "Lavandería",
        "vestidor": "Vestidor",
    }
    if aid in names:
        return names[aid]
    return aid.replace("_", " ").strip().title()


def _clip(ring: list[tuple[float, float]], huella: Polygon, tol: float = 0.02) -> Polygon | None:
    poly = Polygon(ring)
    if poly.is_empty or not poly.is_valid:
        poly = poly.buffer(0)
    clipped = poly.intersection(huella.buffer(tol))
    got = _as_poly(clipped)
    if got is None or got.area < 0.5:
        return None
    if not got.within(huella.buffer(tol)):
        got = _as_poly(got.intersection(huella.buffer(0.001)))
    return got


def payload_es_planta_completa(payload: dict) -> bool:
    patches = [
        p
        for p in (payload.get("ambientes") or [])
        if isinstance(p, dict) and p.get("id") and p.get("vertices_local_m")
    ]
    if len(patches) < 3:
        return False
    ids = {str(p.get("id") or "").lower() for p in patches}
    if ids & PASILLO_IDS or any("pasillo" in i or "circul" in i for i in ids):
        return True
    beds = sum(1 for i in ids if any(i.startswith(p) for p in BED_PREFIX))
    return beds >= 1 and len(patches) >= 4


def _spec_for(aid: str, nombre: str | None, tipo: str | None, area: float) -> RoomSpec:
    t = _tipo_from_id(aid, tipo)
    wet = any(aid.lower().startswith(p) or p in aid.lower() for p in WET_PREFIX)
    front = aid.lower() in {"cocina", "sala", "sala_comedor", "estar"}
    return RoomSpec(aid, _nombre_from_id(aid, nombre), t, area, wet=wet, front=front)


def planta_desde_payload(
    payload: dict,
    *,
    bundle: ProjectBundle,
    huella: Polygon,
) -> tuple[list[dict], list[dict]] | None:
    patches = [
        p
        for p in (payload.get("ambientes") or [])
        if isinstance(p, dict) and p.get("id") and p.get("vertices_local_m")
    ]
    if not payload_es_planta_completa(payload):
        return None

    packed: list[tuple[RoomSpec, Polygon]] = []
    for p in patches:
        aid = str(p["id"]).strip()
        verts = p.get("vertices_local_m") or []
        try:
            ring = [local_to_global(bundle, float(pt[0]), float(pt[1])) for pt in verts]
        except (TypeError, ValueError, IndexError):
            continue
        poly = _clip(ring, huella)
        if poly is None:
            continue
        packed.append((_spec_for(aid, p.get("nombre"), p.get("tipo"), poly.area), poly))

    if len(packed) < 3:
        return None

    occupied = None
    cleaned: list[tuple[RoomSpec, Polygon]] = []
    for spec, poly in packed:
        got = poly
        if occupied is not None:
            got = _as_poly(poly.difference(occupied.buffer(0.01)))
            if got is None or got.area < 0.6:
                continue
        cleaned.append((spec, got))
        occupied = got if occupied is None else unary_union([occupied, got])

    if occupied is None or occupied.area < huella.area * 0.45:
        return None

    leftover = _as_poly(huella.difference(occupied.buffer(0.02)))
    if leftover is not None and leftover.area >= 1.2:
        pas = next((i for i, (s, _) in enumerate(cleaned) if s.id.lower() in PASILLO_IDS), None)
        if pas is None:
            cleaned.append(
                (_spec_for("pasillo", "Pasillo", "servicio", leftover.area), leftover)
            )
        else:
            spec, poly = cleaned[pas]
            merged = _as_poly(unary_union([poly, leftover]))
            if merged is not None:
                cleaned[pas] = (spec, merged)

    ambientes = []
    for spec, poly in cleaned:
        ambientes.append(
            {
                "id": spec.id,
                "nombre": spec.nombre,
                "tipo": spec.tipo,
                "vertices_m": _ring(poly),
            }
        )
    if len(ambientes) < 3:
        return None

    fr = street_frame(bundle)
    vanos = _build_vanos(
        fr=fr,
        huella=huella,
        packed=cleaned,
        garage_poly=None,
        cubierto=False,
        vehiculos=0,
    )
    return ambientes, vanos


def _amb_poly(a: dict) -> Polygon | None:
    try:
        return _as_poly(Polygon(a["vertices_m"]))
    except (TypeError, KeyError, ValueError):
        return None


def carve_pasillo(arq: dict, huella: Polygon, bundle: ProjectBundle) -> bool:
    """Franja de circulación al costado de la zona privada (fallback si Neon no redibuja)."""
    ambs = list(arq.get("ambientes") or [])
    by: list[tuple[dict, Polygon]] = []
    for a in ambs:
        p = _amb_poly(a)
        if p is not None:
            by.append((a, p))
    if len(by) < 3:
        return False
    if any(str(a.get("id") or "").lower() in PASILLO_IDS for a, _ in by):
        return False

    social = [p for a, p in by if a.get("tipo") == "social" or str(a.get("id")) in ("sala_comedor", "sala")]
    beds = [p for a, p in by if a.get("tipo") == "habitacion" or str(a.get("id") or "").startswith("dormitorio")]
    if not social or not beds:
        return False

    fr = street_frame(bundle)
    origin, t, n = fr["origin"], fr["T"], fr["N"]
    def _box(g):
        p = _as_poly(g) or g.convex_hull
        return _bbox_tn(p, origin, t, n)

    ht0, ht1, hn0, hn1 = _box(huella)
    bt0, bt1, bn0, bn1 = _box(unary_union(beds))
    st0, st1, sn0, sn1 = _box(unary_union(social))
    width = min(1.05, max(0.9, (ht1 - ht0) * 0.12))
    if (bt0 - ht0) <= (ht1 - bt1):
        c0, c1 = ht0, ht0 + width
    else:
        c0, c1 = ht1 - width, ht1
    n_lo = min(sn1 - 0.05, bn0 - 0.15)
    n_hi = hn1
    if n_hi - n_lo < 2.4:
        return False
    corridor = _as_poly(_rect_poly(c0, n_lo, c1 - c0, n_hi - n_lo, origin, t, n).intersection(huella))
    if corridor is None or corridor.area < 1.8:
        return False

    new_ambs: list[dict] = []
    n_beds = 0
    for a, poly in by:
        cut = _as_poly(poly.difference(corridor.buffer(0.012)))
        min_a = 2.4 if str(a.get("id") or "").startswith("dormitorio") else 0.8
        if cut is None or cut.area < min_a:
            return False
        rec = dict(a)
        rec["vertices_m"] = _ring(cut)
        new_ambs.append(rec)
        if str(a.get("id") or "").startswith("dormitorio"):
            n_beds += 1
    if n_beds < len(beds) or len(new_ambs) < 3:
        return False
    new_ambs.append(
        {
            "id": "pasillo",
            "nombre": "Pasillo",
            "tipo": "servicio",
            "vertices_m": _ring(corridor),
        }
    )
    arq["ambientes"] = new_ambs
    return True


def rebuild_vanos(arq: dict, bundle: ProjectBundle, huella: Polygon) -> None:
    packed: list[tuple[RoomSpec, Polygon]] = []
    for a in arq.get("ambientes") or []:
        p = _amb_poly(a)
        if p is None:
            continue
        packed.append((_spec_for(str(a["id"]), a.get("nombre"), a.get("tipo"), p.area), p))
    exteriores = [
        v
        for v in (arq.get("vanos") or [])
        if v.get("subtipo") in ("corredizo", "peatonal") or str(v.get("id") or "").startswith("porton")
    ]
    fr = street_frame(bundle)
    interior = _build_vanos(
        fr=fr,
        huella=huella,
        packed=packed,
        garage_poly=None,
        cubierto=False,
        vehiculos=0,
    )
    arq["vanos"] = exteriores + interior


def actualizar_programa(arq: dict) -> None:
    kp = arq.get("kickoff_programa") or {}
    ambs = arq.get("ambientes") or []
    n_hab = sum(1 for a in ambs if str(a.get("id") or "").startswith("dormitorio"))
    n_ban = sum(1 for a in ambs if str(a.get("id") or "").startswith("bano"))
    if kp:
        kp = dict(kp)
        kp["implantados_habitaciones"] = n_hab
        kp["implantados_banos"] = n_ban
        arq["kickoff_programa"] = kp

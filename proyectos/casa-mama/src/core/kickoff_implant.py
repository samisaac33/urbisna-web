"""Implante determinista del primer borrador (lote + silueta + programa).

Misma receta que map_program_esquina_p4: escribe huella, ambientes, vanos
y áreas exteriores en coordenadas locales. La huella y el garaje vienen
del kickoff (UI), no de un rectángulo 9.50×5.50 fijo.
"""

from __future__ import annotations

import json
import math
from dataclasses import dataclass
from pathlib import Path

import yaml
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import split, unary_union

from core.implantacion import _inward_normal, _round_ring, _unit, build_lote_polygon
from core.schema import ProjectBundle


def _polygons_from_split(geom, min_area: float = 0.8) -> list[Polygon]:
    if geom is None or geom.is_empty:
        return []
    if geom.geom_type == "Polygon":
        return [geom] if geom.area > min_area else []
    return [g for g in geom.geoms if g.geom_type == "Polygon" and g.area > min_area]


@dataclass
class RoomSpec:
    id: str
    nombre: str
    tipo: str
    target: float
    wet: bool = False
    front: bool = False


def _ring(poly: Polygon) -> list[list[float]]:
    if poly.is_empty or poly.geom_type != "Polygon":
        if hasattr(poly, "geoms"):
            poly = max((g for g in poly.geoms if g.geom_type == "Polygon"), key=lambda g: g.area)
        else:
            return []
    simple = poly.simplify(0.02, preserve_topology=True)
    if simple.is_empty or simple.geom_type != "Polygon":
        simple = poly
    return _round_ring(list(simple.exterior.coords)[:-1])


def _as_poly(geom) -> Polygon | None:
    if geom is None or geom.is_empty:
        return None
    if geom.geom_type == "Polygon":
        return geom if geom.area > 0.4 else None
    if hasattr(geom, "geoms"):
        polys = [g for g in geom.geoms if g.geom_type == "Polygon" and g.area > 0.4]
        if not polys:
            return None
        return max(polys, key=lambda g: g.area)
    return None


def _xy_of(verts: list) -> list[tuple[float, float]]:
    out: list[tuple[float, float]] = []
    for p in verts:
        if isinstance(p, dict):
            out.append((float(p["x"]), float(p["y"])))
        else:
            out.append((float(p[0]), float(p[1])))
    return out


def street_frame(bundle: ProjectBundle) -> dict:
    td = bundle.terreno.terreno
    verts = list(td.vertices_m)
    ids = [g.id for g in td.vertices_gps] or list(range(1, len(verts) + 1))
    lote = build_lote_polygon(bundle)
    fid = td.frente_desde_id or ids[0]
    i = ids.index(fid) if fid in ids else 0
    hid = td.frente_hasta_id
    j = ids.index(hid) if hid in ids else (i + 1) % len(ids)
    a, b = verts[i], verts[j]
    t = _unit(b[0] - a[0], b[1] - a[1])
    n = _inward_normal(a, b, lote)
    return {
        "origin": a,
        "T": t,
        "N": n,
        "a": a,
        "b": b,
        "lote": lote,
        "i": i,
        "j": j,
        "len": math.hypot(b[0] - a[0], b[1] - a[1]),
    }


def _tn(p: tuple[float, float], origin: tuple[float, float], t: tuple[float, float], n: tuple[float, float]) -> tuple[float, float]:
    dx, dy = p[0] - origin[0], p[1] - origin[1]
    return dx * t[0] + dy * t[1], dx * n[0] + dy * n[1]


def _cut_constant_n(
    poly: Polygon,
    origin: tuple[float, float],
    t: tuple[float, float],
    n: tuple[float, float],
    n_cut: float,
) -> list[Polygon]:
    p0 = (origin[0] + n[0] * n_cut - t[0] * 200, origin[1] + n[1] * n_cut - t[1] * 200)
    p1 = (origin[0] + n[0] * n_cut + t[0] * 200, origin[1] + n[1] * n_cut + t[1] * 200)
    return _polygons_from_split(split(poly, LineString([p0, p1])))


def _split_fraction(poly: Polygon, frac: float) -> tuple[Polygon, Polygon] | None:
    poly = poly.buffer(0)
    if poly.is_empty or poly.area < 1.6:
        return None
    minx, miny, maxx, maxy = poly.bounds
    w, h = maxx - minx, maxy - miny
    target = poly.area * max(0.12, min(0.88, frac))
    best: tuple[Polygon, Polygon] | None = None
    best_err = 1e9
    axes = (True, False) if w >= h else (False, True)
    for vertical in axes:
        span = w if vertical else h
        if span < 0.6:
            continue
        for k in range(2, 19):
            u = k / 20.0
            if vertical:
                x = minx + span * u
                line = LineString([(x, miny - 80), (x, maxy + 80)])
            else:
                y = miny + span * u
                line = LineString([(minx - 80, y), (maxx + 80, y)])
            parts = _polygons_from_split(split(poly, line))
            if len(parts) < 2:
                continue
            a, b = parts[0], parts[-1]
            if abs(a.area - target) > abs(b.area - target):
                a, b = b, a
            err = abs(a.area - target)
            if err < best_err and a.area > 0.8 and b.area > 0.8:
                best_err = err
                best = (a, b)
    return best


def _pack(poly: Polygon, rooms: list[RoomSpec]) -> list[tuple[RoomSpec, Polygon]]:
    rooms = [r for r in rooms if r.target > 0.5]
    poly = poly.buffer(0)
    if not rooms or poly.is_empty:
        return []
    if len(rooms) == 1 or poly.area < 2.2:
        return [(rooms[0], poly)]
    total = sum(r.target for r in rooms)
    cum = 0.0
    k = 1
    for i, r in enumerate(rooms, 1):
        cum += r.target
        k = i
        if cum >= total * 0.38:
            break
    if k >= len(rooms):
        k = len(rooms) - 1
    ga, gb = rooms[:k], rooms[k:]
    frac = sum(r.target for r in ga) / total
    split_ab = _split_fraction(poly, frac)
    if split_ab is None:
        return [(rooms[0], poly)]
    a, b = split_ab
    if (sum(r.target for r in ga) > sum(r.target for r in gb)) != (a.area >= b.area):
        a, b = b, a
    return _pack(a, ga) + _pack(b, gb)


def _pack_strips(
    poly: Polygon,
    rooms: list[RoomSpec],
    origin: tuple[float, float],
    t: tuple[float, float],
    n: tuple[float, float],
) -> list[tuple[RoomSpec, Polygon]]:
    """Franja frontal (social/cocina), trasera (húmedos), resto (dormitorios)."""
    front = [r for r in rooms if r.front]
    wet = [r for r in rooms if r.wet]
    mid = [r for r in rooms if not r.front and not r.wet]
    coords = list(poly.exterior.coords)
    ns = [_tn(p, origin, t, n)[1] for p in coords]
    n_min, n_max = min(ns), max(ns)
    depth = max(n_max - n_min, 0.8)
    remaining = poly
    out: list[tuple[RoomSpec, Polygon]] = []

    def peel(group: list[RoomSpec], from_front: bool) -> None:
        nonlocal remaining
        if not group or remaining is None or remaining.is_empty:
            return
        want = sum(r.target for r in group)
        frac_d = min(0.55, max(0.18, want / max(remaining.area, 1e-6)))
        n_cut = n_min + depth * frac_d if from_front else n_max - depth * frac_d
        parts = _cut_constant_n(remaining, origin, t, n, n_cut)
        if len(parts) < 2:
            out.extend(_pack(remaining, group))
            remaining = Polygon()
            return
        parts.sort(key=lambda g: _tn(g.centroid.coords[0], origin, t, n)[1])
        strip, rest = (parts[0], parts[-1]) if from_front else (parts[-1], parts[0])
        if strip.area < 1.2:
            out.extend(_pack(remaining, group))
            remaining = Polygon()
            return
        out.extend(_pack(strip, group))
        remaining = rest

    peel(front, True)
    peel(wet, False)
    if mid and remaining is not None and not remaining.is_empty:
        out.extend(_pack(remaining, mid))
        remaining = Polygon()
    leftover_rooms = [r for r in rooms if r.id not in {s.id for s, _ in out}]
    if leftover_rooms and remaining is not None and not remaining.is_empty:
        out.extend(_pack(remaining, leftover_rooms))
    if not out:
        return _pack(poly, rooms)
    return out


def _absorb_leftover(
    huella: Polygon, parts: list[tuple[RoomSpec, Polygon]]
) -> list[tuple[RoomSpec, Polygon]]:
    if not parts:
        return parts
    occupied = unary_union([p for _, p in parts])
    leftover = huella.difference(occupied.buffer(0.008))
    leftover = leftover.buffer(0)
    pieces: list[Polygon] = []
    if leftover.is_empty:
        return parts
    if leftover.geom_type == "Polygon":
        if leftover.area > 0.3:
            pieces = [leftover]
    else:
        pieces = [g for g in leftover.geoms if g.geom_type == "Polygon" and g.area > 0.3]
    out = list(parts)
    for piece in pieces:
        i = min(range(len(out)), key=lambda k: out[k][1].distance(piece))
        spec, poly = out[i]
        merged = unary_union([poly, piece])
        got = _as_poly(merged)
        if got is not None:
            out[i] = (spec, got)
    return out


def rooms_from_program(program: dict, usable_m2: float) -> list[RoomSpec]:
    p = program or {}
    n_hab = max(1, int(p.get("habitaciones") or 2))
    n_ban = max(1, int(p.get("banos") or 1))
    ensuite = bool(p.get("dormPrincipalEnsuite", True))
    unidos = bool(p.get("salaComedorUnidos", True))
    cocina_abierta = str(p.get("cocina") or "abierta") == "abierta"
    rooms: list[RoomSpec] = [
        RoomSpec("dormitorio_master", "Dormitorio máster", "habitacion", 14.0),
    ]
    for i in range(2, n_hab + 1):
        rooms.append(RoomSpec(f"dormitorio_{i}", f"Dormitorio {i}", "habitacion", 10.0))
    baths = n_ban
    if ensuite and baths:
        rooms.append(RoomSpec("bano_master", "Baño máster", "servicio", 4.0, wet=True))
        baths -= 1
        rooms.append(RoomSpec("vestidor", "Vestidor", "servicio", 3.0, wet=True))
    if baths:
        rooms.append(RoomSpec("bano_social", "Baño social", "servicio", 3.2, wet=True))
        baths -= 1
    for i in range(baths):
        rooms.append(RoomSpec(f"bano_{i + 2}", f"Baño {i + 2}", "servicio", 3.5, wet=True))
    if unidos:
        rooms.append(RoomSpec("sala_comedor", "Sala — comedor", "social", 22.0, front=True))
    else:
        rooms.append(RoomSpec("sala", "Sala", "social", 14.0, front=True))
        rooms.append(RoomSpec("comedor", "Comedor", "social", 10.0, front=True))
    rooms.append(
        RoomSpec(
            "cocina",
            "Cocina integrada" if cocina_abierta else "Cocina",
            "servicio",
            9.0,
            front=True,
        )
    )
    if p.get("estudio"):
        rooms.append(RoomSpec("estudio", "Estudio", "habitacion", 8.0))
    if p.get("lavanderia", True):
        rooms.append(RoomSpec("lavanderia", "Lavandería", "servicio", 3.5, wet=True))
    usable = max(usable_m2, 12.0)
    tot = sum(r.target for r in rooms)
    scale = usable / tot
    for r in rooms:
        r.target = max(1.6 if r.wet else 4.0, r.target * scale)
    # Re-normaliza por el clamp
    tot2 = sum(r.target for r in rooms)
    if tot2 > usable * 1.02:
        s2 = usable / tot2
        for r in rooms:
            r.target *= s2
    return rooms


def _vano(
    vid: str,
    muro: str,
    p_start: tuple[float, float],
    p_end: tuple[float, float],
    tipo: str,
    subtipo: str,
    *,
    giro: str | None = None,
    apertura: tuple[float, float] | None = None,
) -> dict:
    rec: dict = {
        "id": vid,
        "muro": muro,
        "posicion_m": [round(p_start[0], 3), round(p_start[1], 3)],
        "hasta_m": [round(p_end[0], 3), round(p_end[1], 3)],
        "ancho_m": round(math.hypot(p_end[0] - p_start[0], p_end[1] - p_start[1]), 3),
        "tipo": tipo,
        "subtipo": subtipo,
    }
    if giro:
        rec["giro"] = giro
    if apertura:
        rec["sentido_apertura_m"] = [round(apertura[0], 4), round(apertura[1], 4)]
    return rec


def _segment_at(a: tuple[float, float], b: tuple[float, float], width: float) -> tuple[tuple[float, float], tuple[float, float]]:
    mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
    ln = math.hypot(b[0] - a[0], b[1] - a[1]) or 1.0
    half = min(width / 2, ln / 2 - 0.05)
    ux, uy = (b[0] - a[0]) / ln, (b[1] - a[1]) / ln
    return (mx - ux * half, my - uy * half), (mx + ux * half, my + uy * half)


def _boundary_segments(poly: Polygon, min_len: float = 0.7) -> list[tuple[tuple[float, float], tuple[float, float]]]:
    coords = list(poly.exterior.coords)
    segs = []
    for i in range(len(coords) - 1):
        a, b = coords[i], coords[i + 1]
        if math.hypot(b[0] - a[0], b[1] - a[1]) >= min_len:
            segs.append((a, b))
    return segs


def _build_vanos(
    *,
    fr: dict,
    huella: Polygon,
    packed: list[tuple[RoomSpec, Polygon]],
    garage_poly: Polygon | None,
    cubierto: bool,
    vehiculos: int,
) -> list[dict]:
    origin, t, n = fr["origin"], fr["T"], fr["N"]
    a_edge, b_edge = fr["a"], fr["b"]
    vanos: list[dict] = []
    by_id = {s.id: p for s, p in packed}

    def project_s(p: tuple[float, float]) -> float:
        return (p[0] - a_edge[0]) * t[0] + (p[1] - a_edge[1]) * t[1]

    # Portón sobre el cerramiento del frente
    if garage_poly is not None and not garage_poly.is_empty:
        gs = [project_s(p) for p in list(garage_poly.exterior.coords)[:-1]]
        s0, s1 = min(gs), max(gs)
        p0 = (a_edge[0] + t[0] * s0, a_edge[1] + t[1] * s0)
        p1 = (a_edge[0] + t[0] * s1, a_edge[1] + t[1] * s1)
        if math.hypot(p1[0] - p0[0], p1[1] - p0[1]) < 2.4:
            mid_s = (s0 + s1) / 2
            half = 1.6 if vehiculos < 2 else 2.7
            p0 = (a_edge[0] + t[0] * (mid_s - half), a_edge[1] + t[1] * (mid_s - half))
            p1 = (a_edge[0] + t[0] * (mid_s + half), a_edge[1] + t[1] * (mid_s + half))
        vanos.append(
            _vano("porton_vehicular", "frente_largo_cerramiento", p0, p1, "puerta", "corredizo", apertura=n)
        )

    social = by_id.get("sala_comedor") or by_id.get("sala") or (packed[0][1] if packed else huella)
    # Arista de la huella más al frente (menor n)
    front_seg = None
    best_n = 1e9
    for p1, p2 in _boundary_segments(huella, 0.9):
        mid = ((p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2)
        nn = _tn(mid, origin, t, n)[1]
        if nn < best_n:
            best_n = nn
            front_seg = (p1, p2)
    if front_seg:
        # Preferir tramo que toque sala
        for p1, p2 in _boundary_segments(social, 0.9):
            mid = Point((p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2)
            if huella.exterior.distance(mid) < 0.08:
                nn = _tn((mid.x, mid.y), origin, t, n)[1]
                if nn <= best_n + 0.6:
                    front_seg = (p1, p2)
                    best_n = nn
                    break
        d0, d1 = _segment_at(front_seg[0], front_seg[1], 1.0)
        vanos.append(
            _vano(
                "puerta_principal",
                "frente_largo",
                d0,
                d1,
                "puerta",
                "batiente",
                giro="izquierda",
                apertura=(-n[0], -n[1]),
            )
        )
        s_door = project_s(((d0[0] + d1[0]) / 2, (d0[1] + d1[1]) / 2))
        peat0 = (a_edge[0] + t[0] * (s_door - 0.55), a_edge[1] + t[1] * (s_door - 0.55))
        peat1 = (a_edge[0] + t[0] * (s_door + 0.55), a_edge[1] + t[1] * (s_door + 0.55))
        vanos.append(
            _vano(
                "puerta_peatonal_calle",
                "frente_largo_cerramiento",
                peat0,
                peat1,
                "puerta",
                "peatonal",
                giro="izquierda",
                apertura=n,
            )
        )

    # Puertas interiores: cada cuarto no-social abre al vecino de mayor arista (prioriza sala)
    social_ids = {"sala_comedor", "sala", "cocina"}
    used_pairs: set[tuple[str, str]] = set()
    for spec, poly in packed:
        if spec.id in social_ids:
            continue
        best = None
        best_len = 0.7
        prefer = None
        prefer_len = 0.7
        for other, op in packed:
            if other.id == spec.id:
                continue
            shared = poly.boundary.intersection(op.boundary)
            ln = float(getattr(shared, "length", 0.0) or 0.0)
            if ln > best_len:
                best_len = ln
                best = (other, op, shared)
            if other.id in social_ids and ln > prefer_len:
                prefer_len = ln
                prefer = (other, op, shared)
        chosen = prefer or best
        if not chosen:
            continue
        other, op, shared = chosen
        key = tuple(sorted((spec.id, other.id)))
        if key in used_pairs:
            continue
        used_pairs.add(key)
        if shared.geom_type == "MultiLineString":
            shared = max(shared.geoms, key=lambda g: g.length)
        if shared.geom_type != "LineString" or shared.length < 0.75:
            continue
        c0 = shared.coords[0]
        c1 = shared.coords[-1]
        width = 0.9 if spec.id.startswith("dormitorio") else 0.85
        p0, p1 = _segment_at(c0, c1, width)
        mid = ((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2)
        inward = (poly.centroid.x - mid[0], poly.centroid.y - mid[1])
        vanos.append(
            _vano(
                f"puerta_{spec.id}",
                "interior",
                p0,
                p1,
                "puerta",
                "batiente",
                giro="izquierda",
                apertura=_unit(inward[0], inward[1]),
            )
        )

    if cubierto and "garaje" in by_id and "cocina" in by_id:
        gp, cp = by_id["garaje"], by_id["cocina"]
        shared = gp.boundary.intersection(cp.boundary)
        if getattr(shared, "length", 0) > 0.8:
            if shared.geom_type == "MultiLineString":
                shared = max(shared.geoms, key=lambda g: g.length)
            if shared.geom_type == "LineString":
                p0, p1 = _segment_at(shared.coords[0], shared.coords[-1], 0.9)
                vanos.append(
                    _vano(
                        "puerta_servicio_cocina",
                        "este_garaje",
                        p0,
                        p1,
                        "puerta",
                        "batiente",
                        giro="izquierda",
                        apertura=_unit(cp.centroid.x - gp.centroid.x, cp.centroid.y - gp.centroid.y),
                    )
                )

    # Ventanas en muros exteriores
    for spec, poly in packed:
        if spec.id == "garaje":
            continue
        for p1, p2 in _boundary_segments(poly, 1.1):
            mid = Point((p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2)
            if huella.exterior.distance(mid) > 0.06:
                continue
            ln = math.hypot(p2[0] - p1[0], p2[1] - p1[1])
            if spec.wet:
                w = min(0.9, ln - 0.2)
                sub = "ventana_alta"
            elif spec.tipo == "habitacion":
                w = min(1.6, ln - 0.3)
                sub = "ventana"
            else:
                w = min(2.0, ln - 0.3)
                sub = "ventana"
            if w < 0.7:
                continue
            v0, v1 = _segment_at(p1, p2, w)
            muro = "frente_largo" if _tn((mid.x, mid.y), origin, t, n)[1] < best_n + 0.8 else "posterior"
            vanos.append(_vano(f"ventana_{spec.id}", muro, v0, v1, "ventana", sub))
            break
    return vanos


def map_program_from_kickoff(
    bundle: ProjectBundle,
    *,
    program: dict | None,
    huella: dict,
) -> dict:
    fr = street_frame(bundle)
    lote: Polygon = fr["lote"]
    origin, t, n = fr["origin"], fr["T"], fr["N"]
    r = bundle.terreno.retiros
    program = program or {}

    hverts = _xy_of(huella.get("vertices") or [])
    if len(hverts) < 3:
        raise ValueError("Huella inválida: se necesitan ≥ 3 vértices")
    huella_poly = Polygon(hverts)
    if not huella_poly.is_valid:
        huella_poly = huella_poly.buffer(0)
    if huella_poly.area < 8:
        raise ValueError(f"Huella demasiado pequeña ({huella_poly.area:.1f} m²)")
    from core.geometry import ProjectGeometry

    zona = ProjectGeometry(bundle).zona_edificable
    core = zona.buffer(-0.03)
    if core.is_empty:
        core = zona
    clipped = _as_poly(huella_poly.intersection(core))
    if clipped is None:
        raise ValueError("La huella no cabe en la zona edificable (retiros)")
    huella_poly = clipped
    if huella_poly.area < 8:
        raise ValueError(f"Huella demasiado pequeña tras retiros ({huella_poly.area:.1f} m²)")

    ginfo = huella.get("garaje") or {}
    gverts = _xy_of(ginfo.get("vertices") or [])
    garage_poly = Polygon(gverts) if len(gverts) >= 3 else None
    if garage_poly is not None and not garage_poly.is_valid:
        garage_poly = garage_poly.buffer(0)
    cubierto = bool(ginfo.get("cubierto"))
    vehiculos = int(ginfo.get("vehiculos") or program.get("garaje") or 0)
    if str(program.get("garaje")) == "no":
        vehiculos = 0
        garage_poly = None
        cubierto = False

    living = huella_poly
    packed: list[tuple[RoomSpec, Polygon]] = []
    if cubierto and garage_poly is not None:
        g_in = _as_poly(garage_poly.intersection(huella_poly))
        if g_in is not None and g_in.area >= 6:
            packed.append(
                (RoomSpec("garaje", "Garaje cubierto", "servicio", g_in.area, front=True), g_in)
            )
            rest = huella_poly.difference(g_in.buffer(0.02))
            living = _as_poly(rest) or huella_poly

    specs = rooms_from_program(program, living.area)
    packed.extend(_pack_strips(living, specs, origin, t, n))
    packed = _absorb_leftover(huella_poly if cubierto else living, packed)

    ambientes = []
    for spec, poly in packed:
        if poly.area < 0.8:
            continue
        ambientes.append(
            {
                "id": spec.id,
                "nombre": spec.nombre,
                "tipo": spec.tipo,
                "vertices_m": _ring(poly),
            }
        )
    if len(ambientes) < 2:
        raise ValueError("No se pudo partir la huella en ambientes")

    areas_exteriores: list[dict] = []
    if garage_poly is not None and not cubierto:
        g_out = _as_poly(garage_poly.intersection(lote))
        if g_out is not None:
            nombre = (
                "Estacionamiento 2 vehículos"
                if vehiculos >= 2
                else "Estacionamiento"
            )
            areas_exteriores.append(
                {
                    "id": "estacionamiento_suv" if vehiculos >= 2 else "estacionamiento_compacto",
                    "nombre": f"{nombre} (cielo abierto)",
                    "tipo": "exterior",
                    "vertices_m": _ring(g_out),
                }
            )
            if vehiculos >= 2 and g_out.area >= 16:
                # Parte en dos plazas a lo largo del frente
                c = g_out.centroid
                line = LineString(
                    [
                        (c.x - t[0] * 40, c.y - t[1] * 40),
                        (c.x + t[0] * 40, c.y + t[1] * 40),
                    ]
                )
                parts = _polygons_from_split(split(g_out, line))
                if len(parts) >= 2:
                    parts.sort(key=lambda g: g.area, reverse=True)
                    areas_exteriores = [
                        {
                            "id": "estacionamiento_suv",
                            "nombre": "Estacionamiento SUV (cielo abierto)",
                            "tipo": "exterior",
                            "vertices_m": _ring(parts[0]),
                        },
                        {
                            "id": "estacionamiento_compacto",
                            "nombre": "Estacionamiento compacto (cielo abierto)",
                            "tipo": "exterior",
                            "vertices_m": _ring(parts[1]),
                        },
                    ]

    # Acceso peatonal: franja desde puerta hasta el lindero
    social_poly = next((p for s, p in packed if s.id in ("sala_comedor", "sala")), packed[0][1])
    door_pt = min(
        list(social_poly.exterior.coords),
        key=lambda p: _tn(p, origin, t, n)[1],
    )
    acceso = Polygon(
        [
            (door_pt[0] - t[0] * 0.7, door_pt[1] - t[1] * 0.7),
            (door_pt[0] + t[0] * 0.7, door_pt[1] + t[1] * 0.7),
            (door_pt[0] + t[0] * 0.7 - n[0] * 2.2, door_pt[1] + t[1] * 0.7 - n[1] * 2.2),
            (door_pt[0] - t[0] * 0.7 - n[0] * 2.2, door_pt[1] - t[1] * 0.7 - n[1] * 2.2),
        ]
    ).intersection(lote.difference(huella_poly.buffer(0.05)))
    acc_p = _as_poly(acceso)
    if acc_p is not None and acc_p.area > 0.8:
        areas_exteriores.append(
            {
                "id": "acceso_peatonal",
                "nombre": "Acceso peatonal",
                "tipo": "exterior",
                "vertices_m": _ring(acc_p),
            }
        )

    if program.get("patioServicio"):
        avail = lote.difference(huella_poly.buffer(0.15))
        if garage_poly is not None:
            avail = avail.difference(garage_poly.buffer(0.1))
        patio = _as_poly(avail)
        if patio is not None and patio.area > 6:
            # Toma una pieza compacta cerca de cocina/lavandería
            patio = patio.intersection(Point(social_poly.centroid).buffer(6.0))
            patio = _as_poly(patio)
            if patio is not None and patio.area > 4:
                areas_exteriores.append(
                    {
                        "id": "patio_servicio",
                        "nombre": "Patio de servicio",
                        "tipo": "exterior",
                        "vertices_m": _ring(patio),
                    }
                )

    vanos = _build_vanos(
        fr=fr,
        huella=huella_poly,
        packed=packed,
        garage_poly=garage_poly,
        cubierto=cubierto,
        vehiculos=vehiculos,
    )

    cisterna_pt = None
    avail_c = lote.difference(huella_poly.buffer(0.6))
    if garage_poly is not None:
        avail_c = avail_c.difference(garage_poly.buffer(0.3))
    cp = _as_poly(avail_c)
    if cp is not None:
        rp = cp.representative_point()
        cisterna_pt = (rp.x, rp.y)
    if cisterna_pt is None:
        cisterna_pt = (lote.centroid.x, lote.centroid.y)

    box = huella_poly.minimum_rotated_rectangle
    bx = list(box.exterior.coords)
    e0 = math.hypot(bx[1][0] - bx[0][0], bx[1][1] - bx[0][1])
    e1 = math.hypot(bx[2][0] - bx[1][0], bx[2][1] - bx[1][1])
    ancho = float(huella.get("ancho_m") or max(e0, e1))
    fondo = float(huella.get("fondo_m") or min(e0, e1))
    tipo = str(huella.get("tipo") or "compacta")
    gtxt = "sin garaje"
    if garage_poly is not None:
        gtxt = f"{'cubierto' if cubierto else 'abierto'} {vehiculos or 1} vehículo(s)"
    area_c = sum(p.area for _, p in packed)

    return {
        "nota": (
            f"Implantación kickoff «{tipo}» {ancho:.2f}×{fondo:.2f} m; "
            f"{len(ambientes)} ambientes ({area_c:.1f} m²); garaje {gtxt}."
        ),
        "implantacion": {
            "fachada_principal": "frente_marcado_kickoff",
            "anclaje": "kickoff_huella",
            "fachada_ancho_m": round(ancho, 3),
            "profundidad_edificio_m": round(fondo, 3),
            "retiro_posterior_m": r.norte_posterior_m,
            "retiro_oeste_m": r.oeste_frente_m,
            "retiro_frontal_m": r.sur_frente_m,
            "retiro_este_m": r.este_colindancia_m,
            "acceso_vehicular": "porton_frente_marcado" if garage_poly is not None else "peatonal",
            "estacionamiento": gtxt,
        },
        "huella_vertices_m": _ring(huella_poly),
        "ambientes": ambientes,
        "areas_exteriores": areas_exteriores,
        "cisterna_centro_m": [round(cisterna_pt[0], 3), round(cisterna_pt[1], 3)],
        "vanos": vanos,
        "area_cubierta_m2": round(area_c, 2),
    }


def apply_mapped_to_yaml(mapped: dict, arq_path: Path, program: dict | None = None) -> None:
    with arq_path.open(encoding="utf-8") as f:
        arq = yaml.safe_load(f) or {}
    plano = arq.setdefault("plano", {})
    plano["mostrar_edificacion"] = True
    plano["nota"] = mapped["nota"]
    arq["implantacion"] = mapped["implantacion"]
    arq["edificacion"] = {"huella_vertices_m": mapped["huella_vertices_m"]}
    arq["ambientes"] = mapped["ambientes"]
    arq["areas_exteriores"] = mapped["areas_exteriores"]
    cis = arq.setdefault("cisterna", {"volumen_m3": 3.0, "profundidad_m": 1.8, "centro_m": [0, 0]})
    cis["centro_m"] = mapped["cisterna_centro_m"]
    arq["vanos"] = mapped["vanos"]
    p = program or {}
    if p.get("alturaLibreM"):
        arq["altura_entrepiso_m"] = float(p["alturaLibreM"])
        cub = arq.setdefault("cubierta", {})
        cub["altura_libre_cielo_m"] = float(p["alturaLibreM"])
    if p.get("cubierta"):
        arq.setdefault("cubierta", {})["tipo"] = p["cubierta"]
    if int(p.get("pisos") or 1) > 1:
        arq["proyeccion_segundo_piso"] = True
    with arq_path.open("w", encoding="utf-8") as f:
        yaml.dump(arq, f, allow_unicode=True, sort_keys=False, default_flow_style=None, width=100)


def implant_kickoff_to_draft() -> dict:
    """Copia config oficial → borrador y escribe el implante del kickoff."""
    from core.project_paths import data_dir
    from modules import draft_arquitectura

    meta_path = data_dir() / "programa.json"
    if not meta_path.is_file():
        raise FileNotFoundError("No hay programa.json del kickoff")
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    huella = meta.get("huella")
    if not huella or not (huella.get("vertices") or []):
        raise ValueError("Elija una silueta antes de generar el borrador")
    draft_arquitectura.reset_draft()
    cfg = draft_arquitectura._draft_config()
    bundle = ProjectBundle.load(cfg)
    mapped = map_program_from_kickoff(
        bundle, program=meta.get("program") or {}, huella=huella
    )
    apply_mapped_to_yaml(mapped, cfg / "arquitectura.yaml", meta.get("program"))
    draft_arquitectura._write_meta(
        implant="kickoff",
        nAmbientes=len(mapped["ambientes"]),
        area_cubierta_m2=mapped["area_cubierta_m2"],
        lastApplyOk=True,
        accion="kickoff_implant",
    )
    return {
        "ok": True,
        "n_ambientes": len(mapped["ambientes"]),
        "n_vanos": len(mapped["vanos"]),
        "area_cubierta_m2": mapped["area_cubierta_m2"],
        "anclaje": "kickoff_huella",
    }

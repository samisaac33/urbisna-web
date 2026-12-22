"""Transformación del programa arquitectónico al sistema local del lote."""

from __future__ import annotations

import math
from typing import Sequence

from shapely.geometry import LineString, Point, Polygon
from shapely.ops import split

from core.lote_geom import compute_zona_edificable, fillet_polygon
from core.schema import ProjectBundle


def _unit(ax: float, ay: float) -> tuple[float, float]:
    ln = math.hypot(ax, ay)
    if ln < 1e-12:
        return 0.0, 0.0
    return ax / ln, ay / ln


def _vertex_xy(bundle: ProjectBundle, vid: int) -> tuple[float, float]:
    ids = [g.id for g in bundle.terreno.terreno.vertices_gps]
    i = ids.index(vid)
    return tuple(bundle.terreno.terreno.vertices_m[i])


def _inward_normal(
    p1: tuple[float, float],
    p2: tuple[float, float],
    lote: Polygon,
) -> tuple[float, float]:
    dx, dy = p2[0] - p1[0], p2[1] - p1[1]
    tx, ty = _unit(dx, dy)
    for nx, ny in ((-ty, tx), (ty, -tx)):
        mx = (p1[0] + p2[0]) / 2 + nx * 1.2
        my = (p1[1] + p2[1]) / 2 + ny * 1.2
        if lote.contains(Point(mx, my)):
            return (nx, ny)
    return (-ty, tx)


def build_lote_polygon(bundle: ProjectBundle) -> Polygon:
    verts = list(bundle.terreno.terreno.vertices_m)
    ids = [g.id for g in bundle.terreno.terreno.vertices_gps]
    for ch in bundle.terreno.terreno.chaflanes:
        if ch.vertice_id in ids:
            verts = fillet_polygon(verts, ids.index(ch.vertice_id), ch.radio_m)
    return Polygon(verts)


def _round_ring(ring: Sequence[tuple[float, float]], nd: int = 3) -> list[list[float]]:
    return [[round(x, nd), round(y, nd)] for x, y in ring]


def _zona_edificable(bundle: ProjectBundle) -> Polygon:
    lote = build_lote_polygon(bundle)
    r = bundle.terreno.retiros
    ids = [g.id for g in bundle.terreno.terreno.vertices_gps]
    return compute_zona_edificable(
        lote,
        bundle.terreno.terreno.vertices_m,
        ids,
        posterior_4_3_m=r.norte_posterior_m,
        este_3_2_m=r.este_colindancia_m,
        frontal_2_1_m=r.sur_frente_m,
        oeste_1_4_m=r.oeste_frente_m,
    )


def _frame_from_frente(
    bundle: ProjectBundle,
    *,
    ancho_edificio_m: float = 9.5,
    profundidad_edificio_m: float = 5.5,
) -> dict:
    """Marco genérico: T a lo largo del frente marcado, N hacia el interior."""
    td = bundle.terreno.terreno
    verts = list(td.vertices_m)
    ids = [g.id for g in td.vertices_gps] or list(range(1, len(verts) + 1))
    lote = build_lote_polygon(bundle)
    r = bundle.terreno.retiros
    fid = td.frente_desde_id or ids[0]
    i = ids.index(fid) if fid in ids else 0
    hid = td.frente_hasta_id
    j = ids.index(hid) if hid in ids else (i + 1) % len(ids)
    a, b = verts[i], verts[j]
    tvec = _unit(b[0] - a[0], b[1] - a[1])
    nvec = _inward_normal(a, b, lote)
    origin = (
        a[0] + nvec[0] * (r.sur_frente_m + 0.005),
        a[1] + nvec[1] * (r.sur_frente_m + 0.005),
    )
    return {
        "origin": origin,
        "u": tvec,
        "n": nvec,
        "W": ancho_edificio_m,
        "D": profundidad_edificio_m,
        "v1": b,
        "v2": a,
        "v3": verts[(j + 1) % len(verts)],
        "v4": verts[(i - 1) % len(verts)],
        "t_21": tvec,
        "n_21": nvec,
        "n_14": nvec,
        "lote": lote,
        "retiro_post": r.norte_posterior_m,
        "retiro_oeste": r.oeste_frente_m,
        "retiro_front": r.sur_frente_m,
        "retiro_este": r.este_colindancia_m,
    }


def house_local_frame(
    bundle: ProjectBundle,
    *,
    ancho_edificio_m: float = 9.5,
    profundidad_edificio_m: float = 5.5,
) -> dict:
    """Marco local (u a lo largo de 4→3, n hacia frente 2→1) con retiros exactos."""
    ids = [g.id for g in bundle.terreno.terreno.vertices_gps]
    if not all(v in ids for v in (1, 2, 3, 4)):
        return _frame_from_frente(
            bundle,
            ancho_edificio_m=ancho_edificio_m,
            profundidad_edificio_m=profundidad_edificio_m,
        )
    v4 = _vertex_xy(bundle, 4)
    v3 = _vertex_xy(bundle, 3)
    v2 = _vertex_xy(bundle, 2)
    v1 = _vertex_xy(bundle, 1)
    lote = build_lote_polygon(bundle)
    r = bundle.terreno.retiros

    u = _unit(v3[0] - v4[0], v3[1] - v4[1])
    n = _inward_normal(v4, v3, lote)
    n_14 = _inward_normal(v1, v4, lote)
    t_21 = _unit(v1[0] - v2[0], v1[1] - v2[1])
    n_21 = _inward_normal(v2, v1, lote)

    retiro_post = r.norte_posterior_m
    retiro_oeste = r.oeste_frente_m
    retiro_front = r.sur_frente_m
    retiro_este = r.este_colindancia_m

    # Resolver u0 tal que origin quede dentro de zona_edificable con retiros exactos (+5 mm holgura redondeo YAML)
    eps = 0.005
    dot_nu = n_14[0] * u[0] + n_14[1] * u[1]
    dot_nn = n_14[0] * n[0] + n_14[1] * n[1]
    u0 = ((retiro_oeste + eps) - (retiro_post + eps) * dot_nn) / (
        dot_nu if abs(dot_nu) > 1e-6 else 1.0
    )
    origin = (
        v4[0] + u[0] * u0 + n[0] * (retiro_post + eps),
        v4[1] + u[1] * u0 + n[1] * (retiro_post + eps),
    )

    return {
        "origin": origin,
        "u": u,
        "n": n,
        "W": ancho_edificio_m,
        "D": profundidad_edificio_m,
        "v1": v1,
        "v2": v2,
        "v3": v3,
        "v4": v4,
        "t_21": t_21,
        "n_21": n_21,
        "n_14": n_14,
        "lote": lote,
        "retiro_post": retiro_post,
        "retiro_oeste": retiro_oeste,
        "retiro_front": retiro_front,
        "retiro_este": retiro_este,
    }


def _map_program_point(
    ox: float,
    oy: float,
    origin: tuple[float, float],
    t: tuple[float, float],
    n: tuple[float, float],
) -> tuple[float, float]:
    u = ox - 2.0
    v = 7.0 - oy
    return (
        origin[0] + u * t[0] + v * n[0],
        origin[1] + u * t[1] + v * n[1],
    )


def _polygons_from_split(geom) -> list[Polygon]:
    if geom.is_empty:
        return []
    if geom.geom_type == "Polygon":
        return [geom] if geom.area > 2.5 else []
    return [g for g in geom.geoms if g.geom_type == "Polygon" and g.area > 2.5]


def _split_parking_two(
    avail: Polygon,
    v1: tuple[float, float],
    e14: tuple[float, float],
    t: tuple[float, float],
) -> tuple[Polygon, Polygon]:
    """Compacto más cerca del vértice 1; SUV con mayor área hacia interior."""
    c = avail.centroid
    for axis in (e14, t):
        nx, ny = -axis[1], axis[0]
        line = LineString(
            [(c.x - nx * 80, c.y - ny * 80), (c.x + nx * 80, c.y + ny * 80)]
        )
        parts = _polygons_from_split(split(avail, line))
        if len(parts) >= 2:
            parts.sort(key=lambda g: Point(v1).distance(g.centroid))
            compact, suv = parts[0], parts[-1]
            if suv.area >= 7 and compact.area >= 5.5:
                return suv, compact
    # Último recurso: partición por área ~42 % compacto
    ratio = 0.42
    target = avail.area * ratio
    nx, ny = -e14[1], e14[0]
    for frac in (0.35, 0.42, 0.48, 0.55):
        line = LineString(
            [
                (c.x - nx * 80 + t[0] * frac * 12, c.y - ny * 80 + t[1] * frac * 12),
                (c.x + nx * 80 + t[0] * frac * 12, c.y + ny * 80 + t[1] * frac * 12),
            ]
        )
        parts = _polygons_from_split(split(avail, line))
        if len(parts) >= 2:
            parts.sort(key=lambda g: g.area)
            compact, suv = parts[0], parts[1]
            if abs(compact.area - target) < 8 and suv.area > compact.area:
                if Point(v1).distance(compact.centroid) > Point(v1).distance(suv.centroid):
                    compact, suv = suv, compact
                return suv, compact
    return avail, Polygon()


def map_program_esquina_p4(
    bundle: ProjectBundle,
    *,
    ancho_edificio_m: float = 9.5,
    profundidad_edificio_m: float = 5.5,
) -> dict:
    """Vivienda 9.50×5.50 m en esquina P4; lavandería en pasillo P1–P4; garaje junto a P2."""
    fr = house_local_frame(
        bundle,
        ancho_edificio_m=ancho_edificio_m,
        profundidad_edificio_m=profundidad_edificio_m,
    )
    origin = fr["origin"]
    u, n = fr["u"], fr["n"]
    W, D = fr["W"], fr["D"]
    v2, t_21, n_21, lote = fr["v2"], fr["t_21"], fr["n_21"], fr["lote"]

    def mp(ox: float, oy: float) -> tuple[float, float]:
        return (origin[0] + u[0] * ox + n[0] * oy, origin[1] + u[1] * ox + n[1] * oy)

    def pk(s: float, d: float) -> tuple[float, float]:
        """Coordenadas sobre frente 2→1 (s desde v2 hacia v1, d hacia interior)."""
        return (v2[0] + t_21[0] * s + n_21[0] * d, v2[1] + t_21[1] * s + n_21[1] * d)

    def _vano_rec(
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
        rec = {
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

    huella_ring = [mp(0, 0), mp(W, 0), mp(W, D), mp(0, D)]

    # Distribución interior exacta (52.25 m²):
    # - Franja trasera de servicios (y=0.0→2.0): Vestidor (1.60) | Baño máster (2.20) | Medio baño social sin ducha (1.30)
    #   con ambos baños espalda con espalda en muro húmedo compartido x=3.80 (e=15 cm)
    # - Dormitorio máster al FRENTE-OESTE (x=0.0→3.8, y=2.0→5.5)
    # - Sala-comedor en L (20.83 m²): Sala frente-centro + Comedor ampliado atrás-derecha (4.40 m de ancho)
    # - Cocina integrada frente-derecha (x=7.1→9.5, y=2.2→5.5) con ventana al ESTE (garaje) y salida directa
    ambientes_spec = [
        ("vestidor", "Vestidor", "servicio", [(0.0, 0.0), (1.6, 0.0), (1.6, 2.0), (0.0, 2.0)]),
        ("bano_master", "Baño máster", "servicio", [(1.6, 0.0), (3.8, 0.0), (3.8, 2.0), (1.6, 2.0)]),
        ("bano_social", "Medio baño social", "servicio", [(3.8, 0.0), (5.1, 0.0), (5.1, 2.0), (3.8, 2.0)]),
        ("dormitorio_master", "Dormitorio máster", "habitacion", [(0.0, 2.0), (3.8, 2.0), (3.8, D), (0.0, D)]),
        (
            "sala_comedor",
            "Sala — comedor",
            "social",
            [(3.8, 2.0), (5.1, 2.0), (5.1, 0.0), (W, 0.0), (W, 2.2), (7.1, 2.2), (7.1, D), (3.8, D)],
        ),
        ("cocina", "Cocina integrada", "servicio", [(7.1, 2.2), (W, 2.2), (W, D), (7.1, D)]),
    ]
    ambientes = [
        {
            "id": aid,
            "nombre": nombre,
            "tipo": tipo,
            "vertices_m": _round_ring([mp(x, y) for x, y in ring]),
        }
        for aid, nombre, tipo, ring in ambientes_spec
    ]

    zona = _zona_edificable(bundle)
    huella = Polygon(huella_ring)
    if not huella.within(zona.buffer(0.05)):
        raise ValueError("Huella esquina P4 no cabe en zona edificable con retiros")

    # Áreas exteriores ordenadas y limpias:
    # 1. Lavandería semicubierta en pasillo lateral oeste (recta P1–P4, retiro 1.50 m)
    lav_poly = Polygon([mp(-1.35, 0.0), mp(-0.05, 0.0), mp(-0.05, 3.4), mp(-1.35, 3.4)]).intersection(
        lote.buffer(-0.05)
    )
    if lav_poly.geom_type == "MultiPolygon":
        lav_poly = max(lav_poly.geoms, key=lambda g: g.area)

    # 2. Dos plazas de garaje rectangulares en batería junto a P2 (sin cubierta)
    compact_poly = Polygon([pk(0.30, 0.30), pk(2.80, 0.30), pk(2.80, 5.10), pk(0.30, 5.10)]).intersection(
        lote
    )
    suv_poly = Polygon([pk(2.80, 0.30), pk(5.60, 0.30), pk(5.60, 5.50), pk(2.80, 5.50)]).intersection(
        lote
    )

    # 3. Acceso peatonal pavimentado (gradas + rampa NPT +0.45 m) en retiro frontal 1.80 m
    acceso_poly = Polygon([mp(4.20, D), mp(5.80, D), mp(5.80, D + 1.75), mp(4.20, D + 1.75)]).intersection(
        lote
    )

    areas_exteriores = [
        {
            "id": "lavanderia",
            "nombre": "Lavandería (pasillo P1–P4)",
            "tipo": "exterior",
            "vertices_m": _round_ring(list(lav_poly.exterior.coords)[:-1]),
        },
        {
            "id": "estacionamiento_compacto",
            "nombre": "Estacionamiento compacto",
            "tipo": "exterior",
            "vertices_m": _round_ring(list(compact_poly.exterior.coords)[:-1]),
        },
        {
            "id": "estacionamiento_suv",
            "nombre": "Estacionamiento SUV",
            "tipo": "exterior",
            "vertices_m": _round_ring(list(suv_poly.exterior.coords)[:-1]),
        },
        {
            "id": "acceso_peatonal",
            "nombre": "Acceso peatonal (rampa + gradas)",
            "tipo": "exterior",
            "vertices_m": _round_ring(list(acceso_poly.exterior.coords)[:-1]),
        },
    ]

    # Puerta peatonal independiente proyectada sobre el lindero frontal 2→1
    front_door_mid = mp(5.00, D)
    s_peat = (front_door_mid[0] - v2[0]) * t_21[0] + (front_door_mid[1] - v2[1]) * t_21[1]

    vanos = [
        # Portón vehicular corredizo 5.40 m sobre cerramiento 2→1 junto a P2
        _vano_rec(
            "porton_vehicular",
            "frente_largo_cerramiento",
            pk(0.25, 0.0),
            pk(5.65, 0.0),
            "puerta",
            "corredizo",
            apertura=n_21,
        ),
        # Puerta peatonal independiente 1.10 m en cerramiento 2→1
        _vano_rec(
            "puerta_peatonal_calle",
            "frente_largo_cerramiento",
            pk(s_peat - 0.55, 0.0),
            pk(s_peat + 0.55, 0.0),
            "puerta",
            "peatonal",
            giro="izquierda",
            apertura=n_21,
        ),
        # Puerta principal 1.00 m a Sala-Comedor (abre hacia adentro)
        _vano_rec(
            "puerta_principal",
            "frente_largo",
            mp(4.50, D),
            mp(5.50, D),
            "puerta",
            "batiente",
            giro="izquierda",
            apertura=(-n[0], -n[1]),
        ),
        # Puerta Dormitorio máster 0.95 m (abre hacia el dormitorio)
        _vano_rec(
            "puerta_master",
            "interior",
            mp(3.8, 2.15),
            mp(3.8, 3.10),
            "puerta",
            "batiente",
            giro="izquierda",
            apertura=(-u[0], -u[1]),
        ),
        # Puerta Vestidor 0.85 m (abre hacia el vestidor, esquina posterior oeste)
        _vano_rec(
            "puerta_vestidor",
            "interior",
            mp(0.65, 2.0),
            mp(1.50, 2.0),
            "puerta",
            "batiente",
            giro="derecha",
            apertura=(-n[0], -n[1]),
        ),
        # Puerta Baño máster accesible 0.90 m (abre hacia el baño, junto al núcleo húmedo)
        _vano_rec(
            "puerta_bano_master",
            "interior",
            mp(1.75, 2.0),
            mp(2.65, 2.0),
            "puerta",
            "batiente",
            giro="izquierda",
            apertura=(-n[0], -n[1]),
        ),
        # Puerta Medio baño social 0.85 m (sin ducha; desde hall distribuidor, espalda con espalda con baño máster)
        _vano_rec(
            "puerta_bano_social",
            "interior",
            mp(4.05, 2.0),
            mp(4.90, 2.0),
            "puerta",
            "batiente",
            giro="derecha",
            apertura=(-n[0], -n[1]),
        ),
        # Puerta de servicio Cocina/Comedor → Garaje 0.90 m
        _vano_rec(
            "puerta_servicio_cocina",
            "este_garaje",
            mp(W, 1.35),
            mp(W, 2.25),
            "puerta",
            "batiente",
            giro="izquierda",
            apertura=(-u[0], -u[1]),
        ),
        # Ventanas (siempre a lo largo del muro)
        _vano_rec("ventana_master", "frente_largo", mp(0.85, D), mp(2.95, D), "ventana", "ventana"),
        _vano_rec("ventana_sala_frente", "frente_largo", mp(5.75, D), mp(7.05, D), "ventana", "ventana"),
        _vano_rec("ventana_cocina_este", "este_garaje", mp(W, 3.55), mp(W, 4.95), "ventana", "ventana"),
        _vano_rec(
            "ventana_sala_posterior",
            "posterior",
            mp(6.05, 0.0),
            mp(8.05, 0.0),
            "ventana",
            "ventana_alta",
        ),
        _vano_rec(
            "ventana_bano_master",
            "posterior",
            mp(2.15, 0.0),
            mp(3.05, 0.0),
            "ventana",
            "ventana_alta",
        ),
        _vano_rec(
            "ventana_bano_social",
            "posterior",
            mp(4.05, 0.0),
            mp(4.85, 0.0),
            "ventana",
            "ventana_alta",
        ),
    ]

    cisterna_pt = pk(3.00, 6.75)

    return {
        "implantacion": {
            "fachada_principal": "frente_largo_arista_2_1",
            "anclaje": "esquina_p4_retiros_direccionales",
            "fachada_ancho_m": W,
            "profundidad_edificio_m": D,
            "retiro_posterior_m": fr["retiro_post"],
            "retiro_oeste_m": fr["retiro_oeste"],
            "retiro_frontal_m": fr["retiro_front"],
            "retiro_este_m": fr["retiro_este"],
            "acceso_vehicular": "porton_corredizo_5_4m_frente_2_1_junto_p2",
            "estacionamiento": "2 vehículos en batería junto a P2 (SUV + compacto), huellas de hormigón + gravilla compactada, sin cubierta",
        },
        "huella_vertices_m": _round_ring(huella_ring),
        "ambientes": ambientes,
        "areas_exteriores": areas_exteriores,
        "cisterna_centro_m": [round(cisterna_pt[0], 3), round(cisterna_pt[1], 3)],
        "vanos": vanos,
    }


def map_program_frente_largo_2_1(
    bundle: ProjectBundle,
    *,
    margin_desde_v2_m: float = 2.0,
    retiro_frente_m: float = 1.5,
    ancho_edificio_m: float = 14.0,
) -> dict:
    v2 = _vertex_xy(bundle, 2)
    v1 = _vertex_xy(bundle, 1)
    v4 = _vertex_xy(bundle, 4)
    ex, ey = v1[0] - v2[0], v1[1] - v2[1]
    t = _unit(ex, ey)
    n = _unit(ey, -ex)
    lote = build_lote_polygon(bundle)
    if not lote.contains(Point((v2[0] + v1[0]) / 2 + n[0] * 2, (v2[1] + v1[1]) / 2 + n[1] * 2)):
        n = (-n[0], -n[1])
    neg_t = (-t[0], -t[1])
    e14 = _unit(v4[0] - v1[0], v4[1] - v1[1])

    on_edge = (v2[0] + t[0] * margin_desde_v2_m, v2[1] + t[1] * margin_desde_v2_m)
    origin = (
        on_edge[0] + n[0] * retiro_frente_m,
        on_edge[1] + n[1] * retiro_frente_m,
    )
    x_max = 2.0 + ancho_edificio_m

    def mp(ox: float, oy: float) -> tuple[float, float]:
        return _map_program_point(ox, oy, origin, t, n)

    huella_ring = [mp(x, y) for x, y in [(2, 2), (x_max, 2), (x_max, 7), (2, 7)]]
    ambientes_spec = [
        ("dormitorio_master", "Dormitorio máster", "habitacion", [(2, 2), (7, 2), (7, 4.8), (2, 4.8)]),
        (
            "vestidor",
            "Vestidor (sin walk-in independiente)",
            "servicio",
            [(2, 4.8), (4.5, 4.8), (4.5, 7), (2, 7)],
        ),
        ("bano_master", "Baño máster (ducha accesible)", "servicio", [(4.5, 4.8), (7, 4.8), (7, 7), (4.5, 7)]),
        ("sala_comedor", "Sala — comedor", "social", [(7, 2), (13.5, 2), (13.5, 5), (7, 5)]),
        ("cocina", "Cocina integrada", "servicio", [(13.5, 2), (x_max, 2), (x_max, 4.2), (13.5, 4.2)]),
        ("bano_social", "Baño social (1/2)", "servicio", [(13.5, 4.2), (x_max, 4.2), (x_max, 5.5), (13.5, 5.5)]),
        ("lavanderia", "Lavandería", "servicio", [(7, 5), (13.5, 5), (13.5, 7), (7, 7)]),
    ]
    ambientes = [
        {
            "id": aid,
            "nombre": nombre,
            "tipo": tipo,
            "vertices_m": _round_ring([mp(x, y) for x, y in ring]),
        }
        for aid, nombre, tipo, ring in ambientes_spec
    ]

    zona = _zona_edificable(bundle)
    huella = Polygon(huella_ring)
    if not huella.within(zona.buffer(0.05)):
        raise ValueError("Huella no cabe en zona edificable con retiros")

    v1p = _vertex_xy(bundle, 1)
    a = (v1p[0] + neg_t[0] * 0.3 + n[0] * 1.4, v1p[1] + neg_t[1] * 0.3 + n[1] * 1.4)
    b = (v1p[0] + neg_t[0] * 5.5 + n[0] * 1.4, v1p[1] + neg_t[1] * 5.5 + n[1] * 1.4)
    c = (b[0] + e14[0] * 8.5 + n[0] * 2.0, b[1] + e14[1] * 8.5 + n[1] * 2.0)
    d = (a[0] + e14[0] * 8.5 + n[0] * 2.0, a[1] + e14[1] * 8.5 + n[1] * 2.0)
    park_zone = Polygon([a, b, c, d])
    avail = park_zone.intersection(lote.difference(huella.buffer(0.12)))
    if avail.is_empty or avail.area < 16:
        raise ValueError(f"Zona estacionamiento insuficiente ({avail.area:.1f} m²)")
    if avail.geom_type == "MultiPolygon":
        avail = max(avail.geoms, key=lambda g: g.area)

    suv_poly, compact_poly = _split_parking_two(avail, v1p, e14, t)
    areas_exteriores = []
    def _clip_ext(poly: Polygon) -> Polygon | None:
        clipped = poly.intersection(lote.buffer(0.02))
        if clipped.is_empty:
            return None
        if clipped.geom_type == "Polygon":
            return clipped
        return max(clipped.geoms, key=lambda g: g.area)

    suv_c = _clip_ext(suv_poly)
    compact_c = _clip_ext(compact_poly)
    if suv_c is not None and suv_c.area >= 7:
        areas_exteriores.append(
            {
                "id": "estacionamiento_suv",
                "nombre": "Estacionamiento SUV (cielo abierto)",
                "tipo": "exterior",
                "vertices_m": _round_ring(list(suv_c.exterior.coords)[:-1]),
            }
        )
    if compact_c is not None and compact_c.area >= 6:
        areas_exteriores.append(
            {
                "id": "estacionamiento_compacto",
                "nombre": "Estacionamiento compacto (cielo abierto)",
                "tipo": "exterior",
                "vertices_m": _round_ring(list(compact_c.exterior.coords)[:-1]),
            }
        )
    if len(areas_exteriores) < 2:
        areas_exteriores = [
            {
                "id": "estacionamiento_2_vehiculos",
                "nombre": "Estacionamiento 2 vehículos (SUV + compacto, cielo abierto)",
                "tipo": "exterior",
                "vertices_m": _round_ring(list(avail.exterior.coords)[:-1]),
            }
        ]

    porche_ring = [mp(x, y) for x, y in [(2, 7), (9, 7), (9, 8.2), (2, 8.2)]]
    pch = Polygon(porche_ring).intersection(lote)
    if not pch.is_empty and pch.geom_type == "Polygon":
        areas_exteriores.append(
            {
                "id": "porche",
                "nombre": "Porche sombreado (fachada)",
                "tipo": "exterior",
                "vertices_m": _round_ring(list(pch.exterior.coords)[:-1]),
            }
        )

    patio = Polygon([mp(2, 2), mp(x_max, 2), mp(x_max, 1.2), mp(2, 1.2)]).intersection(lote).buffer(-0.05)
    if not patio.is_empty and patio.geom_type == "Polygon" and patio.area > 4:
        areas_exteriores.append(
            {
                "id": "patio_posterior",
                "nombre": "Patio posterior (medianera 4→3)",
                "tipo": "exterior",
                "vertices_m": _round_ring(list(patio.exterior.coords)[:-1]),
            }
        )

    porton = (v1p[0] + e14[0] * 1.8 + n[0] * 1.2, v1p[1] + e14[1] * 1.8 + n[1] * 1.2)
    puerta = mp(8.5, 7.0)

    return {
        "implantacion": {
            "fachada_principal": "frente_largo_arista_2_1",
            "fachada_ancho_m": ancho_edificio_m,
            "profundidad_edificio_m": 5.0,
            "retiro_desde_frente_largo_m": retiro_frente_m,
            "offset_desde_v2_m": margin_desde_v2_m,
            "acceso_vehicular": "porton_arista_1_4_lado_v2",
            "estacionamiento": "2 vehículos (SUV + compacto), sin cubierta",
        },
        "huella_vertices_m": _round_ring(huella_ring),
        "ambientes": ambientes,
        "areas_exteriores": areas_exteriores,
        "cisterna_centro_m": _round_ring([mp(13.0, 1.0)])[0],
        "vanos": [
            {
                "id": "puerta_principal",
                "muro": "frente_largo",
                "posicion_m": _round_ring([puerta])[0],
                "ancho_m": 1.0,
                "tipo": "puerta",
                "giro": "izquierda",
            },
            {
                "id": "porton_vehicular",
                "muro": "frente_esquinero_1_4",
                "posicion_m": _round_ring([porton])[0],
                "ancho_m": 5.2,
                "tipo": "puerta",
                "giro": "izquierda",
            },
            {
                "id": "puerta_master",
                "muro": "interior",
                "posicion_m": _round_ring([mp(7.0, 3.5)])[0],
                "ancho_m": 0.9,
                "tipo": "puerta",
                "giro": "derecha",
            },
            {
                "id": "ventana_master",
                "muro": "medianera_o_posterior",
                "posicion_m": _round_ring([mp(4.5, 2.2)])[0],
                "ancho_m": 1.2,
                "tipo": "ventana",
            },
            {
                "id": "ventana_sala",
                "muro": "frente_largo",
                "posicion_m": _round_ring([mp(10.0, 7.0)])[0],
                "ancho_m": 2.4,
                "tipo": "ventana",
            },
            {
                "id": "ventana_cocina",
                "muro": "frente_largo",
                "posicion_m": _round_ring([mp(x_max - 0.1, 3.0)])[0],
                "ancho_m": 1.5,
                "tipo": "ventana",
            },
        ],
    }
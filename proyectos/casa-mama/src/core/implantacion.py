"""Transformación del programa arquitectónico al sistema local del lote."""

from __future__ import annotations

import math
from typing import Sequence

from shapely.geometry import LineString, Point, Polygon
from shapely.ops import split

from core.lote_geom import fillet_polygon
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
    inset = min(
        r.oeste_frente_m,
        r.sur_frente_m,
        r.este_colindancia_m,
        r.norte_posterior_m,
    )
    zona = lote.buffer(-inset, join_style=1, mitre_limit=2.0)
    if zona.is_empty:
        raise ValueError("Zona edificable inválida")
    if zona.geom_type == "MultiPolygon":
        return max(zona.geoms, key=lambda g: g.area)
    return zona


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
    retiro_esquina_m: float = 1.5,
    ancho_edificio_m: float = 11.0,
    profundidad_edificio_m: float = 4.5,
) -> dict:
    """Vivienda en esquina P4 (retiros 1,5 m); estacionamiento abierto junto a P2."""
    v4 = _vertex_xy(bundle, 4)
    v3 = _vertex_xy(bundle, 3)
    v2 = _vertex_xy(bundle, 2)
    v1 = _vertex_xy(bundle, 1)
    lote = build_lote_polygon(bundle)

    u = _unit(v3[0] - v4[0], v3[1] - v4[1])
    n = _inward_normal(v4, v3, lote)
    origin = (
        v4[0] + u[0] * retiro_esquina_m + n[0] * retiro_esquina_m,
        v4[1] + u[1] * retiro_esquina_m + n[1] * retiro_esquina_m,
    )

    t_long = _unit(v1[0] - v2[0], v1[1] - v2[1])
    n_frente = _inward_normal(v2, v1, lote)
    e32 = _unit(v3[0] - v2[0], v3[1] - v2[1])

    def mp(ox: float, oy: float) -> tuple[float, float]:
        return (origin[0] + u[0] * ox + n[0] * oy, origin[1] + u[1] * ox + n[1] * oy)

    W, D = ancho_edificio_m, profundidad_edificio_m
    huella_ring = [mp(0, 0), mp(W, 0), mp(W, D), mp(0, D)]

    ambientes_spec = [
        ("dormitorio_master", "Dormitorio máster", "habitacion", [(0, 0), (4.8, 0), (4.8, 2.0), (0, 2.0)]),
        ("vestidor", "Vestidor", "servicio", [(0, 2.0), (1.8, 2.0), (1.8, D), (0, D)]),
        ("bano_master", "Baño máster", "servicio", [(1.8, 2.0), (4.8, 2.0), (4.8, D), (1.8, D)]),
        ("sala_comedor", "Sala — comedor", "social", [(4.8, 0), (9.4, 0), (9.4, 2.7), (4.8, 2.7)]),
        ("cocina", "Cocina integrada", "servicio", [(9.4, 0), (W, 0), (W, 2.0), (9.4, 2.0)]),
        ("bano_social", "Baño social (1/2)", "servicio", [(9.4, 2.0), (W, 2.0), (W, 3.0), (9.4, 3.0)]),
        ("lavanderia", "Lavandería", "servicio", [(4.8, 3.0), (W, 3.0), (W, D), (4.8, D)]),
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
    if not huella.within(zona.buffer(0.08)):
        raise ValueError("Huella esquina P4 no cabe en zona edificable")

    # Estacionamiento junto a P2 (frente 2→1 + medianera 3→2)
    pad_frente = 1.35
    a = (v2[0] + e32[0] * 0.8 + t_long[0] * 1.0, v2[1] + e32[1] * 0.8 + t_long[1] * 1.0)
    b = (v2[0] + t_long[0] * 7.2, v2[1] + t_long[1] * 7.2)
    c = (
        b[0] + n_frente[0] * 6.5 + e32[0] * 2.0,
        b[1] + n_frente[1] * 6.5 + e32[1] * 2.0,
    )
    d = (
        a[0] + n_frente[0] * 6.5 + e32[0] * 5.5,
        a[1] + n_frente[1] * 6.5 + e32[1] * 5.5,
    )
    park_zone = Polygon([a, b, c, d])
    avail = park_zone.intersection(lote.difference(huella.buffer(0.15)))
    if avail.is_empty or avail.area < 14:
        raise ValueError(f"Zona estacionamiento P2 insuficiente ({avail.area:.1f} m²)")
    if avail.geom_type == "MultiPolygon":
        avail = max(avail.geoms, key=lambda g: g.area)

    suv_poly, compact_poly = _split_parking_two(avail, v2, t_long, e32)
    areas_exteriores: list[dict] = []

    def _clip_ext(poly: Polygon) -> Polygon | None:
        clipped = poly.intersection(lote.buffer(0.02))
        if clipped.is_empty:
            return None
        if clipped.geom_type == "Polygon":
            return clipped
        return max(clipped.geoms, key=lambda g: g.area)

    suv_c = _clip_ext(suv_poly)
    compact_c = _clip_ext(compact_poly)
    if suv_c is not None and suv_c.area >= 6:
        areas_exteriores.append(
            {
                "id": "estacionamiento_suv",
                "nombre": "Estacionamiento SUV",
                "tipo": "exterior",
                "vertices_m": _round_ring(list(suv_c.exterior.coords)[:-1]),
            }
        )
    if compact_c is not None and compact_c.area >= 5:
        areas_exteriores.append(
            {
                "id": "estacionamiento_compacto",
                "nombre": "Estacionamiento compacto",
                "tipo": "exterior",
                "vertices_m": _round_ring(list(compact_c.exterior.coords)[:-1]),
            }
        )
    if len(areas_exteriores) < 2:
        areas_exteriores = [
            {
                "id": "estacionamiento_2_vehiculos",
                "nombre": "Estacionamiento 2 vehículos",
                "tipo": "exterior",
                "vertices_m": _round_ring(list(avail.exterior.coords)[:-1]),
            }
        ]

    porche = Polygon([mp(0, D), mp(6.5, D), mp(6.5, D + 1.0), mp(0, D + 1.0)]).intersection(lote)
    if not porche.is_empty and porche.geom_type == "Polygon" and porche.area > 1.5:
        areas_exteriores.append(
            {
                "id": "porche",
                "nombre": "Porche sombreado",
                "tipo": "exterior",
                "vertices_m": _round_ring(list(porche.exterior.coords)[:-1]),
            }
        )

    patio = Polygon([mp(W - 2.0, 0), mp(W, 0), mp(W, 1.2), mp(W - 2.0, 1.2)]).intersection(lote)
    if not patio.is_empty and patio.geom_type == "Polygon" and patio.area > 1.0:
        areas_exteriores.append(
            {
                "id": "patio_servicio",
                "nombre": "Patio de servicio",
                "tipo": "exterior",
                "vertices_m": _round_ring(list(patio.exterior.coords)[:-1]),
            }
        )

    porton = (
        v2[0] + t_long[0] * 2.4 + n_frente[0] * pad_frente,
        v2[1] + t_long[1] * 2.4 + n_frente[1] * pad_frente,
    )
    puerta = mp(5.5, D - 0.05)

    return {
        "implantacion": {
            "fachada_principal": "frente_largo_arista_2_1",
            "anclaje": "esquina_p4_retiro_1_5m",
            "fachada_ancho_m": W,
            "profundidad_edificio_m": D,
            "retiro_desde_esquina_p4_m": retiro_esquina_m,
            "acceso_vehicular": "porton_frente_2_1_cerca_p2",
            "estacionamiento": "2 vehículos junto a P2, sin cubierta",
        },
        "huella_vertices_m": _round_ring(huella_ring),
        "ambientes": ambientes,
        "areas_exteriores": areas_exteriores,
        "cisterna_centro_m": _round_ring([mp(W + 0.6, 0.8)])[0],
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
                "muro": "frente_largo",
                "posicion_m": _round_ring([porton])[0],
                "ancho_m": 5.2,
                "tipo": "puerta",
                "giro": "derecha",
            },
            {
                "id": "puerta_master",
                "muro": "interior",
                "posicion_m": _round_ring([mp(4.8, 1.1)])[0],
                "ancho_m": 0.9,
                "tipo": "puerta",
                "giro": "derecha",
            },
            {
                "id": "puerta_lavanderia",
                "muro": "interior",
                "posicion_m": _round_ring([mp(7.2, 3.0)])[0],
                "ancho_m": 0.8,
                "tipo": "puerta",
                "giro": "izquierda",
            },
            {
                "id": "ventana_master",
                "muro": "medianera_o_posterior",
                "posicion_m": _round_ring([mp(2.2, 0.1)])[0],
                "ancho_m": 1.2,
                "tipo": "ventana",
            },
            {
                "id": "ventana_sala",
                "muro": "frente_largo",
                "posicion_m": _round_ring([mp(7.0, D)])[0],
                "ancho_m": 2.2,
                "tipo": "ventana",
            },
            {
                "id": "ventana_cocina",
                "muro": "frente_largo",
                "posicion_m": _round_ring([mp(10.2, D)])[0],
                "ancho_m": 1.5,
                "tipo": "ventana",
            },
            {
                "id": "ventana_bano_social",
                "muro": "medianera_lateral",
                "posicion_m": _round_ring([mp(W, 2.5)])[0],
                "ancho_m": 0.6,
                "tipo": "ventana",
            },
        ],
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
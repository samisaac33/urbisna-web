"""Puerta dura de planta: el programa del kickoff debe quedar implantado.

No publica un A01 con silueta vacía, recintos faltantes o huella a medio llenar.
"""

from __future__ import annotations

from typing import Any

from shapely.ops import unary_union

from core.geometry import ProjectGeometry

MIN_FILL = 0.90
MIN_BED_M2 = 7.5
MIN_BATH_M2 = 2.4
MIN_PASILLO_M = 0.85
SKIP_FILL = frozenset({"garaje", "parqueo", "volumen_silueta"})


def _alert(codigo: str, mensaje: str, elemento_id: str | None = None) -> dict[str, Any]:
    rec: dict[str, Any] = {
        "disciplina": "arquitectonico",
        "nivel": "error",
        "codigo": codigo,
        "mensaje": mensaje,
    }
    if elemento_id:
        rec["elemento_id"] = elemento_id
    return rec


def _min_side(poly) -> float:
    box = poly.minimum_rotated_rectangle
    if box.is_empty:
        return 0.0
    xs = list(box.exterior.coords)
    e0 = ((xs[1][0] - xs[0][0]) ** 2 + (xs[1][1] - xs[0][1]) ** 2) ** 0.5
    e1 = ((xs[2][0] - xs[1][0]) ** 2 + (xs[2][1] - xs[1][1]) ** 2) ** 0.5
    return min(e0, e1)


def verify(geom: ProjectGeometry) -> list[dict[str, Any]]:
    alerts: list[dict[str, Any]] = []
    if not geom.mostrar_edificacion or geom.huella.is_empty:
        return alerts

    ids = [str(amb.id or "") for amb, _ in geom.ambientes_cubiertos]
    if "volumen_silueta" in ids:
        alerts.append(
            _alert(
                "PROGRAMA_SILUETA",
                "La planta sigue siendo la silueta vacía; faltan tabiques y recintos.",
                "volumen_silueta",
            )
        )

    kp = getattr(geom.bundle.arquitectura, "kickoff_programa", None)
    need_hab = int(getattr(kp, "habitaciones", 0) or 0) if kp else 0
    need_ban = int(getattr(kp, "banos", 0) or 0) if kp else 0
    beds = [(amb, poly) for amb, poly in geom.ambientes_cubiertos if str(amb.id).startswith("dormitorio")]
    baths = [(amb, poly) for amb, poly in geom.ambientes_cubiertos if str(amb.id).startswith("bano")]

    if need_hab and len(beds) < need_hab:
        alerts.append(
            _alert(
                "PROGRAMA_DORMITORIOS",
                f"Programa pide {need_hab} dormitorio(s); hay {len(beds)}.",
            )
        )
    if need_ban and len(baths) < need_ban:
        alerts.append(
            _alert(
                "PROGRAMA_BANOS",
                f"Programa pide {need_ban} baño(s); hay {len(baths)}.",
            )
        )

    if (need_hab >= 2 or len(beds) >= 2) and "pasillo" not in ids:
        alerts.append(_alert("PROGRAMA_PASILLO", "Falta pasillo para ≥ 2 dormitorios."))

    for amb, poly in beds:
        if poly.area + 1e-6 < MIN_BED_M2:
            alerts.append(
                _alert(
                    "PROGRAMA_AREA_DORM",
                    f"{amb.id}: {poly.area:.2f} m² < {MIN_BED_M2} m².",
                    str(amb.id),
                )
            )
    for amb, poly in baths:
        if poly.area + 1e-6 < MIN_BATH_M2:
            alerts.append(
                _alert(
                    "PROGRAMA_AREA_BANO",
                    f"{amb.id}: {poly.area:.2f} m² < {MIN_BATH_M2} m².",
                    str(amb.id),
                )
            )

    pas = next((poly for amb, poly in geom.ambientes_cubiertos if str(amb.id) == "pasillo"), None)
    if pas is not None and _min_side(pas) + 1e-6 < MIN_PASILLO_M:
        alerts.append(
            _alert(
                "PROGRAMA_PASILLO_ANCHO",
                f"Pasillo de {_min_side(pas):.2f} m < {MIN_PASILLO_M} m.",
                "pasillo",
            )
        )

    rooms = [poly for amb, poly in geom.ambientes_cubiertos if str(amb.id) not in SKIP_FILL]
    if rooms and geom.huella.area > 1:
        fill = unary_union(rooms).area / geom.huella.area
        if fill + 1e-6 < MIN_FILL:
            alerts.append(
                _alert(
                    "PROGRAMA_HUELLA",
                    f"Los recintos cubren {fill:.0%} de la huella (mín. {MIN_FILL:.0%}).",
                )
            )
    return alerts

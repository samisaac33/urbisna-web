"""Plano de ubicación + análisis de asoleamiento (Portoviejo)."""

from __future__ import annotations

from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import pvlib
from matplotlib.patches import Polygon as MplPolygon

from core.geometry import ProjectGeometry

OUTPUT_NAME = "U00_ubicacion_asoleamiento"


def _fetch_context_map(ax, lat: float, lon: float, delta_m: float = 120.0) -> bool:
    """Intenta cargar basemap OSM; retorna False si no hay red o datos."""
    try:
        import contextily as cx
        import geopandas as gpd
        from shapely.geometry import Point

        meters_per_deg_lat = 111_320.0
        meters_per_deg_lon = 111_320.0 * np.cos(np.radians(lat))
        dlat = delta_m / meters_per_deg_lat
        dlon = delta_m / meters_per_deg_lon
        gdf = gpd.GeoDataFrame(
            {"name": ["sitio"]},
            geometry=[Point(lon, lat)],
            crs="EPSG:4326",
        )
        gdf_3857 = gdf.to_crs(epsg=3857)
        xmin, ymin, xmax, ymax = gdf_3857.total_bounds
        pad = delta_m
        ax.set_xlim(xmin - pad, xmax + pad)
        ax.set_ylim(ymin - pad, ymax + pad)
        cx.add_basemap(ax, crs="EPSG:3857", source=cx.providers.OpenStreetMap.Mapnik)
        gdf_3857.plot(ax=ax, color="red", markersize=80, zorder=5)
        return True
    except Exception:
        return False


def solar_summary(lat: float, lon: float) -> dict:
    site = pvlib.location.Location(latitude=lat, longitude=lon, tz="America/Guayaquil")
    times = pd.date_range("2025-03-21", periods=24, freq="h", tz=site.tz)
    sp = site.get_solarposition(times)
    zenith = float(sp["apparent_zenith"].loc[times[14]])
    azimuth = float(sp["azimuth"].loc[times[14]])
    return {
        "equinoccio_marzo_15h": {
            "altura_solar_grados": round(90.0 - zenith, 1),
            "azimut_grados": round(azimuth, 1),
            "nota": "Sol de la tarde incide desde Oeste/Suroeste (proteger fachada SO/O).",
        },
        "latitud": lat,
        "longitud": lon,
    }


def generate(geom: ProjectGeometry, out_dir: Path) -> dict:
    out_dir.mkdir(parents=True, exist_ok=True)
    meta = geom.bundle.terreno.proyecto
    lat, lon = meta.latitud, meta.longitud
    summary = solar_summary(lat, lon)

    fig, ax = plt.subplots(figsize=(10, 8), dpi=150)
    used_map = _fetch_context_map(ax, lat, lon)
    if not used_map:
        lote = geom.lote
        patch = MplPolygon(list(lote.exterior.coords), fill=False, edgecolor="black", linewidth=2)
        ax.add_patch(patch)
        gx, gy = lote.exterior.xy
        ax.fill(gx, gy, alpha=0.2, color="#8fbc8f")
        ax.set_aspect("equal")
        ax.set_xlabel("Este (m) — sistema local")
        ax.set_ylabel("Sur (m)")
        ax.set_title("Plano de ubicación (sin basemap — modo local)")
    else:
        ax.set_title("Plano de ubicación — Portoviejo (OSM)")

    txt = (
        f"{meta.nombre}\n"
        f"Coord: {lat:.6f}, {lon:.6f}\n"
        f"Sol 15h equinoccio: alt {summary['equinoccio_marzo_15h']['altura_solar_grados']}°, "
        f"azim {summary['equinoccio_marzo_15h']['azimut_grados']}°"
    )
    fig.text(0.02, 0.02, txt, fontsize=9, family="monospace")
    fig.tight_layout()
    pdf_path = out_dir / f"{OUTPUT_NAME}.pdf"
    png_path = out_dir / f"{OUTPUT_NAME}.png"
    fig.savefig(pdf_path, bbox_inches="tight")
    fig.savefig(png_path, bbox_inches="tight")
    plt.close(fig)

    return {"pdf": str(pdf_path), "png": str(png_path), "solar": summary}
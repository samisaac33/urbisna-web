"""Exporta project_data.json para visor Three.js (admin Urbisna)."""

from __future__ import annotations

import json
from pathlib import Path

from core.geometry import ProjectGeometry
from core.local_frame import arquitectura_local_frame, global_ring_to_local
from core.project_paths import data_dir


def _ring(coords) -> list[list[float]]:
    return [[float(x), float(y)] for x, y in coords]


def generate(
    geom: ProjectGeometry,
    out_path: Path,
    presupuesto_data: dict | None = None,
) -> dict:
    arq = geom.bundle.arquitectura
    t = geom.bundle.terreno
    h = arq.altura_entrepiso_m
    fr = arquitectura_local_frame(geom.bundle)
    marco_local = {
        "origin": [round(float(fr["origin"][0]), 4), round(float(fr["origin"][1]), 4)],
        "u": [round(float(fr["u"][0]), 6), round(float(fr["u"][1]), 6)],
        "n": [round(float(fr["n"][0]), 6), round(float(fr["n"][1]), 6)],
        "W": float(fr["W"]),
        "D": float(fr["D"]),
        "sistema": fr.get("sistema"),
        "anclaje": fr.get("anclaje"),
        "local_t0": fr.get("local_t0"),
        "local_n0": fr.get("local_n0"),
    }
    for key in ("v1", "v2", "v3", "v4", "t_21", "n_21"):
        if key in fr:
            marco_local[key] = [round(float(fr[key][0]), 4), round(float(fr[key][1]), 4)]
    huella_tipologia = "compacta"
    meta_path = data_dir() / "programa.json"
    if meta_path.is_file():
        try:
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
            huella_tipologia = str((meta.get("huella") or {}).get("tipo") or "compacta")
        except (json.JSONDecodeError, OSError, TypeError):
            pass
    data = {
        "version": 1,
        "proyecto": {
            "nombre": t.proyecto.nombre,
            "ubicacion": t.proyecto.ubicacion,
            "coordenadas": {
                "lat": t.proyecto.latitud,
                "lon": t.proyecto.longitud,
            },
            "npt_m": t.proyecto.npt_sobre_rasante_m,
        },
        "normativa": {
            "sismo": t.sismo.model_dump(),
            "retiros": t.retiros.model_dump(),
            "iprus": t.iprus.model_dump() if t.iprus else None,
        },
        "chaflanes": [
            c.model_dump() for c in geom.bundle.terreno.terreno.chaflanes
        ],
        "terreno": {
            "vertices": _ring(geom.lote.exterior.coords),
            "area_m2": round(geom.lote.area, 2),
            "zona_edificable": _ring(geom.zona_edificable.exterior.coords),
        },
        "implantacion": arq.implantacion.model_dump() if arq.implantacion else None,
        "marco_local": marco_local,
        "edificacion": {
            "mostrar_en_plano": geom.mostrar_edificacion,
            "altura_m": h,
            "proyeccion_segundo_piso": arq.proyeccion_segundo_piso,
            "huella": _ring(geom.huella.exterior.coords)
            if not geom.huella.is_empty
            else [],
            "area_cubierta_m2": round(geom.area_cubierta_m2, 2),
            "cos": round(geom.cos, 4),
            "espesor_muro_m": arq.espesor_muro_m,
            "huella_tipologia": huella_tipologia,
        },
        "lote_aristas": [
            a.model_dump() for a in geom.bundle.terreno.terreno.aristas
        ],
        "ambientes": [
            {
                "id": a.id,
                "nombre": a.nombre,
                "tipo": a.tipo,
                "vertices": _ring(p.exterior.coords),
                "vertices_local_m": global_ring_to_local(
                    geom.bundle, list(p.exterior.coords)[:-1]
                ),
                "area_m2": round(p.area, 2),
                "altura_m": h,
            }
            for a, p in geom.ambientes_cubiertos
        ],
        "areas_exteriores": [
            {
                "id": a.id,
                "nombre": a.nombre,
                "vertices": _ring(p.exterior.coords),
                "area_m2": round(p.area, 2),
            }
            for a, p in geom.areas_exteriores
        ],
        "cerramiento": {
            "altura_m": t.cerramiento.altura_m,
            "perimetro_ml": t.cerramiento.perimetro_ml,
        },
        "cisterna": arq.cisterna.model_dump(),
        "cubierta": arq.cubierta.model_dump(),
        "acabados": arq.acabados.model_dump(),
        "vanos": [v.model_dump() for v in arq.vanos],
        "kickoff_programa": arq.kickoff_programa.model_dump() if arq.kickoff_programa else None,
        "ia_notas": getattr(arq, "ia_notas", None),
        "cuadro_areas": [
            {"id": r.id, "nombre": r.nombre, "tipo": r.tipo, "area_m2": r.area_m2}
            for r in geom.cuadro_areas
        ],
        "solar": {
            "tarde_desde_oeste": True,
            "proteccion_aleero_so_m": arq.alero_proteccion_so_m,
        },
        "presupuesto": presupuesto_data,
        "fases": {
            "estructura": "activo_fase_2",
            "mep": "activo_fase_3",
            "presupuesto_cronograma": "activo_fase_4" if presupuesto_data else "pendiente_fase_4",
            "estudio_ia": "activo",
        },
    }
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    return data
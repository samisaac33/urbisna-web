#!/usr/bin/env python3
"""Pipeline Fase 1 — genera artefactos y sincroniza a public/casa-mama/."""

from __future__ import annotations

import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
sys.path.insert(0, str(SRC))

from core.geometry import ProjectGeometry  # noqa: E402
from core.implantacion import map_program_esquina_p4  # noqa: E402
from core.schema import ProjectBundle  # noqa: E402
from modules import arquitectura_cad, estructura, export_web, mep, presupuesto, ubicacion_solar  # noqa: E402

OUT = ROOT / "output"
PUBLIC = ROOT.parent.parent / "public" / "casa-mama"


def _sync_arquitectura_yaml() -> None:
    import yaml

    cfg = ROOT / "config" / "arquitectura.yaml"
    bundle = ProjectBundle.load()
    mapped = map_program_esquina_p4(bundle)
    with cfg.open(encoding="utf-8") as f:
        arq = yaml.safe_load(f)
    arq["plano"]["nota"] = (
        "Implantación esquina P4 (9.50×5.50 m); retiros: posterior 0.70 m, oeste 1.50 m, "
        "frontal 1.80 m, este 0.00 m; garaje 2 vehículos junto a P2; lavandería pasillo P1–P4."
    )
    arq["implantacion"] = mapped["implantacion"]
    arq["edificacion"] = {"huella_vertices_m": mapped["huella_vertices_m"]}
    arq["ambientes"] = mapped["ambientes"]
    arq["areas_exteriores"] = mapped["areas_exteriores"]
    arq["cisterna"]["centro_m"] = mapped["cisterna_centro_m"]
    arq["vanos"] = mapped["vanos"]
    with cfg.open("w", encoding="utf-8") as f:
        yaml.dump(arq, f, allow_unicode=True, sort_keys=False, default_flow_style=None, width=100)


def main() -> int:
    _sync_arquitectura_yaml()
    bundle = ProjectBundle.load()
    geom = ProjectGeometry(bundle)
    print(f"Terreno: {geom.lote.area:.2f} m² | Cubierta: {geom.area_cubierta_m2:.2f} m² | COS: {geom.cos:.3f}")

    OUT.mkdir(parents=True, exist_ok=True)
    ubi = ubicacion_solar.generate(geom, OUT)
    arq = arquitectura_cad.generate(geom, OUT)
    est = estructura.generate(geom, OUT)
    mep_out = mep.generate(geom, OUT)
    pres = presupuesto.generate(geom, OUT)
    export_web.generate(geom, OUT / "project_data.json", presupuesto_data=pres["data"])

    r = pres["data"]["resumen"]
    print(
        f"Presupuesto Fase 4: Obra Gris ${r['obra_gris_usd']:,.2f} | "
        f"Acabados ${r['acabados_usd']:,.2f} | Directo ${r['costo_directo_usd']:,.2f} | "
        f"Total (+{r['imprevistos_pct']:.0f}% imp.) ${r['total_viabilidad_usd']:,.2f}"
    )

    manifest = {
        "ubicacion": ubi,
        "arquitectura": arq,
        "estructura": est,
        "mep": mep_out,
        "presupuesto": {
            "json": pres["json"],
            "csv": pres["csv"],
            "pdf": pres["pdf"],
        },
        "json": str(OUT / "project_data.json"),
    }
    (OUT / "manifest.json").write_text(
        __import__("json").dumps(manifest, indent=2), encoding="utf-8"
    )

    preserved_mp4: list[tuple[str, bytes]] = []
    if PUBLIC.exists():
        for mp4 in PUBLIC.glob("*.mp4"):
            preserved_mp4.append((mp4.name, mp4.read_bytes()))
        shutil.rmtree(PUBLIC)
    shutil.copytree(OUT, PUBLIC)
    for name, content in preserved_mp4:
        dest = PUBLIC / name
        if not dest.exists():
            dest.write_bytes(content)
    print(f"Artefactos sincronizados → {PUBLIC}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
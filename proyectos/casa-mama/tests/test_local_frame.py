"""Marco local alineado al kickoff y apply IA."""

from __future__ import annotations

from pathlib import Path

import yaml
from shapely.geometry import Polygon

ROOT = Path(__file__).resolve().parents[1]
import sys

sys.path.insert(0, str(ROOT / "src"))

from core.geometry import ProjectGeometry  # noqa: E402
from core.kickoff_implant import map_program_from_kickoff  # noqa: E402
from core.local_frame import global_to_local  # noqa: E402
from core.schema import ProjectBundle  # noqa: E402
from modules.ai_apply import apply_arquitectura_patch  # noqa: E402
from test_kickoff_implant import (  # noqa: E402
    PROGRAM_3,
    _huella_rect,
    _seed_project,
)


def test_kickoff_ambientes_dentro_marco_local(tmp_path, monkeypatch):
    _, cfg = _seed_project(tmp_path, monkeypatch, program=PROGRAM_3)
    bundle = ProjectBundle.load(cfg)
    huella = _huella_rect(bundle, 8.8, 15.2)
    mapped = map_program_from_kickoff(bundle, program=PROGRAM_3, huella=huella)
    w, d = huella["ancho_m"], huella["fondo_m"]
    arq = yaml.safe_load((ROOT / "config" / "arquitectura.yaml").read_text(encoding="utf-8"))
    arq.update(
        {
            "implantacion": mapped["implantacion"],
            "edificacion": {"huella_vertices_m": mapped["huella_vertices_m"]},
            "ambientes": mapped["ambientes"],
            "plano": {"mostrar_edificacion": True},
        }
    )
    (cfg / "arquitectura.yaml").write_text(
        yaml.dump(arq, allow_unicode=True, sort_keys=False), encoding="utf-8"
    )
    bundle2 = ProjectBundle.load(cfg)
    for amb in mapped["ambientes"]:
        locals_ = [global_to_local(bundle2, float(p[0]), float(p[1])) for p in amb["vertices_m"]]
        for lx, ly in locals_:
            assert -0.15 <= lx <= w + 0.15
            assert -0.15 <= ly <= d + 0.15


def test_apply_vertices_locales_dentro_huella(tmp_path, monkeypatch):
    _, cfg = _seed_project(tmp_path, monkeypatch, program=PROGRAM_3)
    bundle = ProjectBundle.load(cfg)
    huella = _huella_rect(bundle, 8.8, 15.2)
    mapped = map_program_from_kickoff(bundle, program=PROGRAM_3, huella=huella)
    arq = yaml.safe_load((ROOT / "template" / "arquitectura.yaml").read_text(encoding="utf-8"))
    arq.update(
        {
            "plano": {"mostrar_edificacion": True},
            "implantacion": mapped["implantacion"],
            "edificacion": {"huella_vertices_m": mapped["huella_vertices_m"]},
            "ambientes": mapped["ambientes"],
            "vanos": mapped.get("vanos") or [],
            "areas_exteriores": mapped.get("areas_exteriores") or [],
        }
    )
    (cfg / "arquitectura.yaml").write_text(
        yaml.dump(arq, allow_unicode=True, sort_keys=False), encoding="utf-8"
    )
    bundle2 = ProjectBundle.load(cfg)
    cocina = next(a for a in mapped["ambientes"] if a["id"] == "cocina")
    local = [[lx, ly] for lx, ly in (global_to_local(bundle2, p[0], p[1]) for p in cocina["vertices_m"])]

    w, d = huella["ancho_m"], huella["fondo_m"]
    bad_patch = {"accion": "test", "ambientes": [{"id": "cocina", "vertices_local_m": local}], "vanos": [], "notas": ""}
    apply_arquitectura_patch(bad_patch, config_dir=cfg)
    ProjectGeometry(ProjectBundle.load(cfg))

    bad_outside = {
        "accion": "test",
        "ambientes": [
            {
                "id": "cocina",
                "vertices_local_m": [
                    [w + 2, 0],
                    [w + 4, 0],
                    [w + 4, 3],
                    [w + 2, 3],
                ],
            }
        ],
        "vanos": [],
        "notas": "",
    }
    apply_arquitectura_patch(bad_outside, config_dir=cfg)
    reloaded = yaml.safe_load((cfg / "arquitectura.yaml").read_text(encoding="utf-8"))
    kept = next(a for a in reloaded["ambientes"] if a["id"] == "cocina")
    assert Polygon(kept["vertices_m"]).area > 0.5


def _write_kickoff_arq(cfg, mapped):
    arq = yaml.safe_load((ROOT / "template" / "arquitectura.yaml").read_text(encoding="utf-8"))
    arq.update(
        {
            "plano": {"mostrar_edificacion": True},
            "implantacion": mapped["implantacion"],
            "edificacion": {"huella_vertices_m": mapped["huella_vertices_m"]},
            "ambientes": mapped["ambientes"],
            "vanos": mapped.get("vanos") or [],
            "areas_exteriores": mapped.get("areas_exteriores") or [],
            "kickoff_programa": {
                "habitaciones": 3,
                "banos": 3,
                "implantados_habitaciones": sum(
                    1 for a in mapped["ambientes"] if str(a.get("id")).startswith("dormitorio")
                ),
                "implantados_banos": sum(
                    1 for a in mapped["ambientes"] if str(a.get("id")).startswith("bano")
                ),
            },
        }
    )
    (cfg / "arquitectura.yaml").write_text(
        yaml.dump(arq, allow_unicode=True, sort_keys=False), encoding="utf-8"
    )


def test_redistribuir_talla_pasillo_si_neon_vacio(tmp_path, monkeypatch):
    _, cfg = _seed_project(tmp_path, monkeypatch, program=PROGRAM_3)
    bundle = ProjectBundle.load(cfg)
    huella = _huella_rect(bundle, 8.8, 15.2)
    mapped = map_program_from_kickoff(bundle, program=PROGRAM_3, huella=huella)
    _write_kickoff_arq(cfg, mapped)
    before = {a["id"] for a in mapped["ambientes"]}
    n_beds = sum(1 for i in before if i.startswith("dormitorio"))
    assert "pasillo" not in before
    apply_arquitectura_patch(
        {
            "accion": "añade pasillo de circulación",
            "ambientes": [],
            "vanos": [],
            "notas": "no atravieses dormitorios",
            "operaciones": [{"tipo": "redistribuir_planta"}],
        },
        config_dir=cfg,
    )
    geom = ProjectGeometry(ProjectBundle.load(cfg))
    ids = {a.id for a, _ in geom.ambientes_cubiertos}
    assert "pasillo" in ids
    assert sum(1 for i in ids if i.startswith("dormitorio")) == n_beds


def test_planta_completa_neon_reemplaza_kickoff(tmp_path, monkeypatch):
    _, cfg = _seed_project(tmp_path, monkeypatch, program=PROGRAM_3)
    bundle = ProjectBundle.load(cfg)
    huella = _huella_rect(bundle, 8.8, 15.2)
    mapped = map_program_from_kickoff(bundle, program=PROGRAM_3, huella=huella)
    _write_kickoff_arq(cfg, mapped)
    w, d = float(huella["ancho_m"]), float(huella["fondo_m"])
    pw = min(1.05, w * 0.14)
    patches = [
        {"id": "cocina", "tipo": "servicio", "vertices_local_m": [[0, 0], [w * 0.38, 0], [w * 0.38, 4.0], [0, 4.0]]},
        {
            "id": "sala_comedor",
            "tipo": "social",
            "vertices_local_m": [[w * 0.38, 0], [w, 0], [w, 4.0], [w * 0.38, 4.0]],
        },
        {
            "id": "pasillo",
            "tipo": "servicio",
            "vertices_local_m": [[0, 4.0], [pw, 4.0], [pw, d], [0, d]],
        },
        {
            "id": "bano_social",
            "tipo": "servicio",
            "vertices_local_m": [[pw, 4.0], [w, 4.0], [w, 6.2], [pw, 6.2]],
        },
        {
            "id": "dormitorio_2",
            "tipo": "habitacion",
            "vertices_local_m": [[pw, 6.2], [w, 6.2], [w, 9.2], [pw, 9.2]],
        },
        {
            "id": "dormitorio_3",
            "tipo": "habitacion",
            "vertices_local_m": [[pw, 9.2], [w, 9.2], [w, 12.0], [pw, 12.0]],
        },
        {
            "id": "dormitorio_master",
            "tipo": "habitacion",
            "vertices_local_m": [[pw, 12.0], [w, 12.0], [w, d], [pw, d]],
        },
        {
            "id": "bano_master",
            "tipo": "servicio",
            "vertices_local_m": [[pw, d - 2.2], [pw + 2.2, d - 2.2], [pw + 2.2, d], [pw, d]],
        },
    ]
    apply_arquitectura_patch(
        {"accion": "redistribuir", "ambientes": patches, "vanos": [], "notas": "planta con pasillo"},
        config_dir=cfg,
    )
    geom = ProjectGeometry(ProjectBundle.load(cfg))
    ids = {a.id for a, _ in geom.ambientes_cubiertos}
    assert "pasillo" in ids
    assert "dormitorio_master" in ids
    assert "sala_comedor" in ids
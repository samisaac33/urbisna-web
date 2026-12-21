import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from core.lote_kickoff import local_xy, ring_area, write_terreno_from_gps  # noqa: E402
from core.schema import ProjectBundle  # noqa: E402


def test_template_yaml_loads():
    from core.geometry import ProjectGeometry

    bundle = ProjectBundle.load(ROOT / "template")
    assert bundle.arquitectura.plano.mostrar_edificacion is False
    assert bundle.terreno.terreno.area_esperada_m2 == 240
    geom = ProjectGeometry(bundle)
    assert geom.lote.area == 240


def test_write_terreno(tmp_path, monkeypatch):
    monkeypatch.setenv("CASA_MAMA_PROJECT_ROOT", str(tmp_path))
    monkeypatch.setenv("CASA_MAMA_DATA_DIR", str(tmp_path / "data"))
    cfg = tmp_path / "config"
    cfg.mkdir()
    shutil.copy2(ROOT / "template" / "arquitectura.yaml", cfg / "arquitectura.yaml")
    pts = [
        (-1.034347, -80.473506),
        (-1.034261, -80.473367),
        (-1.034325, -80.473331),
        (-1.034411, -80.473472),
    ]
    out = write_terreno_from_gps(
        name="Lote prueba",
        points=pts,
        retiros={"frontal_m": 1.8, "lateral_m": 1.5, "posterior_m": 3.0},
        program={"ciudad": "Portoviejo"},
    )
    assert out["n"] == 4
    assert out["area_m2"] > 100
    bundle = ProjectBundle.load(tmp_path / "config")
    assert bundle.terreno.proyecto.nombre == "Lote prueba"
    assert len(bundle.terreno.terreno.vertices_gps) == 4


def test_local_xy_origin():
    xy = local_xy([(-1.03, -80.47), (-1.03, -80.469)])
    assert xy[0] == (0.0, 0.0)
    assert xy[1][0] > 50
    assert abs(xy[1][1]) < 1
    assert ring_area([(0, 0), (20, 0), (20, 12), (0, 12)]) == 240

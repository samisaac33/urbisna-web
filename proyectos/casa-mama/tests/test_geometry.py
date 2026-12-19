"""Pruebas de geometría y pipeline Fase 1."""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src"
sys.path.insert(0, str(SRC))

from core.geometry import ProjectGeometry  # noqa: E402
from core.schema import ProjectBundle  # noqa: E402
from modules import arquitectura_cad, export_web, ubicacion_solar  # noqa: E402


@pytest.fixture
def geom() -> ProjectGeometry:
    return ProjectGeometry(ProjectBundle.load(ROOT / "config"))


def test_terreno_area_gps(geom: ProjectGeometry) -> None:
    assert abs(geom.lote.area - 147.08) < 1.5
    assert geom.lote.is_valid


def test_retiros_cumplidos(geom: ProjectGeometry) -> None:
    assert geom.retiros_cumplidos()


def test_sin_solapamiento_ambientes(geom: ProjectGeometry) -> None:
    if not geom.mostrar_edificacion:
        pytest.skip("Edificación oculta — fase terreno")
    polys = [p for _, p in geom.ambientes_cubiertos]
    for i, pi in enumerate(polys):
        for pj in polys[i + 1 :]:
            assert pi.intersection(pj).area < 0.02


def test_area_cubierta_rango(geom: ProjectGeometry) -> None:
    if not geom.mostrar_edificacion:
        pytest.skip("Edificación oculta — fase terreno")
    ac = geom.area_cubierta_m2
    assert 44.0 <= ac <= 72.0


def test_bano_social_eje_trasero_y_ventana_cocina_este(geom: ProjectGeometry) -> None:
    by_id = {a.id: p for a, p in geom.ambientes_cubiertos}
    # Ambos baños comparten muro húmedo en eje trasero (baño máster junto a medio baño social), separados de la cocina
    assert by_id["bano_social"].distance(by_id["bano_master"]) < 0.05
    assert by_id["bano_social"].distance(by_id["cocina"]) > 1.5
    # Medio baño social sin ducha (2.60 m²) libera +0.50 m al comedor (sala_comedor = 20.83 m²)
    assert by_id["bano_social"].area == pytest.approx(2.60, abs=0.05)
    assert by_id["sala_comedor"].area == pytest.approx(20.83, abs=0.05)
    # Ventana de cocina orientada al este (hacia el garaje), no al frente calle
    vanos_by_id = {v.id: v for v in geom.bundle.arquitectura.vanos}
    assert "ventana_cocina_este" in vanos_by_id
    assert vanos_by_id["ventana_cocina_este"].muro == "este_garaje"
    assert "ventana_cocina_frente" not in vanos_by_id


def test_genera_dxf_pdf_svg_json(geom: ProjectGeometry, tmp_path: Path) -> None:
    out = tmp_path / "out"
    ubicacion_solar.generate(geom, out)
    arq = arquitectura_cad.generate(geom, out)
    json_path = out / "project_data.json"
    export_web.generate(geom, json_path)

    assert (out / "U00_ubicacion_asoleamiento.pdf").is_file()
    assert Path(arq["dxf"]).is_file()
    assert Path(arq["pdf"]).is_file()
    assert Path(arq["svg"]).is_file()
    assert json_path.is_file()
    data = json.loads(json_path.read_text(encoding="utf-8"))
    assert data["edificacion"]["area_cubierta_m2"] == pytest.approx(
        geom.area_cubierta_m2, abs=0.02
    )
    assert data["terreno"]["area_m2"] == pytest.approx(geom.lote.area, rel=0.01)
    assert "marco_local" in data
    assert data["marco_local"]["W"] == pytest.approx(9.5)
    assert data["marco_local"]["D"] == pytest.approx(5.5)


def test_build_all_exit_zero() -> None:
    proc = subprocess.run(
        [sys.executable, str(ROOT / "build_all.py")],
        cwd=ROOT,
        capture_output=True,
        text=True,
        timeout=180,
    )
    assert proc.returncode == 0, proc.stderr + proc.stdout
    pub = ROOT.parent.parent / "public" / "casa-mama" / "project_data.json"
    assert pub.is_file()
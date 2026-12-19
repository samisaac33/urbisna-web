"""Pruebas Fase 4 — Presupuesto preliminar de viabilidad y verificación de cubierta 1 agua."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src"
sys.path.insert(0, str(SRC))

from core.geometry import ProjectGeometry  # noqa: E402
from core.schema import ProjectBundle  # noqa: E402
from modules import presupuesto  # noqa: E402


@pytest.fixture
def geom() -> ProjectGeometry:
    return ProjectGeometry(ProjectBundle.load(ROOT / "config"))


def test_cubierta_una_agua_y_acabados_yaml(geom: ProjectGeometry) -> None:
    cub = geom.bundle.arquitectura.cubierta
    acab = geom.bundle.arquitectura.acabados

    assert cub.aguas == 1
    assert cub.pendiente_pct == pytest.approx(14.0)
    assert cub.alero_frontal_m == pytest.approx(0.80)
    assert cub.direccion_caida == "posterior_4_3"
    assert cub.lado_alto == "frente_2_1"
    assert cub.cielo_raso == "gypsum_toda_la_vivienda"
    assert acab.cielo_raso_alcance == "toda_la_vivienda"
    assert geom.bundle.arquitectura.cisterna.volumen_m3 == pytest.approx(3.0)
    assert "motor" in acab.porton_vehicular.lower()
    assert "red municipal" in acab.agua_residual.lower()
    assert "linderantes" in acab.cerramiento_medianeras.lower()


def test_alturas_libres_habitables_todos_los_ambientes(geom: ProjectGeometry) -> None:
    verif = presupuesto.verificar_alturas_cubierta(geom)

    assert verif["todos_ambientes_cumplen"] is True
    assert verif["alero_posterior_ok"] is True
    assert verif["alero_frontal_ok"] is True
    assert verif["holgura_medianera_posterior_m"] >= 0.20
    assert verif["holgura_frente_calle_m"] >= 0.20
    assert len(verif["ambientes"]) == 6

    for amb in verif["ambientes"]:
        assert amb["cumple_habitable"] is True
        assert amb["altura_cielo_raso_m"] >= 2.40
        assert amb["altura_bajo_estructura_min_m"] >= 2.70
        assert amb["plenum_min_m"] >= 0.15


def test_presupuesto_calculo_y_coherencia(geom: ProjectGeometry) -> None:
    pres = presupuesto.compute_presupuesto(geom)
    r = pres["resumen"]
    by_code = {p["codigo"]: p for p in pres["partidas"]}

    sum_gris = round(sum(p["subtotal_usd"] for p in pres["partidas"] if p["etapa"] == "obra_gris"), 2)
    sum_acab = round(sum(p["subtotal_usd"] for p in pres["partidas"] if p["etapa"] == "acabados"), 2)
    assert r["obra_gris_usd"] == pytest.approx(sum_gris, abs=0.02)
    assert r["acabados_usd"] == pytest.approx(sum_acab, abs=0.02)
    assert r["costo_directo_usd"] == pytest.approx(sum_gris + sum_acab, abs=0.02)
    assert r["total_viabilidad_usd"] == pytest.approx(
        r["costo_directo_usd"] + r["imprevistos_usd"], abs=0.02
    )

    # Cielo raso cubre toda la vivienda (52.25 m²)
    assert by_code["CIE-01"]["cantidad"] == pytest.approx(geom.area_cubierta_m2, abs=0.05)
    # Particiones interiores coherentes con A01 (~15.5 ml × 2.70 - puertas ≈ 34 m²)
    assert 30.0 <= by_code["MAM-02"]["cantidad"] <= 40.0
    # Cerramiento vial nuevo medido en metros lineales netos (26.47 - 6.50 = 19.97 ml)
    assert by_code["MAM-03"]["unidad"] == "ml"
    assert by_code["MAM-03"]["cantidad"] == pytest.approx(19.97, abs=0.2)
    # Enlucido excluye plenum oculto sobre cielo raso (< 2 * MAM-01 + 2 * MAM-02)
    assert by_code["ACA-01"]["cantidad"] < (by_code["MAM-01"]["cantidad"] * 2.0 + by_code["MAM-02"]["cantidad"] * 2.0)
    # 2 medianeras existentes (4→3 y 3→2 ≈ 26.36 ml × 2.20 m ≈ 58 m²) rehabilitadas, sin muro nuevo
    assert by_code["ACA-03"]["cantidad"] == pytest.approx(57.99, abs=0.5)
    # Portón motorizado y red municipal incluidos
    assert by_code["CAR-05"]["cantidad"] == 1.0
    assert "motor" in by_code["CAR-05"]["rubro"].lower()
    assert "red municipal" in by_code["MEP-G03"]["rubro"].lower()


def test_presupuesto_genera_artefactos(geom: ProjectGeometry, tmp_path: Path) -> None:
    res = presupuesto.generate(geom, tmp_path)

    assert Path(res["json"]).is_file()
    assert Path(res["csv"]).is_file()
    assert Path(res["pdf"]).is_file()
    assert Path(res["pdf"]).stat().st_size > 10_000

    loaded = json.loads(Path(res["json"]).read_text(encoding="utf-8"))
    assert loaded["verificacion_cubierta"]["todos_ambientes_cumplen"] is True
    assert loaded["resumen"]["total_viabilidad_usd"] > 0

from __future__ import annotations

import copy
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from core.geometry import ProjectGeometry  # noqa: E402
from core.schema import ProjectBundle  # noqa: E402
from modules.ai_apply import apply_operaciones  # noqa: E402
from modules.arquitectura_cad import _build_wall_solids  # noqa: E402
from core.implantacion import house_local_frame  # noqa: E402


def _load_arq() -> dict:
    with (ROOT / "config" / "arquitectura.yaml").open(encoding="utf-8") as f:
        return yaml.safe_load(f)


def test_quitar_hoja_deja_vano_como_paso() -> None:
    arq = _load_arq()
    apply_operaciones(arq, [{"tipo": "quitar_hoja_puerta", "ids": ["puerta_vestidor"]}])
    vano = next(v for v in arq["vanos"] if v["id"] == "puerta_vestidor")
    assert vano["tipo"] == "paso"
    assert vano["subtipo"] == "hueco"
    assert any(v["id"] == "puerta_vestidor" for v in arq["vanos"])


def test_fusionar_vestidor_en_master_sin_solape(tmp_path: Path) -> None:
    arq = _load_arq()
    apply_operaciones(
        arq,
        [{"tipo": "fusionar_ambientes", "ids": ["vestidor"], "destino_id": "dormitorio_master"}],
    )
    ids = {a["id"] for a in arq["ambientes"]}
    assert "vestidor" not in ids
    assert "dormitorio_master" in ids
    cfg = tmp_path / "config"
    cfg.mkdir()
    (cfg / "terreno.yaml").write_text((ROOT / "config" / "terreno.yaml").read_text(encoding="utf-8"))
    with (cfg / "arquitectura.yaml").open("w", encoding="utf-8") as f:
        yaml.dump(arq, f, allow_unicode=True)
    geom = ProjectGeometry(ProjectBundle.load(cfg))
    assert {a.id for a, _ in geom.ambientes_cubiertos} == {
        "dormitorio_master",
        "bano_master",
        "bano_social",
        "sala_comedor",
        "cocina",
    }


def test_cubrir_estacionamiento() -> None:
    arq = _load_arq()
    assert arq.get("implantacion")
    apply_operaciones(
        arq,
        [
            {
                "tipo": "cubrir_exteriores",
                "ids": ["estacionamiento_suv", "estacionamiento_compacto"],
            }
        ],
    )
    by = {a["id"]: a for a in arq["areas_exteriores"]}
    assert by["estacionamiento_suv"]["cubierta"]
    assert by["estacionamiento_compacto"]["cubierta"]
    assert arq["implantacion"]["fachada_ancho_m"] > 0


def test_cubrir_actualiza_estacionamiento_texto() -> None:
    arq = _load_arq()
    apply_operaciones(
        arq,
        [{"tipo": "cubrir_exteriores", "ids": ["estacionamiento_suv", "estacionamiento_compacto"]}],
    )
    assert "cubierta" in arq["implantacion"]["estacionamiento"].lower()


def test_tabiques_siguen_habitaciones() -> None:
    geom = ProjectGeometry(ProjectBundle.load(ROOT / "config"))
    fr = house_local_frame(geom.bundle)
    walls, _ = _build_wall_solids(geom, fr)
    assert walls
    area = sum(w.area for w in walls)
    assert area > 4.0


def test_fusion_cambia_yaml_ids() -> None:
    arq = copy.deepcopy(_load_arq())
    n_before = len(arq["ambientes"])
    apply_operaciones(arq, [{"tipo": "fusionar_ambientes", "ids": ["vestidor"], "destino_id": "dormitorio_master"}])
    assert len(arq["ambientes"]) == n_before - 1
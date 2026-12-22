import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from core.geometry import ProjectGeometry  # noqa: E402
from core.kickoff_implant import (  # noqa: E402
    apply_mapped_to_yaml,
    implant_kickoff_to_draft,
    map_program_from_kickoff,
    rooms_from_program,
)
from core.lote_kickoff import write_terreno_from_gps  # noqa: E402
from core.schema import ProjectBundle  # noqa: E402

GPS = [
    (-1.034347, -80.473506),
    (-1.034261, -80.473367),
    (-1.034325, -80.473331),
    (-1.034411, -80.473472),
]

PROGRAM = {
    "habitaciones": 2,
    "banos": 2,
    "garaje": "1",
    "garajeTipo": "abierto",
    "dormPrincipalEnsuite": True,
    "salaComedorUnidos": True,
    "cocina": "abierta",
    "lavanderia": True,
    "estudio": False,
    "patioServicio": False,
    "alturaLibreM": 2.45,
    "cubierta": "metalica",
    "pisos": 1,
    "cisterna": True,
}


def _seed_project(tmp_path, monkeypatch, program=None, huella=None):
    monkeypatch.setenv("CASA_MAMA_PROJECT_ROOT", str(tmp_path))
    monkeypatch.setenv("CASA_MAMA_DATA_DIR", str(tmp_path / "data"))
    cfg = tmp_path / "config"
    cfg.mkdir()
    shutil.copy2(ROOT / "template" / "arquitectura.yaml", cfg / "arquitectura.yaml")
    shutil.copy2(ROOT / "template" / "terreno.yaml", cfg / "terreno.yaml")
    out = write_terreno_from_gps(
        name="Lote Álava",
        points=GPS,
        retiros={"frontal_m": 1.8, "lateral_m": 1.5, "posterior_m": 3.0},
        program=program or PROGRAM,
        frente_edge=0,
        huella=huella,
    )
    return out, cfg


def _huella_rect(bundle: ProjectBundle, w=12.0, d=8.0, *, open_garage=True) -> dict:
    """Rectángulo dentro de la zona edificable, alineado al frente."""
    from shapely.geometry import Polygon

    from core.kickoff_implant import street_frame

    fr = street_frame(bundle)
    origin, t, n = fr["origin"], fr["T"], fr["N"]
    zona = Polygon(list(ProjectGeometry(bundle).zona_edificable.exterior.coords))
    zs = list(zona.exterior.coords)
    tn = [
        (
            (p[0] - origin[0]) * t[0] + (p[1] - origin[1]) * t[1],
            (p[0] - origin[0]) * n[0] + (p[1] - origin[1]) * n[1],
        )
        for p in zs
    ]
    t0 = (min(p[0] for p in tn) + max(p[0] for p in tn) - w) / 2
    n_zona = min(p[1] for p in tn) + 0.15
    n0 = n_zona
    corners = [(0, 0), (w, 0), (w, d), (0, d)]
    verts = [
        {
            "x": origin[0] + t[0] * (t0 + u) + n[0] * (n0 + v),
            "y": origin[1] + t[1] * (t0 + u) + n[1] * (n0 + v),
        }
        for u, v in corners
    ]
    return {
        "tipo": "compacta",
        "vertices": verts,
        "ancho_m": w,
        "fondo_m": d,
        "area_m2": w * d,
        "garaje": None
        if not open_garage
        else {
            "cubierto": False,
            "vehiculos": 1,
            "vertices": [
                {
                    "x": origin[0] + t[0] * t0 + n[0] * max(0.2, n0 - 5.2),
                    "y": origin[1] + t[1] * t0 + n[1] * max(0.2, n0 - 5.2),
                },
                {
                    "x": origin[0] + t[0] * (t0 + 3.2) + n[0] * max(0.2, n0 - 5.2),
                    "y": origin[1] + t[1] * (t0 + 3.2) + n[1] * max(0.2, n0 - 5.2),
                },
                {
                    "x": origin[0] + t[0] * (t0 + 3.2) + n[0] * n0,
                    "y": origin[1] + t[1] * (t0 + 3.2) + n[1] * n0,
                },
                {
                    "x": origin[0] + t[0] * t0 + n[0] * n0,
                    "y": origin[1] + t[1] * t0 + n[1] * n0,
                },
            ],
            "ancho_m": 3.2,
            "fondo_m": 5.2,
        },
    }


def test_rooms_from_program_scales():
    rooms = rooms_from_program(PROGRAM, 90)
    ids = {r.id for r in rooms}
    assert "dormitorio_master" in ids
    assert "sala_comedor" in ids
    assert "cocina" in ids
    assert "bano_master" in ids
    assert abs(sum(r.target for r in rooms) - 90) < 8


def test_map_compacta_fills_huella(tmp_path, monkeypatch):
    _seed_project(tmp_path, monkeypatch)
    bundle = ProjectBundle.load(tmp_path / "config")
    # Geometría sin edificación (plantilla)
    assert bundle.arquitectura.plano.mostrar_edificacion is False
    huella = _huella_rect(bundle, 9.5, 6.5)
    mapped = map_program_from_kickoff(bundle, program=PROGRAM, huella=huella)
    assert mapped["implantacion"]["anclaje"] == "kickoff_huella"
    assert len(mapped["ambientes"]) >= 5
    ids = {a["id"] for a in mapped["ambientes"]}
    assert "dormitorio_master" in ids
    assert "sala_comedor" in ids
    assert "cocina" in ids
    vano_ids = {v["id"] for v in mapped["vanos"]}
    assert "puerta_principal" in vano_ids
    assert any(v["tipo"] == "ventana" for v in mapped["vanos"])
    assert any(a["id"].startswith("estacionamiento") for a in mapped["areas_exteriores"])
    apply_mapped_to_yaml(mapped, tmp_path / "config" / "arquitectura.yaml", PROGRAM)
    geom = ProjectGeometry(ProjectBundle.load(tmp_path / "config"))
    assert geom.mostrar_edificacion
    assert geom.area_cubierta_m2 > 20
    assert len(geom.ambientes_cubiertos) >= 4


def test_map_ele_silhouette(tmp_path, monkeypatch):
    _seed_project(tmp_path, monkeypatch)
    bundle = ProjectBundle.load(tmp_path / "config")
    rect = _huella_rect(bundle, 9.0, 6.0, open_garage=False)
    from core.kickoff_implant import street_frame as _sf

    fr = _sf(bundle)
    t, n = fr["T"], fr["N"]
    vs = rect["vertices"]
    w, d = 9.0, 6.0
    p0 = vs[0]
    def pt(u, v):
        return {
            "x": p0["x"] + t[0] * u + n[0] * v,
            "y": p0["y"] + t[1] * u + n[1] * v,
        }

    huella = {
        "tipo": "ele_der",
        "vertices": [pt(0, 0), pt(w, 0), pt(w, d), pt(w - 5, d), pt(w - 5, 4), pt(0, 4)],
        "ancho_m": w,
        "fondo_m": d,
        "area_m2": w * 4 + 5 * (d - 4),
        "garaje": None,
    }
    mapped = map_program_from_kickoff(bundle, program=PROGRAM, huella=huella)
    assert len(mapped["ambientes"]) >= 5
    apply_mapped_to_yaml(mapped, tmp_path / "config" / "arquitectura.yaml", PROGRAM)
    geom = ProjectGeometry(ProjectBundle.load(tmp_path / "config"))
    assert geom.mostrar_edificacion
    assert geom.area_cubierta_m2 > 18
    assert len(geom.ambientes_cubiertos) >= 4


def test_implant_writes_draft_and_a01(tmp_path, monkeypatch):
    _seed_project(tmp_path, monkeypatch)
    bundle = ProjectBundle.load(tmp_path / "config")
    huella = _huella_rect(bundle, 9.5, 6.5)
    # Reescribe programa.json con huella (write_terreno ya corrió)
    prog_path = tmp_path / "data" / "programa.json"
    meta = json.loads(prog_path.read_text(encoding="utf-8"))
    meta["huella"] = huella
    prog_path.write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")
    info = implant_kickoff_to_draft()
    assert info["ok"]
    assert info["n_ambientes"] >= 5
    from modules import draft_arquitectura

    built = draft_arquitectura.build_draft_a01()
    assert built["ok"]
    files = built["files"]
    assert "A01_planta_arquitectonica.svg" in files
    draft_arq = (tmp_path / "data" / "draft_arquitectura" / "config" / "arquitectura.yaml").read_text(
        encoding="utf-8"
    )
    assert "mostrar_edificacion: true" in draft_arq
    assert "kickoff_huella" in draft_arq
    # Oficial sigue oculto hasta promote
    official = ProjectBundle.load(tmp_path / "config")
    assert official.arquitectura.plano.mostrar_edificacion is False

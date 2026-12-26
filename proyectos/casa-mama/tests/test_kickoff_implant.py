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
    _absorb_leftover,
    ensure_pasillo,
    layout_typology,
    map_program_from_kickoff,
    rooms_from_program,
)
from core.lote_kickoff import write_terreno_from_gps  # noqa: E402
from core.schema import ProjectBundle  # noqa: E402

# Lote rectangular ~18×24 m: cabe huella 8.8×15 y programa de 4 dorm. / 4 baños.
_LAT0, _LON0 = -1.0340, -80.4740
_M_LAT, _M_LON = 111_132.0, 111_320.0 * 0.9998
GPS = [
    (_LAT0, _LON0),
    (_LAT0, _LON0 + 18.0 / _M_LON),
    (_LAT0 + 24.0 / _M_LAT, _LON0 + 18.0 / _M_LON),
    (_LAT0 + 24.0 / _M_LAT, _LON0),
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

PROGRAM_3 = {**PROGRAM, "habitaciones": 3, "banos": 3, "areaConstruccionM2": 170}
PROGRAM_4 = {**PROGRAM, "habitaciones": 4, "banos": 4, "areaConstruccionM2": 134}


def _seed_project(tmp_path, monkeypatch, program=None, huella=None):
    monkeypatch.setenv("CASA_MAMA_PROJECT_ROOT", str(tmp_path))
    monkeypatch.setenv("CASA_MAMA_DATA_DIR", str(tmp_path / "data"))
    cfg = tmp_path / "config"
    cfg.mkdir()
    shutil.copy2(ROOT / "template" / "arquitectura.yaml", cfg / "arquitectura.yaml")
    shutil.copy2(ROOT / "template" / "terreno.yaml", cfg / "terreno.yaml")
    out = write_terreno_from_gps(
        name="Lote prueba",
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
    t_lo, t_hi = min(p[0] for p in tn), max(p[0] for p in tn)
    n_lo, n_hi = min(p[1] for p in tn), max(p[1] for p in tn)
    w = min(w, max(3.6, t_hi - t_lo - 0.4))
    d = min(d, max(2.8, n_hi - n_lo - 0.25))
    t0 = (t_lo + t_hi - w) / 2
    n_zona = n_lo + 0.12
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


def test_rooms_from_program_minima():
    rooms = rooms_from_program(PROGRAM, 90)
    by = {r.id: r for r in rooms}
    assert by["dormitorio_master"].target >= 14
    assert by["dormitorio_2"].target >= 10
    assert by["cocina"].target >= 8
    assert "bano_master" in by
    assert "estudio" not in by
    # Áreas mínimas fijas, no treemap al usable
    assert sum(r.target for r in rooms) < 80


def _poly_of(verts) -> "Polygon":
    from shapely.geometry import Polygon

    return Polygon([(v[0], v[1]) for v in verts])


def _min_side(poly) -> float:
    box = poly.minimum_rotated_rectangle
    bx = list(box.exterior.coords)
    e0 = ((bx[1][0] - bx[0][0]) ** 2 + (bx[1][1] - bx[0][1]) ** 2) ** 0.5
    e1 = ((bx[2][0] - bx[1][0]) ** 2 + (bx[2][1] - bx[1][1]) ** 2) ** 0.5
    return min(e0, e1)


def _max_side(poly) -> float:
    box = poly.minimum_rotated_rectangle
    bx = list(box.exterior.coords)
    e0 = ((bx[1][0] - bx[0][0]) ** 2 + (bx[1][1] - bx[0][1]) ** 2) ** 0.5
    e1 = ((bx[2][0] - bx[1][0]) ** 2 + (bx[2][1] - bx[1][1]) ** 2) ** 0.5
    return max(e0, e1)


def test_map_compacta_fills_huella(tmp_path, monkeypatch):
    _seed_project(tmp_path, monkeypatch)
    bundle = ProjectBundle.load(tmp_path / "config")
    # Geometría sin edificación (plantilla)
    assert bundle.arquitectura.plano.mostrar_edificacion is False
    huella = _huella_rect(bundle, 9.5, 6.5)
    mapped = map_program_from_kickoff(bundle, program=PROGRAM, huella=huella)
    assert mapped["implantacion"]["anclaje"] == "kickoff_huella"
    assert len(mapped["ambientes"]) >= 4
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
    by_a = {a["id"]: _poly_of(a["vertices_m"]) for a in mapped["ambientes"]}
    assert by_a["dormitorio_master"].area >= 8
    assert by_a["cocina"].area >= 5
    assert by_a["dormitorio_master"].area >= 8
    assert all(p.area >= 2.2 for p in by_a.values())


def test_map_shell_is_empty_volume(tmp_path, monkeypatch):
    _seed_project(tmp_path, monkeypatch)
    bundle = ProjectBundle.load(tmp_path / "config")
    huella = _huella_rect(bundle, 9.5, 6.5)
    mapped = map_program_from_kickoff(
        bundle, program=PROGRAM, huella=huella, packing="shell"
    )
    ids = {a["id"] for a in mapped["ambientes"]}
    assert "volumen_silueta" in ids
    assert "dormitorio_master" not in ids
    vol = next(a for a in mapped["ambientes"] if a["id"] == "volumen_silueta")
    assert _poly_of(vol["vertices_m"]).area >= 20


def test_map_ele_silhouette(tmp_path, monkeypatch):
    _seed_project(tmp_path, monkeypatch)
    bundle = ProjectBundle.load(tmp_path / "config")
    rect = _huella_rect(bundle, 11.0, 12.5, open_garage=False)
    from core.kickoff_implant import street_frame as _sf

    fr = _sf(bundle)
    t, n = fr["T"], fr["N"]
    vs = rect["vertices"]
    w, d = float(rect["ancho_m"]), float(rect["fondo_m"])
    p0 = vs[0]
    def pt(u, v):
        return {
            "x": p0["x"] + t[0] * u + n[0] * v,
            "y": p0["y"] + t[1] * u + n[1] * v,
        }

    bar = min(4.5, max(3.2, d * 0.36))
    stem_w = min(5.5, max(4.2, w * 0.48))
    huella = {
        "tipo": "ele_der",
        "vertices": (
            [pt(0, 0), pt(w, 0), pt(w, d), pt(w - stem_w, d), pt(w - stem_w, bar), pt(0, bar)]
            if d > bar + 1.2
            else vs
        ),
        "ancho_m": w,
        "fondo_m": d,
        "area_m2": w * bar + stem_w * max(0.0, d - bar) if d > bar + 1.2 else w * d,
        "garaje": None,
    }
    mapped = map_program_from_kickoff(bundle, program=PROGRAM, huella=huella)
    assert len(mapped["ambientes"]) >= 4
    by_a = {a["id"]: _poly_of(a["vertices_m"]) for a in mapped["ambientes"]}
    assert "dormitorio_master" in by_a
    assert by_a["dormitorio_master"].area >= 6
    if "dormitorio_2" in by_a:
        assert by_a["dormitorio_master"].area > by_a["dormitorio_2"].area
    apply_mapped_to_yaml(mapped, tmp_path / "config" / "arquitectura.yaml", PROGRAM)
    geom = ProjectGeometry(ProjectBundle.load(tmp_path / "config"))
    assert geom.mostrar_edificacion
    assert geom.area_cubierta_m2 > 18
    assert len(geom.ambientes_cubiertos) >= 4


def _assert_habitable_beds(by: dict, ids: tuple[str, ...]) -> None:
    for did in ids:
        assert did in by, f"falta {did}"
        assert _min_side(by[did]) >= 2.85
        assert _max_side(by[did]) / _min_side(by[did]) <= 2.55
        assert by[did].area >= 8.0


def test_layout_typology_compacta_casa_mama():
    from shapely.geometry import Polygon

    origin = (0.0, 0.0)
    t_vec, n_vec = (1.0, 0.0), (0.0, 1.0)
    living = Polygon([(0, 0), (9.5, 0), (9.5, 6.5), (0, 6.5)])
    packed = layout_typology(living, origin, t_vec, n_vec, PROGRAM, "compacta")
    by = {s.id: p for s, p in packed}
    assert "dormitorio_2" in by
    assert by["dormitorio_master"].area > by["dormitorio_2"].area
    assert by["dormitorio_master"].area >= 12
    assert by["cocina"].area >= 7
    assert _min_side(by["cocina"]) >= 2.2
    assert _min_side(by["dormitorio_master"]) >= 3.0
    assert all(p.area >= 2.4 for p in by.values())


def test_layout_typology_stem_master_largest():
    from shapely.geometry import Polygon

    origin = (0.0, 0.0)
    t_vec, n_vec = (1.0, 0.0), (0.0, 1.0)
    # Barra 10×4.5 + tallo derecho 5×8
    living = Polygon([(0, 0), (10, 0), (10, 12.5), (5, 12.5), (5, 4.5), (0, 4.5)])
    packed = layout_typology(living, origin, t_vec, n_vec, PROGRAM, "ele_der")
    by = {s.id: p for s, p in packed}
    assert "dormitorio_master" in by
    assert "sala_comedor" in by
    assert "cocina" in by
    assert "dormitorio_2" in by
    assert by["dormitorio_master"].area > by["dormitorio_2"].area
    assert by["dormitorio_master"].area >= 14
    assert by["cocina"].area >= 7
    assert _min_side(by["cocina"]) >= 2.2
    assert _min_side(by["dormitorio_master"]) >= 3.2
    assert _max_side(by["dormitorio_master"]) / _min_side(by["dormitorio_master"]) <= 2.4
    assert _max_side(by["cocina"]) <= 4.3
    # Dormitorios en el tallo (n ≥ barra), no en la franja social
    bar_n = 4.5
    assert by["dormitorio_master"].centroid.y >= bar_n
    assert by["dormitorio_2"].centroid.y >= bar_n
    assert by["sala_comedor"].centroid.y < bar_n
    assert all(p.area >= 2.4 for p in by.values())


def test_layout_compacta_honors_three_bedrooms():
    from shapely.geometry import Polygon

    origin = (0.0, 0.0)
    t_vec, n_vec = (1.0, 0.0), (0.0, 1.0)
    living = Polygon([(0, 0), (8.8, 0), (8.8, 15.2), (0, 15.2)])
    packed = layout_typology(living, origin, t_vec, n_vec, PROGRAM_3, "compacta")
    by = {s.id: p for s, p in packed}
    assert "pasillo" in by
    assert by["pasillo"].area >= 5.0
    _assert_habitable_beds(by, ("dormitorio_master", "dormitorio_2", "dormitorio_3"))
    baths = [k for k in by if k.startswith("bano")]
    assert len(baths) >= 2
    assert "sala_comedor" in by
    assert "cocina" in by
    assert by["dormitorio_master"].area > by["dormitorio_2"].area
    assert by["dormitorio_master"].area > by["dormitorio_3"].area
    assert _max_side(by["cocina"]) <= 4.6
    assert by["dormitorio_master"].centroid.y > by["sala_comedor"].centroid.y
    assert by["dormitorio_2"].centroid.y > by["sala_comedor"].centroid.y


def test_layout_compacta_honors_four_bedrooms():
    from shapely.geometry import Polygon
    from shapely.ops import unary_union

    origin = (0.0, 0.0)
    t_vec, n_vec = (1.0, 0.0), (0.0, 1.0)
    living = Polygon([(0, 0), (8.8, 0), (8.8, 15.2), (0, 15.2)])
    packed = layout_typology(living, origin, t_vec, n_vec, PROGRAM_4, "compacta")
    packed = ensure_pasillo(packed, huella=living, origin=origin, t=t_vec, n=n_vec)
    packed = _absorb_leftover(living, packed, origin, t_vec, n_vec)
    by = {s.id: p for s, p in packed}
    for did in ("dormitorio_master", "dormitorio_2", "dormitorio_3", "dormitorio_4"):
        assert did in by, f"falta {did}"
        assert by[did].area >= 8.0
        assert _min_side(by[did]) >= 2.55
    baths = [k for k in by if k.startswith("bano")]
    assert len(baths) >= 4
    assert "pasillo" in by
    fill = unary_union(list(by.values())).area / living.area
    assert fill >= 0.90


def test_layout_ele_honors_three_bedrooms():
    from shapely.geometry import Polygon

    origin = (0.0, 0.0)
    t_vec, n_vec = (1.0, 0.0), (0.0, 1.0)
    # Barra 11×4.2 + tallo derecho 6.4×10.5
    living = Polygon([(0, 0), (11, 0), (11, 14.7), (4.6, 14.7), (4.6, 4.2), (0, 4.2)])
    packed = layout_typology(living, origin, t_vec, n_vec, PROGRAM_3, "ele_der")
    by = {s.id: p for s, p in packed}
    _assert_habitable_beds(by, ("dormitorio_master", "dormitorio_2", "dormitorio_3"))
    baths = [k for k in by if k.startswith("bano")]
    assert len(baths) >= 2
    assert "sala_comedor" in by
    assert "cocina" in by
    assert by["dormitorio_master"].area > by["dormitorio_2"].area
    assert _max_side(by["cocina"]) <= 4.6
    bar_n = 4.2
    assert by["dormitorio_master"].centroid.y >= bar_n
    assert by["dormitorio_2"].centroid.y >= bar_n
    assert by["dormitorio_3"].centroid.y >= bar_n
    assert by["sala_comedor"].centroid.y < bar_n


def test_map_compacta_three_bedrooms_writes_programa(tmp_path, monkeypatch):
    # Lote rectangular ~14×32 m (cualquier proyecto profundo, no un caso concreto).
    import math

    lat0, lon0 = -1.0340, -80.4740
    m_lat, m_lon = 111_132.0, 111_320.0 * math.cos(lat0 * math.pi / 180.0)
    deep_gps = [
        (lat0, lon0),
        (lat0, lon0 + 14.0 / m_lon),
        (lat0 + 32.0 / m_lat, lon0 + 14.0 / m_lon),
        (lat0 + 32.0 / m_lat, lon0),
    ]
    monkeypatch.setenv("CASA_MAMA_PROJECT_ROOT", str(tmp_path))
    monkeypatch.setenv("CASA_MAMA_DATA_DIR", str(tmp_path / "data"))
    cfg = tmp_path / "config"
    cfg.mkdir()
    shutil.copy2(ROOT / "template" / "arquitectura.yaml", cfg / "arquitectura.yaml")
    shutil.copy2(ROOT / "template" / "terreno.yaml", cfg / "terreno.yaml")
    write_terreno_from_gps(
        name="Lote profundo",
        points=deep_gps,
        retiros={"frontal_m": 3.0, "lateral_m": 1.0, "posterior_m": 2.0},
        program=PROGRAM_3,
        frente_edge=0,
    )
    bundle = ProjectBundle.load(tmp_path / "config")
    huella = _huella_rect(bundle, 8.8, 15.2)
    assert huella["fondo_m"] >= 12.0
    mapped = map_program_from_kickoff(bundle, program=PROGRAM_3, huella=huella)
    ids = {a["id"] for a in mapped["ambientes"]}
    assert {"dormitorio_master", "dormitorio_2", "dormitorio_3"} <= ids
    assert "pasillo" in ids
    pas = _poly_of(next(a for a in mapped["ambientes"] if a["id"] == "pasillo")["vertices_m"])
    for vid in mapped["vanos"]:
        if not str(vid.get("id", "")).startswith("puerta_dormitorio"):
            continue
        from shapely.geometry import Point

        door = (
            (vid["posicion_m"][0] + vid["hasta_m"][0]) / 2,
            (vid["posicion_m"][1] + vid["hasta_m"][1]) / 2,
        )
        assert pas.boundary.distance(Point(door)) < 0.25, vid["id"]
    apply_mapped_to_yaml(mapped, tmp_path / "config" / "arquitectura.yaml", PROGRAM_3)
    loaded = ProjectBundle.load(tmp_path / "config")
    kp = loaded.arquitectura.kickoff_programa
    assert kp is not None
    assert kp.habitaciones == 3
    assert kp.banos == 3
    assert kp.implantados_habitaciones == 3
    assert kp.implantados_banos >= 2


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
    assert info["n_ambientes"] >= 4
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


def test_sheet_scale_fits_any_lote_bbox():
    from shapely.geometry import Polygon

    from modules.arquitectura_cad import DRAW_H_MM, DRAW_W_MM, _mm_per_m, sheet_scale_for_lote

    small = Polygon([(0, 0), (12, 0), (12, 10), (0, 10)])
    assert sheet_scale_for_lote(small) == 50

    # Lote largo rotado: el AABB supera 23.5×19.8 m → escala más chica que 1:50
    import math

    ang = math.radians(40)
    c, s = math.cos(ang), math.sin(ang)
    w, d = 13.4, 21.0
    corners = [(0, 0), (w, 0), (w, d), (0, d)]
    rot = Polygon([(x * c - y * s, x * s + y * c) for x, y in corners])
    den = sheet_scale_for_lote(rot)
    assert den >= 75
    mm = _mm_per_m(den)
    minx, miny, maxx, maxy = rot.bounds
    assert (maxx - minx) + 3.6 <= DRAW_W_MM / mm + 1e-6
    assert (maxy - miny) + 3.6 <= DRAW_H_MM / mm + 1e-6

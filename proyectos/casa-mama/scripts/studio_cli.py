#!/usr/bin/env python3
"""CLI para Estudio IA: validar, aplicar JSON de disciplina y regenerar artefactos."""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

CODE_ROOT = Path(__file__).resolve().parents[1]
SRC = CODE_ROOT / "src"
sys.path.insert(0, str(SRC))

from core.geometry import ProjectGeometry  # noqa: E402
from core.project_paths import data_dir, output_dir, project_root, public_dir  # noqa: E402
from core.schema import ProjectBundle  # noqa: E402
from modules import arquitectura_cad, estructura, export_web, mep, presupuesto, ubicacion_solar  # noqa: E402

ROOT = project_root()
DATA = data_dir()
STATE_PATH = DATA / "discipline_state.json"
OUT = output_dir()
PUBLIC = public_dir()


def _load_state() -> dict:
    if STATE_PATH.is_file():
        return json.loads(STATE_PATH.read_text(encoding="utf-8"))
    return {"version": 1}


def _save_state(st: dict) -> None:
    DATA.mkdir(parents=True, exist_ok=True)
    STATE_PATH.write_text(json.dumps(st, ensure_ascii=False, indent=2), encoding="utf-8")


def cmd_verify(_: argparse.Namespace) -> int:
    bundle = ProjectBundle.load()
    geom = ProjectGeometry(bundle)
    alerts: list[dict] = []
    from modules import coordinacion  # noqa: WPS433

    alerts.extend(estructura.verify(geom))
    alerts.extend(mep.verify_electrico(geom))
    alerts.extend(mep.verify_hidrosanitario(geom))
    alerts.extend(coordinacion.verify(geom))
    from modules.planta_gate import verify as verify_planta  # noqa: WPS433

    alerts.extend(verify_planta(geom))
    geom_ok = True
    try:
        geom.retiros_cumplidos()
    except ValueError as e:
        geom_ok = False
        alerts.append({"disciplina": "arquitectonico", "nivel": "error", "mensaje": str(e)})
    if geom_ok and not geom.retiros_cumplidos():
        alerts.append(
            {
                "disciplina": "arquitectonico",
                "nivel": "error",
                "mensaje": "Huella fuera de zona edificable / retiros",
            }
        )
    print(json.dumps({"ok": len(alerts) == 0, "alertas": alerts}, ensure_ascii=False))
    return 0


def cmd_apply(args: argparse.Namespace) -> int:
    payload = json.loads(Path(args.json).read_text(encoding="utf-8"))
    discipline = args.discipline
    st = _load_state()
    st.setdefault(discipline, {})["ultima_ia"] = payload
    _save_state(st)

    if discipline == "arquitectonico":
        from modules.ai_apply import apply_arquitectura_patch  # noqa: E402

        apply_arquitectura_patch(payload)
    elif discipline == "estructural":
        estructura.apply_ai_json(payload)
    elif discipline == "electrico":
        mep.apply_electrico_json(payload)
    elif discipline == "hidrosanitario":
        mep.apply_hidrosanitario_json(payload)
    elif discipline == "presupuesto":
        pass

    _save_state(st)
    print(json.dumps({"ok": True, "discipline": discipline}, ensure_ascii=False))
    return 0


def cmd_draft_arch(args: argparse.Namespace) -> int:
    from modules import draft_arquitectura  # noqa: E402

    action = args.draft_action
    if action == "reset":
        draft_arquitectura.reset_draft()
        print(json.dumps({"ok": True, "action": "reset"}, ensure_ascii=False))
        return 0
    if action == "discard":
        draft_arquitectura.discard_draft()
        print(json.dumps({"ok": True, "action": "discard"}, ensure_ascii=False))
        return 0
    if action == "status":
        print(json.dumps(draft_arquitectura.draft_status(), ensure_ascii=False))
        return 0
    if action == "apply":
        payload = json.loads(Path(args.json).read_text(encoding="utf-8"))
        draft_arquitectura.apply_draft_payload(payload)
        print(json.dumps({"ok": True, "action": "apply"}, ensure_ascii=False))
        return 0
    if action == "build":
        out = draft_arquitectura.build_draft_a01()
        print(json.dumps(out, ensure_ascii=False))
        return 0
    if action == "verify":
        print(json.dumps(draft_arquitectura.verify_draft(), ensure_ascii=False))
        return 0
    if action == "promote":
        draft_arquitectura.promote_draft_to_official()
        print(json.dumps({"ok": True, "action": "promote"}, ensure_ascii=False))
        return 0
    if action == "pack":
        from core.kickoff_implant import implant_kickoff_to_draft  # noqa: E402

        implant = implant_kickoff_to_draft(packing="rooms")
        built = draft_arquitectura.build_draft_a01()
        print(
            json.dumps(
                {"ok": True, "action": "pack", "implant": implant, "files": built.get("files")},
                ensure_ascii=False,
            )
        )
        return 0
    print(json.dumps({"ok": False, "error": "acción draft desconocida"}, ensure_ascii=False))
    return 1


def cmd_lote(args: argparse.Namespace) -> int:
    from core.lote_kickoff import write_terreno_from_gps  # noqa: E402

    payload = json.loads(Path(args.json).read_text(encoding="utf-8"))
    verts = payload.get("vertices") or []
    points = [(float(p["lat"]), float(p["lon"])) for p in verts]
    fe = payload.get("frente_edge")
    fe2 = payload.get("frente2_edge")
    out = write_terreno_from_gps(
        name=str(payload.get("name") or "Proyecto"),
        points=points,
        retiros=payload.get("retiros") or {},
        program=payload.get("program"),
        frente_edge=int(fe) if fe is not None else None,
        frente2_edge=int(fe2) if fe2 is not None else None,
        huella=payload.get("huella"),
    )
    if payload.get("implant_draft"):
        from core.kickoff_implant import implant_kickoff_to_draft  # noqa: E402
        from modules import draft_arquitectura  # noqa: E402

        implant = implant_kickoff_to_draft(packing="rooms")
        built = draft_arquitectura.build_draft_a01()
        ver = draft_arquitectura.verify_draft()
        out["implant"] = implant
        out["draft"] = {
            "ok": True,
            "files": built.get("files"),
            "area_cubierta_m2": built.get("area_cubierta_m2"),
            "alertas": ver.get("alertas") or [],
            "draft": True,
            "draftReady": True,
        }
    print(json.dumps(out, ensure_ascii=False))
    return 0


def _expand_scopes(scope_arg: str) -> set[str]:
    raw = {s.strip().lower() for s in scope_arg.split(",") if s.strip()}
    if not raw or "all" in raw:
        return {"all"}
    expanded: set[str] = set()
    for s in raw:
        if s in ("arquitectonico", "a01"):
            expanded.add("a01")
        elif s in ("estructural", "e01", "e02"):
            expanded.add("estructural")
        elif s in ("electrico", "el01"):
            expanded.add("electrico")
        elif s in ("hidrosanitario", "hs01"):
            expanded.add("hidrosanitario")
        elif s in ("presupuesto", "p01"):
            expanded.add("presupuesto")
        elif s in ("u00", "ubicacion"):
            expanded.add("u00")
        elif s == "project_data":
            expanded.add("project_data")
        else:
            expanded.add(s)
    return expanded


def _copy_outfile_to_public(name: str) -> None:
    import shutil

    src = OUT / name
    if src.is_file():
        PUBLIC.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, PUBLIC / name)


def cmd_build(args: argparse.Namespace) -> int:
    import shutil

    scopes = _expand_scopes(args.scope or "all")
    bundle = ProjectBundle.load()
    geom = ProjectGeometry(bundle)
    OUT.mkdir(parents=True, exist_ok=True)

    pres_data: dict | None = None
    generated_files: list[str] = []

    if scopes == {"all"} or "presupuesto" in scopes or "project_data" in scopes:
        pres = presupuesto.generate(geom, OUT)
        pres_data = pres["data"]
        generated_files.extend(
            [
                "P01_presupuesto_viabilidad.pdf",
                "P01_presupuesto_viabilidad.csv",
                "planilla_hierros.xlsx",
            ]
        )

    if scopes == {"all"} or "u00" in scopes:
        ubicacion_solar.generate(geom, OUT)
        generated_files.extend(
            ["U00_ubicacion_asoleamiento.pdf", "U00_ubicacion_asoleamiento.png"]
        )

    if scopes == {"all"} or "a01" in scopes:
        arquitectura_cad.generate(geom, OUT)
        generated_files.extend(
            [
                "A01_planta_arquitectonica.svg",
                "A01_planta_arquitectonica.pdf",
                "A01_planta_arquitectonica.dxf",
                "A01_planta_arquitectonica.png",
            ]
        )

    if scopes == {"all"} or "estructural" in scopes:
        estructura.generate(geom, OUT)
        generated_files.extend(
            [
                "E01_cimentacion.svg",
                "E01_cimentacion.pdf",
                "E01_cimentacion.dxf",
                "E02_estructura_cubierta.svg",
                "E02_estructura_cubierta.pdf",
                "E02_estructura_cubierta.dxf",
            ]
        )

    if scopes == {"all"} or "electrico" in scopes or "hidrosanitario" in scopes:
        mep.generate(geom, OUT)
        if scopes == {"all"} or "electrico" in scopes:
            generated_files.extend(
                ["EL01_electrico.svg", "EL01_electrico.pdf", "EL01_electrico.dxf"]
            )
        if scopes == {"all"} or "hidrosanitario" in scopes:
            generated_files.extend(
                ["HS01_hidrosanitario.svg", "HS01_hidrosanitario.pdf", "HS01_hidrosanitario.dxf"]
            )

    if scopes == {"all"} or "project_data" in scopes:
        if pres_data is None:
            pres = presupuesto.generate(geom, OUT)
            pres_data = pres["data"]
        export_web.generate(geom, OUT / "project_data.json", presupuesto_data=pres_data)
        generated_files.append("project_data.json")

    preserved: list[tuple[str, bytes]] = []
    if scopes == {"all"}:
        if PUBLIC.exists():
            for mp4 in PUBLIC.glob("*.mp4"):
                preserved.append((mp4.name, mp4.read_bytes()))
            shutil.rmtree(PUBLIC)
        shutil.copytree(OUT, PUBLIC)
        for name, content in preserved:
            dest = PUBLIC / name
            if not dest.exists():
                dest.write_bytes(content)
    else:
        PUBLIC.mkdir(parents=True, exist_ok=True)
        for mp4 in PUBLIC.glob("*.mp4"):
            preserved.append((mp4.name, mp4.read_bytes()))
        for fname in generated_files:
            _copy_outfile_to_public(fname)
        for name, content in preserved:
            dest = PUBLIC / name
            if not dest.exists():
                dest.write_bytes(content)
    print(
        json.dumps(
            {
                "ok": True,
                "scopes": sorted(scopes),
                "public": str(PUBLIC),
                "area_cubierta_m2": geom.area_cubierta_m2,
            },
            ensure_ascii=False,
        )
    )
    return 0


def main() -> int:
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("verify")
    ap = sub.add_parser("apply")
    ap.add_argument("--discipline", required=True)
    ap.add_argument("--json", required=True)
    bp = sub.add_parser("build")
    bp.add_argument("--scope", default="all")
    dp = sub.add_parser("draft-arch")
    dp.add_argument(
        "draft_action",
        choices=("reset", "apply", "build", "verify", "promote", "discard", "status", "pack"),
    )
    dp.add_argument("--json", default="")
    lp = sub.add_parser("lote")
    lp.add_argument("--json", required=True)
    args = p.parse_args()
    if args.cmd == "verify":
        return cmd_verify(args)
    if args.cmd == "apply":
        return cmd_apply(args)
    if args.cmd == "build":
        return cmd_build(args)
    if args.cmd == "draft-arch":
        return cmd_draft_arch(args)
    if args.cmd == "lote":
        return cmd_lote(args)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
#!/usr/bin/env python3
"""CLI para Estudio IA: validar, aplicar JSON de disciplina y regenerar artefactos."""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src"
sys.path.insert(0, str(SRC))

from core.geometry import ProjectGeometry  # noqa: E402
from core.schema import ProjectBundle  # noqa: E402
from modules import arquitectura_cad, estructura, export_web, mep, presupuesto  # noqa: E402

DATA = ROOT / "data"
STATE_PATH = DATA / "discipline_state.json"
OUT = ROOT / "output"
PUBLIC = Path(
    os.environ.get(
        "CASA_MAMA_PUBLIC_DIR",
        str(ROOT.parent.parent / "public" / "casa-mama"),
    )
)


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
    alerts.extend(estructura.verify(geom))
    alerts.extend(mep.verify_electrico(geom))
    alerts.extend(mep.verify_hidrosanitario(geom))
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
    print(json.dumps({"ok": False, "error": "acción draft desconocida"}, ensure_ascii=False))
    return 1


def cmd_build(args: argparse.Namespace) -> int:
    import shutil

    bundle = ProjectBundle.load()
    geom = ProjectGeometry(bundle)
    OUT.mkdir(parents=True, exist_ok=True)
    pres = presupuesto.generate(geom, OUT)
    arquitectura_cad.generate(geom, OUT)
    estructura.generate(geom, OUT)
    mep.generate(geom, OUT)
    export_web.generate(geom, OUT / "project_data.json", presupuesto_data=pres["data"])

    preserved: list[tuple[str, bytes]] = []
    if PUBLIC.exists():
        for mp4 in PUBLIC.glob("*.mp4"):
            preserved.append((mp4.name, mp4.read_bytes()))
        shutil.rmtree(PUBLIC)
    shutil.copytree(OUT, PUBLIC)
    for name, content in preserved:
        dest = PUBLIC / name
        if not dest.exists():
            dest.write_bytes(content)

    scopes = args.scope.split(",") if args.scope else ["all"]
    print(
        json.dumps(
            {
                "ok": True,
                "scopes": scopes,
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
        choices=("reset", "apply", "build", "verify", "promote", "discard", "status"),
    )
    dp.add_argument("--json", default="")
    args = p.parse_args()
    if args.cmd == "verify":
        return cmd_verify(args)
    if args.cmd == "apply":
        return cmd_apply(args)
    if args.cmd == "build":
        return cmd_build(args)
    if args.cmd == "draft-arch":
        return cmd_draft_arch(args)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
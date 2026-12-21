import os
from pathlib import Path

ROOT = Path(os.environ.get("CASA_MAMA_ROOT", Path(__file__).resolve().parents[1]))
DATA = Path(os.environ.get("CASA_MAMA_DATA_DIR", "/data/casa-mama"))
PUBLIC = Path(
    os.environ.get(
        "CASA_MAMA_PUBLIC_DIR",
        str(DATA / "public"),
    )
)
SNAPSHOTS = DATA / "snapshots"

TRACKED = [
    "config/arquitectura.yaml",
    "config/estructura.yaml",
    "config/mep.yaml",
    "data/discipline_state.json",
]
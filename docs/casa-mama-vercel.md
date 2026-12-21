# Casa Mamá Estudio IA en Vercel

## Problema

Las funciones serverless montan el repo en `/var/task` (solo lectura). El ledger, tope, snapshots, parches YAML y `public/casa-mama` generados en runtime deben usar almacenamiento escribible.

## Comportamiento actual

- En **Vercel** (`VERCEL=1`): workspace en `/tmp/casa-mama-ws`, datos de costo en `/tmp/casa-mama-data`, artefactos en `/tmp/casa-mama-public`.
- **GET** `/api/admin/casa-mama/static/...` sirve artefactos (auth admin) desde runtime o desde el bundle estático.
- Opcional: `SUPABASE_SERVICE_ROLE_KEY` + bucket **`casa-mama-runtime`** (privado) para persistir `ai_budget.json` y `ai_cost_ledger.json` entre invocaciones.

## Variables en Vercel

| Variable | Recomendación |
|----------|----------------|
| `GEMINI_API_KEY` | Obligatoria para IA real (sin `AI_MOCK=1`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Opcional, persistencia de costos |
| `CASA_MAMA_PYTHON` | Necesaria si el runtime no trae Python con dependencias |

> Vercel **no incluye** por defecto el motor Python (`shapely`, `ezdxf`, etc.). Sin un intérprete configurado o un worker externo, Gemini puede responder pero **apply/build** fallará con un mensaje explícito.

## Local

Sin cambios: escribe en `proyectos/casa-mama/data/` y `public/casa-mama/` como antes.
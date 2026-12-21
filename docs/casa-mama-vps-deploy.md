# Desplegar motor Casa Mamá en VPS (Hetzner)

**DNS:** `studio.urbisna.com` → IP del VPS (registro A en Vercel Domains).

## 1. En el VPS (SSH como root)

```bash
apt-get update && apt-get install -y git docker.io docker-compose-plugin
systemctl enable --now docker
```

```bash
git clone https://github.com/samisaac33/urbisna-web.git
cd urbisna-web/proyectos/casa-mama/deploy
cp .env.example .env
nano .env   # STUDIO_API_SECRET + STUDIO_DOMAIN
```

Genera secreto (en tu PC o en el VPS):

```bash
openssl rand -hex 32
```

Pon el mismo valor en:

- VPS `.env` → `STUDIO_API_SECRET=...`
- Vercel → `CASA_MAMA_STUDIO_SECRET=...`

```bash
docker compose build
docker compose up -d
docker compose logs -f
```

Prueba:

```bash
curl -s https://studio.urbisna.com/health
```

## 2. En Vercel (proyecto urbisna-platform)

| Variable | Valor |
|----------|--------|
| `CASA_MAMA_STUDIO_API_URL` | `https://studio.urbisna.com` |
| `CASA_MAMA_STUDIO_SECRET` | mismo que `STUDIO_API_SECRET` |

### Borrador arquitectónico (A01)

Tras desplegar cambios nuevos en el repo, reconstruya la imagen Docker en el VPS (`docker compose build studio && docker compose up -d`).

La IA arquitectónica escribe en **`/v1/draft/arquitectura/*`** sin tocar el config oficial hasta **promote**. Artefactos de borrador: `GET /v1/artifacts/drafts/arquitectura/A01_planta_arquitectonica.svg`.
| `GEMINI_API_KEY` | clave Google |

Redeploy **Production**.

## 3. Probar

`/admin/estudio` → dashboard de proyectos → `/admin/estudio/casa-mama` (o un clon). `/admin/casa-mama` redirige al mismo sitio.

Los clones viven en `/data/projects` (plantilla **genérica**: pestañas + motor, sin planos de Casa Mamá). Tras cambios: `git pull` y `docker compose build studio && docker compose up -d`.

## Actualizar tras cambios en Git

```bash
cd urbisna-web && git pull
cd proyectos/casa-mama/deploy
docker compose build --no-cache studio
docker compose up -d
```
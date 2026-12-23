/** Instrucción y aceptación del retoque Neon sobre la planta base Python. */

import {
  SILHOUETTE_LABEL,
  canonicalSilhouette,
  type SilhouetteId,
} from '@/lib/casa-mama/loteSketch';

const MIN_INTERIOR_FILL = 0.9;
const MIN_BED_M2 = 7.5;
const MIN_BATH_M2 = 2.4;
const SKIP_AREA_IDS = new Set(['volumen_silueta', 'garaje', 'parqueo']);

type KickoffCtx = {
  ambientes: Array<{ id?: string; area_m2?: number }>;
  kickoff: { habitaciones?: number; banos?: number };
  footprintM2: number;
  tipologiaLabel: string | null;
};

function ringArea(verts: unknown): number {
  if (!Array.isArray(verts) || verts.length < 3) return 0;
  let a = 0;
  for (let i = 0; i < verts.length; i++) {
    const p = verts[i] as { x?: number; y?: number } | number[];
    const q = verts[(i + 1) % verts.length] as { x?: number; y?: number } | number[];
    const x1 = Array.isArray(p) ? Number(p[0]) : Number(p.x);
    const y1 = Array.isArray(p) ? Number(p[1]) : Number(p.y);
    const x2 = Array.isArray(q) ? Number(q[0]) : Number(q.x);
    const y2 = Array.isArray(q) ? Number(q[1]) : Number(q.y);
    if (![x1, y1, x2, y2].every(Number.isFinite)) return 0;
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
}

function parseKickoffContext(projectContextJson: string): KickoffCtx | null {
  try {
    const d = JSON.parse(projectContextJson) as {
      ambientes?: Array<{ id?: string; area_m2?: number }>;
      arquitectura?: {
        ambientes?: Array<{ id?: string; area_m2?: number }>;
        kickoff_programa?: { habitaciones?: number; banos?: number };
        edificacion?: {
          area_cubierta_m2?: number;
          huella_tipologia?: string;
          huella?: unknown;
        };
      };
      kickoff_programa?: { habitaciones?: number; banos?: number };
      edificacion?: {
        area_cubierta_m2?: number;
        huella_tipologia?: string;
        huella?: unknown;
      };
      marco_local?: { W?: number; D?: number };
    };
    const arq = d.arquitectura;
    const ambs = arq?.ambientes ?? d.ambientes ?? [];
    const kickoff = arq?.kickoff_programa ?? d.kickoff_programa ?? {};
    const ed = arq?.edificacion ?? d.edificacion ?? {};
    const marco = d.marco_local;
    const huellaM2 = ringArea(ed.huella);
    const marcoM2 =
      Number(marco?.W) > 0 && Number(marco?.D) > 0 ? Number(marco!.W) * Number(marco!.D) : 0;
    const footprintM2 = huellaM2 || marcoM2;
    const rawTipo = ed.huella_tipologia;
    const canon = canonicalSilhouette(rawTipo as SilhouetteId | string | null);
    const tipologiaLabel = canon ? SILHOUETTE_LABEL[canon] : null;
    return { ambientes: ambs, kickoff, footprintM2, tipologiaLabel };
  } catch {
    return null;
  }
}

export function firstDraftInstruction(projectContextJson: string): string {
  const ctx = parseKickoffContext(projectContextJson);
  const nHab = Math.max(1, Number(ctx?.kickoff.habitaciones) || 2);
  const nBan = Math.max(1, Number(ctx?.kickoff.banos) || 2);
  const beds = Array.from({ length: nHab }, (_, i) =>
    i === 0 ? 'dormitorio_master' : `dormitorio_${i + 1}`,
  ).join(', ');
  const parts = [
    'RETOQUE DE PLANTA BASE. La imagen ya tiene tabiques Python válidos. y=0 es el frente.',
    'Ajusta proporciones y adyacencias. NO quites recintos. NO dejes huecos en la huella.',
  ];
  if (ctx?.tipologiaLabel && ctx.tipologiaLabel !== 'Compacta') {
    parts.push(
      `Tipología ${ctx.tipologiaLabel}: respeta el contorno exterior de la huella en la imagen (no la conviertas en un rectángulo simple).`,
    );
  }
  parts.push(
    `Conserva la planta completa: ${nHab} dormitorios (${beds}); ${nBan} baños (bano_social, bano_master, …); sala_comedor; cocina junto a sala; pasillo ≥ 0.90 m (dormitorios no enfilados, puertas al pasillo); baño social desde el estar o el pasillo junto al estar.`,
    'COORDINACIÓN: ningún recinto social/dormitorio con luz libre > 5 m (NEC-SE-VIVIENDA; preferible ≤ 4 m). Núcleo húmedo agrupado. No muevas la cisterna al fondo: va al frente (vía).',
    'NO cambies la huella ni el recuento. accion: primer_borrador. operaciones: [{tipo:"redistribuir_planta"}]. No dejes ambientes vacío.',
  );
  return parts.join(' ');
}

export function neonLayoutAccepted(projectContextJson: string): boolean {
  const ctx = parseKickoffContext(projectContextJson);
  if (!ctx) return false;

  const ids = ctx.ambientes.map((a) => String(a.id || ''));
  if (ids.includes('volumen_silueta')) return false;

  const needHab = Math.max(1, Number(ctx.kickoff.habitaciones) || 1);
  const needBan = Math.max(1, Number(ctx.kickoff.banos) || 1);
  const beds = ctx.ambientes.filter((a) => String(a.id || '').startsWith('dormitorio'));
  const baths = ctx.ambientes.filter((a) => String(a.id || '').startsWith('bano'));

  if (beds.length < needHab) return false;
  if (baths.length < needBan) return false;
  if (needHab >= 2 && !ids.includes('pasillo')) return false;
  if (!ids.some((i) => i === 'sala_comedor' || i === 'sala')) return false;
  if (!ids.includes('cocina')) return false;
  if (beds.some((a) => (Number(a.area_m2) || 0) < MIN_BED_M2)) return false;
  if (baths.some((a) => (Number(a.area_m2) || 0) < MIN_BATH_M2)) return false;

  if (ctx.footprintM2 > 1) {
    let interior = 0;
    for (const a of ctx.ambientes) {
      const id = String(a.id || '');
      if (SKIP_AREA_IDS.has(id)) continue;
      interior += Number(a.area_m2) || 0;
    }
    if (interior / ctx.footprintM2 < MIN_INTERIOR_FILL) return false;
  }

  return true;
}

export function programaGateFailed(
  alertas: Array<{ codigo?: string; nivel?: string }> | undefined,
): boolean {
  return (alertas ?? []).some(
    (a) => a.nivel === 'error' && String(a.codigo || '').startsWith('PROGRAMA_'),
  );
}

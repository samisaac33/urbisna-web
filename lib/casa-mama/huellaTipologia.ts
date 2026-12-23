/** Tipología de huella (kickoff) para prompts Gemini. */

import {
  SILHOUETTE_LABEL,
  canonicalSilhouette,
  type SilhouetteId,
} from '@/lib/casa-mama/loteSketch';

export function huellaTipologiaRaw(projectContextJson: string): string | null {
  try {
    const d = JSON.parse(projectContextJson) as {
      edificacion?: { huella_tipologia?: string };
      arquitectura?: { edificacion?: { huella_tipologia?: string } };
    };
    return (
      d.edificacion?.huella_tipologia ??
      d.arquitectura?.edificacion?.huella_tipologia ??
      null
    );
  } catch {
    return null;
  }
}

export function huellaTipologiaId(projectContextJson: string): SilhouetteId | null {
  return canonicalSilhouette(huellaTipologiaRaw(projectContextJson));
}

/** Bloques de texto para el prompt (vacío si compacta o desconocida). */
export function tipologiaPromptBlocks(projectContextJson: string): string[] {
  const canon = huellaTipologiaId(projectContextJson);
  if (!canon || canon === 'compacta') return [];
  const label = SILHOUETTE_LABEL[canon];
  return [
    'TIPOLOGIA_HUELLA:',
    `${canon} (${label}). Tabiques interiores solo dentro del polígono de la huella en la lámina; no sustituyas la forma por un rectángulo simple si la silueta es en L, U o C.`,
  ];
}
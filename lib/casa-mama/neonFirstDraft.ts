/** Instrucción y aceptación del primer borrador (Neon dibuja; Python legaliza). */

export function firstDraftInstruction(projectContextJson: string): string {
  let nHab = 2;
  let nBan = 2;
  try {
    const d = JSON.parse(projectContextJson) as {
      kickoff_programa?: { habitaciones?: number; banos?: number };
      arquitectura?: { kickoff_programa?: { habitaciones?: number; banos?: number } };
    };
    const kp = d.arquitectura?.kickoff_programa ?? d.kickoff_programa;
    if (kp?.habitaciones) nHab = kp.habitaciones;
    if (kp?.banos) nBan = kp.banos;
  } catch {
    /* defaults */
  }
  const beds = Array.from({ length: nHab }, (_, i) =>
    i === 0 ? 'dormitorio_master' : `dormitorio_${i + 1}`,
  ).join(', ');
  return [
    'PRIMER BORRADOR. La imagen es lote + huella VACÍA (sin tabiques interiores). y=0 es el frente.',
    `Dibuja planta completa en vertices_local_m que llenen [0,W]×[0,D]: ${nHab} dormitorios (${beds}); ${nBan} baños (bano_social, bano_master, …); sala_comedor; cocina junto a sala; pasillo ≥ 0.90 m (dormitorios no enfilados, puertas al pasillo); baño social desde el estar o el pasillo junto al estar.`,
    'NO cambies la huella ni el recuento. accion: primer_borrador. operaciones: [{tipo:"redistribuir_planta"}]. No dejes ambientes vacío.',
  ].join(' ');
}

export function neonLayoutAccepted(projectContextJson: string): boolean {
  try {
    const d = JSON.parse(projectContextJson) as {
      ambientes?: Array<{ id?: string }>;
      arquitectura?: {
        ambientes?: Array<{ id?: string }>;
        kickoff_programa?: { habitaciones?: number };
      };
      kickoff_programa?: { habitaciones?: number };
    };
    const ambs = d.arquitectura?.ambientes ?? d.ambientes ?? [];
    const ids = ambs.map((a) => String(a.id || ''));
    const beds = ids.filter((i) => i.startsWith('dormitorio')).length;
    const kp = d.arquitectura?.kickoff_programa ?? d.kickoff_programa;
    const need = Math.max(1, Number(kp?.habitaciones) || 1);
    if (ids.includes('volumen_silueta') && beds < 2) return false;
    if (beds < Math.min(2, need) && need >= 2) return false;
    if (beds < 1) return false;
    return ids.some((i) => i === 'sala_comedor' || i === 'sala' || i === 'cocina');
  } catch {
    return false;
  }
}

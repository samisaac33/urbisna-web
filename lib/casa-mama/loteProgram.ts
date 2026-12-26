export type LoteProgram = {
  estructura: 'hormigon' | 'metalica';
  pisos: number;
  habitaciones: number;
  banos: number;
  areaConstruccionM2: number;
  garaje: 'no' | '1' | '2';
  cubierta: 'metalica' | 'teja' | 'losa';
  uso: 'vivienda' | 'mixto';
  ciudad: string;
  acceso: 'una_calle' | 'esquinero';
  estilo: 'contemporaneo' | 'costa' | 'minimalista';
  notas: string;
  pendiente: 'plano' | 'suave' | 'fuerte';
  garajeTipo: 'cubierto' | 'abierto' | 'ninguno';
  dormPrincipalEnsuite: boolean;
  estudio: boolean;
  salaComedorUnidos: boolean;
  cocina: 'abierta' | 'cerrada';
  lavanderia: boolean;
  patioServicio: boolean;
  terraza: boolean;
  piscina: boolean;
  escalera: 'recta' | 'L' | 'caracol' | 'na';
  accesoSeparado: boolean;
  dormitoriosOrientacion: 'E' | 'N' | 'indiferente';
  ventilacionCruzada: boolean;
  alturaLibreM: number;
  cisterna: boolean;
  tanqueElevado: boolean;
  cosMaxPct: number | null;
  cusMax: number | null;
  alturaMaxPisos: number | null;
  colindantes: string;
  cerramientoFrente: 'muro' | 'reja' | 'mixto';
};

export const DEFAULT_PROGRAM: LoteProgram = {
  estructura: 'hormigon',
  pisos: 1,
  habitaciones: 2,
  banos: 2,
  areaConstruccionM2: 90,
  garaje: '1',
  cubierta: 'metalica',
  uso: 'vivienda',
  ciudad: 'Portoviejo, Manabí',
  acceso: 'una_calle',
  estilo: 'contemporaneo',
  notas: '',
  pendiente: 'plano',
  garajeTipo: 'cubierto',
  dormPrincipalEnsuite: true,
  estudio: false,
  salaComedorUnidos: true,
  cocina: 'abierta',
  lavanderia: true,
  patioServicio: true,
  terraza: false,
  piscina: false,
  escalera: 'na',
  accesoSeparado: false,
  dormitoriosOrientacion: 'indiferente',
  ventilacionCruzada: true,
  alturaLibreM: 2.45,
  cisterna: true,
  tanqueElevado: false,
  cosMaxPct: null,
  cusMax: null,
  alturaMaxPisos: null,
  colindantes: '',
  cerramientoFrente: 'reja',
};

export function mergeProgram(partial?: Partial<LoteProgram> | null): LoteProgram {
  return { ...DEFAULT_PROGRAM, ...(partial ?? {}) };
}

/** Área de huella orientativa según recintos (sin depender del m² objetivo). */
export function estimatedFootprintM2(
  program: Pick<LoteProgram, 'habitaciones' | 'banos' | 'estudio' | 'lavanderia'>,
): number {
  const beds = Math.max(1, program.habitaciones);
  const baths = Math.max(1, program.banos);
  let area = 30 + 12 * Math.max(0, beds - 1) + baths * 3.2 + 4;
  if (program.estudio) area += 9;
  if (program.lavanderia) area += 3.5;
  if (beds >= 2) area += 7;
  return area;
}

/** Área de huella por piso para propuestas/silueta (m² objetivo vs programa). */
export function proposalTargetArea(program: LoteProgram): number {
  const perFloor = program.areaConstruccionM2 / Math.max(1, program.pisos);
  return Math.max(perFloor, estimatedFootprintM2(program) * 0.92);
}

/** Token para recalcular geometría al editar cualquier campo del programa. */
export function programHuellaSyncToken(program: LoteProgram): string {
  return JSON.stringify(program);
}

const SPATIAL_PROGRAM_KEYS: (keyof LoteProgram)[] = [
  'pisos',
  'habitaciones',
  'banos',
  'areaConstruccionM2',
  'garaje',
  'garajeTipo',
  'estudio',
  'lavanderia',
  'acceso',
];

/** Campos del programa que afectan huella, siluetas o garaje en el kickoff. */
export function programSpatialSyncToken(program: LoteProgram): string {
  const pick: Record<string, unknown> = {};
  for (const k of SPATIAL_PROGRAM_KEYS) {
    pick[k] = program[k];
  }
  return JSON.stringify(pick);
}

/**
 * Al subir recintos, eleva m² construcción en proporción para que la huella
 * se redimensione en vivo aunque el usuario ya tuviera un objetivo alto.
 */
export function applyRoomDrivenConstructionM2(prev: LoteProgram, next: LoteProgram): LoteProgram {
  const prevEst = estimatedFootprintM2(prev);
  const nextEst = estimatedFootprintM2(next);
  if (nextEst <= prevEst + 0.01) return next;
  const pisos = Math.max(1, next.pisos);
  const perFloor = next.areaConstruccionM2 / pisos;
  const delta = nextEst - prevEst;
  const minPerFloor = Math.max(nextEst, perFloor + delta);
  const areaConstruccionM2 = Math.max(next.areaConstruccionM2, Math.ceil(minPerFloor * pisos));
  if (areaConstruccionM2 === next.areaConstruccionM2) return next;
  return { ...next, areaConstruccionM2 };
}

export type LoteRetiros = { frontal_m: number; lateral_m: number; posterior_m: number };

export type KickoffHuella = {
  tipo: string;
  vertices: { x: number; y: number }[];
  ancho_m: number;
  fondo_m: number;
  area_m2: number;
  garaje?: {
    cubierto: boolean;
    vehiculos: number;
    vertices: { x: number; y: number }[];
    ancho_m: number;
    fondo_m: number;
  } | null;
};

export function compileKickoffInstruction(params: {
  name: string;
  areaM2: number;
  n: number;
  program: LoteProgram;
  retiros: LoteRetiros;
  frente?: { desde: number; hasta: number; rumbo?: string } | null;
  frente2?: { desde: number; hasta: number; rumbo?: string } | null;
  cos?: number;
  cus?: number;
  huella?: KickoffHuella | null;
}): string {
  const p = params.program;
  const garaje =
    p.garaje === 'no'
      ? 'sin garaje'
      : `${p.garajeTipo === 'abierto' ? 'estacionamiento abierto' : 'garaje cubierto'} para ${p.garaje} vehículo(s)`;
  const extra = p.notas.trim() ? `\nNotas del usuario: ${p.notas.trim()}` : '';
  const frenteTxt = params.frente
    ? `Frente a calle: arista ${params.frente.desde}→${params.frente.hasta}${params.frente.rumbo ? ` (rumbo ${params.frente.rumbo})` : ''}.`
    : 'Frente a calle: no marcado.';
  const frente2Txt = params.frente2
    ? `Segundo frente (esquinero): arista ${params.frente2.desde}→${params.frente2.hasta}${params.frente2.rumbo ? ` (rumbo ${params.frente2.rumbo})` : ''}.`
    : '';
  const ratios =
    params.cos != null && params.cus != null
      ? `COS huella ≈ ${(params.cos * 100).toFixed(0)}%. CUS ≈ ${(params.cus * 100).toFixed(1)}%.`
      : '';
  return [
    `Kickoff de proyecto nuevo «${params.name}».`,
    `Lote de ${params.areaM2.toFixed(1)} m² con ${params.n} vértices GPS ya grabados en terreno.yaml (sistema local X este / Y norte).`,
    frenteTxt,
    frente2Txt,
    `Uso: ${p.uso === 'vivienda' ? 'vivienda unifamiliar' : 'uso mixto'}. Ciudad: ${p.ciudad}.`,
    `Acceso: ${p.acceso === 'esquinero' ? 'lote esquinero (dos frentes)' : 'un frente a calle'}. Pendiente: ${p.pendiente}.`,
    `Estructura: ${p.estructura === 'hormigon' ? 'hormigón armado (pórticos NEC-15)' : 'estructura metálica'}.`,
    `${p.pisos} piso(s). ${p.habitaciones} dormitorio(s). ${p.banos} baño(s). Área construida objetivo ≈ ${p.areaConstruccionM2} m².`,
    ratios,
    `${garaje}. Cubierta ${p.cubierta}. Estilo ${p.estilo}. Cerramiento al frente: ${p.cerramientoFrente}.`,
    compileAdvanced(p),
    `Retiros mínimos: frontal ${params.retiros.frontal_m} m, laterales ${params.retiros.lateral_m} m, posterior ${params.retiros.posterior_m} m.`,
    huellaTxt(params.huella),
    'Implantar la vivienda DENTRO de la zona edificable, alineada al FRENTE marcado. El acceso peatonal y vehicular sale a ese frente.',
    'No copies la distribución de Casa Mamá; diseña de cero según este programa.',
    extra,
  ]
    .filter(Boolean)
    .join(' ');
}

function huellaTxt(h?: KickoffHuella | null): string {
  if (!h?.vertices?.length) {
    return 'Huella: el usuario no eligió silueta; no uses un rectángulo genérico, varía el contorno (compacta, L, U, C o barra).';
  }
  const verts = h.vertices
    .map((p) => `(${p.x.toFixed(2)}, ${p.y.toFixed(2)})`)
    .join(', ');
  let gTxt = '';
  if (h.garaje?.vertices?.length) {
    const gv = h.garaje.vertices.map((p) => `(${p.x.toFixed(2)}, ${p.y.toFixed(2)})`).join(', ');
    gTxt = ` Garaje ${h.garaje.cubierto ? 'CUBIERTO' : 'ABIERTO'} para ${h.garaje.vehiculos} vehículo(s), ${h.garaje.ancho_m.toFixed(2)} × ${h.garaje.fondo_m.toFixed(2)} m. IMPLANTA esta bahía al FRENTE (X este / Y norte): [${gv}]. El acceso vehicular entra por ese módulo.`;
  }
  return `Huella ELEGIDA por el usuario, tipo «${h.tipo}», ${h.ancho_m.toFixed(2)} × ${h.fondo_m.toFixed(2)} m, ${h.area_m2.toFixed(1)} m². IMPLANTA exactamente este polígono en coordenadas locales X este / Y norte (metros): [${verts}]. No lo sustituyas por un cuadrado ni un rectángulo distinto.${gTxt}`;
}

function compileAdvanced(p: LoteProgram): string {
  const bits: string[] = [];
  if (p.dormPrincipalEnsuite) bits.push('dormitorio principal con baño privado');
  bits.push(p.salaComedorUnidos ? 'sala-comedor integrados' : 'sala y comedor separados');
  bits.push(`cocina ${p.cocina}`);
  if (p.estudio) bits.push('estudio/oficina');
  if (p.lavanderia) bits.push('lavandería');
  if (p.patioServicio) bits.push('patio de servicio');
  if (p.terraza) bits.push('terraza');
  if (p.piscina) bits.push('piscina');
  if (p.pisos > 1 && p.escalera !== 'na') bits.push(`escalera ${p.escalera}`);
  if (p.accesoSeparado) bits.push('accesos peatonal y vehicular separados');
  if (p.dormitoriosOrientacion !== 'indiferente') {
    bits.push(`dormitorios orientados al ${p.dormitoriosOrientacion === 'E' ? 'este' : 'norte'}`);
  }
  if (p.ventilacionCruzada) bits.push('ventilación cruzada');
  bits.push(`altura libre ${p.alturaLibreM} m`);
  if (p.cisterna) bits.push('cisterna');
  if (p.tanqueElevado) bits.push('tanque elevado');
  if (p.cosMaxPct != null) bits.push(`COS municipal máx. ${p.cosMaxPct}%`);
  if (p.cusMax != null) bits.push(`CUS municipal máx. ${p.cusMax}`);
  if (p.alturaMaxPisos != null) bits.push(`altura máx. ${p.alturaMaxPisos} pisos`);
  if (p.colindantes.trim()) bits.push(`colindantes: ${p.colindantes.trim()}`);
  return bits.length ? `Programa avanzado: ${bits.join('; ')}.` : '';
}

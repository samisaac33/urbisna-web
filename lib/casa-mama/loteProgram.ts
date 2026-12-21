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
};

export function compileKickoffInstruction(params: {
  name: string;
  areaM2: number;
  n: number;
  program: LoteProgram;
  retiros: { frontal_m: number; lateral_m: number; posterior_m: number };
}): string {
  const p = params.program;
  const garaje =
    p.garaje === 'no'
      ? 'sin garaje'
      : p.garaje === '1'
        ? 'garaje para 1 vehículo'
        : 'garaje para 2 vehículos';
  const extra = p.notas.trim() ? `\nNotas del usuario: ${p.notas.trim()}` : '';
  return [
    `Kickoff de proyecto nuevo «${params.name}».`,
    `Lote de ${params.areaM2.toFixed(1)} m² con ${params.n} vértices GPS ya grabados en terreno.yaml (sistema local X este / Y norte).`,
    `Uso: ${p.uso === 'vivienda' ? 'vivienda unifamiliar' : 'uso mixto'}. Ciudad: ${p.ciudad}.`,
    `Acceso: ${p.acceso === 'esquinero' ? 'lote esquinero (dos frentes)' : 'un frente a calle'}.`,
    `Estructura: ${p.estructura === 'hormigon' ? 'hormigón armado (pórticos NEC-15)' : 'estructura metálica'}.`,
    `${p.pisos} piso(s). ${p.habitaciones} dormitorio(s). ${p.banos} baño(s). Área construida objetivo ≈ ${p.areaConstruccionM2} m².`,
    `${garaje}. Cubierta ${p.cubierta}. Estilo ${p.estilo}.`,
    `Retiros: frontal ${params.retiros.frontal_m} m, laterales ${params.retiros.lateral_m} m, posterior ${params.retiros.posterior_m} m.`,
    'Implantar la vivienda DENTRO de la zona edificable. Generar planta arquitectónica inicial (ambientes, vanos, huella) coherente con el lote.',
    'No copies la distribución de Casa Mamá; diseña de cero según este programa.',
    extra,
  ]
    .filter(Boolean)
    .join(' ');
}

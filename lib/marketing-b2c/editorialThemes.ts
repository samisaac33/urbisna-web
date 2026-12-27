import type { EditorialTheme } from '@/lib/marketing-b2c/types';

export const THEME_CATALOG: EditorialTheme[] = [
  {
    id: 'propiedad_destacada',
    group: 'producto',
    label: 'Propiedad destacada',
    commercialAngle: 'Inmueble estrella del catálogo con propuesta de valor clara',
  },
  {
    id: 'piso_reformado',
    group: 'producto',
    label: 'Piso reformado',
    commercialAngle: 'Listo para entrar a vivir, acabados y distribución',
  },
  {
    id: 'obra_nueva',
    group: 'producto',
    label: 'Obra nueva',
    commercialAngle: 'Promoción en construcción o entrega inmediata',
  },
  {
    id: 'chalet',
    group: 'producto',
    label: 'Chalet / casa',
    commercialAngle: 'Vivienda unifamiliar, jardín y privacidad',
  },
  {
    id: 'local_comercial',
    group: 'producto',
    label: 'Local comercial',
    commercialAngle: 'Ubicación, afluencia y potencial de negocio',
  },
  {
    id: 'barrio_lifestyle',
    group: 'zona',
    label: 'Barrio y lifestyle',
    commercialAngle: 'Vivir en el barrio: ambiente, vecindario, rutina',
  },
  {
    id: 'servicios_cercanos',
    group: 'zona',
    label: 'Servicios cercanos',
    commercialAngle: 'Comercio, salud y servicios a poca distancia',
  },
  {
    id: 'transporte',
    group: 'zona',
    label: 'Transporte y conexión',
    commercialAngle: 'Movilidad, accesos y tiempo al centro',
  },
  {
    id: 'colegios',
    group: 'zona',
    label: 'Colegios y familia',
    commercialAngle: 'Entorno educativo y seguridad para niños',
  },
  {
    id: 'ocio_zona',
    group: 'zona',
    label: 'Ocio y zona',
    commercialAngle: 'Restaurantes, playa, parques y tiempo libre',
  },
  {
    id: 'primera_vivienda',
    group: 'ocasion',
    label: 'Primera vivienda',
    commercialAngle: 'Primer hogar, guía y tranquilidad en el proceso',
  },
  {
    id: 'ampliar_familia',
    group: 'ocasion',
    label: 'Ampliar familia',
    commercialAngle: 'Más metros, habitaciones y barrio familiar',
  },
  {
    id: 'jubilacion',
    group: 'ocasion',
    label: 'Jubilación',
    commercialAngle: 'Confort, accesibilidad y bajo mantenimiento',
  },
  {
    id: 'inversion_renta',
    group: 'ocasion',
    label: 'Inversión rentable',
    commercialAngle: 'Renta, plusvalía y números claros',
  },
  {
    id: 'alquiler',
    group: 'ocasion',
    label: 'Alquiler',
    commercialAngle: 'Opciones de arrendamiento sin sorpresas',
  },
  {
    id: 'visita_guiada',
    group: 'servicio',
    label: 'Visita guiada',
    commercialAngle: 'Cómo preparamos y acompañamos la visita',
  },
  {
    id: 'tasacion',
    group: 'servicio',
    label: 'Tasación',
    commercialAngle: 'Valor real de mercado con criterio profesional',
  },
  {
    id: 'financiacion',
    group: 'servicio',
    label: 'Hipoteca y financiación',
    commercialAngle: 'Orientación en crédito y cuotas',
  },
  {
    id: 'llave_en_mano',
    group: 'servicio',
    label: 'Trámite llave en mano',
    commercialAngle: 'Acompañamiento legal y administrativo',
  },
  {
    id: 'testimonio',
    group: 'confianza',
    label: 'Testimonio comprador',
    commercialAngle: 'Historia real de cliente satisfecho',
  },
  {
    id: 'equipo_agente',
    group: 'confianza',
    label: 'Equipo y agente',
    commercialAngle: 'Quién te acompaña y expertise local',
  },
  {
    id: 'experiencia',
    group: 'confianza',
    label: 'Años de experiencia',
    commercialAngle: 'Trayectoria y conocimiento del mercado',
  },
  {
    id: 'caso_exito',
    group: 'confianza',
    label: 'Caso de éxito',
    commercialAngle: 'Operación cerrada: antes / durante / después',
  },
  {
    id: 'open_house',
    group: 'conversion',
    label: 'Open house',
    commercialAngle: 'Jornada puertas abiertas con fecha y CTA',
  },
  {
    id: 'promo_honorarios',
    group: 'conversion',
    label: 'Promo honorarios',
    commercialAngle: 'Oferta comercial limitada en tiempo',
  },
  {
    id: 'ultimas_unidades',
    group: 'conversion',
    label: 'Últimas unidades',
    commercialAngle: 'Escasez y urgencia honesta',
  },
  {
    id: 'cta_whatsapp',
    group: 'conversion',
    label: 'CTA WhatsApp / DM',
    commercialAngle: 'Contacto directo sin fricción',
  },
  {
    id: 'inicio_curso',
    group: 'temporada',
    label: 'Inicio de curso',
    commercialAngle: 'Mudanza y barrios familiares en septiembre',
  },
  {
    id: 'verano_segunda_residencia',
    group: 'temporada',
    label: 'Verano / segunda residencia',
    commercialAngle: 'Costa, descanso e inversión estacional',
  },
  {
    id: 'fin_de_ano',
    group: 'temporada',
    label: 'Fin de año',
    commercialAngle: 'Cierre de año y planes para el siguiente',
  },
];

export const THEME_BY_ID = new Map(THEME_CATALOG.map((t) => [t.id, t]));

/** Orden fijo de tema comercial por día del programa (30 días). */
export const THIRTY_DAY_THEME_SCHEDULE: string[] = [
  'propiedad_destacada',
  'barrio_lifestyle',
  'primera_vivienda',
  'visita_guiada',
  'testimonio',
  'open_house',
  'piso_reformado',
  'servicios_cercanos',
  'ampliar_familia',
  'tasacion',
  'equipo_agente',
  'promo_honorarios',
  'obra_nueva',
  'transporte',
  'inversion_renta',
  'financiacion',
  'experiencia',
  'ultimas_unidades',
  'chalet',
  'colegios',
  'jubilacion',
  'llave_en_mano',
  'caso_exito',
  'cta_whatsapp',
  'local_comercial',
  'ocio_zona',
  'alquiler',
  'inicio_curso',
  'verano_segunda_residencia',
  'fin_de_ano',
];

export function resolveProgramThemeForDay(dayIndex: number): EditorialTheme {
  const clamped = Math.max(0, dayIndex);
  const id =
    clamped < THIRTY_DAY_THEME_SCHEDULE.length
      ? THIRTY_DAY_THEME_SCHEDULE[clamped]
      : THEME_CATALOG[clamped % THEME_CATALOG.length].id;
  return THEME_BY_ID.get(id) ?? THEME_CATALOG[0];
}
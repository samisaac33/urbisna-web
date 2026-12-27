import { resolveProgramThemeForDay } from '@/lib/marketing-b2c/editorialThemes';
import { feedStyleForSlot } from '@/lib/marketing-b2c/feedDesignStyles';
import type {
  ContentPillar,
  EditorialGoal,
  ProgramSlot,
  SlotKind,
} from '@/lib/marketing-b2c/types';

const FEED_TIMES = ['10:00', '13:00', '18:00'] as const;
const STORY_TIME = '11:30';
const REEL_TIME = '20:00';

function addDaysUtc(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function seasonalHintForDate(dateIso: string): string | undefined {
  const month = Number(dateIso.slice(5, 7));
  if (month === 9) return 'Inicio de curso escolar — familias y mudanzas';
  if (month >= 6 && month <= 8) return 'Temporada costa / verano — segunda residencia';
  if (month === 12 || month === 1) return 'Fin e inicio de año — proyectos y cierre';
  if (month === 2 || month === 3) return 'Feria y temporada alta inmobiliaria';
  return undefined;
}

function pillarForKind(
  kind: SlotKind,
  feedIndex: number | undefined,
  themeGroupPillar: ContentPillar,
): ContentPillar {
  if (kind === 'feed') {
    if (feedIndex === 0) return themeGroupPillar === 'producto' ? 'producto' : 'producto';
    if (feedIndex === 1) return 'educativo';
    return 'conversion';
  }
  if (kind === 'story') return 'prueba_social';
  return 'conversion';
}

function goalForSlot(kind: SlotKind, feedIndex: number | undefined): EditorialGoal {
  if (kind === 'story') return 'alcance';
  if (kind === 'reel') return 'conversion';
  if (feedIndex === 0) return 'alcance';
  if (feedIndex === 1) return 'autoridad';
  return 'conversion';
}

function themeGroupToPillar(group: string): ContentPillar {
  switch (group) {
    case 'producto':
      return 'producto';
    case 'temporada':
      return 'temporada';
    case 'conversion':
      return 'conversion';
    case 'confianza':
      return 'prueba_social';
    default:
      return 'educativo';
  }
}

const FEED_ANGLES = [
  'Plano protagonista del inmueble o escena exterior',
  'Detalle lifestyle (interior, luz, distribución)',
  'Dato o beneficio en composición distinta (mapa, iconos, cifra)',
] as const;

const VERTICAL_ANGLES: Record<Exclude<SlotKind, 'feed'>, string> = {
  story: 'Frame vertical dinámico, texto breve superpuesto, sensación behind-the-scenes',
  reel: 'Portada reel 9:16: gancho visual fuerte, titular grande, sin video',
};

export function defaultProgramStartIso(): string {
  const env = process.env.MARKETING_PROGRAM_START_ISO?.trim();
  if (env && /^\d{4}-\d{2}-\d{2}$/.test(env)) return env;
  return new Date().toISOString().slice(0, 10);
}

export function resolveHighlightTarget(
  dayIndex: number,
  themeId: string,
  propertyIds: number[],
): string {
  const theme = resolveProgramThemeForDay(dayIndex);
  if (theme.group === 'producto' && propertyIds.length > 0) {
    const pid = propertyIds[dayIndex % propertyIds.length];
    return `property:${pid}`;
  }
  return `theme:${themeId}`;
}

export function buildProgramSlots(params: {
  programStartIso: string;
  days?: number;
  propertyIds?: number[];
}): ProgramSlot[] {
  const days = params.days ?? 30;
  const propertyIds = params.propertyIds ?? [];
  const slots: ProgramSlot[] = [];

  for (let dayIndex = 0; dayIndex < days; dayIndex++) {
    const dateIso = addDaysUtc(params.programStartIso, dayIndex);
    const theme = resolveProgramThemeForDay(dayIndex);
    const highlightTarget = resolveHighlightTarget(dayIndex, theme.id, propertyIds);
    const seasonalHint = seasonalHintForDate(dateIso);
    const basePillar = themeGroupToPillar(theme.group);

    for (const feedIndex of [0, 1, 2] as const) {
      slots.push({
        id: `d${dayIndex}-feed${feedIndex}`,
        dateIso,
        dayIndex,
        kind: 'feed',
        feedIndex,
        pillar: pillarForKind('feed', feedIndex, basePillar),
        editorialGoal: goalForSlot('feed', feedIndex),
        highlightTarget,
        feedDesignStyle: feedStyleForSlot(dayIndex, feedIndex),
        aspectRatio: '4:5',
        title: `${theme.label} — Feed ${feedIndex + 1}`,
        angle: `${theme.commercialAngle}. ${FEED_ANGLES[feedIndex]}`,
        seasonalHint,
        suggestedPublishTime: FEED_TIMES[feedIndex],
        status: 'draft',
      });
    }

    for (const kind of ['story', 'reel'] as const) {
      slots.push({
        id: `d${dayIndex}-${kind}`,
        dateIso,
        dayIndex,
        kind,
        pillar: pillarForKind(kind, undefined, basePillar),
        editorialGoal: goalForSlot(kind, undefined),
        highlightTarget,
        aspectRatio: '9:16',
        title: `${theme.label} — ${kind === 'story' ? 'Historia' : 'Portada reel'}`,
        angle: `${theme.commercialAngle}. ${VERTICAL_ANGLES[kind]}`,
        seasonalHint,
        suggestedPublishTime: kind === 'story' ? STORY_TIME : REEL_TIME,
        status: 'draft',
      });
    }
  }

  return slots;
}

export function slotsForDay(slots: ProgramSlot[], dayIndex: number): ProgramSlot[] {
  return slots.filter((s) => s.dayIndex === dayIndex);
}
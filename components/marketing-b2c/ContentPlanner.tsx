'use client';

import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { adminFetch } from '@/lib/casa-mama/useAdminFetch';
import { aggregateDayStatus, slotsInGenerateScope } from '@/lib/marketing-b2c/dayStatus';
import { FEED_DESIGN_STYLES } from '@/lib/marketing-b2c/feedDesignStyles';
import type {
  DayAggregateStatus,
  GenerateDayScope,
  ProgramSlotBase,
  ProgramSlotWithOutput,
  SlotStatus,
} from '@/lib/marketing-b2c/types';

const DAY_BADGE: Record<DayAggregateStatus, string> = {
  empty: 'bg-slate-100 text-slate-700',
  partial: 'bg-amber-100 text-amber-800',
  generated: 'bg-emerald-100 text-emerald-800',
  in_progress: 'bg-blue-100 text-blue-800',
  scheduled: 'bg-violet-100 text-violet-800',
  published: 'bg-slate-800 text-white',
};

export default function ContentPlanner({
  slots,
  onSlotsChange,
  onApplyToManual,
}: {
  slots: ProgramSlotWithOutput[];
  onSlotsChange: (slots: ProgramSlotWithOutput[]) => void;
  onApplyToManual: (slot: ProgramSlotBase) => void;
}) {
  const [openMonths, setOpenMonths] = useState<Record<string, boolean>>({});
  const [openDays, setOpenDays] = useState<Record<number, boolean>>({});
  const [busyDay, setBusyDay] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const byMonth = useMemo(() => {
    const map = new Map<string, ProgramSlotWithOutput[]>();
    for (const s of slots) {
      const ym = s.dateIso.slice(0, 7);
      const list = map.get(ym) ?? [];
      list.push(s);
      map.set(ym, list);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [slots]);

  const updateSlot = (id: string, patch: Partial<ProgramSlotWithOutput>) => {
    onSlotsChange(slots.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const generateDay = async (dayIndex: number, scope: GenerateDayScope) => {
    setBusyDay(dayIndex);
    setError(null);
    const targets = slotsInGenerateScope(slots, dayIndex, scope);
    let next = [...slots];
    try {
      for (const slot of targets) {
        const r = await adminFetch('/api/admin/marketing-b2c/generate', {
          method: 'POST',
          body: JSON.stringify({ slot, branding: 'auto' }),
        });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? 'Error al generar');
        next = next.map((s) =>
          s.id === slot.id ? { ...s, generated: j.generated, status: 'draft' as SlotStatus } : s,
        );
        onSlotsChange(next);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
    } finally {
      setBusyDay(null);
    }
  };

  const markPublished = (dayIndex: number) => {
    onSlotsChange(
      slots.map((s) =>
        s.dayIndex === dayIndex && s.generated?.imageBase64
          ? { ...s, status: 'published' as SlotStatus }
          : s,
      ),
    );
  };

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h3 className="text-base font-semibold text-slate-900">Planificador (30 días)</h3>
      {error && <p className="text-sm text-red-600">{error}</p>}

      {byMonth.map(([ym, monthSlots]) => {
        const days = [...new Set(monthSlots.map((s) => s.dayIndex))].sort((a, b) => a - b);
        const open = openMonths[ym] ?? true;
        return (
          <div key={ym} className="rounded-lg border border-slate-100">
            <button
              type="button"
              className="flex w-full items-center justify-between px-3 py-2 text-left text-sm font-medium"
              onClick={() => setOpenMonths((m) => ({ ...m, [ym]: !open }))}
            >
              {ym}
              <span className="text-slate-400">{open ? '−' : '+'}</span>
            </button>
            {open &&
              days.map((dayIndex) => {
                const daySlots = monthSlots.filter((s) => s.dayIndex === dayIndex);
                const status = aggregateDayStatus(daySlots);
                const dateLabel = daySlots[0]?.dateIso ?? '';
                const dayOpen = openDays[dayIndex] ?? false;
                return (
                  <div key={dayIndex} className="border-t border-slate-100 px-3 py-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        className="text-sm font-medium text-slate-800"
                        onClick={() => setOpenDays((d) => ({ ...d, [dayIndex]: !dayOpen }))}
                      >
                        Día {dayIndex + 1} · {dateLabel}
                      </button>
                      <span className={`rounded-full px-2 py-0.5 text-xs ${DAY_BADGE[status]}`}>
                        {status}
                      </span>
                      <div className="ml-auto flex flex-wrap gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyDay === dayIndex}
                          onClick={() => generateDay(dayIndex, 'feeds')}
                        >
                          Generar feeds
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyDay === dayIndex}
                          onClick={() => generateDay(dayIndex, 'vertical')}
                        >
                          Vertical
                        </Button>
                        <Button
                          size="sm"
                          disabled={busyDay === dayIndex}
                          onClick={() => generateDay(dayIndex, 'full')}
                        >
                          Día completo
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => markPublished(dayIndex)}>
                          Marcar publicado
                        </Button>
                      </div>
                    </div>
                    {dayOpen && (
                      <ul className="mt-2 space-y-2 text-xs text-slate-700">
                        {daySlots.map((slot) => (
                          <li
                            key={slot.id}
                            className="flex flex-wrap items-start gap-2 rounded border border-slate-100 bg-slate-50 p-2"
                          >
                            <Badge variant="outline">{slot.kind}</Badge>
                            {slot.feedIndex != null && <span>Feed {slot.feedIndex + 1}</span>}
                            <span>{slot.pillar}</span>
                            <span>{slot.editorialGoal}</span>
                            {slot.feedDesignStyle && (
                              <span>{FEED_DESIGN_STYLES[slot.feedDesignStyle].label}</span>
                            )}
                            <span>{slot.suggestedPublishTime}</span>
                            <span className="rounded bg-white px-1">{slot.status}</span>
                            {slot.generated?.imageBase64 && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                alt=""
                                className="h-12 w-12 rounded object-cover"
                                src={`data:${slot.generated.mimeType ?? 'image/png'};base64,${slot.generated.imageBase64}`}
                              />
                            )}
                            <div className="flex gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                type="button"
                                onClick={() => onApplyToManual(slot)}
                              >
                                Aplicar
                              </Button>
                              {slot.generated?.captionInstagram && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  type="button"
                                  onClick={() =>
                                    navigator.clipboard.writeText(slot.generated!.captionInstagram)
                                  }
                                >
                                  Caption
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="ghost"
                                type="button"
                                onClick={() => updateSlot(slot.id, { status: 'published' })}
                              >
                                Publicada
                              </Button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
          </div>
        );
      })}
    </div>
  );
}
'use client';

import { useCallback, useEffect, useState } from 'react';
import { adminFetch } from '@/lib/casa-mama/useAdminFetch';
import { loadMarketingState, saveMarketingState } from '@/lib/marketing-b2c/clientStorage';
import type { AgencyStoreContext, ProgramSlotBase, ProgramSlotWithOutput } from '@/lib/marketing-b2c/types';
import ContentPlanner from '@/components/marketing-b2c/ContentPlanner';
import ManualGenerationForm from '@/components/marketing-b2c/ManualGenerationForm';

type Bootstrap = {
  store: AgencyStoreContext;
  programStartIso: string;
  properties: Array<{ id: number; title: string; location: string }>;
  slots: ProgramSlotWithOutput[];
  metaPublishingConfigured: boolean;
};

export default function B2cMarketingAgentPanel() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [store, setStore] = useState<AgencyStoreContext | null>(null);
  const [slots, setSlots] = useState<ProgramSlotWithOutput[]>([]);
  const [programStartIso, setProgramStartIso] = useState('');
  const [properties, setProperties] = useState<Bootstrap['properties']>([]);
  const [appliedSlot, setAppliedSlot] = useState<ProgramSlotBase | null>(null);

  const mergeSaved = useCallback((base: ProgramSlotWithOutput[]) => {
    const saved = loadMarketingState();
    if (!saved?.slots?.length) return base;
    const byId = new Map(saved.slots.map((s) => [s.id, s]));
    return base.map((s) => {
      const prev = byId.get(s.id);
      if (!prev) return s;
      return { ...s, status: prev.status, generated: prev.generated ?? s.generated };
    });
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        const r = await adminFetch('/api/admin/marketing-b2c/bootstrap');
        const j = (await r.json()) as Bootstrap & { error?: string };
        if (!r.ok) throw new Error(j.error ?? 'No se pudo cargar el programa');
        setStore(j.store);
        setProgramStartIso(j.programStartIso);
        setProperties(j.properties);
        setSlots(mergeSaved(j.slots));
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Error');
      } finally {
        setLoading(false);
      }
    })();
  }, [mergeSaved]);

  useEffect(() => {
    if (!programStartIso || slots.length === 0) return;
    saveMarketingState({ programStartIso, slots });
  }, [slots, programStartIso]);

  if (loading) return <p className="text-sm text-slate-600">Cargando agente B2C…</p>;
  if (error) return <p className="text-sm text-red-600">{error}</p>;

  return (
    <div className="space-y-6">
      {store && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
          <p className="font-semibold text-slate-900">{store.name}</p>
          <p>{store.tagline}</p>
          <p className="text-xs text-slate-500">
            {store.serviceArea} · Inicio programa {programStartIso}
          </p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <ContentPlanner
          slots={slots}
          onSlotsChange={setSlots}
          onApplyToManual={(slot) => setAppliedSlot({ ...slot })}
        />
        <ManualGenerationForm
          properties={properties}
          appliedSlot={appliedSlot}
          onGenerated={(generated, slot) => {
            setSlots((prev) =>
              prev.map((s) => (s.id === slot.id ? { ...s, generated, status: 'draft' } : s)),
            );
          }}
        />
      </div>
    </div>
  );
}
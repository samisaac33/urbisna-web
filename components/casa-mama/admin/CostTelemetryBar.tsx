'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { adminFetch } from '@/lib/casa-mama/useAdminFetch';
import { Gauge, Settings2 } from 'lucide-react';

type CostState = {
  capUsd: number;
  accumulatedUsd: number;
  remainingUsd: number;
  lastActionUsd: number;
  mockMode: boolean;
  byDiscipline: Record<string, { total: number; count: number }>;
};

export default function CostTelemetryBar({ refreshKey }: { refreshKey?: number }) {
  const [data, setData] = useState<CostState | null>(null);
  const [showDetail, setShowDetail] = useState(false);
  const [editCap, setEditCap] = useState(false);
  const [capInput, setCapInput] = useState('10');

  const load = useCallback(async () => {
    const r = await adminFetch('/api/admin/casa-mama/cost');
    if (r.ok) {
      const j = await r.json();
      setData(j);
      setCapInput(String(j.capUsd));
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const r = await adminFetch('/api/admin/casa-mama/cost');
      if (cancelled || !r.ok) return;
      const j = await r.json();
      setData(j);
      setCapInput(String(j.capUsd));
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  if (!data) {
    return (
      <div className="border-b border-slate-800 bg-slate-900/80 px-4 py-2 text-xs text-slate-500">
        Cargando telemetría de costos IA…
      </div>
    );
  }

  const pct = data.capUsd > 0 ? Math.min(100, (data.accumulatedUsd / data.capUsd) * 100) : 0;

  const saveCap = async () => {
    const v = parseFloat(capInput);
    if (Number.isNaN(v)) return;
    await adminFetch('/api/admin/casa-mama/cost', {
      method: 'PATCH',
      body: JSON.stringify({ capUsd: v }),
    });
    setEditCap(false);
    load();
  };

  return (
    <div className="border-b border-slate-800 bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 px-4 py-3">
      <div className="container mx-auto flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm">
          <Gauge className="h-4 w-4 text-cyan-400" />
          <span className="text-slate-400">Última acción:</span>
          <span className="font-mono font-semibold text-cyan-300">
            ${data.lastActionUsd.toFixed(2)}
          </span>
          <span className="mx-2 text-slate-600">|</span>
          <span className="text-slate-400">Acumulado:</span>
          <span className="font-mono font-semibold text-white">
            ${data.accumulatedUsd.toFixed(2)} / ${data.capUsd.toFixed(2)}
          </span>
          {data.mockMode && (
            <span className="ml-2 rounded bg-amber-950 px-2 py-0.5 text-[10px] font-bold text-amber-300">
              MODO SIMULACIÓN (sin API)
            </span>
          )}
        </div>
        <div className="flex min-w-[200px] flex-1 items-center gap-2 md:max-w-md">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full transition-all ${pct >= 100 ? 'bg-red-500' : pct >= 80 ? 'bg-amber-500' : 'bg-cyan-500'}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-slate-400 hover:text-white"
            onClick={() => setShowDetail((s) => !s)}
          >
            <Settings2 className="mr-1 h-3.5 w-3.5" />
            Desglose
          </Button>
        </div>
      </div>
      {showDetail && (
        <div className="container mx-auto mt-3 grid gap-4 border-t border-slate-800 pt-3 text-xs md:grid-cols-2">
          <div>
            <p className="mb-2 font-semibold text-slate-300">Por disciplina</p>
            <ul className="space-y-1 text-slate-400">
              {Object.entries(data.byDiscipline).map(([k, v]) => (
                <li key={k} className="flex justify-between">
                  <span>{k}</span>
                  <span className="font-mono">${v.total.toFixed(2)} ({v.count})</span>
                </li>
              ))}
              {Object.keys(data.byDiscipline).length === 0 && (
                <li>Sin llamadas registradas aún.</li>
              )}
            </ul>
          </div>
          <div>
            <p className="mb-2 font-semibold text-slate-300">Tope de gasto (USD)</p>
            {editCap ? (
              <div className="flex gap-2">
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  className="w-24 rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-white"
                  value={capInput}
                  onChange={(e) => setCapInput(e.target.value)}
                />
                <Button type="button" size="sm" onClick={saveCap}>
                  Guardar
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setEditCap(false)}>
                  Cancelar
                </Button>
              </div>
            ) : (
              <Button type="button" size="sm" variant="outline" onClick={() => setEditCap(true)}>
                Editar tope (${data.capUsd.toFixed(2)})
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
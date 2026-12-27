'use client';

import { useCallback, useState } from 'react';
import { Button } from '@/components/ui/button';
import { adminFetch } from '@/lib/casa-mama/useAdminFetch';
import type { LoteProgram } from '@/lib/casa-mama/loteProgram';
import {
  applyVectorAnswer,
  confirmationSummary,
  moveVectorVertex,
  removeVectorRoom,
  snapVectorProposal,
  updateVectorRoom,
  vectorRoomAreaM2,
  type VectorAssistContext,
  type VectorProposal,
  type VectorRoom,
} from '@/lib/casa-mama/vectorAssist';
import {
  applyCalibrationToProposal,
  validateVectorProposal,
  weldCoincidentVertices,
  type VectorFrameCalibration,
} from '@/lib/casa-mama/vectorGeometry';
import VectorImageCalib from '@/components/casa-mama/admin/VectorImageCalib';
import { AdminStaticImage } from '@/components/casa-mama/admin/AdminStaticAsset';
import VectorRoomCanvas from '@/components/casa-mama/admin/VectorRoomCanvas';
import { Layers, Loader2, Send, X } from 'lucide-react';

const DRAFT_PNG = 'drafts/arquitectura/A01_planta_arquitectonica.png';

const TIPOS: VectorRoom['tipo'][] = [
  'habitacion',
  'social',
  'servicio',
  'circulacion',
  'exterior',
];

export default function VectorAssistPanel({
  open,
  onOpenChange,
  program,
  frame,
  projectSlug,
  canPrepare,
  onPrepareLote,
  onConfirmed,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  program: LoteProgram;
  frame: { W: number; D: number } | null;
  projectSlug: string;
  canPrepare: boolean;
  onPrepareLote: () => Promise<boolean>;
  onConfirmed: () => void;
}) {
  const [proposal, setProposal] = useState<VectorProposal | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [assetRev, setAssetRev] = useState(0);
  const [hasImage, setHasImage] = useState(false);
  const [refineDraft, setRefineDraft] = useState('');
  const [calibration, setCalibration] = useState<VectorFrameCalibration | null>(null);
  const [forceConfirm, setForceConfirm] = useState(false);

  const ctx: VectorAssistContext | null =
    frame && frame.W > 0 && frame.D > 0
      ? {
          W: frame.W,
          D: frame.D,
          habitaciones: program.habitaciones,
          banos: program.banos,
          areaConstruccionM2: program.areaConstruccionM2,
        }
      : null;

  const reset = useCallback(() => {
    setProposal(null);
    setSelectedId(null);
    setMsg(null);
    setErr(null);
  }, []);

  const prepare = async () => {
    if (!canPrepare) {
      setErr('Marque frente, silueta y huella válida antes de preparar la imagen.');
      return;
    }
    setBusy(true);
    setErr(null);
    setMsg(null);
    const ok = await onPrepareLote();
    setBusy(false);
    if (!ok) return;
    setHasImage(true);
    setAssetRev((n) => n + 1);
    setMsg('Imagen base lista. Puede pulirla por chat o analizar directamente.');
    reset();
  };

  const refineImage = async () => {
    if (!ctx || refineDraft.trim().length < 4) return;
    setBusy(true);
    setErr(null);
    const r = await adminFetch('/api/admin/casa-mama/vector-assist', {
      method: 'POST',
      body: JSON.stringify({
        action: 'refine_image',
        instruction: refineDraft.trim(),
        program,
        frame: { W: ctx.W, D: ctx.D },
      }),
    });
    const j = (await r.json()) as { error?: string; message?: string };
    setBusy(false);
    if (!r.ok) {
      setErr(j.error ?? 'No se pudo pulir');
      return;
    }
    setAssetRev((n) => n + 1);
    setRefineDraft('');
    setMsg(j.message ?? 'Imagen actualizada.');
    reset();
  };

  const analyze = async () => {
    if (!ctx) {
      setErr('Falta marco W×D de la silueta.');
      return;
    }
    setBusy(true);
    setErr(null);
    setMsg(null);
    const r = await adminFetch('/api/admin/casa-mama/vector-assist', {
      method: 'POST',
      body: JSON.stringify({
        action: 'analyze',
        program,
        frame: { W: ctx.W, D: ctx.D },
      }),
    });
    const j = (await r.json()) as { error?: string; proposal?: VectorProposal };
    setBusy(false);
    if (!r.ok) {
      setErr(j.error ?? 'No se pudo analizar');
      return;
    }
    if (j.proposal) {
      let next = weldCoincidentVertices(j.proposal);
      if (calibration && ctx) {
        next = applyCalibrationToProposal(next, calibration, ctx.W, ctx.D);
        next = weldCoincidentVertices(next);
      }
      setProposal(next);
      setSelectedId(next.rooms[0]?.id ?? null);
      setMsg(j.proposal.summary);
    }
  };

  const validation =
    proposal && ctx ? validateVectorProposal(proposal, ctx.W, ctx.D) : null;

  const answer = (questionId: string, optionId: string) => {
    if (!proposal || !ctx) return;
    const next = applyVectorAnswer(proposal, questionId, optionId);
    setProposal(next);
    setMsg(confirmationSummary(next, ctx));
  };

  const selected = proposal?.rooms.find((r) => r.id === selectedId) ?? null;

  const confirm = async () => {
    if (!proposal || !ctx) return;
    const v = validateVectorProposal(proposal, ctx.W, ctx.D);
    if (!v.ok && !forceConfirm) {
      setErr(
        'Corrija los problemas de geometría o active «Confirmar igual» tras revisar las alertas.',
      );
      return;
    }
    setBusy(true);
    setErr(null);
    const r = await adminFetch('/api/admin/casa-mama/vector-assist', {
      method: 'POST',
      body: JSON.stringify({
        action: 'confirm',
        program,
        frame: { W: ctx.W, D: ctx.D },
        proposal,
        force: forceConfirm || !proposal.ready_to_confirm,
      }),
    });
    const j = (await r.json()) as { error?: string; summary?: string };
    setBusy(false);
    if (!r.ok) {
      setErr(j.error ?? 'No se pudo materializar');
      return;
    }
    setMsg(j.summary ?? 'Planta técnica materializada.');
    onConfirmed();
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-slate-700 bg-slate-950/95 shadow-xl backdrop-blur"
      role="dialog"
      aria-label="Vectorización asistida"
    >
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <span className="flex items-center gap-2 text-sm font-medium text-slate-100">
          <Layers className="h-4 w-4 text-cyan-400" />
          Vectorización asistida
        </span>
        <button
          type="button"
          className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          onClick={() => onOpenChange(false)}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <p className="border-b border-slate-800 px-4 py-2 text-xs text-slate-400">
        Imagen → pulir → vectorizar en canvas → confirmar.
      </p>

      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {hasImage && ctx && (
          <div className="rounded border border-slate-700 bg-slate-900 p-2">
            <p className="mb-1 text-[11px] font-medium text-slate-400">Escala imagen ↔ marco</p>
            <VectorImageCalib
              file={DRAFT_PNG}
              projectSlug={projectSlug}
              revision={assetRev}
              W={ctx.W}
              D={ctx.D}
              value={calibration}
              onChange={setCalibration}
            />
            {calibration && proposal && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="mt-2 h-7 w-full text-xs"
                disabled={busy}
                onClick={() =>
                  setProposal((p) =>
                    p && ctx
                      ? weldCoincidentVertices(
                          applyCalibrationToProposal(p, calibration, ctx.W, ctx.D),
                        )
                      : p,
                  )
                }
              >
                Reaplicar calibración a recintos
              </Button>
            )}
            <div className="mt-2 flex gap-1">
              <input
                className="min-w-0 flex-1 rounded border border-slate-600 bg-slate-950 px-2 py-1.5 text-xs"
                placeholder="Ej. ampliar cocina, pasillo más ancho…"
                value={refineDraft}
                disabled={busy}
                onChange={(e) => setRefineDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void refineImage();
                }}
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={busy || refineDraft.trim().length < 4}
                onClick={() => void refineImage()}
              >
                <Send className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}

        {msg && <p className="text-xs text-slate-300 whitespace-pre-wrap">{msg}</p>}
        {err && <p className="text-xs text-red-400">{err}</p>}

        {proposal && ctx && (
          <>
            <p className="text-[11px] text-slate-500">
              Arrastre vértices (enlazan a ~8 cm; snap 5 cm al soltar).
            </p>
            <VectorRoomCanvas
              W={ctx.W}
              D={ctx.D}
              rooms={proposal.rooms}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onVertexMove={(roomId, vi, x, y) =>
                setProposal((p) =>
                  p
                    ? moveVectorVertex(p, roomId, vi, x, y, ctx.W, ctx.D, { snap: false })
                    : p,
                )
              }
              onVertexDragEnd={() =>
                setProposal((p) => (p ? snapVectorProposal(p, ctx.W, ctx.D) : p))
              }
            />
            {validation && (
              <ul className="space-y-1 text-[11px]">
                <li className="text-slate-500">
                  Cobertura {Math.round(validation.stats.coverage * 100)} % · solapes ~{' '}
                  {validation.stats.overlapM2.toFixed(1)} m²
                </li>
                {validation.issues.map((iss) => (
                  <li
                    key={iss.code + iss.message}
                    className={iss.nivel === 'error' ? 'text-red-400' : 'text-amber-300'}
                  >
                    {iss.message}
                  </li>
                ))}
              </ul>
            )}
            {selected && (
              <div className="rounded border border-slate-700 bg-slate-900/80 p-2 text-xs">
                <p className="mb-2 font-medium text-slate-200">
                  Recinto: {selected.id} · {vectorRoomAreaM2(selected)} m²
                </p>
                <label className="mb-2 block">
                  <span className="text-slate-500">Nombre</span>
                  <input
                    className="mt-0.5 w-full rounded border border-slate-600 bg-slate-950 px-2 py-1"
                    value={selected.nombre}
                    onChange={(e) =>
                      setProposal((p) =>
                        p ? updateVectorRoom(p, selected.id, { nombre: e.target.value }) : p,
                      )
                    }
                  />
                </label>
                <label className="mb-2 block">
                  <span className="text-slate-500">Tipo</span>
                  <select
                    className="mt-0.5 w-full rounded border border-slate-600 bg-slate-950 px-2 py-1"
                    value={selected.tipo}
                    onChange={(e) =>
                      setProposal((p) =>
                        p
                          ? updateVectorRoom(p, selected.id, {
                              tipo: e.target.value as VectorRoom['tipo'],
                            })
                          : p,
                      )
                    }
                  >
                    {TIPOS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs text-red-300"
                  onClick={() => {
                    setProposal((p) => (p ? removeVectorRoom(p, selected.id) : p));
                    setSelectedId(null);
                  }}
                >
                  Quitar recinto
                </Button>
              </div>
            )}
          </>
        )}

        {proposal?.questions.map((q) => (
          <div key={q.id} className="rounded border border-amber-900/50 bg-amber-950/20 p-2">
            <p className="mb-2 text-xs text-amber-100">{q.prompt}</p>
            <div className="flex flex-wrap gap-1">
              {q.options.map((op) => (
                <Button
                  key={op.id}
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="h-7 text-xs"
                  disabled={busy}
                  onClick={() => answer(q.id, op.id)}
                >
                  {op.label}
                </Button>
              ))}
            </div>
          </div>
        ))}

        {proposal && (
          <div className="text-xs text-slate-500">
            {proposal.rooms.length} recintos ·{' '}
            {proposal.ready_to_confirm ? 'listo para confirmar' : 'faltan respuestas'}
            {validation && !validation.ok && ' · geometría incompleta'}
          </div>
        )}
        {proposal && validation && !validation.ok && (
          <label className="flex items-center gap-2 text-xs text-slate-400">
            <input
              type="checkbox"
              checked={forceConfirm}
              onChange={(e) => setForceConfirm(e.target.checked)}
            />
            Confirmar igual (omitir bloqueo de geometría)
          </label>
        )}
      </div>

      <div className="flex flex-wrap gap-2 border-t border-slate-800 p-3">
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void prepare()}>
          {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : '1. Preparar'}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={busy || !hasImage}
          onClick={() => void analyze()}
        >
          2. Analizar
        </Button>
        <Button type="button" size="sm" disabled={busy || !proposal} onClick={() => void confirm()}>
          3. Confirmar
        </Button>
      </div>
    </div>
  );
}
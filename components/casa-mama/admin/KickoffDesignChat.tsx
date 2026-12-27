'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { adminFetch } from '@/lib/casa-mama/useAdminFetch';
import type { LoteProgram } from '@/lib/casa-mama/loteProgram';
import type { KickoffChip, LotBrief } from '@/lib/casa-mama/kickoffFeasibility';
import { Bot, Loader2, Send, X } from 'lucide-react';

type Msg = { role: 'user' | 'assistant'; text: string };

export default function KickoffDesignChat({
  open,
  onOpenChange,
  program,
  brief,
  ready,
  onApplyPatch,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  program: LoteProgram;
  brief: LotBrief;
  ready: boolean;
  onApplyPatch: (patch: Partial<LoteProgram>) => void;
}) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [chips, setChips] = useState<KickoffChip[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const boot = useRef(false);
  const programRef = useRef(program);
  programRef.current = program;
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, chips]);

  useEffect(() => {
    if (!open || !ready || boot.current) return;
    boot.current = true;
    void turn({ bootstrap: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, ready]);

  const turn = async (opts: { message?: string; bootstrap?: boolean; patch?: Partial<LoteProgram> }) => {
    setBusy(true);
    try {
      const r = await adminFetch('/api/admin/casa-mama/kickoff/assist', {
        method: 'POST',
        body: JSON.stringify({
          message: opts.message ?? '',
          bootstrap: Boolean(opts.bootstrap),
          program: programRef.current,
          lot: brief,
        }),
      });
      const j = (await r.json()) as {
        reply?: string;
        program_patch?: Partial<LoteProgram>;
        chips?: KickoffChip[];
        error?: string;
      };
      if (j.program_patch && Object.keys(j.program_patch).length) {
        onApplyPatch(j.program_patch);
      }
      if (opts.patch) onApplyPatch(opts.patch);
      if (Array.isArray(j.chips)) setChips(j.chips);
      const text = j.reply || j.error;
      if (text) setMessages((m) => [...m, { role: 'assistant', text }]);
    } catch {
      setMessages((m) => [
        ...m,
        { role: 'assistant', text: 'No pude consultar el asistente. Use las fichas o el formulario.' },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const send = (text: string) => {
    const t = text.trim();
    if (!t || busy) return;
    setDraft('');
    setMessages((m) => [...m, { role: 'user', text: t }]);
    void turn({ message: t });
  };

  const applyChip = (c: KickoffChip) => {
    onApplyPatch(c.patch);
    setMessages((m) => [...m, { role: 'user', text: c.label }]);
    void turn({ message: c.label, patch: c.patch });
  };

  if (!open) return null;

  return (
    <aside className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-slate-800 bg-slate-950 text-slate-100 shadow-2xl">
      <header className="flex items-start justify-between gap-2 border-b border-slate-800 px-4 py-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-cyan-100">
            <Bot className="h-5 w-5 text-cyan-400" />
            Asistente de diseño
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            {ready
              ? 'Las siluetas y el polígono se actualizan al hablar o pulsar fichas.'
              : 'Marque el frente del lote para contextualizar al asistente.'}
          </p>
        </div>
        <button
          type="button"
          className="rounded p-1 text-slate-400 hover:text-white"
          onClick={() => onOpenChange(false)}
          aria-label="Cerrar asistente"
        >
          <X className="h-4 w-4" />
        </button>
      </header>
        <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
          {messages.map((m, i) => (
            <div
              key={`${m.role}-${i}`}
              className={`whitespace-pre-wrap rounded-lg px-3 py-2 text-sm ${
                m.role === 'user'
                  ? 'ml-8 bg-cyan-900/50 text-cyan-50'
                  : 'mr-6 bg-slate-900 text-slate-200'
              }`}
            >
              {m.text}
            </div>
          ))}
          {busy && (
            <p className="flex items-center gap-2 text-xs text-slate-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Pensando…
            </p>
          )}
        </div>
        {chips.length > 0 && (
          <div className="flex flex-wrap gap-1.5 px-4">
            {chips.map((c) => (
              <button
                key={c.id}
                type="button"
                disabled={busy || !ready}
                onClick={() => applyChip(c)}
                className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 hover:border-cyan-600 hover:text-cyan-100 disabled:opacity-50"
              >
                {c.label}
              </button>
            ))}
          </div>
        )}
        <form
          className="flex gap-2 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            send(draft);
          }}
        >
          <input
            className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm"
            placeholder={ready ? 'Ej. 4 dormitorios, 3 baños, 120 m²…' : 'Marque el frente primero'}
            value={draft}
            disabled={!ready || busy}
            onChange={(e) => setDraft(e.target.value)}
          />
          <Button type="submit" size="icon" disabled={!ready || busy || !draft.trim()} className="bg-cyan-700">
            <Send className="h-4 w-4" />
            <span className="sr-only">Enviar</span>
          </Button>
        </form>
    </aside>
  );
}

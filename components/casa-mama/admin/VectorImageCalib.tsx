'use client';

import { useCallback, useState } from 'react';
import type { VectorFrameCalibration } from '@/lib/casa-mama/vectorGeometry';
import { AdminStaticImage } from '@/components/casa-mama/admin/AdminStaticAsset';
import { Button } from '@/components/ui/button';

type Step = 'idle' | 'a' | 'b' | 'done';

export default function VectorImageCalib({
  file,
  projectSlug,
  revision,
  W,
  D,
  value,
  onChange,
}: {
  file: string;
  projectSlug: string;
  revision: number;
  W: number;
  D: number;
  value: VectorFrameCalibration | null;
  onChange: (cal: VectorFrameCalibration | null) => void;
}) {
  const [step, setStep] = useState<Step>(value ? 'done' : 'idle');
  const [pendingA, setPendingA] = useState<[number, number] | null>(
    value ? value.imageA : null,
  );
  const [pendingB, setPendingB] = useState<[number, number] | null>(
    value ? value.imageB : null,
  );

  const onImageClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const u = (e.clientX - rect.left) / rect.width;
      const v = (e.clientY - rect.top) / rect.height;
      if (step === 'idle' || step === 'a') {
        setPendingA([u, v]);
        setStep('b');
        return;
      }
      if (step === 'b') {
        const imageB: [number, number] = [u, v];
        setPendingB(imageB);
        const imageA = pendingA ?? [0, 1];
        const cal: VectorFrameCalibration = {
          imageA,
          localA: [0, 0],
          imageB,
          localB: [W, D],
        };
        onChange(cal);
        setStep('done');
      }
    },
    [D, W, onChange, pendingA, step],
  );

  const reset = () => {
    setStep('a');
    setPendingA(null);
    setPendingB(null);
    onChange(null);
  };

  const hint =
    step === 'idle' || step === 'a'
      ? '1/2 Clic esquina local (0,0) en la imagen.'
      : step === 'b'
        ? '2/2 Clic esquina opuesta (W,D) en la imagen.'
        : 'Calibración lista; puede reaplicar a la geometría.';

  return (
    <div className="space-y-1">
      <p className="text-[11px] text-slate-500">{hint}</p>
      <div
        className="relative cursor-crosshair rounded border border-dashed border-cyan-800/60"
        onClick={onImageClick}
        role="presentation"
      >
        <AdminStaticImage
          file={file}
          alt="Calibrar escala"
          className="max-h-36 w-full object-contain pointer-events-none"
          revision={revision}
          projectSlug={projectSlug}
        />
        {pendingA && (
          <span
            className="pointer-events-none absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-400 ring-2 ring-slate-900"
            style={{ left: `${pendingA[0] * 100}%`, top: `${pendingA[1] * 100}%` }}
          />
        )}
        {pendingB && (
          <span
            className="pointer-events-none absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-400 ring-2 ring-slate-900"
            style={{ left: `${pendingB[0] * 100}%`, top: `${pendingB[1] * 100}%` }}
          />
        )}
      </div>
      <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={reset}>
        Reiniciar calibración
      </Button>
    </div>
  );
}
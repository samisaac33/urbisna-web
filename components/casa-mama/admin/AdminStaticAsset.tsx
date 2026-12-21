'use client';

import { useEffect, useState } from 'react';
import { adminFetch } from '@/lib/casa-mama/useAdminFetch';

export function casaMamaStaticUrl(file: string): string {
  const clean = file.replace(/^\//, '');
  return `/api/admin/casa-mama/static/${clean}`;
}

/** Imagen/PDF preview con sesión admin (Bearer). */
export function AdminStaticImage({
  file,
  alt,
  className,
}: {
  file: string;
  alt: string;
  className?: string;
}) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    void (async () => {
      const r = await adminFetch(casaMamaStaticUrl(file));
      if (cancelled || !r.ok) return;
      const blob = await r.blob();
      objectUrl = URL.createObjectURL(blob);
      setSrc(objectUrl);
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [file]);

  if (!src) {
    return (
      <div
        className={`flex items-center justify-center bg-slate-900 text-xs text-slate-600 ${className ?? ''}`}
      >
        Cargando vista…
      </div>
    );
  }

  return <img src={src} alt={alt} className={className} />;
}

export async function downloadCasaMamaFile(file: string, filename?: string) {
  const r = await adminFetch(casaMamaStaticUrl(file));
  if (!r.ok) throw new Error('No se pudo descargar el archivo');
  const blob = await r.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename ?? file.split('/').pop() ?? 'archivo';
  a.click();
  URL.revokeObjectURL(url);
}
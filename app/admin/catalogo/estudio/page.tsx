'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createBrowserSupabaseClient } from '@/lib/supabase-browser';
import B2cMarketingAgentPanel from '@/components/marketing-b2c/B2cMarketingAgentPanel';
import { Button } from '@/components/ui/button';

type Tab = 'catalogo' | 'b2c';

export default function EstudioImagenesCatalogoPage() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('b2c');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    void (async () => {
      const supabase = createBrowserSupabaseClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) router.push('/login');
      else setReady(true);
    })();
  }, [router]);

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center text-slate-600">
        Cargando…
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 px-4 py-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">Estudio de imágenes IA</h1>
            <p className="text-sm text-slate-600">Catálogo e inventario de propiedades</p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/admin">← Admin</Link>
          </Button>
        </header>

        <nav className="flex gap-2 border-b border-slate-200 pb-2">
          <button
            type="button"
            className={`rounded-t px-3 py-2 text-sm font-medium ${
              tab === 'catalogo' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
            onClick={() => setTab('catalogo')}
          >
            Imágenes de catálogo
          </button>
          <button
            type="button"
            className={`rounded-t px-3 py-2 text-sm font-medium ${
              tab === 'b2c' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
            onClick={() => setTab('b2c')}
          >
            Agente B2C marketing
          </button>
        </nav>

        {tab === 'catalogo' && (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
            <p>Mejora de fotos y renders por propiedad (próxima iteración).</p>
            <p className="mt-2">
              Mientras tanto usa el agente B2C para creativos de Instagram alineados al catálogo.
            </p>
          </div>
        )}

        {tab === 'b2c' && <B2cMarketingAgentPanel />}
      </div>
    </div>
  );
}
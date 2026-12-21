'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Layers, Plus, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAdminAuth } from '@/lib/useAdminAuth';
import { adminFetch } from '@/lib/casa-mama/useAdminFetch';
import { setClientStudioProject } from '@/lib/casa-mama/studioProjectClient';
import { slugifyProjectName, type StudioProjectMeta } from '@/lib/casa-mama/studioProjectShared';
import { AdminStaticImage } from '@/components/casa-mama/admin/AdminStaticAsset';

export default function EstudioDashboardPage() {
  const { user, loading, signOut } = useAdminAuth();
  const router = useRouter();
  const [projects, setProjects] = useState<StudioProjectMeta[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => {
    void adminFetch('/api/admin/estudio/projects').then(async (r) => {
      if (!r.ok) {
        const j = (await r.json()) as { error?: string };
        setError(j.error ?? 'No se pudieron cargar los proyectos');
        return;
      }
      const j = (await r.json()) as { projects: StudioProjectMeta[] };
      setProjects(j.projects ?? []);
      setError(null);
    });
  };

  useEffect(() => {
    load();
  }, []);

  const create = async () => {
    const n = name.trim();
    if (!n) return;
    setBusy(true);
    setError(null);
    const r = await adminFetch('/api/admin/estudio/projects', {
      method: 'POST',
      body: JSON.stringify({ name: n, slug: slugifyProjectName(n) }),
    });
    setBusy(false);
    if (!r.ok) {
      const j = (await r.json()) as { error?: string };
      setError(j.error ?? 'No se pudo crear');
      return;
    }
    const created = (await r.json()) as StudioProjectMeta;
    setCreating(false);
    setName('');
    router.push(`/admin/estudio/${created.slug}`);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-400">
        Verificando sesión…
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <nav className="border-b border-slate-800 bg-black/80 px-4 py-3 backdrop-blur">
        <div className="container mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Layers className="h-6 w-6 text-cyan-400" />
            <div>
              <p className="text-xs uppercase tracking-widest text-slate-500">
                Urbisna
              </p>
              <h1 className="text-lg font-semibold">Estudio de Arquitectura IA</h1>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Link href="/admin" className="text-slate-400 hover:text-white">
              ← Propiedades
            </Link>
            {user?.email && <span className="hidden text-slate-500 sm:inline">{user.email}</span>}
            <Button variant="destructive" size="sm" onClick={signOut}>
              Cerrar sesión
            </Button>
          </div>
        </div>
      </nav>

      <main className="container mx-auto px-4 py-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-400">
            Los proyectos nuevos parten de una plantilla vacía (pestañas y motor). Casa Mamá queda como referencia.
          </p>
          <Button
            type="button"
            className="bg-cyan-700 hover:bg-cyan-600"
            onClick={() => setCreating((v) => !v)}
          >
            <Plus className="mr-1 h-4 w-4" />
            Nuevo proyecto
          </Button>
        </div>

        {creating && (
          <form
            className="mb-6 flex flex-wrap items-end gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4"
            onSubmit={(e) => {
              e.preventDefault();
              void create();
            }}
          >
            <label className="block min-w-[16rem] flex-1 text-sm">
              <span className="mb-1 block text-[11px] uppercase tracking-wide text-slate-500">
                Nombre
              </span>
              <input
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Casa Norte, Lote 12…"
                autoFocus
              />
            </label>
            <p className="text-xs text-slate-500">
              Slug: {name.trim() ? slugifyProjectName(name) : '—'}
            </p>
            <Button type="submit" disabled={busy || !name.trim()} className="bg-cyan-700">
              {busy ? 'Clonando…' : 'Crear'}
            </Button>
          </form>
        )}

        {error && (
          <div className="mb-6 rounded-lg border border-amber-700/50 bg-amber-950/40 p-4 text-amber-100">
            {error}
          </div>
        )}

        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => (
            <li key={p.slug}>
              <Link
                href={`/admin/estudio/${p.slug}`}
                onClick={() => setClientStudioProject(p.slug)}
                className="block overflow-hidden rounded-xl border border-slate-800 bg-slate-900/60 transition hover:border-cyan-800"
              >
                <div className="aspect-[16/10] bg-slate-950">
                  {p.hasCover ? (
                    <ProjectCover slug={p.slug} />
                  ) : (
                    <div className="flex h-full items-center justify-center text-slate-600">
                      <MapPin className="h-8 w-8" />
                    </div>
                  )}
                </div>
                <div className="p-4">
                  <h2 className="font-semibold text-white">{p.name}</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {p.template ? 'Plantilla' : p.slug}
                    {p.createdAt
                      ? ` · ${new Date(p.createdAt).toLocaleDateString('es-EC')}`
                      : ''}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}

function ProjectCover({ slug }: { slug: string }) {
  return (
    <AdminStaticImage
      file="A01_planta_arquitectonica.png"
      alt={`Planta ${slug}`}
      className="h-full w-full object-cover"
      projectSlug={slug}
    />
  );
}

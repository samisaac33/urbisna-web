'use client';

import { createBrowserSupabaseClient } from '@/lib/supabase-browser';

/** Fetch autenticado contra rutas `/api/admin/casa-mama/*`. */
export async function adminFetch(input: string, init?: RequestInit): Promise<Response> {
  const supabase = createBrowserSupabaseClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const headers = new Headers(init?.headers);
  if (session?.access_token) {
    headers.set('Authorization', `Bearer ${session.access_token}`);
  }
  if (!headers.has('Content-Type') && init?.body) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}
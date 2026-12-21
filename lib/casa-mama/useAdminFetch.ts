'use client';

import { createBrowserSupabaseClient } from '@/lib/supabase-browser';
import { getClientStudioProject } from '@/lib/casa-mama/studioProjectClient';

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
  if (!headers.has('X-Studio-Project')) {
    headers.set('X-Studio-Project', getClientStudioProject());
  }
  return fetch(input, { ...init, headers });
}
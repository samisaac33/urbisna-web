'use client';

import { createClient } from '@supabase/supabase-js';
import { getSiteOrigin } from '@/lib/site';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

/** Cliente Supabase para componentes cliente (login, admin). */
export function createBrowserSupabaseClient() {
  return createClient(supabaseUrl, supabaseAnonKey);
}

/** URL de retorno tras enlaces de correo (recovery, magic link). */
export function getAuthRedirectUrl(path: string): string {
  const base = getSiteOrigin();
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${base}${normalized}`;
}
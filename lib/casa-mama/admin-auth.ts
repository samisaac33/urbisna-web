import { createClient, type User } from '@supabase/supabase-js';

export type AdminAuthResult =
  | { ok: true; user: User }
  | { ok: false; status: number; message: string };

/** Valida sesión Supabase en rutas API (Bearer o cookie sb-*-auth-token). */
export async function requireAdmin(request: Request): Promise<AdminAuthResult> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) {
    return { ok: false, status: 500, message: 'Supabase no configurado en el servidor' };
  }

  let token: string | undefined;
  const auth = request.headers.get('authorization');
  if (auth?.startsWith('Bearer ')) {
    token = auth.slice(7).trim();
  }
  if (!token) {
    const cookie = request.headers.get('cookie') ?? '';
    const match = cookie.match(/sb-[^=]+-auth-token=([^;]+)/);
    if (match) {
      try {
        const parsed = JSON.parse(decodeURIComponent(match[1])) as {
          access_token?: string;
        };
        token = parsed.access_token;
      } catch {
        /* cookie no JSON */
      }
    }
  }

  if (!token) {
    return { ok: false, status: 401, message: 'Sesión de administrador requerida' };
  }

  const supabase = createClient(url, anon, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    return { ok: false, status: 401, message: 'Token inválido o expirado' };
  }
  return { ok: true, user: data.user };
}

export function jsonError(message: string, status: number) {
  return Response.json({ error: message }, { status });
}
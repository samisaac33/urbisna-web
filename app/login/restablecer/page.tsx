'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  createBrowserSupabaseClient,
  getAuthRedirectUrl,
} from '@/lib/supabase-browser';

export default function RestablecerContrasenaPage() {
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [sessionOk, setSessionOk] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const hash = typeof window !== 'undefined' ? window.location.hash : '';
    if (hash.includes('error=')) {
      const params = new URLSearchParams(hash.replace(/^#/, ''));
      const desc = params.get('error_description')?.replace(/\+/g, ' ');
      if (params.get('error_code') === 'otp_expired') {
        setError(
          'El enlace expiró o ya se usó. Solicita uno nuevo desde «Olvidé mi contraseña» en el login.',
        );
      } else {
        setError(desc || 'No se pudo validar el enlace de recuperación.');
      }
      setReady(true);
      return;
    }

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' || session) {
        setSessionOk(true);
        setReady(true);
      }
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        setSessionOk(true);
      }
      setReady(true);
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, [supabase.auth]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('La contraseña debe tener al menos 8 caracteres.');
      return;
    }
    if (password !== confirm) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    setLoading(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setSuccess(true);
    setTimeout(() => router.push('/admin'), 1500);
  };

  const requestNewLink = async () => {
    const email = window.prompt('Correo de tu cuenta administrativa:');
    if (!email) return;
    setLoading(true);
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: getAuthRedirectUrl('/login/restablecer'),
    });
    setLoading(false);
    if (resetError) {
      setError(resetError.message);
      return;
    }
    setError(null);
    alert(
      'Si el correo existe, recibirás un enlace nuevo. Revisa la bandeja y ábrelo de inmediato.',
    );
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-md rounded-xl bg-white p-8 shadow-md">
        <h1 className="mb-2 text-center text-2xl font-bold text-gray-900">
          Nueva contraseña
        </h1>
        <p className="mb-6 text-center text-sm text-gray-600">
          Urbisna — administración
        </p>

        {!ready && (
          <p className="text-center text-sm text-gray-500">Validando enlace…</p>
        )}

        {ready && success && (
          <p className="text-center text-sm text-green-700">
            Contraseña actualizada. Redirigiendo al panel…
          </p>
        )}

        {ready && !success && sessionOk && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="password" className="mb-1 block text-sm font-medium text-gray-700">
                Contraseña nueva
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
                className="w-full rounded-md border border-gray-300 px-3 py-2 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label htmlFor="confirm" className="mb-1 block text-sm font-medium text-gray-700">
                Confirmar contraseña
              </label>
              <input
                id="confirm"
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
                minLength={8}
                className="w-full rounded-md border border-gray-300 px-3 py-2 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-md bg-gray-900 py-2 px-4 font-medium text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? 'Guardando…' : 'Guardar y entrar'}
            </button>
          </form>
        )}

        {ready && !success && !sessionOk && (
          <div className="space-y-4 text-center">
            <p className="text-sm text-gray-600">
              Abre esta página desde el enlace del correo, o solicita uno nuevo.
            </p>
            <button
              type="button"
              onClick={requestNewLink}
              disabled={loading}
              className="text-sm font-medium text-blue-600 hover:text-blue-800"
            >
              Enviar enlace de recuperación
            </button>
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-md border border-red-200 bg-red-50 p-3">
            <p className="text-sm text-red-600">{error}</p>
          </div>
        )}

        <p className="mt-6 text-center text-sm">
          <Link href="/login" className="text-blue-600 hover:underline">
            ← Volver al login
          </Link>
        </p>
      </div>
    </div>
  );
}
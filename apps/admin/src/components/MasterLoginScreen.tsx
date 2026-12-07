import { Button, ThemeToggleButton, useToast } from '@wcambios/ui';
import { LockKeyhole } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { adminApi, setStoredToken } from '../services/adminApi.ts';

export function MasterLoginScreen({ onSuccess }: { onSuccess: () => void }) {
  const { showToast } = useToast();
  const [masterKey, setMasterKey] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!masterKey.trim()) return;
    setSubmitting(true);
    try {
      const res = await adminApi.login(masterKey.trim());
      setStoredToken(res.token);
      showToast('Sesión administrativa iniciada', 'success');
      onSuccess();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Clave incorrecta', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-app px-4 text-primary">
      <div className="fixed top-4 right-4">
        <ThemeToggleButton />
      </div>
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm space-y-5 rounded-2xl border border-subtle bg-card p-6 shadow-xl"
      >
        <div className="flex flex-col items-center gap-2 text-center">
          <img
            src="/logo.webp"
            alt="WCAMBIOS"
            className="h-16 w-16 rounded-2xl border border-subtle bg-[#0B0F17] p-1 object-contain"
          />
          <h1 className="text-xl font-extrabold tracking-tight">WCAMBIOS Admin 2.0</h1>
          <p className="text-xs text-muted">Ingresa la Clave Maestra para desbloquear el panel</p>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold uppercase tracking-wider text-muted">Clave Maestra</label>
          <div className="relative flex items-center rounded-xl border border-subtle bg-input px-3 focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20">
            <LockKeyhole className="h-4 w-4 text-muted" />
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              value={masterKey}
              onChange={(e) => setMasterKey(e.target.value)}
              placeholder="•••••••••"
              className="min-h-[48px] w-full bg-transparent px-2.5 text-base font-bold tracking-widest text-primary focus:outline-none"
            />
          </div>
        </div>

        <Button type="submit" disabled={submitting || !masterKey.trim()} className="w-full">
          {submitting ? 'Verificando...' : 'Ingresar al Panel'}
        </Button>
      </form>
    </div>
  );
}

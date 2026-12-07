import { Button, useToast } from '@wcambios/ui';
import { Save } from 'lucide-react';
import { useState } from 'react';
import { adminApi } from '../../services/adminApi.ts';
import type { CountryRow } from '../../types/admin.ts';

export function P2PFiltersCard({
  countries,
  onSaved,
}: {
  countries: CountryRow[];
  onSaved: (next: CountryRow[]) => void;
}) {
  const { showToast } = useToast();
  const [rows, setRows] = useState(() => countries.filter((c) => c.code !== 'ES'));
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload = rows.map((r) => ({
        code: r.code,
        p2pPages: Math.max(1, Math.min(30, Number(r.p2p_pages) || 10)),
        p2pPayTypes: r.p2p_pay_types,
        p2pDecimals: Math.max(0, Math.min(6, Number(r.p2p_decimals) || 3)),
        p2pSigma: Math.max(0.1, Math.min(5, Number(r.p2p_sigma) || 1)),
      }));
      const res = await adminApi.updateP2PFilters(payload);
      onSaved(res.countries);
      showToast('Filtros Binance P2P actualizados', 'success');
    } catch {
      showToast('Error guardando filtros P2P', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-3 rounded-2xl border border-subtle bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-extrabold text-primary">Filtros Binance P2P</h2>
        <Button onClick={() => void handleSave()} disabled={saving} className="text-xs">
          <Save className="h-4 w-4" /> Guardar Filtros
        </Button>
      </div>
      <div className="space-y-2">
        {rows.map((r, idx) => (
          <div key={r.code} className="space-y-1.5 rounded-xl border border-subtle bg-card-elevated/40 p-3 text-xs">
            <div className="font-extrabold text-primary">{r.name}</div>
            <div className="grid grid-cols-3 gap-2">
              <label className="text-[11px] text-muted">
                Páginas
                <input
                  type="number"
                  value={r.p2p_pages}
                  onChange={(e) =>
                    setRows((prev) =>
                      prev.map((p, i) => (i === idx ? { ...p, p2p_pages: Number(e.target.value) } : p)),
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-subtle bg-input px-2 py-1 font-bold tabular-nums text-primary"
                />
              </label>
              <label className="text-[11px] text-muted">
                Decimales
                <input
                  type="number"
                  value={r.p2p_decimals}
                  onChange={(e) =>
                    setRows((prev) =>
                      prev.map((p, i) => (i === idx ? { ...p, p2p_decimals: Number(e.target.value) } : p)),
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-subtle bg-input px-2 py-1 font-bold tabular-nums text-primary"
                />
              </label>
              <label className="text-[11px] text-muted">
                Sigma (σ)
                <input
                  type="number"
                  step="0.1"
                  value={r.p2p_sigma}
                  onChange={(e) =>
                    setRows((prev) =>
                      prev.map((p, i) => (i === idx ? { ...p, p2p_sigma: Number(e.target.value) } : p)),
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-subtle bg-input px-2 py-1 font-bold tabular-nums text-primary"
                />
              </label>
            </div>
            <input
              type="text"
              value={r.p2p_pay_types}
              onChange={(e) =>
                setRows((prev) => prev.map((p, i) => (i === idx ? { ...p, p2p_pay_types: e.target.value } : p)))
              }
              placeholder="Métodos separados por coma"
              className="w-full rounded-lg border border-subtle bg-input px-2 py-1.5 text-[11px] text-primary"
            />
          </div>
        ))}
      </div>
    </section>
  );
}

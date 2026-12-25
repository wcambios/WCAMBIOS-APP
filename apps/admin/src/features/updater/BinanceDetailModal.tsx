import { ALL_COUNTRY_ORDER, COUNTRIES, formatNumberEsCL, type CountryCode } from '@wcambios/domain';
import { Input, Modal, Spinner } from '@wcambios/ui';
import { Activity, FileSpreadsheet, RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { adminApi } from '../../services/adminApi.ts';
import type { BinanceDetailSource, BinanceRunDetailSnapshot } from '../../types/admin.ts';
import { BinanceDetailCountryCard } from './BinanceDetailCountryCard.tsx';

interface BinanceDetailModalProps {
  open: boolean;
  onClose: () => void;
  initialSource?: BinanceDetailSource;
  refreshVersion?: number;
}

export function BinanceDetailModal({
  open,
  onClose,
  initialSource = 'manual',
  refreshVersion = 0,
}: BinanceDetailModalProps) {
  const [source, setSource] = useState<BinanceDetailSource>(initialSource);
  const [detail, setDetail] = useState<BinanceRunDetailSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [countryFilter, setCountryFilter] = useState('');

  useEffect(() => {
    if (open) setSource(initialSource);
  }, [open, initialSource]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    adminApi
      .getBinanceDetail(source)
      .then((res) => {
        if (active) setDetail(res.detail);
      })
      .catch(() => {
        if (active) setDetail(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, source, refreshVersion]);

  const filteredCountries = useMemo(() => {
    if (!detail) return [];
    const rank = new Map<string, number>(ALL_COUNTRY_ORDER.map((c, idx) => [c, idx]));
    const q = countryFilter.trim().toLowerCase();
    return [...detail.countries]
      .sort((a, b) => (rank.get(a.code) ?? 99) - (rank.get(b.code) ?? 99))
      .filter((c) => {
        if (!q) return true;
        const name = COUNTRIES[c.code as CountryCode]?.name || c.name;
        return name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q) || c.fiat.toLowerCase().includes(q);
      });
  }, [detail, countryFilter]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      fullScreenMobile
      desktopInset
      compactHeader
      icon={<FileSpreadsheet className="h-4 w-4 shrink-0 text-accent" />}
      title="Detalle Binance (BD BINANCE)"
      maxWidthClass="max-w-5xl"
      bodyClassName="flex min-h-0 flex-1 flex-col overflow-hidden p-[5px] sm:p-3"
    >
      <div className="shrink-0 space-y-2 border-b border-subtle pb-2">
        <div className="grid gap-1.5 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center sm:gap-2">
          <div className="grid grid-cols-2 gap-1 rounded-md border border-subtle bg-input p-0.5">
            <button
              type="button"
              onClick={() => setSource('manual')}
              className={`inline-flex min-h-[34px] cursor-pointer items-center justify-center gap-1.5 rounded px-2.5 text-xs font-bold transition ${
                source === 'manual' ? 'selected-subtle shadow-btn' : 'text-muted hover:text-primary'
              }`}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Sync Binance</span>
            </button>
            <button
              type="button"
              onClick={() => setSource('unstable')}
              className={`inline-flex min-h-[34px] cursor-pointer items-center justify-center gap-1.5 rounded px-2.5 text-xs font-bold transition ${
                source === 'unstable' ? 'selected-subtle shadow-btn' : 'text-muted hover:text-primary'
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              <span>Tasas Inestables</span>
            </button>
          </div>

          <Input
            type="text"
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            onClear={() => setCountryFilter('')}
            placeholder="Filtrar país o moneda..."
            className="rounded-md px-3 text-xs font-normal sm:text-xs"
          />
        </div>

        {detail && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded border border-subtle bg-input/70 px-2.5 py-1.5 text-[11px] tabular-nums text-muted">
            <span>
              Inicio: <strong className="text-primary">{detail.startedAt}</strong>
            </span>
            <span>
              Fin: <strong className="text-primary">{detail.finishedAt}</strong>
            </span>
            <span>
              Tiempo: <strong className="text-primary">{formatNumberEsCL(detail.durationSec, 2, 3)} s</strong>
            </span>
            <span>
              Origen:{' '}
              <strong className="text-accent">
                {detail.source === 'unstable' ? 'Tasas Inestables (Cron)' : 'Sync Binance (Manual)'}
              </strong>
            </span>
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pt-2 pr-0.5">
        {loading ? (
          <Spinner label="Cargando detalle de anuncios Binance..." />
        ) : !detail ? (
          <p className="py-10 text-center text-xs text-muted">
            Aún no hay corrida registrada para{' '}
            <strong className="text-primary">
              {source === 'unstable' ? 'Tasas Inestables' : 'Sync Binance'}
            </strong>
            .
          </p>
        ) : filteredCountries.length === 0 ? (
          <p className="py-10 text-center text-xs text-muted">Sin países que coincidan con el filtro.</p>
        ) : (
          <div className="space-y-2.5">
            {filteredCountries.map((country) => (
              <BinanceDetailCountryCard key={country.code} country={country} />
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}

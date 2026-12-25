import { formatNumberEsCL } from '@wcambios/domain';
import { CountryFlag, SubCard } from '@wcambios/ui';
import type { BinanceAdDetailRow, BinanceCountryDetailSnapshot } from '../../types/admin.ts';

interface BinanceDetailCountryCardProps {
  country: BinanceCountryDetailSnapshot;
}

const STATUS_BADGE: Record<BinanceCountryDetailSnapshot['status'], { label: string; cls: string }> = {
  complete: {
    label: '10/10 OK',
    cls: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  },
  partial: {
    label: 'PARCIAL',
    cls: 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300',
  },
  accepted_partial: {
    label: 'PARCIAL ACEPTADA',
    cls: 'border-sky-500/35 bg-sky-500/15 text-sky-700 dark:text-sky-300',
  },
  kept_previous: {
    label: 'MANTUVO ANTERIOR',
    cls: 'border-rose-500/35 bg-rose-500/15 text-rose-700 dark:text-rose-300',
  },
};

function AdsTable({ side, ads, decimals }: { side: 'BUY' | 'SELL'; ads: BinanceAdDetailRow[]; decimals: number }) {
  const headerTone =
    side === 'BUY'
      ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10'
      : 'text-rose-700 dark:text-rose-300 bg-rose-500/10';

  if (ads.length === 0) {
    return (
      <div className="rounded border border-subtle bg-input px-2.5 py-2 text-[11px] text-muted">
        Sin anuncios capturados en {side}.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded border border-subtle">
      <table className="w-full border-separate border-spacing-0 text-left text-[11px] tabular-nums">
        <thead>
          <tr className={`text-[10px] font-extrabold uppercase tracking-wide ${headerTone}`}>
            <th className="whitespace-nowrap border-b border-subtle px-1.5 py-1">#</th>
            <th className="whitespace-nowrap border-b border-subtle px-1.5 py-1 text-right">Precio</th>
            <th className="whitespace-nowrap border-b border-subtle px-1.5 py-1 text-right">Dif.</th>
            <th className="whitespace-nowrap border-b border-subtle px-1.5 py-1 text-right">Disp. USDT</th>
            <th className="whitespace-nowrap border-b border-subtle px-1.5 py-1">Vendedor</th>
            <th className="whitespace-nowrap border-b border-subtle px-1.5 py-1">Método de pago</th>
            <th className="whitespace-nowrap border-b border-subtle px-1.5 py-1 text-center">Merchant</th>
            <th className="whitespace-nowrap border-b border-subtle px-1.5 py-1 text-right">Mín / Máx</th>
            <th className="whitespace-nowrap border-b border-subtle px-1.5 py-1 text-right">Eq. USD</th>
          </tr>
        </thead>
        <tbody>
          {ads.map((ad, idx) => {
            const isOutlier = ad.isOutlier;
            const prevOutlier = idx > 0 && ads[idx - 1].isOutlier;
            // Filas excluidas por σ en tono amarillo/ámbar con borde existente amarillo (sin confundir con cabecera roja SELL)
            const bottomBorderCls = isOutlier
              ? 'border-b border-amber-500/80 dark:border-amber-400/80'
              : 'border-b border-subtle';
            const topBorderCls =
              isOutlier && !prevOutlier ? 'border-t border-amber-500/80 dark:border-amber-400/80' : '';
            const cellBase = `whitespace-nowrap px-1.5 py-1 ${bottomBorderCls} ${topBorderCls}`;
            const textCellBase = `px-1.5 py-1 ${bottomBorderCls} ${topBorderCls}`;
            return (
              <tr
                key={`${ad.side}-${ad.position}`}
                className={
                  isOutlier
                    ? 'bg-amber-500/15 font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-200'
                    : 'bg-card hover:bg-card-elevated/60'
                }
                title={isOutlier ? 'Excluido del promedio por filtro Sigma (σ)' : undefined}
              >
                <td className={cellBase}>
                  {ad.position}
                  {isOutlier && <span className="ml-1 rounded bg-rose-600 px-1 text-[9px] text-white">σ</span>}
                </td>
                <td className={`${cellBase} text-right font-extrabold`}>
                  {formatNumberEsCL(ad.price, Math.min(2, decimals), Math.max(decimals, 3))}
                </td>
                <td className={`${cellBase} text-right`}>
                  {ad.diffFromPrev === null ? '-' : formatNumberEsCL(ad.diffFromPrev, 2, 4)}
                </td>
                <td className={`${cellBase} text-right`}>{formatNumberEsCL(ad.surplusAmount, 2, 2)}</td>
                <td className={`${textCellBase} max-w-[140px] truncate`}>{ad.nickName || '-'}</td>
                <td className={`${textCellBase} max-w-[180px] truncate`}>{ad.tradeMethods || '-'}</td>
                <td className={`${cellBase} text-center`}>{ad.isMerchant ? 'Sí' : 'No'}</td>
                <td className={`${cellBase} text-right`}>
                  {formatNumberEsCL(ad.minSingleTransAmount, 0, 2)} / {formatNumberEsCL(ad.maxSingleTransAmount, 0, 2)}
                </td>
                <td className={`${cellBase} text-right`}>{formatNumberEsCL(ad.equivalentUsd, 2, 2)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Tarjeta de detalle por país estilo hoja BD BINANCE (resumen σ/outliers + 10 BUY + 10 SELL). */
export function BinanceDetailCountryCard({ country }: BinanceDetailCountryCardProps) {
  const badge = STATUS_BADGE[country.status];
  const buyDisplay = country.buyNew ?? country.buyCandidateAvg;
  const sellDisplay = country.sellNew ?? country.sellCandidateAvg;

  return (
    <SubCard
      headerLeft={
        <div className="flex flex-wrap items-center gap-1.5">
          <CountryFlag code={country.code} />
          <span className="text-sm font-extrabold text-primary">
            {country.name} ({country.fiat})
          </span>
          <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${badge.cls}`}>{badge.label}</span>
        </div>
      }
      headerRight={
        <span className="text-[11px] font-semibold tabular-nums text-muted">
          σ: <strong className="text-primary">{formatNumberEsCL(country.p2pSigma, 2, 2)}</strong> · Mín:{' '}
          <strong className="text-primary">{formatNumberEsCL(country.minSendAmount, 0, 2)}</strong>
        </span>
      }
    >
      <div className="space-y-2">
        <div className="grid grid-cols-2 gap-1.5">
          <div className="space-y-0.5 rounded border border-subtle bg-input p-2 text-[11px] leading-tight tabular-nums">
            <div className="flex items-center justify-between font-bold text-emerald-600 dark:text-emerald-400">
              <span>COMPRA (BUY) · {country.buySampleCount}/10</span>
              <span>Outliers: {country.buyOutliers.length}</span>
            </div>
            <div className="text-muted">
              Ant: <span className="text-primary">{country.buyPrev !== null ? formatNumberEsCL(country.buyPrev, 2, 4) : '-'}</span> →{' '}
              {country.buyNew !== null ? 'Nueva' : 'Est.'}:{' '}
              <strong className="text-emerald-600 dark:text-emerald-400">
                {buyDisplay !== null ? formatNumberEsCL(buyDisplay, 2, 4) : '-'}
              </strong>
            </div>
            {country.buyError && <div className="font-semibold text-rose-500">Error: {country.buyError}</div>}
            {country.buyOutliers.length > 0 && (
              <div className="break-words text-[10px] text-rose-600 dark:text-rose-400">
                Excluidos: {country.buyOutliers.map((v) => formatNumberEsCL(v, 2, 4)).join(' - ')}
              </div>
            )}
          </div>

          <div className="space-y-0.5 rounded border border-subtle bg-input p-2 text-[11px] leading-tight tabular-nums">
            <div className="flex items-center justify-between font-bold text-rose-600 dark:text-rose-400">
              <span>VENTA (SELL) · {country.sellSampleCount}/10</span>
              <span>Outliers: {country.sellOutliers.length}</span>
            </div>
            <div className="text-muted">
              Ant: <span className="text-primary">{country.sellPrev !== null ? formatNumberEsCL(country.sellPrev, 2, 4) : '-'}</span> →{' '}
              {country.sellNew !== null ? 'Nueva' : 'Est.'}:{' '}
              <strong className="text-rose-600 dark:text-rose-400">
                {sellDisplay !== null ? formatNumberEsCL(sellDisplay, 2, 4) : '-'}
              </strong>
            </div>
            {country.sellError && <div className="font-semibold text-rose-500">Error: {country.sellError}</div>}
            {country.sellOutliers.length > 0 && (
              <div className="break-words text-[10px] text-rose-600 dark:text-rose-400">
                Excluidos: {country.sellOutliers.map((v) => formatNumberEsCL(v, 2, 4)).join(' - ')}
              </div>
            )}
          </div>
        </div>

        <AdsTable side="BUY" ads={country.buyAds} decimals={country.p2pDecimals} />
        <AdsTable side="SELL" ads={country.sellAds} decimals={country.p2pDecimals} />
      </div>
    </SubCard>
  );
}

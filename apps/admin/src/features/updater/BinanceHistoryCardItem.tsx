import { COUNTRIES, formatNumberEsCL, type CountryCode } from '@wcambios/domain';
import { CountryFlag } from '@wcambios/ui';
import { memo, useMemo } from 'react';
import type { P2PHistoryRow } from '../../types/admin.ts';

export interface FormattedHistoryCardData {
  id: number;
  countryCode: CountryCode;
  countryName: string;
  timestampLabel: string;
  buyPrevText: string;
  buyNewText: string;
  buyDiffLine: string | null;
  buyDiffClass: string;
  buyOutliersCount: number;
  buyOutliersText: string;
  sellPrevText: string;
  sellNewText: string;
  sellDiffLine: string | null;
  sellDiffClass: string;
  sellOutliersCount: number;
  sellOutliersText: string;
}

export function formatHistoryCardData(row: P2PHistoryRow): FormattedHistoryCardData {
  const countryCode = row.country_code as CountryCode;
  const meta = COUNTRIES[countryCode];
  const buyOutliers = row.buy_outliers_text ? row.buy_outliers_text.split(',').filter(Boolean) : [];
  const sellOutliers = row.sell_outliers_text ? row.sell_outliers_text.split(',').filter(Boolean) : [];

  return {
    id: row.id,
    countryCode,
    countryName: meta?.name || row.country_code,
    timestampLabel: row.prev_timestamp ? `${row.prev_timestamp} → ${row.new_timestamp}` : row.new_timestamp,
    buyPrevText: row.buy_prev !== null ? formatNumberEsCL(row.buy_prev, 2, 4) : '-',
    buyNewText: row.buy_new !== null ? formatNumberEsCL(row.buy_new, 2, 4) : '-',
    buyDiffLine:
      row.buy_diff_pct !== null
        ? `Dif: ${row.buy_diff !== null ? formatNumberEsCL(row.buy_diff, 2, 4) : '-'} (${formatNumberEsCL(row.buy_diff_pct * 100, 2, 2)}%)`
        : null,
    buyDiffClass: (row.buy_diff ?? 0) >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500',
    buyOutliersCount: buyOutliers.length,
    buyOutliersText: row.buy_outliers_text,
    sellPrevText: row.sell_prev !== null ? formatNumberEsCL(row.sell_prev, 2, 4) : '-',
    sellNewText: row.sell_new !== null ? formatNumberEsCL(row.sell_new, 2, 4) : '-',
    sellDiffLine:
      row.sell_diff_pct !== null
        ? `Dif: ${row.sell_diff !== null ? formatNumberEsCL(row.sell_diff, 2, 4) : '-'} (${formatNumberEsCL(row.sell_diff_pct * 100, 2, 2)}%)`
        : null,
    sellDiffClass: (row.sell_diff ?? 0) >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500',
    sellOutliersCount: sellOutliers.length,
    sellOutliersText: row.sell_outliers_text,
  };
}

interface BinanceHistoryCardItemProps {
  item: FormattedHistoryCardData;
  isSelected: boolean;
  onSelect: (id: number) => void;
}

const BinanceHistoryCardItem = memo(function BinanceHistoryCardItem({
  item,
  isSelected,
  onSelect,
}: BinanceHistoryCardItemProps) {
  return (
    <div
      onClick={() => onSelect(item.id)}
      className={`cursor-pointer overflow-hidden rounded-md surface-subcard text-xs ${
        isSelected
          ? '!border-[#2563EB] !bg-blue-500/15 dark:!border-[#3B82F6] dark:!bg-blue-500/20'
          : ''
      }`}
    >
      <div className="surface-subcard-header flex flex-wrap items-center justify-between gap-1.5 px-[5px] py-[5px] sm:px-2.5 sm:py-1.5">
        <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-primary">
          <CountryFlag code={item.countryCode} />
          <span>{item.countryName}</span>
        </span>
        <span className="tabular-nums text-[11px] font-medium text-muted">
          {item.timestampLabel}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-1.5 p-[5px] sm:p-2">
        <div className="space-y-0.5 rounded border border-subtle bg-input p-[5px] leading-tight sm:p-2">
          <div className="font-semibold text-emerald-600 dark:text-emerald-400">COMPRA USDT</div>
          <div className="tabular-nums text-muted">
            Ant:{' '}
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
              {item.buyPrevText}
            </span>{' '}
            → Nvo:{' '}
            <strong className="text-emerald-600 dark:text-emerald-400">
              {item.buyNewText}
            </strong>
          </div>
          {item.buyDiffLine && (
            <div className={`tabular-nums font-semibold ${item.buyDiffClass}`}>
              {item.buyDiffLine}
            </div>
          )}
          {item.buyOutliersCount > 0 && (
            <div className="break-words text-[10px] text-amber-600 dark:text-amber-400">
              Outliers ({item.buyOutliersCount}): {item.buyOutliersText}
            </div>
          )}
        </div>

        <div className="space-y-0.5 rounded border border-subtle bg-input p-[5px] leading-tight sm:p-2">
          <div className="font-semibold text-rose-600 dark:text-rose-400">VENTA USDT</div>
          <div className="tabular-nums text-muted">
            Ant:{' '}
            <span className="font-semibold text-rose-600 dark:text-rose-400">
              {item.sellPrevText}
            </span>{' '}
            → Nvo:{' '}
            <strong className="text-rose-600 dark:text-rose-400">
              {item.sellNewText}
            </strong>
          </div>
          {item.sellDiffLine && (
            <div className={`tabular-nums font-semibold ${item.sellDiffClass}`}>
              {item.sellDiffLine}
            </div>
          )}
          {item.sellOutliersCount > 0 && (
            <div className="break-words text-[10px] text-amber-600 dark:text-amber-400">
              Outliers ({item.sellOutliersCount}): {item.sellOutliersText}
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

interface BinanceHistoryCardsViewProps {
  rows: P2PHistoryRow[];
  selectedId: number | null;
  onSelectRow: (id: number) => void;
  emptyMessage: string;
}

/**
 * Vista en tarjetas de Historial Promedio Binance P2P con textos precalculados
 * y tarjetas memoizadas para selección instantánea sin recalcular Intl.
 */
export function BinanceHistoryCardsView({
  rows,
  selectedId,
  onSelectRow,
  emptyMessage,
}: BinanceHistoryCardsViewProps) {
  const cards = useMemo(() => rows.map(formatHistoryCardData), [rows]);

  if (cards.length === 0) {
    return <p className="py-6 text-center text-xs text-muted">{emptyMessage}</p>;
  }

  return (
    <div className="space-y-1.5 sm:space-y-2">
      {cards.map((item) => (
        <BinanceHistoryCardItem
          key={item.id}
          item={item}
          isSelected={selectedId === item.id}
          onSelect={onSelectRow}
        />
      ))}
    </div>
  );
}

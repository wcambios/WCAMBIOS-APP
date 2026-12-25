import { COUNTRIES, formatNumberEsCL, type CountryCode } from '@wcambios/domain';
import { CountryFlag } from '@wcambios/ui';
import { memo, useMemo } from 'react';
import type { P2PHistoryRow } from '../../types/admin.ts';

interface BinanceHistoryTableViewProps {
  rows: P2PHistoryRow[];
  selectedId: number | null;
  onSelectRow: (id: number) => void;
  emptyMessage: string;
}

interface FormattedHistoryTableRow {
  id: number;
  countryCode: CountryCode;
  countryName: string;
  timestamp: string;
  buyNewText: string;
  buyDiffText: string;
  buyDiffClass: string;
  sellNewText: string;
  sellDiffText: string;
  sellDiffClass: string;
}

function formatDiffCell(diff: number | null, diffPct: number | null): string {
  if (diff === null || diff === undefined) return '-';
  const diffStr = formatNumberEsCL(diff, 2, 4);
  if (diffPct === null || diffPct === undefined) return diffStr;
  return `${diffStr} (${formatNumberEsCL(diffPct * 100, 2, 2)}%)`;
}

interface HistoryTableRowProps {
  item: FormattedHistoryTableRow;
  isFirst: boolean;
  isSelected: boolean;
  nextSelected: boolean;
  onSelectRow: (id: number) => void;
}

const HistoryTableRow = memo(function HistoryTableRow({
  item,
  isFirst,
  isSelected,
  nextSelected,
  onSelectRow,
}: HistoryTableRowProps) {
  // Colorea los bordes existentes (border-b propio y del anterior) y usa shadow inset para evitar saltos de tamaño
  const bottomBorderCls =
    isSelected || nextSelected
      ? 'border-b border-[#2563EB] dark:border-[#3B82F6]'
      : 'border-b border-subtle';
  const rowBgCls = isSelected
    ? 'bg-blue-500/15 dark:bg-blue-500/20'
    : 'hover:bg-card-elevated/60';

  const topShadowCls =
    isSelected && isFirst
      ? 'shadow-[inset_0_1px_0_0_#2563EB] dark:shadow-[inset_0_1px_0_0_#3B82F6]'
      : '';
  const firstCellShadowCls = isSelected
    ? isFirst
      ? 'shadow-[inset_1px_1px_0_0_#2563EB] dark:shadow-[inset_1px_1px_0_0_#3B82F6]'
      : 'shadow-[inset_1px_0_0_0_#2563EB] dark:shadow-[inset_1px_0_0_0_#3B82F6]'
    : '';
  const lastCellShadowCls = isSelected
    ? isFirst
      ? 'shadow-[inset_-1px_1px_0_0_#2563EB] dark:shadow-[inset_-1px_1px_0_0_#3B82F6]'
      : 'shadow-[inset_-1px_0_0_0_#2563EB] dark:shadow-[inset_-1px_0_0_0_#3B82F6]'
    : '';

  const cellBase = `whitespace-nowrap px-2 py-1.5 ${bottomBorderCls}`;

  return (
    <tr
      onClick={() => onSelectRow(item.id)}
      className={`cursor-pointer ${rowBgCls}`}
    >
      <td className={`${cellBase} ${firstCellShadowCls} text-muted`}>
        {item.timestamp}
      </td>
      <td className={`${cellBase} ${topShadowCls} font-bold text-primary`}>
        <span className="inline-flex items-center gap-1">
          <CountryFlag code={item.countryCode} />
          <span>{item.countryName}</span>
        </span>
      </td>
      <td className={`${cellBase} ${topShadowCls} text-right font-bold text-emerald-600 dark:text-emerald-400`}>
        {item.buyNewText}
      </td>
      <td className={`${cellBase} ${topShadowCls} text-right font-semibold ${item.buyDiffClass}`}>
        {item.buyDiffText}
      </td>
      <td className={`${cellBase} ${topShadowCls} text-right font-bold text-rose-600 dark:text-rose-400`}>
        {item.sellNewText}
      </td>
      <td className={`${cellBase} ${lastCellShadowCls} text-right font-semibold ${item.sellDiffClass}`}>
        {item.sellDiffText}
      </td>
    </tr>
  );
});

/**
 * Vista tabular corrida de Historial Promedio Binance P2P:
 * - Cabecera fija (sticky top-0) con scroll vertical y horizontal independiente.
 * - Bordes horizontales uniformes usando var(--border-subtle) sin heredar color del texto.
 * - Textos formateados en useMemo y filas con React.memo para selección instantánea (0 ms).
 */
export function BinanceHistoryTableView({
  rows,
  selectedId,
  onSelectRow,
  emptyMessage,
}: BinanceHistoryTableViewProps) {
  const formattedRows = useMemo<FormattedHistoryTableRow[]>(
    () =>
      rows.map((row) => {
        const countryCode = row.country_code as CountryCode;
        const meta = COUNTRIES[countryCode];
        const buyPos = (row.buy_diff ?? 0) >= 0;
        const sellPos = (row.sell_diff ?? 0) >= 0;
        return {
          id: row.id,
          countryCode,
          countryName: meta?.name || row.country_code,
          timestamp: row.new_timestamp || '-',
          buyNewText: row.buy_new !== null ? formatNumberEsCL(row.buy_new, 2, 4) : '-',
          buyDiffText: formatDiffCell(row.buy_diff, row.buy_diff_pct),
          buyDiffClass:
            row.buy_diff === null
              ? 'text-muted'
              : buyPos
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-500',
          sellNewText: row.sell_new !== null ? formatNumberEsCL(row.sell_new, 2, 4) : '-',
          sellDiffText: formatDiffCell(row.sell_diff, row.sell_diff_pct),
          sellDiffClass:
            row.sell_diff === null
              ? 'text-muted'
              : sellPos
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-500',
        };
      }),
    [rows],
  );

  if (formattedRows.length === 0) {
    return <p className="py-6 text-center text-xs text-muted">{emptyMessage}</p>;
  }

  return (
    <div className="min-h-0 flex-1 overflow-auto overscroll-contain rounded-md border border-subtle bg-card">
      <table className="w-full border-separate border-spacing-0 text-left text-[11px] tabular-nums">
        <thead>
          <tr className="text-[10px] font-extrabold uppercase tracking-wide text-muted">
            <th className="sticky top-0 z-10 whitespace-nowrap border-b border-subtle bg-[var(--bg-subcard-header)] px-2 py-1.5">
              Fecha
            </th>
            <th className="sticky top-0 z-10 whitespace-nowrap border-b border-subtle bg-[var(--bg-subcard-header)] px-2 py-1.5">
              País
            </th>
            <th className="sticky top-0 z-10 whitespace-nowrap border-b border-subtle bg-[var(--bg-subcard-header)] px-2 py-1.5 text-right">
              Compra USDT
            </th>
            <th className="sticky top-0 z-10 whitespace-nowrap border-b border-subtle bg-[var(--bg-subcard-header)] px-2 py-1.5 text-right">
              Dif Compra
            </th>
            <th className="sticky top-0 z-10 whitespace-nowrap border-b border-subtle bg-[var(--bg-subcard-header)] px-2 py-1.5 text-right">
              Venta USDT
            </th>
            <th className="sticky top-0 z-10 whitespace-nowrap border-b border-subtle bg-[var(--bg-subcard-header)] px-2 py-1.5 text-right">
              Dif Venta
            </th>
          </tr>
        </thead>
        <tbody>
          {formattedRows.map((item, idx) => (
            <HistoryTableRow
              key={item.id}
              item={item}
              isFirst={idx === 0}
              isSelected={selectedId === item.id}
              nextSelected={idx < formattedRows.length - 1 && selectedId === formattedRows[idx + 1].id}
              onSelectRow={onSelectRow}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

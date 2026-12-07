import { CandlestickChart } from 'lucide-react';

export function TradingPlaceholderView() {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-subtle bg-card px-6 py-12 text-center shadow-sm">
      <div className="mb-3 rounded-2xl bg-accent-soft p-4 text-accent">
        <CandlestickChart className="h-8 w-8" />
      </div>
      <h2 className="text-lg font-extrabold text-primary">Módulo Trading (En Construcción)</h2>
      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted">
        Espacio reservado en el menú Más para futuras operaciones de mesa de dinero y arbitraje P2P (F_TRADING).
      </p>
    </div>
  );
}

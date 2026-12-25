import { formatNumberEsCL, type CountryCode } from '@wcambios/domain';
import { Button, CountryFlag, LoadingOverlay, Modal, SubCard, copyToClipboard, useToast } from '@wcambios/ui';
import { AlertTriangle, Copy } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { PartialCountryInfo } from '../../types/admin.ts';

interface PartialSyncResolutionModalProps {
  open: boolean;
  onClose: () => void;
  updatedCount: number;
  partialCountries: PartialCountryInfo[];
  loading: boolean;
  onResolve: (decisions: Array<{ code: CountryCode; action: 'accept' | 'keep_previous' }>) => Promise<void>;
}

/**
 * Modal de resolución Opción A cuando uno o más países obtienen menos de 10/10 anuncios.
 * Los países completos 10/10 ya fueron guardados; aquí el admin decide qué hacer con los parciales.
 */
export function PartialSyncResolutionModal({
  open,
  onClose,
  updatedCount,
  partialCountries,
  loading,
  onResolve,
}: PartialSyncResolutionModalProps) {
  const { showToast } = useToast();
  const [choices, setChoices] = useState<Record<string, 'accept' | 'keep_previous'>>({});

  useEffect(() => {
    if (!open) return;
    const init: Record<string, 'accept' | 'keep_previous'> = {};
    for (const item of partialCountries) {
      init[item.code] = 'keep_previous';
    }
    setChoices(init);
  }, [open, partialCountries]);

  if (!open || partialCountries.length === 0) return null;

  const copySummary = async () => {
    const lines = [
      '[Sync Binance — Muestras Incompletas]',
      `Países completos actualizados: ${updatedCount}`,
      ...partialCountries.map(
        (c) =>
          `- ${c.name} (${c.code}): BUY ${c.buySampleCount}/10${c.buyError ? ` (${c.buyError})` : ''} | SELL ${c.sellSampleCount}/10${c.sellError ? ` (${c.sellError})` : ''}`,
      ),
    ];
    const ok = await copyToClipboard(lines.join('\n'));
    showToast(ok ? 'Detalle copiado' : 'No se pudo copiar', ok ? 'success' : 'error');
  };

  const handleConfirm = async () => {
    const decisions = partialCountries.map((c) => ({
      code: c.code,
      action: c.canAccept ? (choices[c.code] ?? 'keep_previous') : 'keep_previous',
    }));
    await onResolve(decisions);
  };

  return (
    <Modal
      open={open}
      onClose={loading ? () => {} : onClose}
      closeOnBackdrop={!loading}
      icon={<AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />}
      title="Países con Muestra Incompleta (< 10/10)"
      maxWidthClass="max-w-xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="secondary" disabled={loading} onClick={() => void copySummary()} className="text-xs">
            <Copy className="h-3.5 w-3.5" />
            <span>Copiar detalle</span>
          </Button>
          <Button disabled={loading} onClick={() => void handleConfirm()} className="text-xs">
            Aplicar decisiones
          </Button>
        </div>
      }
    >
      <div className="space-y-3 text-xs">
        <p className="rounded border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-emerald-700 dark:text-emerald-300">
          Se actualizaron <strong>{updatedCount}</strong> país{updatedCount === 1 ? '' : 'es'} completos (10/10).
          Elige qué hacer con los siguientes países que no alcanzaron los 10 anuncios:
        </p>

        <div className="space-y-2">
          {partialCountries.map((c) => {
            const selected = c.canAccept ? (choices[c.code] ?? 'keep_previous') : 'keep_previous';
            return (
              <SubCard
                key={c.code}
                headerLeft={
                  <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-primary">
                    <CountryFlag code={c.code} />
                    <span>
                      {c.name} ({c.fiat})
                    </span>
                  </span>
                }
                headerRight={
                  <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-amber-600 dark:text-amber-400">
                    BUY {c.buySampleCount}/10 · SELL {c.sellSampleCount}/10
                  </span>
                }
              >
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-1.5 rounded border border-subtle bg-input p-2 tabular-nums">
                    <div>
                      <div className="font-bold text-emerald-600 dark:text-emerald-400">BUY ({c.buySampleCount}/10)</div>
                      <div className="text-muted">
                        Ant: <strong className="text-primary">{c.buyPrev !== null ? formatNumberEsCL(c.buyPrev, 2, 4) : '-'}</strong>
                      </div>
                      <div className="text-muted">
                        Con {c.buySampleCount}:{' '}
                        <strong className="text-emerald-600 dark:text-emerald-400">
                          {c.buyCandidateAvg !== null ? formatNumberEsCL(c.buyCandidateAvg, 2, 4) : 'N/D'}
                        </strong>
                      </div>
                      {c.buyError && <div className="text-[10px] font-semibold text-rose-500">{c.buyError}</div>}
                    </div>
                    <div>
                      <div className="font-bold text-rose-600 dark:text-rose-400">SELL ({c.sellSampleCount}/10)</div>
                      <div className="text-muted">
                        Ant: <strong className="text-primary">{c.sellPrev !== null ? formatNumberEsCL(c.sellPrev, 2, 4) : '-'}</strong>
                      </div>
                      <div className="text-muted">
                        Con {c.sellSampleCount}:{' '}
                        <strong className="text-rose-600 dark:text-rose-400">
                          {c.sellCandidateAvg !== null ? formatNumberEsCL(c.sellCandidateAvg, 2, 4) : 'N/D'}
                        </strong>
                      </div>
                      {c.sellError && <div className="text-[10px] font-semibold text-rose-500">{c.sellError}</div>}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <Button
                      variant={selected === 'keep_previous' ? 'primary' : 'secondary'}
                      onClick={() => setChoices((prev) => ({ ...prev, [c.code]: 'keep_previous' }))}
                      className="text-xs"
                    >
                      Mantener anterior
                    </Button>
                    <Button
                      variant={selected === 'accept' ? 'primary' : 'secondary'}
                      disabled={!c.canAccept}
                      onClick={() => setChoices((prev) => ({ ...prev, [c.code]: 'accept' }))}
                      className="text-xs"
                      title={!c.canAccept ? 'Se requieren al menos 2 anuncios válidos en ambos lados' : undefined}
                    >
                      {c.canAccept ? 'Aceptar con parciales' : 'No disponible (< 2)'}
                    </Button>
                  </div>
                </div>
              </SubCard>
            );
          })}
        </div>
      </div>

      <LoadingOverlay open={loading} label="Aplicando decisiones de sincronización..." />
    </Modal>
  );
}

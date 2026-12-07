import { Button, Modal, useToast } from '@wcambios/ui';
import { ArrowDownToLine, ClipboardPaste, Copy, Delete, History, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';

const HISTORY_KEY = 'wcambios_math_history';
const MAX_HISTORY = 50;

interface HistoryEntry {
  id: number;
  expr: string;
  result: string;
}

function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? (JSON.parse(raw) as HistoryEntry[]) : [];
  } catch {
    return [];
  }
}

function evaluateAccountingExpression(raw: string): number | null {
  if (!raw.trim()) return null;
  let expr = raw.replace(/\s+/g, '').replace(/,/g, '.');
  // Transform percentage chains like 1000+10% -> 1000+(1000*10/100) or 1000*5% -> 1000*(5/100)
  expr = expr.replace(/(\d+(?:\.\d+)?)([+\-])(\d+(?:\.\d+)?)%/g, '($1$2($1*$3/100))');
  expr = expr.replace(/(\d+(?:\.\d+)?)%/g, '($1/100)');
  if (!/^[0-9+\-*/().]+$/.test(expr)) return null;
  try {
    const fn = new Function(`"use strict"; return (${expr});`) as () => unknown;
    const val = fn();
    return typeof val === 'number' && Number.isFinite(val) ? Number(val.toFixed(6)) : null;
  } catch {
    return null;
  }
}

interface MathPadModalProps {
  open: boolean;
  onClose: () => void;
  onInjectAmount: (value: string) => void;
}

const KEYS = ['(', ')', '%', '÷', '7', '8', '9', '×', '4', '5', '6', '-', '1', '2', '3', '+', '0', '000', '.', '='];

export function MathPadModal({ open, onClose, onInjectAmount }: MathPadModalProps) {
  const { showToast } = useToast();
  const [expr, setExpr] = useState('');
  const [result, setResult] = useState('');
  const [history, setHistory] = useState<HistoryEntry[]>(loadHistory);
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    } catch {
      // ignore
    }
  }, [history]);

  const handleKey = (key: string) => {
    if (key === '=') {
      const val = evaluateAccountingExpression(expr.replace(/×/g, '*').replace(/÷/g, '/'));
      if (val === null) {
        showToast('Expresión inválida', 'error');
        return;
      }
      const resStr = String(val);
      setResult(resStr);
      setHistory((prev) => [{ id: Date.now(), expr, result: resStr }, ...prev].slice(0, MAX_HISTORY));
      setExpr(resStr);
      return;
    }
    setExpr((prev) => prev + key);
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const cleaned = text.replace(/[^0-9+\-*/().,%]/g, '');
      if (cleaned) setExpr((prev) => prev + cleaned);
    } catch {
      showToast('No se pudo leer el portapapeles', 'error');
    }
  };

  const handleCopyResult = async () => {
    const toCopy = result || expr;
    if (!toCopy) return;
    await navigator.clipboard.writeText(toCopy);
    showToast('Copiado', 'success');
  };

  const handleInject = () => {
    const evaluated = evaluateAccountingExpression(expr.replace(/×/g, '*').replace(/÷/g, '/'));
    const val = evaluated !== null ? String(evaluated) : result || expr;
    if (!val || !Number.isFinite(Number(val))) {
      showToast('Calcula un número válido primero', 'error');
      return;
    }
    onInjectAmount(val.replace('.', ','));
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="Calculadora Auxiliar (50 Registros)" maxWidthClass="max-w-md">
      <div className="space-y-3">
        <div className="rounded-xl border border-subtle bg-input p-3 text-right">
          <div className="min-h-[22px] break-all text-xs font-medium tabular-nums text-muted">{expr || '0'}</div>
          <div className="mt-1 min-h-[34px] text-2xl font-extrabold tabular-nums text-primary">
            {result || expr || '0'}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <Button variant="secondary" onClick={() => setShowHistory((v) => !v)} className="flex-1 text-xs">
            <History className="h-4 w-4" />
            Historial ({history.length})
          </Button>
          <Button variant="secondary" onClick={() => void handlePaste()} className="text-xs">
            <ClipboardPaste className="h-4 w-4" />
            Pegar
          </Button>
          <Button variant="secondary" onClick={() => void handleCopyResult()} className="text-xs">
            <Copy className="h-4 w-4" />
          </Button>
        </div>

        {showHistory ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted">Últimos {MAX_HISTORY} cálculos</span>
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={() => setHistory([])}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-rose-400 hover:underline"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Limpiar
                </button>
              )}
            </div>
            <div className="max-h-60 space-y-1 overflow-y-auto">
              {history.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => {
                    setExpr(h.result);
                    setResult(h.result);
                    setShowHistory(false);
                  }}
                  className="flex w-full items-center justify-between rounded-xl border border-subtle bg-card-elevated px-3 py-2 text-left text-xs"
                >
                  <span className="truncate text-muted">{h.expr}</span>
                  <span className="ml-2 font-bold tabular-nums text-accent">= {h.result}</span>
                </button>
              ))}
              {history.length === 0 && <p className="py-6 text-center text-xs text-muted">Sin registros aún</p>}
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setExpr('');
                  setResult('');
                }}
                className="col-span-2 min-h-[46px] rounded-xl bg-rose-500/15 font-bold text-rose-400 active:scale-95"
              >
                C (Limpiar)
              </button>
              <button
                type="button"
                onClick={() => setExpr((p) => p.slice(0, -1))}
                className="col-span-2 flex min-h-[46px] items-center justify-center rounded-xl bg-card-elevated text-primary active:scale-95"
              >
                <Delete className="h-5 w-5" />
              </button>
              {KEYS.map((k) => {
                const isOp = ['+', '-', '×', '÷', '%'].includes(k);
                const isEq = k === '=';
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => handleKey(k)}
                    className={`min-h-[48px] rounded-xl text-base font-bold tabular-nums transition active:scale-95 ${
                      isEq
                        ? 'bg-emerald-600 text-white'
                        : isOp
                          ? 'bg-accent-soft text-accent'
                          : 'bg-card-elevated text-primary'
                    }`}
                  >
                    {k}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <Button onClick={handleInject} className="w-full">
          <ArrowDownToLine className="h-4 w-4" />
          Inyectar en Monto Principal
        </Button>
      </div>
    </Modal>
  );
}

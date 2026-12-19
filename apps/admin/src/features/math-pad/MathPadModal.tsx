import {
  applyMathKeyAtCursor,
  backspaceAtCursor,
  evaluateAccountingExpression,
  formatAmountInputLive,
  formatDateTimeCL,
  formatExpressionForDisplay,
  formatNumberEsCL,
  insertTextAtCursor,
  loadHistoryAtCursor,
  tokenizeMathDisplay,
  truncDecimals,
  type CalcHistoryEntry,
  type MathCursorState,
  type MathDisplayToken,
} from '@wcambios/domain';
import { Button, ConfirmModal, Modal, copyToClipboard, useToast } from '@wcambios/ui';
import { ArrowDownToLine, Calculator, Check, ClipboardPaste, Copy, Delete, History, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

const HISTORY_KEY = 'wcambios_math_history';
const STATE_KEY = 'wcambios_math_cursor_state';
const LEGACY_EXPR_KEY = 'wcambios_math_current_expr';
const MAX_HISTORY = 50;

function loadHistory(): CalcHistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? (JSON.parse(raw) as CalcHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

function loadSavedState(): MathCursorState {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<MathCursorState>;
      const expr = typeof parsed.expr === 'string' ? parsed.expr : '';
      const pos = typeof parsed.cursorPos === 'number' ? Math.max(0, Math.min(parsed.cursorPos, expr.length)) : expr.length;
      return { expr, cursorPos: pos, justEqualed: Boolean(parsed.justEqualed) };
    }
    const legacy = localStorage.getItem(LEGACY_EXPR_KEY) || '';
    return { expr: legacy, cursorPos: legacy.length, justEqualed: false };
  } catch {
    return { expr: '', cursorPos: 0, justEqualed: false };
  }
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function buildColoredHtml(tokens: MathDisplayToken[]): string {
  return tokens
    .map((t) => {
      const cls =
        t.kind === 'add'
          ? 'text-emerald-600 dark:text-emerald-400'
          : t.kind === 'sub'
            ? 'text-rose-600 dark:text-rose-400'
            : t.kind === 'special'
              ? 'text-amber-600 dark:text-amber-400'
              : 'text-primary';
      return `<span class="${cls}">${escapeHtml(t.text)}</span>`;
    })
    .join('');
}

function renderColoredTokens(formatted: string) {
  const tokens = tokenizeMathDisplay(formatted);
  return tokens.map((t, idx) => {
    const cls =
      t.kind === 'add'
        ? 'text-emerald-600 dark:text-emerald-400'
        : t.kind === 'sub'
          ? 'text-rose-600 dark:text-rose-400'
          : t.kind === 'special'
            ? 'text-amber-600 dark:text-amber-400'
            : 'text-primary';
    return (
      <span key={idx} className={cls}>
        {t.text}
      </span>
    );
  });
}

function readCursorPosFromDom(root: HTMLElement): number | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.startContainer)) return null;

  let unformatted = 0;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  while ((node = walker.nextNode())) {
    const txt = node.textContent || '';
    if (node === range.startContainer) {
      for (let i = 0; i < range.startOffset; i += 1) {
        if (txt[i] !== '.') unformatted += 1;
      }
      return unformatted;
    }
    for (let i = 0; i < txt.length; i += 1) {
      if (txt[i] !== '.') unformatted += 1;
    }
  }
  return unformatted;
}

function restoreCursorInDom(root: HTMLElement, targetPos: number) {
  const selection = window.getSelection();
  if (!selection) return;
  const range = document.createRange();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  let currentIdx = 0;
  let found = false;

  while ((node = walker.nextNode()) && !found) {
    const txt = node.textContent || '';
    for (let i = 0; i < txt.length; i += 1) {
      if (currentIdx === targetPos) {
        range.setStart(node, i);
        range.collapse(true);
        found = true;
        break;
      }
      if (txt[i] !== '.') currentIdx += 1;
    }
  }

  if (!found) {
    const last = root.lastChild;
    if (last && last.nodeType === Node.TEXT_NODE) {
      range.setStart(last, (last.textContent || '').length);
    } else if (last) {
      range.setStartAfter(last);
    } else {
      range.setStart(root, 0);
    }
    range.collapse(true);
  }

  selection.removeAllRanges();
  selection.addRange(range);
}

interface MathPadModalProps {
  open: boolean;
  onClose: () => void;
  onInjectAmount: (value: string) => void;
}

const KEYS = ['C', '()', '%', '÷', '7', '8', '9', '×', '4', '5', '6', '-', '1', '2', '3', '+', '0', '000', ',', '='];

export function MathPadModal({ open, onClose, onInjectAmount }: MathPadModalProps) {
  const { showToast } = useToast();
  const initialState = useMemo(() => loadSavedState(), []);
  const [calcState, setCalcState] = useState<MathCursorState>(initialState);
  const [lastEvaluatedExpr, setLastEvaluatedExpr] = useState('');
  const [history, setHistory] = useState<CalcHistoryEntry[]>(loadHistory);
  const [showHistory, setShowHistory] = useState(false);
  const [copiedFlash, setCopiedFlash] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const displayRef = useRef<HTMLDivElement | null>(null);
  const resultBoxRef = useRef<HTMLDivElement | null>(null);
  const holdTimeoutRef = useRef<number | null>(null);
  const holdIntervalRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    } catch {
      // ignorar
    }
  }, [history]);

  useEffect(() => {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(calcState));
      localStorage.setItem(LEGACY_EXPR_KEY, calcState.expr);
    } catch {
      // ignorar
    }
  }, [calcState]);

  const stopBackspaceHold = useCallback(() => {
    if (holdTimeoutRef.current !== null) {
      window.clearTimeout(holdTimeoutRef.current);
      holdTimeoutRef.current = null;
    }
    if (holdIntervalRef.current !== null) {
      window.clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
  }, []);

  useEffect(() => () => stopBackspaceHold(), [stopBackspaceHold]);

  const liveEval = useMemo(() => evaluateAccountingExpression(calcState.expr, true), [calcState.expr]);
  const displayExpr = useMemo(() => formatExpressionForDisplay(calcState.expr), [calcState.expr]);
  const displayResult = useMemo(() => {
    if (!calcState.expr) return '0';
    if (liveEval === null) return '';
    return formatNumberEsCL(liveEval, 0, 8);
  }, [calcState.expr, liveEval]);
  const isNegative = liveEval !== null && liveEval < 0;

  const syncCursorFromDom = useCallback(() => {
    const el = displayRef.current;
    if (!el) return;
    const pos = readCursorPosFromDom(el);
    if (pos !== null) {
      setCalcState((prev) =>
        prev.cursorPos === pos ? prev : { ...prev, cursorPos: Math.max(0, Math.min(pos, prev.expr.length)) },
      );
    }
  }, []);

  // Sincroniza HTML coloreado en contentEditable, auto-escala continua de fuente (40->18px), scroll y cursor
  useLayoutEffect(() => {
    if (!open || showHistory) return;
    const el = displayRef.current;
    if (el) {
      const tokens = tokenizeMathDisplay(displayExpr);
      const nextHtml = displayExpr ? buildColoredHtml(tokens) : '';
      if (el.innerHTML !== nextHtml) {
        el.innerHTML = nextHtml;
      }

      let opFont = 40;
      el.style.whiteSpace = 'nowrap';
      el.style.fontSize = `${opFont}px`;
      while (el.scrollWidth > el.clientWidth && opFont > 18) {
        opFont -= 1;
        el.style.fontSize = `${opFont}px`;
      }
      el.style.whiteSpace = 'pre-wrap';

      if (document.activeElement === el) {
        restoreCursorInDom(el, calcState.cursorPos);
      }
      if (calcState.cursorPos >= calcState.expr.length) {
        el.scrollTop = el.scrollHeight;
      }
    }

    const resEl = resultBoxRef.current;
    if (resEl) {
      if (calcState.justEqualed && lastEvaluatedExpr) {
        let exprFont = 15;
        resEl.style.whiteSpace = 'pre-wrap';
        resEl.style.fontSize = `${exprFont}px`;
        while (resEl.scrollHeight > resEl.clientHeight && exprFont > 11) {
          exprFont -= 1;
          resEl.style.fontSize = `${exprFont}px`;
        }
      } else {
        let resFont = 30;
        resEl.style.whiteSpace = 'nowrap';
        resEl.style.fontSize = `${resFont}px`;
        while (resEl.scrollWidth > resEl.clientWidth && resFont > 18) {
          resFont -= 1;
          resEl.style.fontSize = `${resFont}px`;
        }
        resEl.style.whiteSpace = 'pre-wrap';
      }
      resEl.scrollTop = resEl.scrollHeight;
    }
  }, [open, showHistory, displayExpr, calcState.cursorPos, calcState.expr.length, calcState.justEqualed, lastEvaluatedExpr, displayResult]);

  useEffect(() => {
    if (!open || showHistory) return;
    const timer = window.setTimeout(() => {
      const el = displayRef.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      restoreCursorInDom(el, calcState.cursorPos);
    }, 30);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, showHistory]);

  const handleKey = useCallback(
    (key: string) => {
      if (key === 'C') {
        setCalcState({ expr: '', cursorPos: 0, justEqualed: false });
        setLastEvaluatedExpr('');
        return;
      }
      if (key === 'BACK') {
        setLastEvaluatedExpr('');
        setCalcState((prev) => backspaceAtCursor(prev));
        return;
      }
      if (key === '=') {
        if (!calcState.expr.trim()) return;
        const val = evaluateAccountingExpression(calcState.expr, false);
        if (val === null) {
          showToast('Expresión inválida', 'error');
          return;
        }
        const formattedOp = formatExpressionForDisplay(calcState.expr);
        const formattedResult = formatNumberEsCL(val, 0, 8);
        const rawRes = String(val).replace('.', ',');
        setHistory((prev) =>
          [
            {
              id: Date.now(),
              expr: formattedOp,
              result: formattedResult,
              date: formatDateTimeCL(Date.now()),
            },
            ...prev,
          ].slice(0, MAX_HISTORY),
        );
        setLastEvaluatedExpr(formattedOp);
        setCalcState({ expr: rawRes, cursorPos: rawRes.length, justEqualed: true });
        return;
      }
      setLastEvaluatedExpr('');
      setCalcState((prev) => applyMathKeyAtCursor(prev, key));
    },
    [calcState.expr, showToast],
  );

  useEffect(() => {
    if (!open || showHistory) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key;
      if (/^[0-9]$/.test(k)) {
        e.preventDefault();
        handleKey(k);
      } else if (k === '.' || k === ',') {
        e.preventDefault();
        handleKey(',');
      } else if (k === '+') {
        e.preventDefault();
        handleKey('+');
      } else if (k === '-') {
        e.preventDefault();
        handleKey('-');
      } else if (k === '*') {
        e.preventDefault();
        handleKey('×');
      } else if (k === '/') {
        e.preventDefault();
        handleKey('÷');
      } else if (k === '%') {
        e.preventDefault();
        handleKey('%');
      } else if (k === '(' || k === ')') {
        e.preventDefault();
        setLastEvaluatedExpr('');
        setCalcState((prev) => insertTextAtCursor(prev, k));
      } else if (k === 'Enter' || k === '=') {
        e.preventDefault();
        handleKey('=');
      } else if (k === 'Backspace') {
        e.preventDefault();
        handleKey('BACK');
      } else if (k === 'Delete') {
        e.preventDefault();
        handleKey('C');
      } else if (k === 'ArrowLeft') {
        window.setTimeout(syncCursorFromDom, 0);
      } else if (k === 'ArrowRight') {
        window.setTimeout(syncCursorFromDom, 0);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, showHistory, handleKey, syncCursorFromDom]);

  const handlePaste = async () => {
    if (typeof window !== 'undefined' && (!window.isSecureContext || !navigator.clipboard?.readText)) {
      showToast('En HTTP local pega directamente manteniendo presionado en la pantalla de operación.', 'info');
      displayRef.current?.focus();
      return;
    }
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        showToast('El portapapeles está vacío', 'info');
        return;
      }
      setLastEvaluatedExpr('');
      setCalcState((prev) => insertTextAtCursor(prev, text));
      displayRef.current?.focus();
    } catch {
      showToast('No se pudo leer el portapapeles', 'error');
    }
  };

  const handleCopyDisplay = async () => {
    const resultText = liveEval !== null ? formatNumberEsCL(liveEval, 0, 8) : displayExpr;
    if (!resultText) return;
    const val =
      calcState.justEqualed && lastEvaluatedExpr
        ? `${lastEvaluatedExpr} = ${resultText}`
        : resultText;
    const ok = await copyToClipboard(val);
    if (ok) {
      setCopiedFlash(true);
      window.setTimeout(() => setCopiedFlash(false), 1600);
    } else {
      showToast('No se pudo copiar al portapapeles', 'error');
    }
  };

  const handleInject = () => {
    const evaluated = evaluateAccountingExpression(calcState.expr, true);
    if (evaluated === null || !Number.isFinite(evaluated) || evaluated <= 0) {
      showToast('Calcula un número válido positivo primero', 'error');
      return;
    }
    const truncated = truncDecimals(evaluated, 2);
    onInjectAmount(formatAmountInputLive(String(truncated).replace('.', ',')));
    onClose();
  };

  const handleLoadFromHistory = (h: CalcHistoryEntry) => {
    setLastEvaluatedExpr('');
    setCalcState((prev) => loadHistoryAtCursor(prev, h));
    setShowHistory(false);
  };

  const handleDisplayInput = () => {
    const el = displayRef.current;
    if (!el) return;
    const pos = readCursorPosFromDom(el);
    const rawText = (el.textContent || '').replace(/\./g, '').replace(/\*/g, '×').replace(/\//g, '÷');
    const cleanText = rawText.replace(/[^0-9+\-×÷(),%]/g, '');
    setLastEvaluatedExpr('');
    setCalcState({
      expr: cleanText,
      cursorPos: pos !== null ? Math.max(0, Math.min(pos, cleanText.length)) : cleanText.length,
      justEqualed: false,
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      icon={<Calculator className="h-4 w-4 shrink-0 text-accent" />}
      title="Calculadora Auxiliar (50 Registros)"
      maxWidthClass="max-w-md"
      compactHeader
    >
      <div className="space-y-2.5">
        {/* Doble pantalla con cursor móvil y auto-escalado continuo */}
        <div
          className="overflow-hidden rounded-lg border border-subtle bg-input shadow-inner"
          onPointerDown={(e) => {
            if (e.target !== displayRef.current && !displayRef.current?.contains(e.target as Node)) {
              e.preventDefault();
            }
          }}
        >
          <div className="relative">
            {!displayExpr && (
              <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-3xl font-bold tabular-nums text-muted/40">
                0
              </span>
            )}
            <div
              ref={displayRef}
              contentEditable
              inputMode="none"
              suppressContentEditableWarning
              role="textbox"
              aria-label="Operación matemática"
              onInput={handleDisplayInput}
              onClick={syncCursorFromDom}
              onKeyUp={syncCursorFromDom}
              onPointerUp={() => window.setTimeout(syncCursorFromDom, 0)}
              className="h-[92px] cursor-text overflow-y-auto overscroll-contain break-all px-3.5 py-2 text-right leading-[1.2] font-bold tabular-nums focus:outline-none"
            />
          </div>

          <button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => void handleCopyDisplay()}
            title="Tocar para copiar resultado"
            className="flex h-[68px] w-full cursor-pointer items-center justify-between gap-2 bg-[#00177F] px-3.5 py-1.5 text-right text-white transition hover:bg-[#0025C1] active:scale-[0.99]"
          >
            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-blue-200">
              {copiedFlash ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-300" /> ¡COPIADO!
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" /> Copiar
                </>
              )}
            </span>
            <div
              ref={resultBoxRef}
              className={`max-h-[56px] min-w-0 flex-1 overflow-y-auto break-all text-right leading-[1.2] font-extrabold tabular-nums [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
                isNegative ? 'text-rose-300' : 'text-white'
              }`}
            >
              {calcState.justEqualed && lastEvaluatedExpr ? (
                <span className="inline-block max-w-full rounded bg-white/10 px-2 py-0.5 font-bold">
                  {renderColoredTokens(lastEvaluatedExpr)}
                </span>
              ) : (
                displayResult || ' '
              )}
            </div>
          </button>
        </div>

        {/* Fila de utilidades rápida */}
        <div className="grid grid-cols-4 gap-1.5">
          <button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => void handlePaste()}
            className="flex min-h-[42px] cursor-pointer touch-manipulation select-none items-center justify-center gap-1 rounded-md border border-control bg-button-secondary text-xs font-bold text-primary shadow-btn transition hover:border-accent-subtle hover:bg-accent-soft active:scale-95"
          >
            <ClipboardPaste className="h-3.5 w-3.5 text-accent" />
            Pegar
          </button>
          <button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => setShowHistory((v) => !v)}
            className={`flex min-h-[42px] cursor-pointer touch-manipulation select-none items-center justify-center gap-1 rounded-md border text-xs font-bold shadow-btn transition active:scale-95 ${
              showHistory
                ? 'selected-subtle'
                : 'border-control bg-button-secondary text-primary hover:border-accent-subtle hover:bg-accent-soft'
            }`}
          >
            <History className="h-3.5 w-3.5 text-accent" />
            ({history.length})
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              stopBackspaceHold();
              handleKey('BACK');
              holdTimeoutRef.current = window.setTimeout(() => {
                holdIntervalRef.current = window.setInterval(() => {
                  handleKey('BACK');
                }, 75);
              }, 400);
            }}
            onPointerUp={stopBackspaceHold}
            onPointerLeave={stopBackspaceHold}
            onPointerCancel={stopBackspaceHold}
            aria-label="Retroceso"
            className="col-span-2 flex min-h-[42px] cursor-pointer touch-manipulation select-none items-center justify-center gap-1.5 rounded-md border border-control bg-button-secondary text-xs font-bold text-primary shadow-btn transition hover:border-rose-500/40 hover:bg-rose-500/10 active:scale-95"
          >
            <Delete className="h-4 w-4" />
            Borrar
          </button>
        </div>

        {showHistory ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted">Últimos {MAX_HISTORY} cálculos</span>
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-rose-500 hover:underline"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Limpiar todo
                </button>
              )}
            </div>
            <div className="max-h-64 space-y-1.5 overflow-y-auto pr-0.5">
              {history.map((h) => (
                <div
                  key={h.id}
                  className="space-y-1.5 rounded-md surface-subcard p-2.5 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => handleLoadFromHistory(h)}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 text-left"
                  >
                    <div className="min-w-0">
                      <div className="break-all font-bold tabular-nums">{renderColoredTokens(h.expr)}</div>
                      {h.date && <div className="text-[10px] text-muted/75">{h.date}</div>}
                    </div>
                    <span className="shrink-0 text-sm font-extrabold tabular-nums text-accent">= {h.result}</span>
                  </button>
                  <div className="flex flex-wrap items-center justify-end gap-1 border-t border-subtle/60 pt-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await copyToClipboard(`${h.expr} = ${h.result}`);
                        showToast(ok ? 'Operación + resultado copiado' : 'No se pudo copiar', ok ? 'success' : 'error');
                      }}
                      className="cursor-pointer rounded bg-input px-2 py-1 text-[10px] font-semibold text-muted transition hover:text-primary"
                    >
                      Op+Res
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await copyToClipboard(h.expr);
                        showToast(ok ? 'Operación copiada' : 'No se pudo copiar', ok ? 'success' : 'error');
                      }}
                      className="cursor-pointer rounded bg-input px-2 py-1 text-[10px] font-semibold text-muted transition hover:text-primary"
                    >
                      Operación
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await copyToClipboard(h.result);
                        showToast(ok ? 'Resultado copiado' : 'No se pudo copiar', ok ? 'success' : 'error');
                      }}
                      className="cursor-pointer rounded bg-accent-soft px-2 py-1 text-[10px] font-semibold text-accent"
                    >
                      Resultado
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(h.id)}
                      aria-label="Eliminar registro"
                      className="cursor-pointer rounded px-1.5 py-1 text-rose-500 transition hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
              {history.length === 0 && <p className="py-6 text-center text-xs text-muted">Sin registros aún</p>}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-1.5">
            {KEYS.map((k) => {
              const isClear = k === 'C';
              const isOp = ['+', '-', '×', '÷', '%', '()'].includes(k);
              const isEq = k === '=';
              return (
                <button
                  key={k}
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    handleKey(k);
                  }}
                  className={`min-h-[48px] cursor-pointer touch-manipulation select-none rounded-md text-base font-bold tabular-nums transition active:scale-95 ${
                    isEq
                      ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/30 hover:bg-blue-500'
                      : isClear
                        ? 'bg-rose-500/15 text-rose-500 hover:bg-rose-500/25'
                        : isOp
                          ? 'bg-accent-soft text-accent hover:opacity-90'
                          : 'bg-card-elevated text-primary hover:bg-accent-soft'
                  }`}
                >
                  {k}
                </button>
              );
            })}
          </div>
        )}

        <Button onClick={handleInject} className="w-full">
          <ArrowDownToLine className="h-4 w-4" />
          Inyectar en Monto Principal
        </Button>
      </div>

      <ConfirmModal
        open={confirmClearAll}
        onClose={() => setConfirmClearAll(false)}
        title="¿Borrar todo el historial?"
        description="Se eliminarán los registros guardados de la calculadora auxiliar."
        confirmLabel="Borrar Todo"
        onConfirm={() => {
          setHistory([]);
          setConfirmClearAll(false);
        }}
      />

      <ConfirmModal
        open={confirmDeleteId !== null}
        onClose={() => setConfirmDeleteId(null)}
        title="¿Eliminar registro?"
        description="Este cálculo se quitará del historial."
        confirmLabel="Eliminar"
        onConfirm={() => {
          setHistory((prev) => prev.filter((item) => item.id !== confirmDeleteId));
          setConfirmDeleteId(null);
        }}
      />
    </Modal>
  );
}

import { formatAmountInputLive } from './formatters.ts';

export interface CalcHistoryEntry {
  id: number;
  expr: string;
  result: string;
  date: string;
}

export interface MathCursorState {
  expr: string;
  cursorPos: number;
  justEqualed: boolean;
}

const OPERATORS = ['+', '-', '×', '÷'];
const OPS_AND_PERCENT = [...OPERATORS, '%'];

function clampPos(pos: number, expr: string): number {
  return Math.max(0, Math.min(pos, expr.length));
}

function replaceSlice(str: string, start: number, end: number, text: string): { expr: string; cursorPos: number } {
  const nextExpr = str.slice(0, start) + text + str.slice(end);
  return { expr: nextExpr, cursorPos: start + text.length };
}

function getNumericTokenBounds(expr: string, pos: number): { start: number; end: number; token: string } {
  let start = pos;
  while (start > 0 && /[\d,]/.test(expr.charAt(start - 1))) {
    start -= 1;
  }
  let end = pos;
  while (end < expr.length && /[\d,]/.test(expr.charAt(end))) {
    end += 1;
  }
  return { start, end, token: expr.slice(start, end) };
}

export function evaluateAccountingExpression(raw: string, allowTrailingOp = false): number | null {
  let clean = raw.trim();
  if (!clean) return null;
  clean = clean.replace(/×/g, '*').replace(/÷/g, '/').replace(/\./g, '').replace(/,/g, '.');

  if (allowTrailingOp) {
    while (clean.length > 0 && /[+\-*/(]$/.test(clean)) {
      clean = clean.slice(0, -1);
    }
    const openCount = (clean.match(/\(/g) || []).length;
    const closeCount = (clean.match(/\)/g) || []).length;
    if (openCount > closeCount) {
      clean += ')'.repeat(openCount - closeCount);
    }
    if (!clean) return null;
  }

  // Multiplicación implícita: 2(3) -> 2*(3), )( -> )*(, %2 -> %*2
  clean = clean
    .replace(/(\d|\))\(/g, '$1*(')
    .replace(/\)(\d)/g, ')*$1')
    .replace(/%(\d|\()/g, '%*$1');

  // Porcentajes contables: 1000+10% -> (1000+(1000*10/100)), 50% -> (50/100)
  clean = clean.replace(/(\d+(?:\.\d+)?)([+\-])(\d+(?:\.\d+)?)%/g, '($1$2($1*$3/100))');
  clean = clean.replace(/(\d+(?:\.\d+)?)%/g, '($1/100)');

  if (!/^[0-9+\-*/().]+$/.test(clean)) return null;
  try {
    const fn = new Function(`"use strict"; return (${clean});`) as () => unknown;
    const val = fn();
    return typeof val === 'number' && Number.isFinite(val) ? Number(val.toFixed(8)) : null;
  } catch {
    return null;
  }
}

export function formatExpressionForDisplay(raw: string): string {
  if (!raw) return '';
  // Formatea cada token numérico con puntos de miles manteniendo la coma decimal
  return raw.replace(/\d+(?:,\d*)?/g, (token) => formatAmountInputLive(token) || token);
}

export interface MathDisplayToken {
  text: string;
  kind: 'num' | 'add' | 'sub' | 'special';
}

export function tokenizeMathDisplay(formatted: string): MathDisplayToken[] {
  const parts = formatted.match(/([0-9.,]+|[+\-×÷%()])/g) || [];
  return parts.map((text) => {
    if (text === '+' || text === '×') return { text, kind: 'add' };
    if (text === '-' || text === '÷') return { text, kind: 'sub' };
    if (text === '(' || text === ')' || text === '%') return { text, kind: 'special' };
    return { text, kind: 'num' };
  });
}

export function smartInsertParenAtCursor(expr: string, cursorPos: number): { expr: string; cursorPos: number } {
  const pos = clampPos(cursorPos, expr);
  const openCount = (expr.match(/\(/g) || []).length;
  const closeCount = (expr.match(/\)/g) || []).length;
  const charBefore = expr.charAt(pos - 1);

  if (
    openCount > closeCount &&
    charBefore &&
    !OPERATORS.includes(charBefore) &&
    charBefore !== '(' &&
    charBefore !== ','
  ) {
    return replaceSlice(expr, pos, pos, ')');
  }
  if (charBefore && (/\d/.test(charBefore) || charBefore === ')' || charBefore === '%')) {
    return replaceSlice(expr, pos, pos, '×(');
  }
  return replaceSlice(expr, pos, pos, '(');
}

export function applyMathKeyAtCursor(state: MathCursorState, key: string): MathCursorState {
  const expr = state.expr;
  const pos = clampPos(state.cursorPos, expr);

  if (key === '()') {
    const baseExpr = state.justEqualed ? '' : expr;
    const basePos = state.justEqualed ? 0 : pos;
    const next = smartInsertParenAtCursor(baseExpr, basePos);
    return { ...next, justEqualed: false };
  }

  // Tras '=', dígitos/coma reinician operación; operador continúa sobre el resultado
  if (state.justEqualed) {
    if (OPERATORS.includes(key) || key === '%') {
      const nextExpr = (expr || '0') + key;
      return { expr: nextExpr, cursorPos: nextExpr.length, justEqualed: false };
    }
    if (key === ',') return { expr: '0,', cursorPos: 2, justEqualed: false };
    if (key === '000') return { expr: '0', cursorPos: 1, justEqualed: false };
    return { expr: key, cursorPos: key.length, justEqualed: false };
  }

  const charBefore = expr.charAt(pos - 1);

  if (key === '0' || key === '000') {
    if (expr === '0' && pos === 1) return { expr, cursorPos: pos, justEqualed: false };
    if (!charBefore || OPERATORS.includes(charBefore) || charBefore === '(') {
      const bounds = getNumericTokenBounds(expr, pos);
      if (bounds.token === '0' && bounds.start === pos - 1) {
        return { expr, cursorPos: pos, justEqualed: false };
      }
      return { ...replaceSlice(expr, pos, pos, '0'), justEqualed: false };
    }
    if (charBefore === ')' || charBefore === '%') {
      return { ...replaceSlice(expr, pos, pos, '×0'), justEqualed: false };
    }
    return { ...replaceSlice(expr, pos, pos, key), justEqualed: false };
  }

  if (key === ',') {
    const bounds = getNumericTokenBounds(expr, pos);
    if (bounds.token.includes(',')) return { expr, cursorPos: pos, justEqualed: false };
    if (!charBefore || OPERATORS.includes(charBefore) || charBefore === '(') {
      return { ...replaceSlice(expr, pos, pos, '0,'), justEqualed: false };
    }
    if (charBefore === ')' || charBefore === '%') {
      return { ...replaceSlice(expr, pos, pos, '×0,'), justEqualed: false };
    }
    return { ...replaceSlice(expr, pos, pos, ','), justEqualed: false };
  }

  if (key === '%') {
    if (!charBefore || OPS_AND_PERCENT.includes(charBefore) || charBefore === '(') {
      return { expr, cursorPos: pos, justEqualed: false };
    }
    return { ...replaceSlice(expr, pos, pos, '%'), justEqualed: false };
  }

  if (OPERATORS.includes(key)) {
    if (pos === 0 || charBefore === '(') {
      return key === '-' || key === '+'
        ? { ...replaceSlice(expr, pos, pos, key), justEqualed: false }
        : { expr, cursorPos: pos, justEqualed: false };
    }
    if (OPERATORS.includes(charBefore)) {
      if (pos === 1 && key !== '-') return { expr, cursorPos: pos, justEqualed: false };
      return { ...replaceSlice(expr, pos - 1, pos, key), justEqualed: false };
    }
    return { ...replaceSlice(expr, pos, pos, key), justEqualed: false };
  }

  if (/^\d$/.test(key)) {
    if (charBefore === ')' || charBefore === '%') {
      return { ...replaceSlice(expr, pos, pos, `×${key}`), justEqualed: false };
    }
    // Reemplaza cero solitario previo al cursor (evita '05' o '+05')
    const bounds = getNumericTokenBounds(expr, pos);
    if (bounds.token === '0' && bounds.end === pos) {
      return { ...replaceSlice(expr, bounds.start, bounds.end, key), justEqualed: false };
    }
    return { ...replaceSlice(expr, pos, pos, key), justEqualed: false };
  }

  return { ...replaceSlice(expr, pos, pos, key), justEqualed: false };
}

export function backspaceAtCursor(state: MathCursorState): MathCursorState {
  const pos = clampPos(state.cursorPos, state.expr);
  if (pos === 0) return { expr: state.expr, cursorPos: 0, justEqualed: false };
  return {
    ...replaceSlice(state.expr, pos - 1, pos, ''),
    justEqualed: false,
  };
}

export function insertTextAtCursor(state: MathCursorState, rawText: string): MathCursorState {
  const cleaned = rawText
    .replace(/\s+/g, '')
    .replace(/\./g, '')
    .replace(/\*/g, '×')
    .replace(/\//g, '÷')
    .replace(/[^0-9+\-×÷(),%]/g, '');
  if (!cleaned) return state;

  if (state.justEqualed || !state.expr) {
    return { expr: cleaned, cursorPos: cleaned.length, justEqualed: false };
  }
  const pos = clampPos(state.cursorPos, state.expr);
  return {
    ...replaceSlice(state.expr, pos, pos, cleaned),
    justEqualed: false,
  };
}

export function loadHistoryAtCursor(state: MathCursorState, entry: CalcHistoryEntry): MathCursorState {
  if (!state.expr.trim() || state.justEqualed) {
    const cleanOp = entry.expr.replace(/\./g, '');
    return { expr: cleanOp, cursorPos: cleanOp.length, justEqualed: false };
  }
  const rawResult = entry.result.replace(/\./g, '');
  const pos = clampPos(state.cursorPos, state.expr);
  return {
    ...replaceSlice(state.expr, pos, pos, rawResult),
    justEqualed: false,
  };
}

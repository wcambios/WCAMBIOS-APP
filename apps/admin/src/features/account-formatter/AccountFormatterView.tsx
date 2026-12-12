import {
  formatRawAccountText,
  getAutocompleteSuggestions,
  isInvalidAccountValue,
} from '@wcambios/domain';
import { Button, Input, SectionCard, copyToClipboard, useToast } from '@wcambios/ui';
import { ClipboardPaste, Copy, CreditCard, Eraser, Layers, Save, Wand2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { adminApi } from '../../services/adminApi.ts';
import type { SavedAccountRow } from '../../types/admin.ts';
import { SavedAccountsCard } from './SavedAccountsCard.tsx';

const LAST_FORMATTED_KEY = 'wcambios_last_formatted_account';

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function AccountFormatterView() {
  const { showToast } = useToast();
  const [rawText, setRawText] = useState('');
  const [detectedMode, setDetectedMode] = useState('');
  const [title, setTitle] = useState('');
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [accountNumber, setAccountNumber] = useState('');
  const [documentNumber, setDocumentNumber] = useState('');
  const [holderName, setHolderName] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountType, setAccountType] = useState('');

  const [accounts, setAccounts] = useState<SavedAccountRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [copyingSeq, setCopyingSeq] = useState(false);
  const [pasteHighlight, setPasteHighlight] = useState(false);
  const rawTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const bankSuggestions = useMemo(() => getAutocompleteSuggestions(), []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(LAST_FORMATTED_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Record<string, string>;
        setDetectedMode(parsed.detectedMode || '');
        setTitle(parsed.title || '');
        setAccountNumber(parsed.accountNumber || '');
        setDocumentNumber(parsed.documentNumber || '');
        setHolderName(parsed.holderName || '');
        setBankName(parsed.bankName || '');
        setAccountType(parsed.accountType || '');
      }
    } catch {
      // ignorar
    }

    adminApi
      .getAccounts()
      .then((res) => setAccounts(res.accounts))
      .catch(() => showToast('Error cargando agenda de cuentas', 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  useEffect(() => {
    try {
      localStorage.setItem(
        LAST_FORMATTED_KEY,
        JSON.stringify({ detectedMode, title, accountNumber, documentNumber, holderName, bankName, accountType }),
      );
    } catch {
      // ignorar
    }
  }, [detectedMode, title, accountNumber, documentNumber, holderName, bankName, accountType]);

  const runSequentialCopyValues = async (fields: {
    accountType: string;
    bankName: string;
    holderName: string;
    documentNumber: string;
    accountNumber: string;
  }) => {
    // Orden secuencial exacto del legado (300ms): Tipo, Banco, Titular, Documento, Cuenta, luego bloque consolidado
    const seqOrder = [
      fields.accountType,
      fields.bankName,
      fields.holderName,
      fields.documentNumber,
      fields.accountNumber,
    ].filter((v) => !isInvalidAccountValue(v));

    if (seqOrder.length === 0) {
      showToast('No hay campos válidos para copiar', 'error');
      return;
    }

    const consolidated = [
      fields.accountNumber,
      fields.documentNumber,
      fields.holderName,
      fields.bankName,
      fields.accountType,
    ]
      .filter((v) => !isInvalidAccountValue(v))
      .join('\n');

    setCopyingSeq(true);
    try {
      for (const item of seqOrder) {
        const ok = await copyToClipboard(item);
        if (!ok) throw new Error('clipboard_blocked');
        await sleep(300);
      }
      const okFinal = await copyToClipboard(consolidated);
      if (!okFinal) throw new Error('clipboard_blocked');
      showToast(`${seqOrder.length} campos + bloque copiados (300ms)`, 'success');
    } catch {
      showToast('El navegador bloqueó el portapapeles', 'error');
    } finally {
      setCopyingSeq(false);
    }
  };

  const handleParse = () => {
    if (!rawText.trim()) {
      showToast('Ingresa datos primero', 'error');
      return;
    }
    const parsed = formatRawAccountText(rawText);
    setDetectedMode(parsed.pais);
    setEditingId(undefined);
    setAccountNumber(parsed.numeroCuenta);
    setDocumentNumber(parsed.numeroDocumento);
    setHolderName(parsed.nombresApellidos);
    setBankName(parsed.banco);
    setAccountType(parsed.tipoCuenta);
    if (!title.trim() && !isInvalidAccountValue(parsed.nombresApellidos)) {
      setTitle(parsed.nombresApellidos);
    }
    showToast(`Detectado: ${parsed.pais || 'Formato general'}`, 'success');
  };

  const handlePasteRaw = async () => {
    if (typeof window !== 'undefined' && window.isSecureContext && navigator.clipboard?.readText) {
      try {
        const text = await navigator.clipboard.readText();
        if (!text.trim()) {
          showToast('El portapapeles está vacío', 'info');
          return;
        }
        setRawText(text);
        showToast('Texto pegado', 'success');
        return;
      } catch {
        // Continuar con fallback de enfoque / execCommand
      }
    }

    const el = rawTextareaRef.current;
    if (el) {
      const prevVal = el.value;
      el.focus();
      el.select();
      try {
        const pasted = document.execCommand('paste');
        if (pasted && el.value !== prevVal && el.value.trim()) {
          setRawText(el.value);
          showToast('Texto pegado', 'success');
          return;
        }
      } catch {
        // Bloqueado por el navegador en contextos sin HTTPS o sin permiso
      }
      setPasteHighlight(true);
      window.setTimeout(() => setPasteHighlight(false), 2500);
    }

    const isHttpLocal = typeof window !== 'undefined' && !window.isSecureContext;
    showToast(
      isHttpLocal
        ? 'En HTTP local el navegador bloquea Pegar automático (en HTTPS funciona directo). Toca y mantén en el recuadro resaltado → Pegar.'
        : 'Permiso de portapapeles denegado. Mantén presionado en el recuadro resaltado y pulsa Pegar.',
      'info',
    );
  };

  const handleClearAllFields = () => {
    setRawText('');
    setDetectedMode('');
    setEditingId(undefined);
    setTitle('');
    setAccountNumber('');
    setDocumentNumber('');
    setHolderName('');
    setBankName('');
    setAccountType('');
    try {
      localStorage.removeItem(LAST_FORMATTED_KEY);
    } catch {
      // ignorar
    }
  };

  const handleSaveAccount = async () => {
    if (title.trim().length < 3 || isInvalidAccountValue(title)) {
      showToast('Ingresa un título/alias válido de al menos 3 letras', 'error');
      return;
    }
    try {
      const res = await adminApi.saveAccount({
        id: editingId,
        title: title.trim(),
        accountNumber,
        documentNumber,
        holderName,
        bankName,
        accountType,
      });
      setAccounts(res.accounts);
      setEditingId(res.id);
      showToast('Cuenta guardada en agenda D1', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error guardando cuenta', 'error');
    }
  };

  const copySingleField = async (val: string, label: string) => {
    if (isInvalidAccountValue(val)) {
      showToast(`${label} no es válido para copiar`, 'error');
      return;
    }
    const ok = await copyToClipboard(val);
    showToast(ok ? `¡${label} copiado!` : 'No se pudo copiar al portapapeles', ok ? 'success' : 'error');
  };

  const consolidatedBlock = [accountNumber, documentNumber, holderName, bankName, accountType]
    .filter((v) => !isInvalidAccountValue(v))
    .join('\n');

  const fieldDefs = [
    { label: 'Banco / Compañía', value: bankName, set: setBankName, placeholder: 'Banco (ej: 0102 BANCO DE VENEZUELA)', list: 'wcambios-banks', mono: false },
    { label: 'Cuenta / Teléfono / CCI', value: accountNumber, set: setAccountNumber, placeholder: 'Cuenta (20 dígitos) / Teléfono / CCI', mono: true },
    { label: 'Cédula / DNI / RIF', value: documentNumber, set: setDocumentNumber, placeholder: 'Cédula / DNI / RIF', mono: true },
    { label: 'Nombre del Titular', value: holderName, set: setHolderName, placeholder: 'Nombre del Titular', mono: false },
    { label: 'Tipo de Cuenta', value: accountType, set: setAccountType, placeholder: 'CORRIENTE / AHORRO / PAGO MÓVIL', mono: false },
  ];

  return (
    <div className="space-y-4">
      <SectionCard
        title="Formateador de Cuentas y Pago Móvil"
        icon={<CreditCard className="h-4 w-4 shrink-0 text-accent" />}
        badge={
          detectedMode ? (
            <span className="rounded-lg bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent">
              {detectedMode}
            </span>
          ) : undefined
        }
        actions={
          <>
            <Button variant="secondary" onClick={() => void handlePasteRaw()} className="min-h-[38px] px-2.5 text-xs">
              <ClipboardPaste className="h-3.5 w-3.5 text-accent" />
              Pegar
            </Button>
            <Button variant="secondary" onClick={handleClearAllFields} className="min-h-[38px] px-2.5 text-xs">
              <Eraser className="h-3.5 w-3.5 text-rose-500" />
              Borrar / Nueva
            </Button>
            <Button onClick={handleParse} className="min-h-[38px] px-3 text-xs">
              <Wand2 className="h-3.5 w-3.5" />
              Extraer
            </Button>
          </>
        }
        footer={
          <div className="grid gap-2 sm:grid-cols-3">
            <Button
              onClick={() =>
                void runSequentialCopyValues({ accountType, bankName, holderName, documentNumber, accountNumber })
              }
              disabled={copyingSeq}
            >
              <Layers className="h-4 w-4" />
              {copyingSeq ? 'Copiando...' : 'Copiado Secuencial (300ms)'}
            </Button>
            <Button
              variant="secondary"
              onClick={async () => {
                if (!consolidatedBlock) {
                  showToast('No hay campos válidos para copiar', 'error');
                  return;
                }
                const ok = await copyToClipboard(consolidatedBlock);
                showToast(ok ? 'Bloque formateado copiado' : 'No se pudo copiar al portapapeles', ok ? 'success' : 'error');
              }}
            >
              <Copy className="h-4 w-4" />
              Copiar Bloque
            </Button>
            <Button variant="secondary" onClick={() => void handleSaveAccount()}>
              <Save className="h-4 w-4 text-accent" />
              {editingId ? 'Actualizar Agenda' : 'Guardar en Agenda'}
            </Button>
          </div>
        }
      >
        <textarea
          ref={rawTextareaRef}
          rows={3}
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder="Pega aquí el mensaje crudo del cliente (Banco, Cuenta/Pago Móvil, Cédula/DNI, Nombre)..."
          className={`w-full rounded-xl border bg-input p-3 text-sm text-primary placeholder:text-muted/60 focus:border-blue-500 focus:outline-none ${
            pasteHighlight ? 'border-blue-500 ring-2 ring-blue-500/30' : 'border-subtle'
          }`}
        />

        <div className="grid gap-2 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-[11px] font-semibold text-muted">
              Título / Alias en Agenda {editingId && <span className="text-accent">(Editando existente)</span>}
            </label>
            <Input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Título / Alias en Agenda (ej: CLIENTE JUAN)"
              className="rounded-xl px-3 text-sm font-semibold sm:text-sm"
            />
          </div>

          {fieldDefs.map((f) => {
            const invalid = f.value.trim().length > 0 && isInvalidAccountValue(f.value);
            return (
              <div key={f.label}>
                <label className="mb-1 block text-[11px] font-semibold text-muted">{f.label}</label>
                <Input
                  type="text"
                  list={f.list}
                  value={f.value}
                  onChange={(e) => f.set(e.target.value)}
                  placeholder={f.placeholder}
                  className={`rounded-xl px-3 text-sm font-semibold sm:text-sm ${
                    invalid ? 'border-rose-500/60 bg-rose-500/5 text-rose-500' : 'text-primary'
                  } ${f.mono ? 'font-bold tabular-nums' : ''}`}
                  endAdornment={
                    <button
                      type="button"
                      onClick={() => void copySingleField(f.value, f.label)}
                      title={`Copiar ${f.label}`}
                      className="inline-flex min-h-[30px] min-w-[30px] cursor-pointer items-center justify-center rounded-lg text-muted transition hover:bg-accent-soft hover:text-accent"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  }
                />
              </div>
            );
          })}
          <datalist id="wcambios-banks">
            {bankSuggestions.map((b) => (
              <option key={b} value={b} />
            ))}
          </datalist>
        </div>
      </SectionCard>

      <SavedAccountsCard
        accounts={accounts}
        loading={loading}
        copyingSeq={copyingSeq}
        onSelect={(acc) => {
          setEditingId(acc.id);
          setTitle(acc.title);
          setAccountNumber(acc.account_number);
          setDocumentNumber(acc.document_number);
          setHolderName(acc.holder_name);
          setBankName(acc.bank_name);
          setAccountType(acc.account_type);
        }}
        onSequentialCopyItem={(acc) =>
          runSequentialCopyValues({
            accountType: acc.account_type,
            bankName: acc.bank_name,
            holderName: acc.holder_name,
            documentNumber: acc.document_number,
            accountNumber: acc.account_number,
          })
        }
        onDeleteOne={async (id) => {
          try {
            const res = await adminApi.deleteAccount(id);
            setAccounts(res.accounts);
            if (editingId === id) setEditingId(undefined);
            showToast('Cuenta eliminada', 'info');
          } catch {
            showToast('Error al eliminar cuenta', 'error');
          }
        }}
        onDeleteAll={async (pin) => {
          try {
            const res = await adminApi.deleteAllAccounts(pin);
            setAccounts(res.accounts);
            setEditingId(undefined);
            showToast('Agenda borrada por completo', 'info');
          } catch (err) {
            showToast(err instanceof Error ? err.message : 'Error al limpiar la agenda', 'error');
            throw err;
          }
        }}
      />
    </div>
  );
}

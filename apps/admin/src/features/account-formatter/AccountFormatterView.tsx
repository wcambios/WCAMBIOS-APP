import {
  formatRawAccountText,
  getBankSelectOptions,
  isInvalidAccountValue,
} from '@wcambios/domain';
import {
  BankCombobox,
  Button,
  IconButton,
  Input,
  LoadingOverlay,
  SectionCard,
  Textarea,
  copyToClipboard,
  useToast,
} from '@wcambios/ui';
import { BookMarked, ClipboardPaste, Copy, CreditCard, Eraser, Layers, Save, Wand2 } from 'lucide-react';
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
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [copyingSeq, setCopyingSeq] = useState(false);
  const [pasteHighlight, setPasteHighlight] = useState(false);
  const [agendaOpen, setAgendaOpen] = useState(false);
  const rawTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const bankSelectOptions = useMemo(() => getBankSelectOptions(), []);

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
    setBusyLabel(editingId ? 'Actualizando cuenta en agenda...' : 'Guardando cuenta en agenda D1...');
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
    } finally {
      setBusyLabel(null);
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
    { label: 'Cuenta / Teléfono / CCI', value: accountNumber, set: setAccountNumber, placeholder: 'Cuenta (20 dígitos) / Teléfono / CCI', mono: true },
    { label: 'Cédula / DNI / RIF', value: documentNumber, set: setDocumentNumber, placeholder: 'Cédula / DNI / RIF', mono: true },
    { label: 'Nombre del Titular', value: holderName, set: setHolderName, placeholder: 'Nombre del Titular', mono: false },
  ];

  const renderTextField = (f: (typeof fieldDefs)[number]) => {
    const invalid = f.value.trim().length > 0 && isInvalidAccountValue(f.value);
    return (
      <div key={f.label}>
        <label className="mb-0.5 block text-[11px] leading-tight font-semibold text-muted">{f.label}</label>
        <Input
          type="text"
          value={f.value}
          onChange={(e) => f.set(e.target.value)}
          onClear={() => f.set('')}
          placeholder={f.placeholder}
          className={`rounded-md px-2.5 text-sm font-semibold sm:text-sm ${
            invalid ? 'border-rose-500/60 bg-rose-500/5 text-rose-500' : 'text-primary'
          } ${f.mono ? 'font-bold tabular-nums' : ''}`}
          endAdornment={
            <IconButton
              variant="ghost"
              size="xs"
              onClick={() => void copySingleField(f.value, f.label)}
              title={`Copiar ${f.label}`}
              className="min-h-[28px] min-w-[28px]"
            >
              <Copy className="h-3.5 w-3.5" />
            </IconButton>
          }
        />
      </div>
    );
  };

  return (
    <div className="space-y-2 sm:space-y-3">
      <SectionCard
        title="Formateador de Cuentas y Pago Móvil"
        icon={<CreditCard className="h-4 w-4 shrink-0 text-accent" />}
        badge={
          detectedMode ? (
            <span className="rounded bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent">
              {detectedMode}
            </span>
          ) : undefined
        }
        footer={
          <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
            <Button
              onClick={() =>
                void runSequentialCopyValues({ accountType, bankName, holderName, documentNumber, accountNumber })
              }
              disabled={copyingSeq}
              className="whitespace-nowrap px-2 text-xs sm:px-3"
            >
              <Layers className="h-4 w-4 shrink-0" />
              <span>{copyingSeq ? 'Copiando...' : 'Copia Secuencia'}</span>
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
              className="whitespace-nowrap px-2 text-xs sm:px-3"
            >
              <Copy className="h-4 w-4 shrink-0" />
              <span>Copiar Bloque</span>
            </Button>
            <Button
              variant="secondary"
              onClick={() => void handleSaveAccount()}
              className="whitespace-nowrap px-2 text-xs sm:px-3"
            >
              <Save className="h-4 w-4 shrink-0 text-accent" />
              <span>{editingId ? 'Actualizar Agenda' : 'Guardar Agenda'}</span>
            </Button>
            <Button
              variant="secondary"
              onClick={() => setAgendaOpen(true)}
              className="whitespace-nowrap px-2 text-xs sm:px-3"
            >
              <BookMarked className="h-4 w-4 shrink-0 text-accent" />
              <span>Ver Agenda ({accounts.length})</span>
            </Button>
          </div>
        }
      >
        <div className="space-y-1.5">
          <Textarea
            ref={rawTextareaRef}
            rows={6}
            highlighted={pasteHighlight}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Pega aquí el mensaje crudo del cliente (Banco, Cuenta/Pago Móvil, Cédula/DNI, Nombre)..."
            className="p-2 text-sm leading-snug"
          />
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            <Button variant="secondary" onClick={() => void handlePasteRaw()} className="px-2.5 text-xs">
              <ClipboardPaste className="h-3.5 w-3.5 text-accent" />
              Pegar
            </Button>
            <Button variant="secondary" onClick={handleClearAllFields} className="px-2.5 text-xs">
              <Eraser className="h-3.5 w-3.5 text-rose-500" />
              Borrar
            </Button>
            <Button onClick={handleParse} className="px-3 text-xs">
              <Wand2 className="h-3.5 w-3.5" />
              Ejecutar
            </Button>
          </div>
        </div>

        <div className="grid gap-1.5 sm:grid-cols-2 sm:gap-2">
          <div>
            <label className="mb-0.5 block text-[11px] leading-tight font-semibold text-muted">
              Título / Alias en Agenda {editingId && <span className="text-accent">(Editando)</span>}
            </label>
            <Input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onClear={() => setTitle('')}
              placeholder="Título / Alias en Agenda (ej: CLIENTE JUAN)"
              className="rounded-md px-2.5 text-sm font-semibold sm:text-sm"
            />
          </div>

          {fieldDefs.map(renderTextField)}

          <div>
            <label className="mb-0.5 block text-[11px] leading-tight font-semibold text-muted">Banco / Compañía</label>
            <BankCombobox
              value={bankName}
              options={bankSelectOptions}
              onChange={setBankName}
              onCopy={() => void copySingleField(bankName, 'Banco / Compañía')}
              placeholder="Banco (ej: 0102 BANCO DE VENEZUELA)"
              invalid={bankName.trim().length > 0 && isInvalidAccountValue(bankName)}
            />
          </div>

          {renderTextField({
            label: 'Tipo de Cuenta',
            value: accountType,
            set: setAccountType,
            placeholder: 'CORRIENTE / AHORRO / PAGO MÓVIL',
            mono: false,
          })}
        </div>
      </SectionCard>

      <SavedAccountsCard
        open={agendaOpen}
        onClose={() => setAgendaOpen(false)}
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
          setBusyLabel('Eliminando cuenta de agenda...');
          try {
            const res = await adminApi.deleteAccount(id);
            setAccounts(res.accounts);
            if (editingId === id) setEditingId(undefined);
            showToast('Cuenta eliminada', 'info');
          } catch {
            showToast('Error al eliminar cuenta', 'error');
          } finally {
            setBusyLabel(null);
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

      <LoadingOverlay
        open={busyLabel !== null}
        label={busyLabel || 'Guardando cuenta en agenda...'}
      />
    </div>
  );
}

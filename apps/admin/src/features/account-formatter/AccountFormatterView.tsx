import { formatRawAccountText, getAutocompleteSuggestions } from '@wcambios/domain';
import { Button, Spinner, useToast } from '@wcambios/ui';
import { BookMarked, Copy, Layers, Save, Search, Trash2, Wand2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { adminApi } from '../../services/adminApi.ts';
import type { SavedAccountRow } from '../../types/admin.ts';

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function AccountFormatterView() {
  const { showToast } = useToast();
  const [rawText, setRawText] = useState('');
  const [title, setTitle] = useState('');
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [accountNumber, setAccountNumber] = useState('');
  const [documentNumber, setDocumentNumber] = useState('');
  const [holderName, setHolderName] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountType, setAccountType] = useState('');

  const [accounts, setAccounts] = useState<SavedAccountRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [copyingSeq, setCopyingSeq] = useState(false);

  const bankSuggestions = useMemo(() => getAutocompleteSuggestions(), []);

  useEffect(() => {
    adminApi
      .getAccounts()
      .then((res) => setAccounts(res.accounts))
      .catch(() => showToast('Error cargando agenda de cuentas', 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  const handleParse = () => {
    if (!rawText.trim()) return;
    const parsed = formatRawAccountText(rawText);
    setAccountNumber(parsed.numeroCuenta);
    setDocumentNumber(parsed.numeroDocumento);
    setHolderName(parsed.nombresApellidos);
    setBankName(parsed.banco);
    setAccountType(parsed.tipoCuenta);
    if (!title.trim() && parsed.nombresApellidos) setTitle(parsed.nombresApellidos);
    showToast(`Detectado: ${parsed.pais || 'Formato'}`, 'success');
  };

  const handleSequentialCopy = async () => {
    const items = [bankName, documentNumber, accountNumber, holderName].filter((s) => s.trim().length > 0);
    if (items.length === 0) {
      showToast('No hay datos para copiar', 'error');
      return;
    }
    setCopyingSeq(true);
    try {
      for (const item of items) {
        await navigator.clipboard.writeText(item);
        await sleep(300);
      }
      showToast(`${items.length} campos copiados secuencialmente (300ms)`, 'success');
    } catch {
      showToast('El navegador bloqueó el portapapeles', 'error');
    } finally {
      setCopyingSeq(false);
    }
  };

  const handleSaveAccount = async () => {
    if (title.trim().length < 3) {
      showToast('Ingresa un título/alias de al menos 3 letras', 'error');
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

  const handleSelectSaved = (acc: SavedAccountRow) => {
    setEditingId(acc.id);
    setTitle(acc.title);
    setAccountNumber(acc.account_number);
    setDocumentNumber(acc.document_number);
    setHolderName(acc.holder_name);
    setBankName(acc.bank_name);
    setAccountType(acc.account_type);
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await adminApi.deleteAccount(id);
      setAccounts(res.accounts);
      if (editingId === id) setEditingId(undefined);
      showToast('Cuenta eliminada', 'info');
    } catch {
      showToast('Error al eliminar cuenta', 'error');
    }
  };

  const filteredAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.bank_name.toLowerCase().includes(q) ||
        a.account_number.includes(q) ||
        a.document_number.includes(q),
    );
  }, [accounts, search]);

  const formattedBlock = [
    bankName && `Banco: ${bankName}`,
    accountType && `Tipo: ${accountType}`,
    accountNumber && `Cuenta/Tel: ${accountNumber}`,
    documentNumber && `Doc: ${documentNumber}`,
    holderName && `Titular: ${holderName}`,
  ]
    .filter(Boolean)
    .join('\n');

  return (
    <div className="space-y-4">
      <section className="space-y-3 rounded-2xl border border-subtle bg-card p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-primary">Formateador de Cuentas y Pago Móvil</h2>
          <Button variant="secondary" onClick={handleParse} className="text-xs">
            <Wand2 className="h-4 w-4 text-emerald-400" />
            Extraer Automático
          </Button>
        </div>

        <textarea
          rows={3}
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder="Pega aquí el mensaje crudo del cliente (Banco, Cuenta/Pago Móvil, Cédula/DNI, Nombre)..."
          className="w-full rounded-xl border border-subtle bg-input p-3 text-sm text-primary placeholder:text-muted/60 focus:border-emerald-500 focus:outline-none"
        />

        <div className="grid gap-2 sm:grid-cols-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Título / Alias en Agenda"
            className="min-h-[42px] rounded-xl border border-subtle bg-input px-3 text-sm font-semibold text-primary"
          />
          <input
            type="text"
            list="wcambios-banks"
            value={bankName}
            onChange={(e) => setBankName(e.target.value)}
            placeholder="Banco (ej: 0102 BANCO DE VENEZUELA)"
            className="min-h-[42px] rounded-xl border border-subtle bg-input px-3 text-sm font-semibold text-primary"
          />
          <datalist id="wcambios-banks">
            {bankSuggestions.map((b) => (
              <option key={b} value={b} />
            ))}
          </datalist>
          <input
            type="text"
            value={accountNumber}
            onChange={(e) => setAccountNumber(e.target.value)}
            placeholder="Cuenta (20 dígitos) / Teléfono / CCI"
            className="min-h-[42px] rounded-xl border border-subtle bg-input px-3 text-sm font-bold tabular-nums text-primary"
          />
          <input
            type="text"
            value={documentNumber}
            onChange={(e) => setDocumentNumber(e.target.value)}
            placeholder="Cédula / DNI / RIF"
            className="min-h-[42px] rounded-xl border border-subtle bg-input px-3 text-sm font-bold tabular-nums text-primary"
          />
          <input
            type="text"
            value={holderName}
            onChange={(e) => setHolderName(e.target.value)}
            placeholder="Nombre del Titular"
            className="min-h-[42px] rounded-xl border border-subtle bg-input px-3 text-sm font-semibold text-primary"
          />
          <input
            type="text"
            value={accountType}
            onChange={(e) => setAccountType(e.target.value)}
            placeholder="Tipo (CORRIENTE / AHORRO / PAGO MÓVIL)"
            className="min-h-[42px] rounded-xl border border-subtle bg-input px-3 text-sm font-semibold text-primary"
          />
        </div>

        <div className="grid gap-2 sm:grid-cols-3">
          <Button onClick={() => void handleSequentialCopy()} disabled={copyingSeq}>
            <Layers className="h-4 w-4" />
            {copyingSeq ? 'Copiando...' : 'Copiado Secuencial (300ms)'}
          </Button>
          <Button
            variant="secondary"
            onClick={async () => {
              if (!formattedBlock) return;
              await navigator.clipboard.writeText(formattedBlock);
              showToast('Bloque formateado copiado', 'success');
            }}
          >
            <Copy className="h-4 w-4" />
            Copiar Bloque
          </Button>
          <Button variant="secondary" onClick={() => void handleSaveAccount()}>
            <Save className="h-4 w-4 text-emerald-400" />
            {editingId ? 'Actualizar Agenda' : 'Guardar en Agenda'}
          </Button>
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-subtle bg-card p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookMarked className="h-4 w-4 text-emerald-400" />
            <h3 className="text-sm font-extrabold text-primary">Agenda Guardada ({accounts.length})</h3>
          </div>
          <div className="relative flex items-center rounded-xl border border-subtle bg-input px-3">
            <Search className="h-4 w-4 text-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar cuenta..."
              className="min-h-[38px] bg-transparent px-2 text-xs text-primary focus:outline-none"
            />
          </div>
        </div>

        {loading ? (
          <Spinner label="Cargando agenda..." />
        ) : (
          <div className="space-y-2">
            {filteredAccounts.map((acc) => (
              <div
                key={acc.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-subtle bg-card-elevated/50 p-3"
              >
                <button
                  type="button"
                  onClick={() => handleSelectSaved(acc)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="truncate text-sm font-bold text-primary">{acc.title}</div>
                  <div className="truncate text-xs text-muted">
                    {acc.bank_name} · <span className="tabular-nums">{acc.account_number}</span> · Doc{' '}
                    <span className="tabular-nums">{acc.document_number}</span>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(acc.id)}
                  aria-label="Eliminar cuenta"
                  className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-rose-400 hover:bg-rose-500/15"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

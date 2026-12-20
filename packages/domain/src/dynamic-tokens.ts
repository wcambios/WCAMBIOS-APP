import { COUNTRIES, type CountryCode } from './countries.ts';
import { formatDateTimeCL, formatNumberEsCL, getChileNowParts } from './formatters.ts';
import { calculateMobileRechargeCLP, type CarrierType } from './mobile-recharge.ts';

export interface DynamicRouteEntry {
  originCode: CountryCode;
  destCode: CountryCode;
  rate: number;
  decimals: number;
  minAmountLabel: string;
  rateUnitLabel: string;
  isDraft?: boolean;
}

export interface DynamicDollarEntry {
  countryCode: CountryCode;
  parallelRate: number;
  officialRate: number;
  euroRate?: number;
}

export interface DynamicRechargeEntry {
  carrier: CarrierType;
  amountBs: number;
  finalClp: number;
  showInFlyer: boolean;
  sortOrder: number;
}

export interface DynamicAdsContext {
  publishedAt?: number;
  adsUpdatedAt?: number;
  routes: DynamicRouteEntry[];
  referenceDollars: DynamicDollarEntry[];
  flyerNotes?: Partial<Record<CountryCode, { noteBox1: string; noteBox2: string }>>;
  mobileRecharges?: DynamicRechargeEntry[];
}

export function getDynamicContextTimestamp(ctx: Pick<DynamicAdsContext, 'publishedAt' | 'adsUpdatedAt'>): number {
  const effective = Math.max(ctx.adsUpdatedAt || 0, ctx.publishedAt || 0);
  return effective > 0 ? effective : Date.now();
}

export interface DynamicTokenOption {
  token: string;
  label: string;
  preview: string;
  countries?: CountryCode[];
}

export interface DynamicTokenCategory {
  id: string;
  title: string;
  items: DynamicTokenOption[];
}

function formatRateExact(value: number, decimals: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0';
  const safeDec = Math.max(0, Math.min(8, Math.trunc(decimals)));
  return formatNumberEsCL(value, safeDec, safeDec);
}

function formatChileTime(timestamp: number): string {
  const parts = new Intl.DateTimeFormat('es-CL', {
    timeZone: 'America/Santiago',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(timestamp));
  return parts;
}

export function resolveDynamicTokenValue(tokenKey: string, ctx: DynamicAdsContext): string {
  const nowMs = getDynamicContextTimestamp(ctx);

  if (tokenKey.startsWith('RATE:')) {
    const [originCode, destCode] = tokenKey.slice(5).split('_') as [CountryCode, CountryCode];
    const match = ctx.routes.find((r) => r.originCode === originCode && r.destCode === destCode);
    return match ? formatRateExact(match.rate, match.decimals) : '-';
  }

  if (tokenKey.startsWith('RATE_MIN:')) {
    const [originCode, destCode] = tokenKey.slice(9).split('_') as [CountryCode, CountryCode];
    const match = ctx.routes.find((r) => r.originCode === originCode && r.destCode === destCode);
    return match?.minAmountLabel || '-';
  }

  if (tokenKey.startsWith('USD:')) {
    const sub = tokenKey.slice(4);
    const [countryCode, field] = sub.split('_') as [CountryCode, string];
    const row = ctx.referenceDollars.find((d) => d.countryCode === countryCode);
    if (!row) return '0,00';
    if (field === 'PARALLEL') return formatNumberEsCL(row.parallelRate, 2, 2);
    if (field === 'EURO') return formatNumberEsCL(row.euroRate ?? 0, 2, 2);
    if (field === 'OFFICIAL' || field === 'BCV' || field === 'TRM') {
      return formatNumberEsCL(row.officialRate, 2, 2);
    }
    return '0,00';
  }

  if (tokenKey.startsWith('NOTE:')) {
    const [originCode, box] = tokenKey.slice(5).split('_') as [CountryCode, string];
    const note = ctx.flyerNotes?.[originCode];
    if (!note) return '';
    return box === '2' ? note.noteBox2 : note.noteBox1;
  }

  if (tokenKey.startsWith('RECHARGE:')) {
    const sub = tokenKey.slice(9);
    const clVe = ctx.routes.find((r) => r.originCode === 'CL' && r.destCode === 'VE');
    if (sub === 'CL_VE_RATE') {
      return clVe ? formatRateExact(clVe.rate, clVe.decimals) : '0';
    }
    const listMatch = /^(MOVISTAR|DIGITEL|MOVILNET)_(LIST|COMPACT)$/.exec(sub);
    if (listMatch) {
      const carrier = listMatch[1] as CarrierType;
      const compact = listMatch[2] === 'COMPACT';
      const rows = (ctx.mobileRecharges || [])
        .filter((p) => p.carrier === carrier && p.showInFlyer)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .slice(0, 5);
      if (rows.length === 0) return compact ? 'Sin planes' : 'Sin planes';
      return rows
        .map((p) =>
          compact
            ? `${formatNumberEsCL(p.amountBs, 0, 0)} - ${formatNumberEsCL(p.finalClp, 0, 0)}`
            : `${formatNumberEsCL(p.amountBs, 0, 0)} Bs - ${formatNumberEsCL(p.finalClp, 0, 0)} CLP`,
        )
        .join('\n');
    }
    const itemMatch = /^(MOVISTAR|DIGITEL|MOVILNET)_(\d+)_(BS|CLP)$/.exec(sub);
    if (itemMatch) {
      const carrier = itemMatch[1] as CarrierType;
      const idx = Math.max(0, Number(itemMatch[2]) - 1);
      const kind = itemMatch[3];
      const rows = (ctx.mobileRecharges || [])
        .filter((p) => p.carrier === carrier && p.showInFlyer)
        .sort((a, b) => a.sortOrder - b.sortOrder);
      const row = rows[idx];
      if (!row) return '-';
      const clp = row.finalClp > 0 ? row.finalClp : calculateMobileRechargeCLP(row.amountBs, clVe?.rate || 0).finalClp;
      return kind === 'BS' ? formatNumberEsCL(row.amountBs, 0, 0) : formatNumberEsCL(clp, 0, 0);
    }
    return '';
  }

  if (tokenKey.startsWith('DATE:') || tokenKey.startsWith('TIME:')) {
    const parts = getChileNowParts(new Date(nowMs));
    if (tokenKey === 'DATE:CL_TITLE') return parts.title;
    if (tokenKey === 'DATE:CL_SHORT') return parts.dateLabel;
    if (tokenKey === 'DATE:CL_DATETIME') return formatDateTimeCL(nowMs);
    if (tokenKey === 'TIME:CL_NOW') return formatChileTime(nowMs);
  }

  return `{{${tokenKey}}}`;
}

/** Reemplaza todos los tokens dinámicos {{...}} en un texto manteniendo saltos y formato. */
export function resolveDynamicTemplate(template: string, ctx: DynamicAdsContext): string {
  if (!template || !template.includes('{{')) return template;
  return template.replace(/\{\{([A-Z0-9_:]+)\}\}/g, (_full, key: string) => resolveDynamicTokenValue(key, ctx));
}

/** Agrupa todas las variables dinámicas disponibles para el selector del modal de texto. */
export function getDynamicTokenCatalog(ctx: DynamicAdsContext): DynamicTokenCategory[] {
  const rateItems: DynamicTokenOption[] = ctx.routes.map((r) => {
    const oName = COUNTRIES[r.originCode]?.name || r.originCode;
    const dName = COUNTRIES[r.destCode]?.name || r.destCode;
    const token = `{{RATE:${r.originCode}_${r.destCode}}}`;
    return {
      token,
      label: `${oName} → ${dName}`,
      preview: formatRateExact(r.rate, r.decimals),
      countries: [r.originCode, r.destCode],
    };
  });

  const minItems: DynamicTokenOption[] = ctx.routes.map((r) => ({
    token: `{{RATE_MIN:${r.originCode}_${r.destCode}}}`,
    label: `Mín. ${r.originCode} → ${r.destCode}`,
    preview: r.minAmountLabel,
    countries: [r.originCode, r.destCode],
  }));

  const dollarItems: DynamicTokenOption[] = [
    { token: '{{USD:VE_PARALLEL}}', label: 'VE · Dólar Paralelo', preview: resolveDynamicTokenValue('USD:VE_PARALLEL', ctx), countries: ['VE'] },
    { token: '{{USD:VE_EURO}}', label: 'VE · Dólar Euro', preview: resolveDynamicTokenValue('USD:VE_EURO', ctx), countries: ['VE'] },
    { token: '{{USD:VE_OFFICIAL}}', label: 'VE · Dólar BCV', preview: resolveDynamicTokenValue('USD:VE_OFFICIAL', ctx), countries: ['VE'] },
    { token: '{{USD:CO_OFFICIAL}}', label: 'CO · TRM Colombia', preview: resolveDynamicTokenValue('USD:CO_OFFICIAL', ctx), countries: ['CO'] },
    { token: '{{USD:CO_PARALLEL}}', label: 'CO · Paralelo', preview: resolveDynamicTokenValue('USD:CO_PARALLEL', ctx), countries: ['CO'] },
    { token: '{{USD:AR_PARALLEL}}', label: 'AR · Dólar Blue', preview: resolveDynamicTokenValue('USD:AR_PARALLEL', ctx), countries: ['AR'] },
    { token: '{{USD:AR_OFFICIAL}}', label: 'AR · Dólar Oficial', preview: resolveDynamicTokenValue('USD:AR_OFFICIAL', ctx), countries: ['AR'] },
    { token: '{{USD:CL_OFFICIAL}}', label: 'CL · Dólar Observado', preview: resolveDynamicTokenValue('USD:CL_OFFICIAL', ctx), countries: ['CL'] },
    { token: '{{USD:PE_OFFICIAL}}', label: 'PE · Dólar Oficial', preview: resolveDynamicTokenValue('USD:PE_OFFICIAL', ctx), countries: ['PE'] },
  ];

  const noteItems: DynamicTokenOption[] = (['CL', 'VE', 'CO', 'PE'] as CountryCode[]).flatMap((code) => [
    {
      token: `{{NOTE:${code}_1}}`,
      label: `${COUNTRIES[code].name} · Nota 1 (Superior)`,
      preview: resolveDynamicTokenValue(`NOTE:${code}_1`, ctx) || '(vacía)',
      countries: [code],
    },
    {
      token: `{{NOTE:${code}_2}}`,
      label: `${COUNTRIES[code].name} · Nota 2 (Inferior)`,
      preview: resolveDynamicTokenValue(`NOTE:${code}_2`, ctx) || '(vacía)',
      countries: [code],
    },
  ]);

  const rechargeItems: DynamicTokenOption[] = [
    { token: '{{RECHARGE:CL_VE_RATE}}', label: 'Tasa Recarga CL→VE', preview: resolveDynamicTokenValue('RECHARGE:CL_VE_RATE', ctx), countries: ['CL', 'VE'] },
    { token: '{{RECHARGE:MOVISTAR_LIST}}', label: 'Tabla Movistar (con moneda)', preview: 'BS - CLP', countries: ['CL', 'VE'] },
    { token: '{{RECHARGE:DIGITEL_LIST}}', label: 'Tabla Digitel (con moneda)', preview: 'BS - CLP', countries: ['CL', 'VE'] },
    { token: '{{RECHARGE:MOVILNET_LIST}}', label: 'Tabla Movilnet (con moneda)', preview: 'BS - CLP', countries: ['CL', 'VE'] },
    { token: '{{RECHARGE:MOVISTAR_COMPACT}}', label: 'Tabla Movistar (compacta)', preview: '100 - 500', countries: ['CL', 'VE'] },
    { token: '{{RECHARGE:DIGITEL_COMPACT}}', label: 'Tabla Digitel (compacta)', preview: '100 - 500', countries: ['CL', 'VE'] },
    { token: '{{RECHARGE:MOVILNET_COMPACT}}', label: 'Tabla Movilnet (compacta)', preview: '100 - 500', countries: ['CL', 'VE'] },
  ];

  const dateItems: DynamicTokenOption[] = [
    { token: '{{DATE:CL_SHORT}}', label: 'Fecha corta Chile', preview: resolveDynamicTokenValue('DATE:CL_SHORT', ctx) },
    { token: '{{DATE:CL_TITLE}}', label: 'Título Tasa/Actualización', preview: resolveDynamicTokenValue('DATE:CL_TITLE', ctx) },
    { token: '{{DATE:CL_DATETIME}}', label: 'Fecha y hora Chile', preview: resolveDynamicTokenValue('DATE:CL_DATETIME', ctx) },
    { token: '{{TIME:CL_NOW}}', label: 'Hora actual Chile', preview: resolveDynamicTokenValue('TIME:CL_NOW', ctx) },
  ];

  return [
    { id: 'rates', title: 'Tasas Publicadas', items: rateItems },
    { id: 'dollars', title: 'Dólares de Referencia', items: dollarItems },
    { id: 'notes', title: 'Notas de Flyers', items: noteItems },
    { id: 'recharges', title: 'Recargas Venezuela', items: rechargeItems },
    { id: 'mins', title: 'Montos Mínimos', items: minItems },
    { id: 'dates', title: 'Fecha y Hora (Chile)', items: dateItems },
  ];
}

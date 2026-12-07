import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SHEET_ID = '1sSVDhS_v98InRScUHvTHTArKlc6nox8xGv8k-wFME4c';

const NAME_TO_CODE = {
  CHILE: 'CL',
  VENEZUELA: 'VE',
  COLOMBIA: 'CO',
  PERU: 'PE',
  ARGENTINA: 'AR',
  ECUADOR: 'EC',
  EEUU: 'US',
  PANAMA: 'PA',
  'ESPAÑA': 'ES',
};

const COUNTRY_META = {
  CL: { currencyCode: 'CLP', currencyLabel: 'Pesos Chilenos', order: 1, isOrigin: 1, calcRegime: 'STANDARD_FIAT' },
  VE: { currencyCode: 'VES', currencyLabel: 'Bolívares', order: 2, isOrigin: 1, calcRegime: 'VE_DUAL' },
  CO: { currencyCode: 'COP', currencyLabel: 'Pesos Colombianos', order: 3, isOrigin: 1, calcRegime: 'STANDARD_FIAT' },
  PE: { currencyCode: 'PEN', currencyLabel: 'Soles', order: 4, isOrigin: 1, calcRegime: 'STANDARD_FIAT' },
  AR: { currencyCode: 'ARS', currencyLabel: 'Pesos Argentinos', order: 5, isOrigin: 1, calcRegime: 'STANDARD_FIAT' },
  EC: { currencyCode: 'USD', currencyLabel: 'Dólares', order: 6, isOrigin: 1, calcRegime: 'USD_INVERTED' },
  US: { currencyCode: 'USD', currencyLabel: 'Dólares', order: 7, isOrigin: 1, calcRegime: 'USD_INVERTED' },
  PA: { currencyCode: 'PAB', currencyLabel: 'PAB', order: 8, isOrigin: 1, calcRegime: 'USD_INVERTED' },
  ES: { currencyCode: 'EUR', currencyLabel: 'Euros', order: 9, isOrigin: 0, calcRegime: 'USD_INVERTED' },
};

function readRange(range, renderOption = 'UNFORMATTED_VALUE') {
  const raw = execSync(
    `gsheets readonly read ${SHEET_ID} "${range}" --value-render-option ${renderOption} --json`,
    { encoding: 'utf8', maxBuffer: 25 * 1024 * 1024 },
  );
  return JSON.parse(raw);
}

function toNum(v, fallback = null) {
  if (v === null || v === undefined || v === '') return fallback;
  if (typeof v === 'number') return Number.isFinite(v) ? v : fallback;
  const s = String(v).trim();
  if (!s) return fallback;
  if (s.endsWith('%')) {
    const n = Number(s.slice(0, -1).replace(',', '.'));
    return Number.isFinite(n) ? n / 100 : fallback;
  }
  const n = Number(s.replace(',', '.'));
  return Number.isFinite(n) ? n : fallback;
}

function sqlStr(v) {
  if (v === null || v === undefined) return 'NULL';
  return `'${String(v).replace(/'/g, "''")}'`;
}

function sqlNum(v) {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return 'NULL';
  return String(Number(v));
}

function main() {
  const now = Date.now();
  const lines = ['-- Seed generado desde Google Sheets (readonly, UNFORMATTED_VALUE)', ''];

  const bdBinance = readRange("'BD BINANCE'!A7:P14");
  const tasaFinal = readRange("'TASA FINAL'!A1:M120");
  const tasasSheet = readRange("'TASAS'!A2:H29");
  const precioDolar = readRange("'PRECIO DOLAR'!A2:F9");
  const recargas = readRange("'RECARGA MOVIL'!A2:G25");
  const histTasasFormatted = readRange("'HISTORIAL TASAS'!A2:K", 'FORMATTED_VALUE');
  const histCuentas = readRange("'HISTORIAL CUENTAS'!A2:G500", 'FORMATTED_VALUE');

  const binanceMap = {};
  for (const row of bdBinance) {
    const name = String(row[0] || '').trim().toUpperCase();
    const code = NAME_TO_CODE[name];
    if (!code) continue;
    binanceMap[code] = {
      p2pPages: Number(row[3]) || 10,
      p2pPayTypes: String(row[4] || ''),
      p2pDecimals: Number(row[6]) ?? 3,
      p2pSigma: toNum(row[7], 1),
      buyPrev: toNum(row[8]),
      buyCurrent: toNum(row[9]),
      sellPrev: toNum(row[12]),
      sellCurrent: toNum(row[13]),
    };
  }

  const generalProfitMap = {};
  for (let r = 0; r < tasaFinal.length; r++) {
    const row = tasaFinal[r];
    if (row && row[2] === '% GANANCIA GENERAL' && tasaFinal[r + 1]) {
      const originName = String(tasaFinal[r + 1][1] || '').trim().toUpperCase();
      const originCode = NAME_TO_CODE[originName];
      const genVal = toNum(tasaFinal[r + 1][2]);
      if (originCode) {
        generalProfitMap[originCode] = genVal;
      }
    }
  }

  for (let i = 1; i <= 9; i++) {
    const row = tasaFinal[i] || [];
    const name = String(row[1] || '').trim().toUpperCase();
    const code = NAME_TO_CODE[name];
    if (!code) continue;
    const meta = COUNTRY_META[code];
    const bin = binanceMap[code] || {};
    const minSend = toNum(row[2], 50);
    const spread = toNum(row[3], 0);
    const usdtBuy = toNum(row[4]);
    const usdtSell = toNum(row[5]);
    const genProfit = generalProfitMap[code] ?? null;

    lines.push(
      `INSERT OR REPLACE INTO countries (code, name, currency_code, currency_label, display_order, is_origin, is_destination, calc_regime, min_send_amount, usdt_spread, p2p_pages, p2p_pay_types, p2p_decimals, p2p_sigma, p2p_buy_prev, p2p_buy_current, p2p_sell_prev, p2p_sell_current, usdt_buy_price, usdt_sell_price, general_profit_pct, updated_at) VALUES (${sqlStr(code)}, ${sqlStr(name)}, ${sqlStr(meta.currencyCode)}, ${sqlStr(meta.currencyLabel)}, ${meta.order}, ${meta.isOrigin}, ${code === 'ES' ? 0 : 1}, ${sqlStr(meta.calcRegime)}, ${sqlNum(minSend)}, ${sqlNum(spread)}, ${bin.p2pPages || 10}, ${sqlStr(bin.p2pPayTypes || '')}, ${bin.p2pDecimals ?? 3}, ${sqlNum(bin.p2pSigma ?? 1)}, ${sqlNum(bin.buyPrev)}, ${sqlNum(bin.buyCurrent)}, ${sqlNum(bin.sellPrev)}, ${sqlNum(bin.sellCurrent)}, ${sqlNum(usdtBuy)}, ${sqlNum(usdtSell)}, ${sqlNum(genProfit)}, ${now});`
    );
  }

  const publishedMap = {};
  const flyerNotes = {};
  for (const row of tasasSheet) {
    const rawPair = String(row[0] || '').trim();
    if (!rawPair) continue;
    const [oRaw, dRaw] = rawPair.split('-').map((s) => s.trim().toUpperCase());
    const oCode = NAME_TO_CODE[oRaw];
    const dCode = NAME_TO_CODE[dRaw];
    if (!oCode || !dCode) continue;
    const rate = toNum(row[1]);
    publishedMap[`${oCode}_${dCode}`] = rate;

    if (row[2] && row[3] && !flyerNotes[oCode]) {
      flyerNotes[oCode] = {
        box1: String(row[2]).trim(),
        box2: String(row[3]).trim(),
      };
    }
  }

  const DEFAULT_UNIT_MAP = {
    CL: { VE: ['10.000 CLP', 'Bolívares x Peso Chileno'], CO: ['10.000 CLP', 'Pesos Colombianos x Peso Chileno'], PE: ['10.000 CLP', 'Soles x Peso Chileno'], AR: ['30.000 CLP', 'Pesos Argentinos x Peso Chileno'], EC: ['30.000 CLP', 'Pesos Chilenos x Dólar'], US: ['30.000 CLP', 'Pesos Chilenos x Dólar'], PA: ['30.000 CLP', 'Pesos Chilenos x Dólar'] },
    VE: { CL: ['12.000 Bs', 'Pesos Chilenos x Bolívar'], CO: ['12.000 Bs', 'Pesos Colombianos x Bolívar'], PE: ['12.000 Bs', 'Soles x Bolívar'], AR: ['12.000 Bs', 'Pesos Argentinos x Bolívar'], EC: ['28.000 Bs', 'Bolívares x Dólar'], US: ['28.000 Bs', 'Bolívares x Dólar'], PA: ['28.000 Bs', 'Bolívares x Dólar'] },
    CO: { VE: ['45.000 COP', 'Bolívares x Peso Colombiano'], CL: ['45.000 COP', 'Pesos Chilenos x Peso Colombiano'], PE: ['45.000 COP', 'Soles x Peso Colombiano'], AR: ['45.000 COP', 'Pesos Argentinos x Peso Colombiano'], EC: ['120.000 COP', 'Pesos Colombianos x Dólar'], US: ['120.000 COP', 'Pesos Colombianos x Dólar'], PA: ['120.000 COP', 'Pesos Colombianos x Dólar'] },
    PE: { VE: ['45 SOLES', 'Bolívares x Sol'], CL: ['45 SOLES', 'Pesos Chilenos x Sol'], CO: ['45 SOLES', 'Pesos Colombianos x Sol'], AR: ['45 SOLES', 'Pesos Argentinos x Sol'], EC: ['120 SOLES', 'Soles x Dólar'], US: ['120 SOLES', 'Soles x Dólar'], PA: ['120 SOLES', 'Soles x Dólar'] },
  };

  let currentOrigin = null;
  for (let r = 10; r < tasaFinal.length; r++) {
    const row = tasaFinal[r] || [];
    if (row[2] === '% GANANCIA GENERAL' && tasaFinal[r + 1]) {
      const oName = String(tasaFinal[r + 1][1] || '').trim().toUpperCase();
      currentOrigin = NAME_TO_CODE[oName] || null;
      continue;
    }
    const destName = String(row[1] || '').trim().toUpperCase();
    const destCode = NAME_TO_CODE[destName];
    if (!currentOrigin || !destCode || destName === 'PAIS' || currentOrigin === destCode) continue;

    const indProfit = toNum(row[2], 0.06);
    const decimals = Number(row[3]) ?? 2;
    const autoRate = toNum(row[7]);
    const manualRate = toNum(row[8]);
    const draftRate = toNum(row[9]);
    const effProfit = toNum(row[10]);
    const routeId = `${currentOrigin}_${destCode}`;
    const pubRate = publishedMap[routeId] ?? draftRate;
    const isPub = publishedMap[routeId] !== undefined ? 1 : 0;

    const originMeta = COUNTRY_META[currentOrigin];
    const destMeta = COUNTRY_META[destCode];
    const defaults = DEFAULT_UNIT_MAP[currentOrigin]?.[destCode];
    const minLabel = defaults ? defaults[0] : `${originMeta.currencyCode}`;
    const unitLabel = defaults
      ? defaults[1]
      : destMeta.calcRegime === 'USD_INVERTED'
      ? `${originMeta.currencyLabel} x Dólar`
      : `${destMeta.currencyLabel} x ${originMeta.currencyLabel}`;

    lines.push(
      `INSERT OR REPLACE INTO exchange_routes (id, origin_code, dest_code, individual_profit_pct, decimals, auto_rate, manual_rate, draft_rate, effective_profit_pct, published_rate, min_amount_label, rate_unit_label, is_published, published_at, updated_at) VALUES (${sqlStr(routeId)}, ${sqlStr(currentOrigin)}, ${sqlStr(destCode)}, ${sqlNum(indProfit)}, ${decimals}, ${sqlNum(autoRate)}, ${sqlNum(manualRate)}, ${sqlNum(draftRate)}, ${sqlNum(effProfit)}, ${sqlNum(pubRate)}, ${sqlStr(minLabel)}, ${sqlStr(unitLabel)}, ${isPub}, ${now}, ${now});`
    );
  }

  for (const row of precioDolar) {
    const name = String(row[0] || '').trim().toUpperCase();
    const code = NAME_TO_CODE[name];
    if (!code) continue;
    const par = toNum(row[1], 1);
    const parSrc = String(row[2] || 'API');
    const off = toNum(row[3], par);
    const offSrc = String(row[4] || 'API');
    lines.push(
      `INSERT OR REPLACE INTO reference_dollars (country_code, parallel_rate, official_rate, parallel_source, official_source, manual_override, updated_at) VALUES (${sqlStr(code)}, ${sqlNum(par)}, ${sqlNum(off)}, ${sqlStr(parSrc)}, ${sqlStr(offSrc)}, 0, ${now});`
    );
  }

  for (const [oCode, notes] of Object.entries(flyerNotes)) {
    lines.push(
      `INSERT OR REPLACE INTO flyer_country_notes (origin_code, note_box_1, note_box_2) VALUES (${sqlStr(oCode)}, ${sqlStr(notes.box1)}, ${sqlStr(notes.box2)});`
    );
  }

  lines.push('DELETE FROM mobile_recharges;');
  recargas.forEach((row, idx) => {
    const carrier = String(row[0] || '').trim().toUpperCase();
    const amountBs = toNum(row[1]);
    if (!carrier || !amountBs) return;
    const inFlyer = (idx >= 3 && idx <= 7) || (idx >= 11 && idx <= 15) || (idx >= 19 && idx <= 23) ? 1 : 0;
    lines.push(
      `INSERT INTO mobile_recharges (carrier, amount_bs, fixed_markup_clp, round_step_clp, show_in_flyer, sort_order) VALUES (${sqlStr(carrier)}, ${sqlNum(amountBs)}, 400, 100, ${inFlyer}, ${idx + 1});`
    );
  });

  lines.push('DELETE FROM p2p_history;');
  const validHist = histTasasFormatted.filter((r) => r && r[0]);
  const recentHist = validHist.slice(-40);
  recentHist.forEach((row, idx) => {
    const name = String(row[0] || '').trim().toUpperCase();
    const code = NAME_TO_CODE[name];
    if (!code) return;
    const batchId = `sheet_seed_${Math.floor(idx / 8)}`;
    lines.push(
      `INSERT INTO p2p_history (batch_id, country_code, buy_prev, buy_new, buy_diff, buy_diff_pct, sell_prev, sell_new, sell_diff, sell_diff_pct, prev_timestamp, new_timestamp, created_at) VALUES (${sqlStr(batchId)}, ${sqlStr(code)}, ${sqlNum(toNum(row[1]))}, ${sqlNum(toNum(row[4]))}, ${sqlNum(toNum(row[7]))}, ${sqlNum(toNum(row[8]))}, ${sqlNum(toNum(row[2]))}, ${sqlNum(toNum(row[5]))}, ${sqlNum(toNum(row[9]))}, ${sqlNum(toNum(row[10]))}, ${sqlStr(row[3] || '')}, ${sqlStr(row[6] || '')}, ${now});`
    );
  });

  for (const row of histCuentas) {
    const id = String(row[0] || '').trim();
    const title = String(row[1] || '').trim();
    if (!id || !title) continue;
    let accNum = String(row[2] || '').trim();
    if (/^(412|414|416|424|426)\d{7}$/.test(accNum)) {
      accNum = `0${accNum}`;
    }
    const docNum = String(row[3] || '').trim();
    const holder = String(row[4] || '').trim();
    const bank = String(row[5] || '').trim();
    const accType = String(row[6] || '').trim();
    lines.push(
      `INSERT OR REPLACE INTO saved_accounts (id, title, account_number, document_number, holder_name, bank_name, account_type, created_at) VALUES (${sqlStr(id)}, ${sqlStr(title)}, ${sqlStr(accNum)}, ${sqlStr(docNum)}, ${sqlStr(holder)}, ${sqlStr(bank)}, ${sqlStr(accType)}, ${sqlStr(new Date(now).toLocaleString('es-ES'))});`
    );
  }

  lines.push(
    `INSERT OR REPLACE INTO system_state (key, value, updated_at) VALUES ('unstable_active', 'false', ${now});`,
    `INSERT OR REPLACE INTO system_state (key, value, updated_at) VALUES ('unstable_interval_min', '15', ${now});`,
    `INSERT OR REPLACE INTO system_state (key, value, updated_at) VALUES ('unstable_last_run', '0', ${now});`,
    `INSERT OR REPLACE INTO system_state (key, value, updated_at) VALUES ('last_published_at', ${sqlStr(String(now))}, ${now});`
  );

  const outPath = path.join(ROOT, 'apps', 'api', 'migrations', '0002_seed_from_sheets.sql');
  fs.writeFileSync(outPath, lines.join('\n'), 'utf8');
  console.log(`✅ Generado ${outPath} (${lines.length} sentencias SQL)`);
}

main();

import { describe, expect, it } from 'vitest';
import {
  buildQuoteWhatsAppMessage,
  calculateExchangeQuote,
  calculateMobileRechargeCLP,
  calculateRouteMetrics,
  calculateZScoreFilteredAverage,
  formatRawAccountText,
} from '../index.ts';

describe('@wcambios/domain parity tests', () => {
  it('computes TASA FINAL direct route (Chile -> Venezuela)', () => {
    const res = calculateRouteMetrics({
      originCode: 'CL',
      destCode: 'VE',
      originMinSend: 250000,
      originUsdtBuy: 1059.43,
      destUsdtSell: 1075,
      generalProfitPct: null,
      individualProfitPct: 0.06,
      decimals: 3,
      manualRate: null,
    });

    // (250000 / 1059.43) * 0.94 * 1075 / 250000 = 0.953814787...
    expect(res.autoRate).toBeCloseTo(0.953814787, 6);
    expect(res.draftRate).toBe(0.953);
    expect(res.effectiveProfitPct).toBeCloseTo(0.060802, 5);
  });

  it('computes TASA FINAL inverted route with ROUNDUP 0 decimals from CL and 3 decimals from PE', () => {
    const clToUs = calculateRouteMetrics({
      originCode: 'CL',
      destCode: 'US',
      originMinSend: 250000,
      originUsdtBuy: 1059.43,
      destUsdtSell: 0.995,
      generalProfitPct: null,
      individualProfitPct: 0.06,
      decimals: 2,
      manualRate: null,
    });
    // 250000 / ((250000 / 1059.43) * 0.94 * 0.995) = 1132.716... -> trunc 2 = 1132.71 -> roundup 0 = 1133
    expect(clToUs.draftRate).toBe(1133);

    const peToUs = calculateRouteMetrics({
      originCode: 'PE',
      destCode: 'US',
      originMinSend: 30,
      originUsdtBuy: 3.536,
      destUsdtSell: 0.995,
      generalProfitPct: null,
      individualProfitPct: 0.06,
      decimals: 3,
      manualRate: null,
    });
    // 3.536 / (0.94 * 0.995) = 3.780605... -> trunc 3 = 3.780 -> roundup 3 = 3.780
    expect(peToUs.draftRate).toBe(3.78);
  });

  it('computes Z-Score filtered average matching BD BINANCE', () => {
    const prices = [1050, 1051, 1052, 1053, 1054, 1054.5, 1055, 1055.2, 1090];
    const result = calculateZScoreFilteredAverage(prices, 1, 2);
    expect(result.excluded).toEqual([1090]);
    expect(result.included.length).toBe(8);
    expect(result.average).toBe(1053.08);
  });

  it('computes exchange calculator SEND_ORIGIN and RECEIVE_USD for Venezuela (0.3% Pago Móvil + BCV toggle)', () => {
    const sendClVe = calculateExchangeQuote({
      originCode: 'CL',
      destCode: 'VE',
      mode: 'SEND_ORIGIN',
      amount: 50000,
      rate: 0.948,
      parallelDollar: 1077.79,
      officialDollar: 936.35,
      minAmountLabel: '10.000 CLP',
      rateUnitLabel: 'Bolívares x Peso Chileno',
    });

    expect(sendClVe.parallel.amountReceived).toBe(47400);
    expect(sendClVe.parallel.amountReceivedPagoMovil).toBe(47257.8);
    expect(sendClVe.parallel.amountToPayPagoMovilMessage).toBe(50150);
    expect(sendClVe.parallel.eqUsdParallel).toBe(43.97);
    expect(sendClVe.parallel.eqUsdOfficial).toBe(50.62);

    const usdClVe = calculateExchangeQuote({
      originCode: 'CL',
      destCode: 'VE',
      mode: 'RECEIVE_USD',
      amount: 100,
      rate: 0.948,
      parallelDollar: 1077.79,
      officialDollar: 936.35,
      minAmountLabel: '10.000 CLP',
      rateUnitLabel: 'Bolívares x Peso Chileno',
    });
    expect(usdClVe.hasOfficialToggle).toBe(true);
    expect(usdClVe.parallel.amountToPay).toBe(113691);
    expect(usdClVe.official?.amountToPay).toBe(98772);
    expect(buildQuoteWhatsAppMessage(usdClVe, true)).toContain('Precio Dólar BCV');
  });

  it('computes RECARGA MOVIL formula MROUND(CEIL(bs/rate)+400, 100)', () => {
    const rec = calculateMobileRechargeCLP(4500, 0.948, 400, 100);
    expect(rec.finalClp).toBe(5100);
  });

  it('parses Venezuela bank account, Pago Móvil, and Peru BCP accounts', () => {
    const vzla = formatRawAccountText('Banco de Venezuela\n01020395350100077497\n12263911\nDilia Carme Linarez\nCorriente');
    expect(vzla.pais).toBe('Venezuela');
    expect(vzla.numeroCuenta).toBe('01020395350100077497');
    expect(vzla.numeroDocumento).toBe('12263911');
    expect(vzla.banco).toBe('0102 BANCO DE VENEZUELA');
    expect(vzla.tipoCuenta).toBe('CUENTA CORRIENTE');

    const pm = formatRawAccountText('Pago movil\n0414-1234567\nV-15397971\n0134 Banesco');
    expect(pm.pais).toBe('VenezuelaPagoMovil');
    expect(pm.numeroCuenta).toBe('04141234567');
    expect(pm.numeroDocumento).toBe('15397971');
    expect(pm.banco).toBe('0134 BANESCO');

    const peru = formatRawAccountText('BCP\n19123456789012\n25211926\nCarlos Perez\nAhorro');
    expect(peru.pais).toBe('Peru');
    expect(peru.numeroCuenta).toBe('19123456789012');
    expect(peru.tipoCuenta).toBe('CUENTA AHORRO');
  });
});

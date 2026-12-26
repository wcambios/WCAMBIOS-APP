import { describe, expect, it } from 'vitest';
import {
  ADVERTISING_FONTS,
  AdCampaignSchema,
  BrandSplashConfigSchema,
  applyMathKeyAtCursor,
  backspaceAtCursor,
  buildDailyRateWhatsAppMessage,
  buildDefaultNativeAdCampaigns,
  buildFormattedAccountBlock,
  buildQuoteWhatsAppMessage,
  calculateExchangeQuote,
  calculateMobileRechargeCLP,
  calculateRouteMetrics,
  calculateZScoreFilteredAverage,
  evaluateAccountingExpression,
  evaluateCalculatorSyncState,
  formatAmountInputLive,
  formatDateTimeSecondsCL,
  formatNumberEsCL,
  formatNumberInputEsCL,
  formatRawAccountText,
  formatValueForEsCLInput,
  formatReceiveUsdEquivalenceLabel,
  getAmountInputPrompt,
  getAvailableOperations,
  getAutocompleteSuggestions,
  getBankSelectOptions,
  getDynamicContextTimestamp,
  isSameChileDay,
  loadHistoryAtCursor,
  parseChileDateTimeSeconds,
  parseEsCLAmount,
  parseEsCLNumber,
  resolveDynamicTemplate,
  sortRoutesForOrigin,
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

  it('computes TASA FINAL inverted route using row decimals with ROUNDUP directly on autoRate', () => {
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
    // 250000 / ((250000 / 1059.43) * 0.94 * 0.995) = 1132.716... -> roundup 2 = 1132.72
    expect(clToUs.draftRate).toBe(1132.72);

    const clToUsZeroDec = calculateRouteMetrics({
      originCode: 'CL',
      destCode: 'US',
      originMinSend: 250000,
      originUsdtBuy: 1059.43,
      destUsdtSell: 0.995,
      generalProfitPct: null,
      individualProfitPct: 0.06,
      decimals: 0,
      manualRate: null,
    });
    // 1132.716... -> roundup 0 = 1133
    expect(clToUsZeroDec.draftRate).toBe(1133);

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
    // 3.536 / (0.94 * 0.995) = 3.780605... -> roundup 3 = 3.781
    expect(peToUs.draftRate).toBe(3.781);

    // Ruta normalmente multiplicada (CL_VE) cambiada a modo DIVIDE usa ROUNDUP con los decimales de la fila
    const clToVeDivide = calculateRouteMetrics({
      originCode: 'CL',
      destCode: 'VE',
      originMinSend: 250000,
      originUsdtBuy: 1059.43,
      destUsdtSell: 1075,
      generalProfitPct: null,
      individualProfitPct: 0.06,
      decimals: 3,
      manualRate: null,
      calcMode: 'DIVIDE',
    });
    // 1 / 0.953814787... = 1.0484215... -> roundup 3 = 1.049
    expect(clToVeDivide.autoRate).toBeCloseTo(1.0484215, 5);
    expect(clToVeDivide.draftRate).toBe(1.049);

    // Quote en modo DIVIDE sobre VE_DUAL invierte multiplicaciones/divisiones y recargo Pago Móvil 0,3%
    const quoteVeDivide = calculateExchangeQuote({
      originCode: 'CL',
      destCode: 'VE',
      mode: 'SEND_ORIGIN',
      amount: 100000,
      rate: 1.05,
      parallelDollar: 1000,
      officialDollar: 900,
      minAmountLabel: '10.000 CLP',
      rateUnitLabel: 'Pesos Chilenos x Bolívar',
      calcMode: 'DIVIDE',
    });
    expect(quoteVeDivide.calcMode).toBe('DIVIDE');
    // 100000 / 1.05 = 95238.0952...
    expect(quoteVeDivide.parallel.amountReceived).toBe(95238.09);
    // Pago Móvil 0,3%: ceil(95238.0952... * 1.003 * 1.05) = ceil(100300) = 100300
    expect(quoteVeDivide.parallel.amountToPayPagoMovilMessage).toBe(100300);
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
      euroDollar: 1017.33,
      minAmountLabel: '10.000 CLP',
      rateUnitLabel: 'Bolívares x Peso Chileno',
    });
    expect(usdClVe.hasOfficialToggle).toBe(true);
    expect(usdClVe.parallel.amountToPay).toBe(113691);
    expect(usdClVe.official?.amountToPay).toBe(98772);
    expect(usdClVe.euro?.amountToPay).toBe(107314);
    expect(usdClVe.euro?.eqUsdEuro).toBe(100);
    const msgOfficial = buildQuoteWhatsAppMessage(usdClVe, true);
    expect(msgOfficial).toContain('* *Dólar BCV:*');
    expect(msgOfficial).toContain('NOTA PAGO MÓVIL:');
    expect(msgOfficial.indexOf('NOTA PAGO MÓVIL:')).toBeLessThan(msgOfficial.indexOf('DETALLES DE TASA:'));
    const msgEuro = buildQuoteWhatsAppMessage(usdClVe, 'EURO');
    expect(msgEuro).toContain('* *Dólar Euro:*');
    expect(msgEuro).toContain('107.314');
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
    expect(vzla.nombresApellidos).toBe('Dilia Carme Linarez');
    expect(vzla.banco).toBe('0102 BANCO DE VENEZUELA');
    expect(vzla.tipoCuenta).toBe('Cuenta Corriente');

    const pm = formatRawAccountText('Pago movil\n0414-1234567\nV-15397971\n0134 Banesco');
    expect(pm.pais).toBe('VenezuelaPagoMovil');
    expect(pm.numeroCuenta).toBe('04141234567');
    expect(pm.numeroDocumento).toBe('15397971');
    expect(pm.banco).toBe('0134 BANESCO');

    const peru = formatRawAccountText('BCP\n19123456789012\n25211926\nCarlos Perez\nAhorro');
    expect(peru.pais).toBe('Peru');
    expect(peru.numeroCuenta).toBe('19123456789012');
    expect(peru.tipoCuenta).toBe('Cuenta Ahorro');
  });

  it('handles multi-block parsing, edge cases, Unicode names, amounts, and structured issues', () => {
    // 1. Cuenta Banesco + Pago Móvil Mercantil en bloques separados
    const multi = formatRawAccountText(
      'Cuenta Banesco\n01340000000000000001\nCI: 12.263.911\nMaria de los Angeles Perez\nC0rriente\n\nPago Movil\n+58 414-123.4567\nV-15.397.971\n0105 Mercantil\nCarlos Agüero',
    );
    expect(multi.detectedBlocks.length).toBe(2);
    expect(multi.detectedBlocks[0].pais).toBe('Venezuela');
    expect(multi.detectedBlocks[0].banco).toBe('0134 BANESCO');
    expect(multi.detectedBlocks[0].numeroDocumento).toBe('12263911');
    expect(multi.detectedBlocks[0].nombresApellidos).toBe('Maria de los Angeles Perez');
    expect(multi.detectedBlocks[0].tipoCuenta).toBe('Cuenta Corriente');

    expect(multi.detectedBlocks[1].pais).toBe('VenezuelaPagoMovil');
    expect(multi.detectedBlocks[1].banco).toBe('0105 BANCO MERCANTIL');
    expect(multi.detectedBlocks[1].numeroCuenta).toBe('04141234567');
    expect(multi.detectedBlocks[1].numeroDocumento).toBe('15397971');
    expect(multi.detectedBlocks[1].nombresApellidos).toBe('Carlos Agüero');

    // 2. Cuenta + cédula pegadas con separador y sin espacio tras ":"
    const glued = formatRawAccountText('Banco:Bamesco\n0134.0395-3501 (0007) 7497-12263911\nNombre: Jose de la Cruz');
    expect(glued.numeroCuenta).toBe('01340395350100077497');
    expect(glued.numeroDocumento).toBe('12263911');
    expect(glued.banco).toBe('0134 BANESCO');
    expect(glued.nombresApellidos).toBe('Jose de la Cruz');

    // 3. Cuenta incompleta reportada en issues[] sin ensuciar numeroCuenta
    const incomplete = formatRawAccountText('BFC\n01510395350100077\n12345678');
    expect(incomplete.numeroCuenta).toBe('');
    expect(incomplete.banco).toBe('0151 BANCO FONDO COMUN');
    expect(incomplete.issues.some((i) => i.severity === 'error' && i.message.includes('faltan 3'))).toBe(true);

    // 4. Código 0199 no válido + discrepancia banco escrito vs código de cuenta
    const invalidCode = formatRawAccountText('01990395350100077497\n12345678\nJuan Perez');
    expect(invalidCode.issues.some((i) => i.field === 'numeroCuenta' && i.message.includes('0199'))).toBe(true);

    const mismatch = formatRawAccountText('Banesco\n01020395350100077497\n12345678\nJuan Perez');
    expect(mismatch.banco).toBe('0102 BANCO DE VENEZUELA');
    expect(mismatch.issues.some((i) => i.field === 'banco' && i.severity === 'warning')).toBe(true);

    // 5. Fecha y monto NO confundidos con cédula + multiplicador decimal 1,5k -> 1.500
    const amtDate = formatRawAccountText(
      'Hola bendiciones 12/12/2026 10:30 AM enviar 1,5k bs a BCO Venezuela 01020395350100077497 Maria Maria Perez Perez',
    );
    expect(amtDate.numeroDocumento).toBe('');
    expect(amtDate.amountFormatted).toBe('1.500');
    expect(amtDate.amountCurrency).toBe('VES');
    expect(amtDate.nombresApellidos).toBe('Maria Perez');

    const bigAmt = formatRawAccountText('1.250.000 Bs Banco Mercantil 01050000000000000001 Pedro Gomez');
    expect(bigAmt.numeroDocumento).toBe('');
    expect(bigAmt.amountFormatted).toBe('1.250.000');
    expect(bigAmt.amountCurrency).toBe('VES');

    // 6. Bloque formateado consolidado incluye CI: y \n\nMonto
    const blockText = buildFormattedAccountBlock({
      accountNumber: '01340000000000000001',
      documentNumber: '12263911',
      holderName: 'Maria de los Angeles Perez',
      bankName: '0134 BANESCO',
      accountType: 'Cuenta Corriente',
      amountText: '50.000 VES',
    });
    expect(blockText).toBe(
      '01340000000000000001\nCI: 12263911\nMaria de los Angeles Perez\n0134 BANESCO\nCuenta Corriente\n\n50.000 VES',
    );

    // 7. Teléfono sin 0 inicial y Perú Scotiabank con A + CCI 20 dígitos
    const noZeroPhone = formatRawAccountText('412.123.4567\n15397971\nBNC');
    expect(noZeroPhone.numeroCuenta).toBe('04121234567');
    expect(noZeroPhone.banco).toBe('0191 BANCO NACIONAL DE CREDITO');

    const peruCci = formatRawAccountText('Scotiabank\n00912300012345678901\n25211926\nAna Torres');
    expect(peruCci.pais).toBe('Peru');
    expect(peruCci.numeroCuenta).toBe('00912300012345678901');
    expect(peruCci.banco).toBe('SCOTIABANK');

    // 8. Línea invertida con ":" no pierde el número de cuenta
    const invertedColon = formatRawAccountText('01020395350100077497: cuenta\n12263911\nLuis Diaz');
    expect(invertedColon.numeroCuenta).toBe('01020395350100077497');

    // 9. Cuenta + Pago Móvil en el mismo párrafo + monto huérfano "\n\n1,5 k": NO crea Bloque #3 y propaga el monto a ambos
    const userCase = formatRawAccountText(
      '01020501860000125613\nCédula: 17808628\nRonald León\nBanco Venezuela\nCorriente\nPago movil: 04144345565 \n\n1,5 k',
    );
    expect(userCase.detectedBlocks.length).toBe(2);
    expect(userCase.detectedBlocks[0].pais).toBe('Venezuela');
    expect(userCase.detectedBlocks[0].numeroCuenta).toBe('01020501860000125613');
    expect(userCase.detectedBlocks[0].numeroDocumento).toBe('17808628');
    expect(userCase.detectedBlocks[0].nombresApellidos).toBe('Ronald León');
    expect(userCase.detectedBlocks[0].banco).toBe('0102 BANCO DE VENEZUELA');
    expect(userCase.detectedBlocks[0].tipoCuenta).toBe('Cuenta Corriente');
    expect(userCase.detectedBlocks[0].amountFormatted).toBe('1.500');
    expect(userCase.detectedBlocks[0].amountCurrency).toBe('CLP');

    expect(userCase.detectedBlocks[1].pais).toBe('VenezuelaPagoMovil');
    expect(userCase.detectedBlocks[1].numeroCuenta).toBe('04144345565');
    expect(userCase.detectedBlocks[1].numeroDocumento).toBe('17808628');
    expect(userCase.detectedBlocks[1].nombresApellidos).toBe('Ronald León');
    expect(userCase.detectedBlocks[1].banco).toBe('0102 BANCO DE VENEZUELA');
    expect(userCase.detectedBlocks[1].amountFormatted).toBe('1.500');
    expect(userCase.detectedBlocks[1].amountCurrency).toBe('CLP');
  });

  it('guards decimals=0, formats live input, sorts legacy origin rows, and avoids duplicate bank codes', () => {
    expect(formatNumberEsCL(3015, 2, 0)).toBe('3.015');
    expect(formatAmountInputLive('1500000,5')).toBe('1.500.000,5');
    expect(parseEsCLAmount('1.500.000,50')).toBe(1500000.5);

    const sortedCo = sortRoutesForOrigin('CO', [
      { dest_code: 'AR' },
      { dest_code: 'PE' },
      { dest_code: 'CL' },
      { dest_code: 'VE' },
    ]);
    expect(sortedCo.map((r) => r.dest_code)).toEqual(['VE', 'CL', 'PE', 'AR']);

    const suggestions = getAutocompleteSuggestions();
    expect(suggestions).toContain('0102 BANCO DE VENEZUELA');
    expect(suggestions.some((s) => s.includes('0102 0102'))).toBe(false);

    const bankOptions = getBankSelectOptions();
    expect(bankOptions).toContain('0102 BANCO DE VENEZUELA');
    expect(bankOptions).toContain('0412 DIGITEL');
    expect(bankOptions).toContain('PAGO MOVIL');
    expect(bankOptions).not.toContain('VENEZUELA');
    expect(bankOptions).not.toContain('BCP');

    const dailyVeMsg = buildDailyRateWhatsAppMessage({
      originCode: 'CL',
      destCode: 'VE',
      rate: 0.95,
      parallelDollar: 1100,
      euroDollar: 1030,
      officialDollar: 940,
      minAmountLabel: '10.000 CLP',
      rateUnitLabel: 'Bolívares x Peso Chileno',
    });
    expect(dailyVeMsg).toContain('Dólar Paralelo');
    expect(dailyVeMsg).toContain('Dólar Euro');
    expect(dailyVeMsg).toContain('Dólar BCV');

    expect(getAmountInputPrompt('CL', 'VE', 'RECEIVE_USD')).toBe(
      'Ingresa el monto en Dólares (Recibirás su equivalente en Bolívares):',
    );
    expect(getAmountInputPrompt('CL', 'CO', 'RECEIVE_USD')).toBe(
      'Ingresa el monto en Dólares (Recibirás su equivalente en Pesos Colombianos):',
    );
    expect(getAmountInputPrompt('CL', 'US', 'RECEIVE_USD')).toBe(
      'Ingresa el monto en Dólares que deseas recibir:',
    );
    expect(getAmountInputPrompt('CL', 'PA', 'RECEIVE_USD')).toBe(
      'Ingresa el monto en Dólares que deseas recibir:',
    );
    expect(getAvailableOperations('CL', 'VE')[1]?.label).toBe('Recibir Dólares');
    expect(formatReceiveUsdEquivalenceLabel('VE')).toBe(
      'Recibir Dólares (Recibes su equivalente en Bolívares)',
    );

    // Pruebas de formato latino respetando >2 decimales, ceros preservados al editar y punto móvil -> coma
    expect(formatNumberInputEsCL('0.', 8)).toBe('0,');
    expect(formatNumberInputEsCL('00.000', 2)).toBe('00.000');
    expect(formatNumberInputEsCL('300.000', 2)).toBe('300.000');
    expect(formatNumberInputEsCL('0,953814', 8)).toBe('0,953814');
    expect(formatNumberInputEsCL('1059,4321', 4)).toBe('1.059,4321');
    expect(formatValueForEsCLInput(0.953814, 8)).toBe('0,953814');
    expect(formatValueForEsCLInput(1059.43, 6)).toBe('1.059,43');
    expect(parseEsCLNumber('1.059,4321')).toBe(1059.4321);
    expect(parseEsCLNumber('0,953814')).toBe(0.953814);
    expect(parseEsCLNumber('')).toBeNull();
  });

  it('supports cursor-based editing, backspace, smart parens, and history insertion in math engine', () => {
    // Inserción y borrado en medio de expresión: '100+200' con cursor después del '+' (pos 4) -> insertar '50' -> '100+50200'
    const mid = applyMathKeyAtCursor({ expr: '100+200', cursorPos: 4, justEqualed: false }, '5');
    expect(mid.expr).toBe('100+5200');
    expect(mid.cursorPos).toBe(5);

    const back = backspaceAtCursor(mid);
    expect(back.expr).toBe('100+200');
    expect(back.cursorPos).toBe(4);

    // Reemplazo de cero solitario tras operador: '10+0' -> pulsar '5' => '10+5'
    const zeroReplace = applyMathKeyAtCursor({ expr: '10+0', cursorPos: 4, justEqualed: false }, '5');
    expect(zeroReplace.expr).toBe('10+5');

    // Paréntesis inteligentes en cursor + evaluación contable de porcentaje
    const paren = applyMathKeyAtCursor({ expr: '(100+10%', cursorPos: 8, justEqualed: false }, '()');
    expect(paren.expr).toBe('(100+10%)');
    expect(evaluateAccountingExpression(paren.expr, false)).toBe(110);

    // Inserción de historial en cursor sobre operación activa
    const hist = loadHistoryAtCursor(
      { expr: '500+', cursorPos: 4, justEqualed: false },
      { id: 1, expr: '100+10%', result: '110', date: '' },
    );
    expect(hist.expr).toBe('500+110');
    expect(hist.cursorPos).toBe(7);
  });

  it('computes official and parallel USD equivalents for Argentina across all 3 modes', () => {
    const baseInput = {
      originCode: 'CL' as const,
      destCode: 'AR' as const,
      rate: 1.5,
      parallelDollar: 1200,
      officialDollar: 1000,
      minAmountLabel: '10.000 CLP',
      rateUnitLabel: 'Pesos Argentinos x Peso Chileno',
    };

    const sendOrigin = calculateExchangeQuote({ ...baseInput, mode: 'SEND_ORIGIN', amount: 100000 });
    expect(sendOrigin.parallel.amountReceived).toBe(150000);
    expect(sendOrigin.parallel.eqUsdParallel).toBe(125);
    expect(sendOrigin.parallel.eqUsdOfficial).toBe(150);

    const receiveUsd = calculateExchangeQuote({ ...baseInput, mode: 'RECEIVE_USD', amount: 100 });
    expect(receiveUsd.parallel.amountReceived).toBe(120000);
    expect(receiveUsd.parallel.eqUsdParallel).toBe(100);
    expect(receiveUsd.parallel.eqUsdOfficial).toBe(120);

    const receiveDest = calculateExchangeQuote({ ...baseInput, mode: 'RECEIVE_DEST', amount: 120000 });
    expect(receiveDest.parallel.amountToPay).toBe(80000);
    expect(receiveDest.parallel.eqUsdParallel).toBe(100);
    expect(receiveDest.parallel.eqUsdOfficial).toBe(120);
  });

  it('validates v2 multi-layer brand splash config with custom asymmetric grids and rotation', () => {
    const def = BrandSplashConfigSchema.parse({});
    expect(def.version).toBe(2);
    expect(def.mobileRenderUpdatedAt).toBe(0);
    expect(def.mobile.grid).toEqual({ vertical: 3, horizontal: 3 });
    expect(def.mobile.layers).toEqual([]);

    const custom = BrandSplashConfigSchema.parse({
      version: 2,
      mobileRenderUpdatedAt: 1700000000,
      desktopRenderUpdatedAt: 1700000001,
      mobile: {
        bgColor: '#040D3A',
        grid: { vertical: 7, horizontal: 12 },
        layers: [
          {
            id: 'lyr_txt_1',
            type: 'text',
            name: 'Título',
            text: 'WCAMBIOS',
            fontFamily: 'Montserrat',
            fontWeight: 900,
            italic: false,
            fontSizePct: 8,
            align: 'center',
            x: 50,
            y: 45,
            scale: 100,
            rotation: -12,
          },
        ],
      },
      desktop: {
        bgColor: '#040D3A',
        grid: { vertical: 0, horizontal: 5 },
        layers: [],
      },
    });
    expect(custom.mobile.grid).toEqual({ vertical: 7, horizontal: 12 });
    expect(custom.desktop.grid).toEqual({ vertical: 0, horizontal: 5 });
    expect(custom.mobile.layers[0].rotation).toBe(-12);
    expect(ADVERTISING_FONTS.length).toBe(20);
    expect(ADVERTISING_FONTS[0].family).toBe('Montserrat');
  });

  it('validates ad campaigns and resolves live dynamic rate/dollar/note/recharge tokens', () => {
    const campaign = AdCampaignSchema.parse({
      id: 'ad_cl_ve_promo',
      title: 'Promo Venezuela Hoy',
      format: '16:9',
      showAdmin: true,
      showClient: true,
      sortOrder: 0,
      layers: [
        {
          id: 'txt_rate',
          type: 'text',
          name: 'Tasa',
          text: 'Chile → Venezuela: {{RATE:CL_VE}} Bs | BCV: {{USD:VE_OFFICIAL}} | {{NOTE:CL_1}}',
        },
      ],
    });
    expect(campaign.format).toBe('16:9');
    const resolved = resolveDynamicTemplate(
      campaign.layers[0].type === 'text' ? campaign.layers[0].text : '',
      {
        publishedAt: 1700000000000,
        routes: [
          {
            originCode: 'CL',
            destCode: 'VE',
            rate: 0.948,
            decimals: 3,
            minAmountLabel: '10.000 CLP',
            rateUnitLabel: 'Bolívares x Peso Chileno',
          },
        ],
        referenceDollars: [
          { countryCode: 'VE', parallelRate: 1098.45, officialRate: 937.35, euroRate: 1030.98 },
        ],
        flyerNotes: { CL: { noteBox1: 'Mínimo 10.000 CLP', noteBox2: 'Transferencia inmediata' } },
        mobileRecharges: [
          { carrier: 'MOVISTAR', amountBs: 100, finalClp: 500, showInFlyer: true, sortOrder: 1 },
        ],
      },
    );
    expect(resolved).toBe('Chile → Venezuela: 0,948 Bs | BCV: 937,35 | Mínimo 10.000 CLP');

    const natives = buildDefaultNativeAdCampaigns(1700000000000);
    expect(natives).toHaveLength(6);
    expect(natives[0].id).toBe('native-chile');
    expect(natives[4].id).toBe('native-a-venezuela');
    expect(natives[5].id).toBe('native-recarga-venezuela');
    expect(natives[0].layers.some((l) => l.type === 'text' && l.text === '{{RATE:CL_VE}}')).toBe(true);

    // Verifica color de guías opcional y dirección/tamaño decimal de sombra retrocompatibles
    const withGridAndShadow = AdCampaignSchema.parse({
      id: 'ad_shadow_grid_test',
      title: 'Test Guías y Sombra',
      grid: { vertical: 4, horizontal: 4, color: '#22D3EE' },
      layers: [
        {
          id: 'txt_shadow',
          type: 'text',
          name: 'Sombra',
          text: 'HOLA',
          shadowEnabled: true,
          shadowColor: '#000000',
          shadowDirection: 'tr',
          shadowSize: 1.5,
        },
      ],
    });
    expect(withGridAndShadow.grid.color).toBe('#22D3EE');
    if (withGridAndShadow.layers[0].type === 'text') {
      expect(withGridAndShadow.layers[0].shadowDirection).toBe('tr');
      expect(withGridAndShadow.layers[0].shadowSize).toBe(1.5);
    }

    // Formato 24h con segundos en Chile y comparación de día actual (timestamps y cadenas DD/MM/YYYY HH:mm:ss)
    const refDate = new Date('2026-12-20T03:03:15.000Z'); // 20/12/2026 00:03:15 en America/Santiago (UTC-3)
    expect(formatDateTimeSecondsCL(refDate.getTime())).toBe('20/12/2026 00:03:15');
    expect(isSameChileDay('20/12/2026 00:03:15', refDate)).toBe(true);
    expect(isSameChileDay('19/12/2026 23:59:59', refDate)).toBe(false);
    expect(isSameChileDay(refDate.getTime(), refDate)).toBe(true);
    expect(isSameChileDay(0, refDate)).toBe(false);
    expect(
      getDynamicContextTimestamp({
        publishedAt: 1700000000000,
        adsUpdatedAt: 1700000500000,
      }),
    ).toBe(1700000500000);

    // Evaluación diaria de publicación completa vs individual (Opción A)
    const syncMs = new Date('2026-12-20T03:03:15.000Z').getTime(); // 20/12/2026 00:03:15 Chile
    expect(parseChileDateTimeSeconds('20/12/2026 00:03:15')).toBe(syncMs);
    const yesterdayFull = new Date('2026-12-19T00:52:34.000Z').getTime(); // 18/12/2026 21:52:34 Chile

    // 1) Solo 1 país enviado hoy después de Sync Binance: muestra badge verde solo en CL y botón sigue pendiente
    const clPush = new Date('2026-12-20T05:30:00.000Z').getTime();
    const partialEval = evaluateCalculatorSyncState({
      routes: [
        { origin_code: 'CL', dest_code: 'VE', published_at: clPush },
        { origin_code: 'VE', dest_code: 'CL', published_at: yesterdayFull },
        { origin_code: 'CO', dest_code: 'VE', published_at: yesterdayFull },
        { origin_code: 'PE', dest_code: 'VE', published_at: yesterdayFull },
        { origin_code: 'US', dest_code: 'VE', published_at: yesterdayFull },
      ],
      lastFullPublishedAt: yesterdayFull,
      lastPublishedAt: clPush,
      lastP2PSyncAt: '20/12/2026 00:03:15',
      referenceNow: new Date('2026-12-20T06:00:00.000Z'),
    });
    expect(partialEval.calcSyncedToday).toBe(false);
    expect(partialEval.effectiveCalcSyncAt).toBe(yesterdayFull);
    expect(partialEval.individualCountrySyncAt).toEqual({ CL: clPush });

    // 2) Los 5 países de calculadora enviados individualmente tras Sync Binance de hoy: desactiva alerta y limpia badges
    const all5Push = new Date('2026-12-20T05:45:00.000Z').getTime();
    const all5Eval = evaluateCalculatorSyncState({
      routes: [
        { origin_code: 'CL', dest_code: 'VE', published_at: clPush },
        { origin_code: 'VE', dest_code: 'CL', published_at: all5Push },
        { origin_code: 'CO', dest_code: 'VE', published_at: all5Push },
        { origin_code: 'PE', dest_code: 'VE', published_at: all5Push },
        { origin_code: 'US', dest_code: 'VE', published_at: all5Push },
      ],
      lastFullPublishedAt: yesterdayFull,
      lastPublishedAt: all5Push,
      lastP2PSyncAt: '20/12/2026 00:03:15',
      referenceNow: new Date('2026-12-20T06:00:00.000Z'),
    });
    expect(all5Eval.calcSyncedToday).toBe(true);
    expect(all5Eval.all5IndividualAfterTodaySync).toBe(true);
    expect(all5Eval.effectiveCalcSyncAt).toBe(all5Push);
    expect(all5Eval.individualCountrySyncAt).toEqual({});

    // Acepta rango ampliado y 3 decimales reales en interlineado (0.5 a 3.5)
    const fineLineHeightCamp = AdCampaignSchema.parse({
      id: 'ad-fine-lineheight',
      title: 'Interlineado 3 decimales',
      format: '1:1',
      layers: [
        {
          id: 'txt-lh',
          type: 'text',
          name: 'Línea',
          text: 'Línea 1\nLínea 2',
          x: 50.12,
          y: 25.34,
          fontSizePct: 5.45,
          maxWidthPct: 81,
          lineHeight: 1.043,
        },
      ],
    });
    if (fineLineHeightCamp.layers[0].type === 'text') {
      expect(fineLineHeightCamp.layers[0].lineHeight).toBe(1.043);
      expect(fineLineHeightCamp.layers[0].x).toBe(50.12);
      expect(fineLineHeightCamp.layers[0].fontSizePct).toBe(5.45);
    }

    const minLineHeightCamp = AdCampaignSchema.parse({
      id: 'ad-min-lh',
      title: 'Min lineHeight',
      format: '1:1',
      layers: [
        {
          id: 'txt-min',
          type: 'text',
          name: 'Mín',
          text: 'A\nB',
          lineHeight: 0.5,
        },
      ],
    });
    if (minLineHeightCamp.layers[0].type === 'text') {
      expect(minLineHeightCamp.layers[0].lineHeight).toBe(0.5);
    }

    const maxLineHeightCamp = AdCampaignSchema.parse({
      id: 'ad-max-lh',
      title: 'Max lineHeight',
      format: '1:1',
      layers: [
        {
          id: 'txt-max',
          type: 'text',
          name: 'Máx',
          text: 'A\nB',
          lineHeight: 3.5,
        },
      ],
    });
    if (maxLineHeightCamp.layers[0].type === 'text') {
      expect(maxLineHeightCamp.layers[0].lineHeight).toBe(3.5);
    }
  });
});

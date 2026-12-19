export const VENEZUELA_BANK_CODES: Record<string, string> = {
  '0102': '0102 BANCO DE VENEZUELA',
  '0156': '0156 100% BANCO',
  '0172': '0172 BANCAMIGA BANCO MICROFINANCIERO C A',
  '0114': '0114 BANCARIBE',
  '0171': '0171 BANCO ACTIVO',
  '0166': '0166 BANCO AGRICOLA DE VENEZUELA',
  '0175': '0175 BANCO BICENTENARIO DEL PUEBLO',
  '0128': '0128 BANCO CARONI',
  '0163': '0163 BANCO DEL TESORO',
  '0115': '0115 BANCO EXTERIOR',
  '0151': '0151 BANCO FONDO COMUN',
  '0173': '0173 BANCO INTERNACIONAL DE DESARROLLO',
  '0105': '0105 BANCO MERCANTIL',
  '0191': '0191 BANCO NACIONAL DE CREDITO',
  '0138': '0138 BANCO PLAZA',
  '0137': '0137 BANCO SOFITASA',
  '0104': '0104 BANCO VENEZOLANO DE CREDITO',
  '0168': '0168 BANCRECER',
  '0134': '0134 BANESCO',
  '0177': '0177 BANFANB',
  '0146': '0146 BANGENTE',
  '0174': '0174 BANPLUS',
  '0108': '0108 BBVA PROVINCIAL',
  '0157': '0157 DELSUR BANCO UNIVERSAL',
  '0169': '0169 MI BANCO',
  '0178': '0178 N58 BANCO DIGITAL BANCO MICROFINANCIERO S A',
};

export const VENEZUELA_BANK_ALIASES = [
  'BANCO VENEZUELA', 'BANCO DE VENEZUELA', 'VENEZUELA', 'BANCO BDV', 'BDV',
  'BANCO 100% BANCO', '100% BANCO', 'BANCO BANCAMIGA', 'BANCAMIGA',
  'BANCO DEL CARIBE', 'BANCO BANCARIBE', 'BANCARIBE', 'BANCO ACTIVO', 'ACTIVO',
  'BANCO AGRICOLA', 'AGRICOLA', 'BANCO BICENTENARIO', 'BICENTENARIO',
  'BANCO CARONI', 'CARONI', 'BANCO TESORO', 'TESORO', 'BANCO EXTERIOR', 'EXTERIOR',
  'BANCO FONDO COMUN', 'FONDO COMUN', 'BANCO INTERNACIONAL DE DESARROLLO',
  'INTERNACIONAL DE DESARROLLO', 'BANCO MERCANTIL', 'MERCANTIL',
  'BANCO NACIONAL DE CREDITO', 'NACIONAL DE CREDITO', 'BANCO BNC', 'BNC',
  'BANCO PLAZA', 'PLAZA', 'BANCO SOFITASA', 'SOFITASA',
  'BANCO VENEZOLANO DE CREDITO', 'VENEZOLANO DE CREDITO', 'BANCO BANCRECER', 'BANCRECER',
  'BANCO BANESCO', 'BANESCO', 'BANCO BANFANB', 'BANFANB', 'BANCO BANGENTE', 'BANGENTE',
  'BANCO BANPLUS', 'BANPLUS', 'BANCO PROVINCIAL', 'PROVINCIAL', 'BANCO BBVA', 'BBVA',
  'BANCO DELSUR', 'DELSUR', 'BANCO MI BANCO', 'MI BANCO',
  'N58 BANCO DIGITAL BANCO MICROFINANCIERO S A', 'BANCO DIGITAL', 'DIGITAL',
];

export const PERU_BANK_ALIASES = [
  'BANCO DE CREDITO DE PERU', 'BANCO DE CREDITO', 'BANCO BCP', 'BCP',
  'BANCO SCOTIBANK', 'SCOTIBANK', 'BANCO INTERBANK', 'INTERBANK',
];

export const VENEZUELA_MOBILE_CARRIERS: Record<string, string> = {
  '0414': 'MOVISTAR',
  '0424': 'MOVISTAR',
  '0416': 'MOVILNET',
  '0426': 'MOVILNET',
  '0412': 'DIGITEL',
};

const EXCLUDED_WORDS = [
  'ES', 'EL', 'ELLA', 'ESOS', 'POR', 'FAVOR', 'EN', 'MI', 'A', 'CON', 'PARA', 'SIN',
  'SOBRE', 'ANTIS', 'ANTE', 'TRAS', 'HACIA', 'DEL', 'AL', 'ESTA', 'ESTE', 'NOMBRE',
  'NUMERO', 'APELLIDO', 'DATOS', 'TIPO', 'VES', 'COP', 'PEN', 'ARS', 'USD', 'PAB',
  'MIL', 'PESOS', 'CI', 'V', 'E', 'PAGO', 'MOVIL', 'CEDULA', 'PRIMO', 'SOLES',
  'BOLIVARES', 'BS', 'PESOS CHILENOS', 'CTA', 'MUCHAS', 'GRACIAS', 'QUE',
];

const EXCLUDED_NAME_WORDS = [
  'CUENTA', 'CUENTA CORRIENTE', 'CORRIENTE', 'CUENTA DE AHORRO', 'CUENTA AHORRO', 'AHORRO',
];

const VZLA_CODES_PATTERN = Object.keys(VENEZUELA_BANK_CODES).join('|');
const MOBILE_CODES_PATTERN = Object.keys(VENEZUELA_MOBILE_CARRIERS).join('|');

export interface FormattedAccountResult {
  pais: 'Venezuela' | 'VenezuelaPagoMovil' | 'Peru' | '';
  banco: string;
  numeroCuenta: string;
  numeroDocumento: string;
  nombresApellidos: string;
  tipoCuenta: string;
  datosLimpios: string;
}

function findFormattedBank(text: string): string {
  const codeMatch = text.match(new RegExp(`(${VZLA_CODES_PATTERN})\\d*`));
  if (codeMatch?.[1] && VENEZUELA_BANK_CODES[codeMatch[1]]) {
    return VENEZUELA_BANK_CODES[codeMatch[1]];
  }
  for (const alias of VENEZUELA_BANK_ALIASES) {
    if (text.includes(alias)) {
      for (const code of Object.keys(VENEZUELA_BANK_CODES)) {
        if (VENEZUELA_BANK_CODES[code].includes(alias)) {
          return VENEZUELA_BANK_CODES[code];
        }
      }
    }
  }
  return 'Banco no identificado';
}

function extractDocument(text: string): { documentNumber: string; remaining: string } {
  const match = text.match(/(?<!\d)([1-9]\d{6,7})(?!\d)/g);
  if (match) {
    const parsed = parseInt(match[0], 10);
    if (parsed >= 1_000_000 && parsed <= 40_000_000) {
      const remaining = text
        .split('\n')
        .map((line) => line.replace(match[0], '').trim())
        .filter((line) => line !== '')
        .join('\n');
      return { documentNumber: match[0], remaining };
    }
  }
  return { documentNumber: 'No encontrado', remaining: text };
}

function extractAccountType(text: string): string {
  if (text.includes('CORRIENTE')) return 'CUENTA CORRIENTE';
  if (text.includes('AHORRO')) return 'CUENTA AHORRO';
  return 'No especificado';
}

function extractHolderName(text: string, aliasesToStrip: string[]): string {
  let clean = text;
  for (const alias of aliasesToStrip) {
    clean = clean.replace(new RegExp(alias, 'gi'), '');
  }
  for (const word of EXCLUDED_NAME_WORDS) {
    clean = clean.replace(new RegExp(word, 'gi'), '');
  }
  const match = clean.match(/\b([A-Z]{3,}(?:\s+[A-Z]{3,})*)\b/);
  return match ? match[1].trim() : 'No encontrado';
}

export function formatRawAccountText(rawInput: string): FormattedAccountResult {
  let datosLimpios = rawInput
    .split('\n')
    .map((line) => {
      const parts = line.split(': ');
      return parts.length > 1 ? parts[1].trim() : line.trim();
    })
    .join('\n')
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9\s]/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/([A-Z])([0-9])/g, '$1 $2')
    .replace(/([0-9])([A-Z])/g, '$1 $2');

  for (const word of EXCLUDED_WORDS) {
    datosLimpios = datosLimpios.replace(new RegExp(`\\b${word}\\b`, 'gi'), '');
  }
  datosLimpios = datosLimpios.replace(/\s{2,}/g, ' ').trim();

  const mobileCompanies = ['PAGO MOVIL', ...Object.values(VENEZUELA_MOBILE_CARRIERS)];
  let pais: FormattedAccountResult['pais'] = '';
  let detectedBank = '';

  if (new RegExp(mobileCompanies.join('|'), 'i').test(datosLimpios) || new RegExp(`(${MOBILE_CODES_PATTERN})\\d+`).test(datosLimpios)) {
    pais = 'VenezuelaPagoMovil';
  }
  if (!pais) {
    for (const bank of VENEZUELA_BANK_ALIASES) {
      if (datosLimpios.includes(bank)) {
        detectedBank = bank;
        pais = 'Venezuela';
        break;
      }
    }
  }
  if (!pais) {
    for (const bank of PERU_BANK_ALIASES) {
      if (datosLimpios.includes(bank)) {
        detectedBank = bank;
        pais = 'Peru';
        break;
      }
    }
  }
  if (!pais) {
    const codeMatch = datosLimpios.match(new RegExp(`(${VZLA_CODES_PATTERN})\\d+`));
    if (codeMatch?.[1]) {
      detectedBank = VENEZUELA_BANK_CODES[codeMatch[1]] || 'Banco no identificado';
      pais = 'Venezuela';
    }
  }

  let numeroCuenta = '';
  let numeroDocumento = '';
  let nombresApellidos = '';
  let tipoCuenta = '';
  let nombreBanco = '';

  if (pais === 'Venezuela') {
    const doc = extractDocument(datosLimpios);
    numeroDocumento = doc.documentNumber;
    let text = doc.remaining;

    const spaced = text.match(new RegExp(`(${VZLA_CODES_PATTERN})([\\s-]*\\d{1}){16}`));
    if (spaced) text = text.replace(spaced[0], spaced[0].replace(/[\s-]/g, ''));

    const accMatch = text.match(new RegExp(`(${VZLA_CODES_PATTERN})\\d{16}`));
    numeroCuenta = accMatch ? accMatch[0] : 'No encontrado';
    if (numeroCuenta !== 'No encontrado') {
      text = text.split('\n').map((l) => l.replace(numeroCuenta, '').trim()).filter(Boolean).join('\n');
    }
    tipoCuenta = extractAccountType(text);
    nombreBanco = findFormattedBank(datosLimpios);
    nombresApellidos = extractHolderName(text, VENEZUELA_BANK_ALIASES);
  } else if (pais === 'VenezuelaPagoMovil') {
    let text = datosLimpios;
    const spaced = text.match(new RegExp(`(${MOBILE_CODES_PATTERN})([\\s-]*\\d{1}){7}`));
    if (spaced) text = text.replace(spaced[0], spaced[0].replace(/[\s-]/g, ''));

    const phoneMatch = text.match(new RegExp(`(${MOBILE_CODES_PATTERN})\\d{7}`));
    numeroCuenta = phoneMatch ? phoneMatch[0] : 'No encontrado';
    if (numeroCuenta !== 'No encontrado') {
      text = text.split('\n').map((l) => l.replace(numeroCuenta, '').trim()).filter(Boolean).join('\n');
    }
    const doc = extractDocument(text);
    numeroDocumento = doc.documentNumber;
    text = doc.remaining;

    tipoCuenta = extractAccountType(text);
    const bankCodeMatch = text.match(new RegExp(`(${VZLA_CODES_PATTERN})`));
    if (bankCodeMatch?.[1]) {
      nombreBanco = VENEZUELA_BANK_CODES[bankCodeMatch[1]] || 'Banco no identificado';
      text = text.replace(bankCodeMatch[1], '').trim();
    } else {
      nombreBanco = findFormattedBank(datosLimpios);
    }
    if (!nombreBanco && numeroCuenta !== 'No encontrado') {
      nombreBanco = VENEZUELA_MOBILE_CARRIERS[numeroCuenta.substring(0, 4)] || 'Compañía móvil no identificada';
    }
    nombresApellidos = extractHolderName(text, [...mobileCompanies, ...VENEZUELA_BANK_ALIASES]);
  } else if (pais === 'Peru') {
    let text = datosLimpios;
    const spaced = text.match(/(191|192|193|194|195|455|470|215)([\s-]*\d{1}){11}/);
    if (spaced) text = text.replace(spaced[0], spaced[0].replace(/[\s-]/g, ''));

    const accMatch = text.match(/(191|192|193|194|195|455|470|215)\d{11}/);
    numeroCuenta = accMatch ? accMatch[0] : 'No encontrado';
    if (numeroCuenta !== 'No encontrado') {
      text = text.split('\n').map((l) => l.replace(numeroCuenta, '').trim()).filter(Boolean).join('\n');
    }
    const doc = extractDocument(text);
    numeroDocumento = doc.documentNumber;
    text = doc.remaining;
    tipoCuenta = extractAccountType(text);
    nombreBanco = detectedBank;
    nombresApellidos = extractHolderName(text, PERU_BANK_ALIASES);
  }

  return {
    pais,
    banco: nombreBanco || detectedBank || 'No detectado',
    numeroCuenta,
    numeroDocumento,
    nombresApellidos,
    tipoCuenta,
    datosLimpios,
  };
}

export const INVALID_ACCOUNT_VALUES = [
  'NO ENCONTRADO',
  'NO ESPECIFICADO',
  'NO DETECTADO',
  'COMPANIA MOVIL NO IDENTIFICADA',
  'COMPAÑÍA MÓVIL NO IDENTIFICADA',
  'BANCO NO IDENTIFICADO',
];

export function isInvalidAccountValue(val: string | null | undefined): boolean {
  const clean = (val || '').trim().toUpperCase();
  if (!clean) return true;
  return INVALID_ACCOUNT_VALUES.includes(clean);
}

export function getAutocompleteSuggestions(): string[] {
  const list = [...VENEZUELA_BANK_ALIASES, ...PERU_BANK_ALIASES, 'PAGO MOVIL', ...Object.values(VENEZUELA_MOBILE_CARRIERS)].sort();
  for (const name of Object.values(VENEZUELA_BANK_CODES)) {
    list.push(name);
  }
  for (const [code, name] of Object.entries(VENEZUELA_MOBILE_CARRIERS)) {
    list.push(`${code} ${name}`);
  }
  return Array.from(new Set(list));
}

/** Opciones para el selector de Banco / Compañía: solo códigos numéricos al frente + Pago Móvil. */
export function getBankSelectOptions(): string[] {
  const bankEntries = Object.values(VENEZUELA_BANK_CODES).sort((a, b) => a.localeCompare(b));
  const carrierEntries = Object.entries(VENEZUELA_MOBILE_CARRIERS)
    .map(([code, name]) => `${code} ${name}`)
    .sort((a, b) => a.localeCompare(b));
  return ['PAGO MOVIL', ...bankEntries, ...carrierEntries];
}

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

const BASE_VENEZUELA_BANK_ALIASES_MAP: Record<string, string> = {
  'BANCO VENEZUELA': '0102', 'BANCO DE VENEZUELA': '0102', 'VENEZUELA': '0102', 'BANCO BDV': '0102',
  'BDV': '0102', 'BCO VENEZUELA': '0102', 'BCO DE VENEZUELA': '0102',
  'BANCO 100% BANCO': '0156', '100% BANCO': '0156',
  'BANCO BANCAMIGA': '0172', 'BANCAMIGA': '0172',
  'BANCO DEL CARIBE': '0114', 'BANCO BANCARIBE': '0114', 'BANCARIBE': '0114',
  'BANCO ACTIVO': '0171', 'ACTIVO': '0171',
  'BANCO AGRICOLA': '0166', 'AGRICOLA': '0166',
  'BANCO BICENTENARIO': '0175', 'BICENTENARIO': '0175',
  'BANCO CARONI': '0128', 'CARONI': '0128',
  'BANCO TESORO': '0163', 'TESORO': '0163', 'BANCO DEL TESORO': '0163',
  'BANCO EXTERIOR': '0115', 'EXTERIOR': '0115',
  'BANCO FONDO COMUN': '0151', 'FONDO COMUN': '0151', 'BFC': '0151',
  'BANCO INTERNACIONAL DE DESARROLLO': '0173', 'INTERNACIONAL DE DESARROLLO': '0173',
  'BANCO MERCANTIL': '0105', 'MERCANTIL': '0105', 'MERCANTIL, C.A, BANCO UNIVERSAL': '0105',
  'BANCO NACIONAL DE CREDITO': '0191', 'NACIONAL DE CREDITO': '0191', 'BANCO BNC': '0191', 'BNC': '0191',
  'BANCO PLAZA': '0138', 'PLAZA': '0138',
  'BANCO SOFITASA': '0137', 'SOFITASA': '0137',
  'BANCO VENEZOLANO DE CREDITO': '0104', 'VENEZOLANO DE CREDITO': '0104',
  'BANCO BANCRECER': '0168', 'BANCRECER': '0168',
  'BANCO BANESCO': '0134', 'BANESCO': '0134', 'BAMESCO': '0134', 'BANESCO BANCO UNIVERSAL': '0134',
  'BANCO BANFANB': '0177', 'BANFANB': '0177',
  'BANCO BANGENTE': '0146', 'BANGENTE': '0146',
  'BANCO BANPLUS': '0174', 'BANPLUS': '0174',
  'BANCO PROVINCIAL': '0108', 'PROVINCIAL': '0108', 'BANCO BBVA': '0108',
  'BBVA': '0108', 'BBVA PROVINCIAL': '0108',
  'BANCO DELSUR': '0157', 'DELSUR': '0157',
  'BANCO MI BANCO': '0169', 'MI BANCO': '0169',
  'N58 BANCO DIGITAL BANCO MICROFINANCIERO S A': '0178', 'BANCO DIGITAL': '0178', 'DIGITAL': '0178',
};

// Inyecta nombres oficiales completos para evitar restos como "del Pueblo" o "Banco Universal"
export const VENEZUELA_BANK_ALIASES_MAP: Record<string, string> = (() => {
  const map: Record<string, string> = { ...BASE_VENEZUELA_BANK_ALIASES_MAP };
  for (const [code, fullLabel] of Object.entries(VENEZUELA_BANK_CODES)) {
    const officialName = fullLabel.slice(5).trim();
    if (officialName) map[officialName] = code;
  }
  return map;
})();

export const VENEZUELA_BANK_ALIASES = Object.keys(VENEZUELA_BANK_ALIASES_MAP);

export const PERU_BANK_ALIASES_MAP: Record<string, string> = {
  'BANCO DE CREDITO DEL PERU': 'BANCO DE CREDITO DEL PERU',
  'BANCO DE CREDITO DE PERU': 'BANCO DE CREDITO DE PERU',
  'BANCO DE CREDITO': 'BANCO DE CREDITO DE PERU',
  'BANCO BCP': 'BANCO BCP',
  'BCP': 'BCP',
  'BANCO SCOTIABANK': 'BANCO SCOTIABANK',
  'SCOTIABANK': 'SCOTIABANK',
  'BANCO SCOTIBANK': 'BANCO SCOTIABANK',
  'SCOTIBANK': 'SCOTIABANK',
  'BANCO INTERBANK': 'BANCO INTERBANK',
  'INTERBANK': 'INTERBANK',
};

export const PERU_BANK_ALIASES = Object.keys(PERU_BANK_ALIASES_MAP);

export const SORTED_VENEZUELA_ALIASES = Object.keys(VENEZUELA_BANK_ALIASES_MAP).sort((a, b) => b.length - a.length);
export const SORTED_PERU_ALIASES = Object.keys(PERU_BANK_ALIASES_MAP).sort((a, b) => b.length - a.length);

export const VENEZUELA_MOBILE_CARRIERS: Record<string, string> = {
  '0414': 'MOVISTAR',
  '0424': 'MOVISTAR',
  '0416': 'MOVILNET',
  '0426': 'MOVILNET',
  '0412': 'DIGITEL',
};

export const PERU_ACCOUNT_PREFIXES = '191|192|193|194|195|455|470|215';

export const ACCOUNT_FIELD_LABELS: Record<
  string,
  'nombre' | 'banco' | 'documento' | 'cuenta' | 'telefono' | 'tipo' | 'monto'
> = {
  nombre: 'nombre',
  nombres: 'nombre',
  'nombre y apellido': 'nombre',
  'nombres y apellidos': 'nombre',
  apellido: 'nombre',
  titular: 'nombre',
  beneficiario: 'nombre',
  destinatario: 'nombre',
  propietario: 'nombre',
  dueno: 'nombre',
  cliente: 'nombre',
  banco: 'banco',
  bco: 'banco',
  entidad: 'banco',
  ci: 'documento',
  'c i': 'documento',
  cedula: 'documento',
  dni: 'documento',
  rif: 'documento',
  documento: 'documento',
  doc: 'documento',
  'documento de identidad': 'documento',
  identificacion: 'documento',
  cuenta: 'cuenta',
  cta: 'cuenta',
  'nro de cuenta': 'cuenta',
  'numero de cuenta': 'cuenta',
  'num cuenta': 'cuenta',
  'nro cuenta': 'cuenta',
  cci: 'cuenta',
  'cuenta bancaria': 'cuenta',
  telefono: 'telefono',
  tlf: 'telefono',
  telf: 'telefono',
  tel: 'telefono',
  cel: 'telefono',
  celular: 'telefono',
  numero: 'telefono',
  'pago movil': 'telefono',
  movil: 'telefono',
  tipo: 'tipo',
  'tipo de cuenta': 'tipo',
  'tipo cuenta': 'tipo',
  monto: 'monto',
  total: 'monto',
  cantidad: 'monto',
};

const RAW_EXCLUDED_WORDS = [
  // Preposiciones, artículos y conectores
  'ES', 'EL', 'ELLA', 'ESOS', 'POR', 'FAVOR', 'EN', 'MI', 'A', 'CON', 'PARA', 'SIN',
  'SOBRE', 'ANTIS', 'ANTE', 'TRAS', 'HACIA', 'DEL', 'AL', 'ESTA', 'ESTE', 'QUE', 'Q', 'X',
  'TE', 'DEJO', 'PASO', 'MANDO', 'AQUI', 'TOMA', 'VER', 'MIRA',
  // Descriptores de campos, titularidad y bancos
  'NOMBRE', 'NOMBRES', 'NUMERO', 'NUMRO', 'APELLIDO', 'APELLIDOS', 'DATOS', 'TIPO',
  'CI', 'C', 'I', 'N', 'CEDULA', 'CEDLA', 'DNI', 'V', 'E', 'J', 'P', 'G', 'PAGO', 'MOVIL',
  'CTA', 'CUENTA', 'CCI', 'BANCARIA', 'TLF', 'TELEFONO', 'TELF', 'TEL', 'CEL', 'CELULAR',
  'RIF', 'CLIENTE', 'DOCUMENTO', 'IDENTIDAD', 'TITULAR', 'DUENO', 'BENEFICIARIO',
  'DESTINATARIO', 'PROPIETARIO', 'CORRIENTE', 'AHORRO', 'AHORROS', 'BANCO', 'BCO',
  'BANCA', 'AGENCIA', 'NACIONAL', 'PASAPORTE', 'CORREO', 'EMAIL', 'UNIVERSAL',
  // Acciones y términos financieros
  'TRANSFERENCIA', 'TRANSFERIR', 'DEBE', 'TENER', 'PAGAR', 'DEPOSITAR', 'ENVIAR', 'ENVIO',
  'MANDAR', 'RECIBIR', 'RECIBO', 'COMPROBANTE', 'CAPTUR', 'CAPTURE', 'PANTALLAZO',
  'EFECTIVO', 'ZELLE', 'PAYPAL', 'BINANCE', 'USDT', 'SALDOS', 'SALDO', 'MONTO',
  'CANTIDAD', 'TOTAL', 'CAMBIO', 'TASA',
  // Monedas
  'VES', 'COP', 'PEN', 'ARS', 'USD', 'PAB', 'MIL', 'PESOS', 'SOLES', 'BOLIVARES', 'BS', 'CHILENOS', 'COLOMBIANOS',
  // Saludos, despedidas y agradecimientos
  'HOLA', 'HL', 'HOLI', 'HOLIS', 'BUENOS', 'BUENAS', 'BUEN', 'DIAS', 'DIA', 'TARDES', 'TARDE',
  'NOCHES', 'NOCHE', 'FELIZ', 'SALUDOS', 'SALUDO', 'BIENVENIDO', 'BIENVENIDOS', 'BIENVENIDA',
  'BIENVENIDAS', 'GRACIAS', 'GRAX', 'MUCHAS', 'AGRADECIDO', 'AGRADECIDA', 'OK', 'OKEY', 'DALE',
  'LISTO', 'PORFA', 'PORFAVOR', 'XFA', 'XFAVOR', 'PLIS', 'PLEASE',
  // Modismos, cariños y jerga coloquial
  'AMIGO', 'AMIGA', 'HERMANO', 'HERMANA', 'MANO', 'PARCE', 'PARCERO', 'AMOR', 'CARINO',
  'REY', 'PADRE', 'VIEJO', 'VIEJITO', 'PAPA', 'BRO', 'BROTHER', 'PERRITO', 'NENE', 'BEBE',
  'CORAZON', 'PRECIOSO', 'PRECIOSA', 'LINDO', 'LINDA', 'MIO', 'MIA', 'QLQ', 'SENOR', 'SENORA',
  'SR', 'SRA', 'DON', 'DONA', 'JOVEN', 'CHICO', 'CHICA', 'COMPADRE', 'COMADRE', 'MIJO', 'MIJA',
  'CHAMO', 'CHAMA', 'PANA', 'TIO', 'TIA', 'PRIMO', 'PRIMA',
  // Religiosos y fechas/horas
  'BENDICIONES', 'AMEN', 'DIOS', 'BENDIGA', 'CUIDE', 'FECHA', 'HORA', 'LAS', 'PM', 'AM', 'YA', 'VA', 'SI', 'NO',
];

export const BORDER_CONNECTORS = new Set(['DE', 'LA', 'LAS', 'LOS', 'Y', 'O', 'U']);
export const LOWERCASE_CONNECTORS = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'en']);

export const ORIGIN_DEFAULT_CURRENCIES: Record<string, string> = {
  CHILE: 'CLP',
  VENEZUELA: 'VES',
  COLOMBIA: 'COP',
  PERU: 'PEN',
  ARGENTINA: 'ARS',
  ECUADOR: 'USD',
  EEUU: 'USD',
  PANAMA: 'PAB',
};

/** Normaliza texto para comparaciones (mayúsculas y sin tildes/diacríticos). */
export function normalizeTextKey(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
}

export const EXCLUDED_WORDS_NORMALIZED = new Set(RAW_EXCLUDED_WORDS.map(normalizeTextKey));

/** Construye una regex insensible a mayúsculas y tildes con límites de palabra seguros. */
export function buildAccentInsensitiveWordRegex(term: string, global = true): RegExp {
  const escaped = term.replace(/[.*+?^=!:${}()|[\]/\\]/g, '\\$&');
  const accentPattern = escaped
    .replace(/[AÁaá]/g, '[AÁaá]')
    .replace(/[EÉeé]/g, '[EÉeé]')
    .replace(/[IÍií]/g, '[IÍií]')
    .replace(/[OÓoó]/g, '[OÓoó]')
    .replace(/[UÚÜuúü]/g, '[UÚÜuúü]')
    .replace(/[NÑnñ]/g, '[NÑnñ]');
  return new RegExp(`(?<![\\p{L}\\p{N}])${accentPattern}(?![\\p{L}\\p{N}])`, global ? 'giu' : 'iu');
}

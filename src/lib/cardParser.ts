import { validateNewCardListingInput } from './admin';

export interface CardParseDefaults {
  baseName: string;
  pricePerCard: string;
  refundable: boolean;
  fallbackIssuer?: string;
  fallbackCountry?: string;
  fallbackType?: string;
  fallbackLevel?: string;
}

export interface ParsedCardDraft {
  rowIndex: number;
  rawLine: string;
  last4: string;
  bin: string;
  brand: string;
  type: string;
  level: string;
  issuer: string;
  country: string;
  city: string;
  state: string;
  zip: string;
  baseName: string;
  pricePerCard: string;
  refundable: boolean;
  hasEmail: boolean;
  hasPhone: boolean;
  hasName: boolean;
  hasFullAddress: boolean;
  hasDob: boolean;
  hasSsn: boolean;
  hasIpAddress: boolean;
  hasUserAgent: boolean;
  valid: boolean;
  error: string | null;
  explicitFields?: {
    brand: boolean;
    type: boolean;
    level: boolean;
    issuer: boolean;
    country: boolean;
  };
}

const KNOWN_BRANDS: Record<string, string> = {
  VISA: 'VISA',
  MC: 'MASTERCARD',
  MASTERCARD: 'MASTERCARD',
  'MASTER CARD': 'MASTERCARD',
  AMEX: 'AMEX',
  'AMERICAN EXPRESS': 'AMEX',
  DISCOVER: 'DISCOVER',
  DISC: 'DISCOVER',
  JCB: 'JCB',
  DINERS: 'DINERS',
  'DINERS CLUB': 'DINERS',
  UNIONPAY: 'UNIONPAY',
  'UNION PAY': 'UNIONPAY',
};

const KNOWN_TYPES = new Set(['CREDIT', 'DEBIT', 'PREPAID', 'CHARGE']);

const KNOWN_LEVELS = new Set([
  'CLASSIC',
  'TRADITIONAL',
  'WORLD',
  'WORLD ELITE',
  'PLATINUM',
  'GOLD',
  'SIGNATURE',
  'INFINITE',
  'BUSINESS',
  'CORPORATE',
  'COMMERCIAL',
  'ELECTRON',
  'STANDARD',
  'REWARDS',
  'BLACK',
  'TITANIUM',
  'PREPAID',
  'BLUE',
  'GREEN',
  'CENTURION',
  'ENHANCED',
  'SELECT',
  'PRIVATE',
]);

const COUNTRY_ALIASES: Record<string, string> = {
  US: 'USA',
  USA: 'USA',
  'UNITED STATES': 'USA',
  'UNITED STATES OF AMERICA': 'USA',
  CA: 'CA',
  CAN: 'CA',
  CANADA: 'CA',
  UK: 'UK',
  GB: 'UK',
  GBR: 'UK',
  'UNITED KINGDOM': 'UK',
  AU: 'AU',
  AUS: 'AU',
  AUSTRALIA: 'AU',
  DE: 'DE',
  DEU: 'DE',
  GERMANY: 'DE',
  FR: 'FR',
  FRA: 'FR',
  FRANCE: 'FR',
  ES: 'ES',
  ESP: 'ES',
  SPAIN: 'ES',
  IT: 'IT',
  ITA: 'IT',
  ITALY: 'IT',
  NL: 'NL',
  NLD: 'NL',
  NETHERLANDS: 'NL',
  BR: 'BR',
  BRA: 'BR',
  BRAZIL: 'BR',
  MX: 'MX',
  MEX: 'MX',
  MEXICO: 'MX',
  JP: 'JP',
  JPN: 'JP',
  JAPAN: 'JP',
  IN: 'IN',
  IND: 'IN',
  INDIA: 'IN',
  PL: 'PL',
  POL: 'PL',
  SE: 'SE',
  SWE: 'SE',
  CH: 'CH',
  CHE: 'CH',
  SG: 'SG',
  SGP: 'SG',
  SINGAPORE: 'SG',
  DK: 'DK',
  DNK: 'DK',
  DENMARK: 'DK',
  NO: 'NO',
  NOR: 'NO',
  NORWAY: 'NO',
  FI: 'FI',
  FIN: 'FI',
  FINLAND: 'FI',
  IE: 'IE',
  IRL: 'IE',
  IRELAND: 'IE',
  PT: 'PT',
  PRT: 'PT',
  PORTUGAL: 'PT',
  BE: 'BE',
  BEL: 'BE',
  BELGIUM: 'BE',
  AT: 'AT',
  AUT: 'AT',
  AUSTRIA: 'AT',
  NZ: 'NZ',
  NZL: 'NZ',
  'NEW ZEALAND': 'NZ',
  ZA: 'ZA',
  ZAF: 'ZA',
  'SOUTH AFRICA': 'ZA',
  KR: 'KR',
  KOR: 'KR',
  'SOUTH KOREA': 'KR',
  CN: 'CN',
  CHN: 'CN',
  CHINA: 'CN',
  HK: 'HK',
  HKG: 'HK',
  'HONG KONG': 'HK',
  TW: 'TW',
  TWN: 'TW',
  TAIWAN: 'TW',
  TH: 'TH',
  THA: 'TH',
  THAILAND: 'TH',
  PH: 'PH',
  PHL: 'PH',
  PHILIPPINES: 'PH',
  MY: 'MY',
  MYS: 'MY',
  MALAYSIA: 'MY',
  ID: 'ID',
  IDN: 'ID',
  INDONESIA: 'ID',
  VN: 'VN',
  VNM: 'VN',
  VIETNAM: 'VN',
  AE: 'AE',
  ARE: 'AE',
  UAE: 'AE',
  SA: 'SA',
  SAU: 'SA',
  'SAUDI ARABIA': 'SA',
  IL: 'IL',
  ISR: 'IL',
  ISRAEL: 'IL',
  TR: 'TR',
  TUR: 'TR',
  TURKEY: 'TR',
  AR: 'AR',
  ARG: 'AR',
  ARGENTINA: 'AR',
  CO: 'CO',
  COL: 'CO',
  COLOMBIA: 'CO',
  CL: 'CL',
  CHL: 'CL',
  CHILE: 'CL',
  PE: 'PE',
  PER: 'PE',
  PERU: 'PE',
  CZ: 'CZ',
  CZE: 'CZ',
  RO: 'RO',
  ROU: 'RO',
  ROMANIA: 'RO',
  HU: 'HU',
  HUN: 'HU',
  GR: 'GR',
  GRC: 'GR',
  GREECE: 'GR',
  UA: 'UA',
  UKR: 'UA',
  UKRAINE: 'UA',
  RU: 'RU',
  RUS: 'RU',
  RUSSIA: 'RU',
  SWITZERLAND: 'CH',
  SWEDEN: 'SE',
  POLAND: 'PL',
};

const STATE_CODES = new Set([
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA',
  'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD',
  'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ',
  'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC',
  'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY',
  'DC', 'PR',
  'AB', 'BC', 'MB', 'NB', 'NL', 'NS', 'NT', 'NU', 'ON', 'PE', 'QC', 'SK', 'YT',
]);

const BANK_KEYWORDS_PATTERN =
  /\b(?:BANK|BANCORP|BANCSHARES|BANC|BANCO|BANQUE|CAIXA|SPARKASSE|VOLKSBANK|RAIFFEISEN|CREDIT\s+UNION|FCU|NATIONAL\s+ASSOCIATION|NATL\s+ASSOC|N\.?A\.?|F\.?S\.?B\.?|TRUST\s+CO(?:MPANY)?|SAVINGS|FINANCIAL|FINANCE|CARD\s+SERVICES|CHASE|JPMORGAN|JP\s+MORGAN|CITI(?:BANK|CORP|GROUP)?|CAPITAL\s+ONE|WELLS\s+FARGO|BARCLAYS?|BARCLAYCARD|HSBC|BANK\s+OF\s+AMERICA|BOFA|BOA|PNC|USAA|NAVY\s+FEDERAL|PENFED|SANTANDER|LLOYDS|HALIFAX|NATWEST|NATIONWIDE|RBC|BMO|SCOTIABANK|CIBC|DESJARDINS|TD\s+BANK|ANZ|WESTPAC|COMMERZBANK|DEUTSCHE\s+BANK|BNP\s+PARIBAS|RABOBANK|NORDEA|DANSKE|SWEDBANK|REVOLUT|MONZO|STARLING|CHIME|VARO|SOFI|SYNCHRONY|COMENITY|TRUIST|BB&T|SUNTRUST|FIFTH\s+THIRD|KEYBANK|KEY\s+BANK|HUNTINGTON|CITIZENS\s+BANK|ALLY\s+BANK|SUTTON\s+BANK|STRIDE\s+BANK|METABANK|PATHWARD|GREEN\s+DOT|NETSPEND|CREDIT\s+ONE|FIRST\s+PREMIER|GOLDMAN\s+SACHS|MORGAN\s+STANLEY|CHARLES\s+SCHWAB|SCHWAB|U\.?S\.?\s*BANK|REGIONS|COMERICA|ZIONS|ARVEST|WOODFOREST|UMPQUA|M&T|MERRICK|AMERICAN\s+EXPRESS|DISCOVER\s+BANK|CORP\.?|INC\.?|LLC|LTD\.?|PLC|GMBH)\b/i;

const STREET_PATTERN =
  /^(?:\d{1,6}(?:-\d+)?\s+[A-Za-z0-9.#\-'\s]+|(?:P\.?\s*O\.?\s*Box|POB|RR|HC)\s*\d+.*)$/i;
const STREET_SUFFIX_PATTERN =
  /\b(?:ST|STREET|AVE|AVENUE|RD|ROAD|BLVD|BOULEVARD|DR|DRIVE|LN|LANE|CT|COURT|WAY|PL|PLACE|TER|TERRACE|PKWY|PARKWAY|CIR|CIRCLE|HWY|HIGHWAY|TRL|TRAIL|LOOP|PASS|PIKE|RUN|CV|COVE|ALY|ALLEY|SQ|SQUARE)\b/i;
const UNIT_ONLY_PATTERN =
  /^(?:APT|APARTMENT|SUITE|STE|UNIT|LOT|BLDG|BUILDING|FLOOR|FL|RM|ROOM|#)\s*[A-Z0-9-]+$/i;

const CITY_PREFIX_PATTERN =
  /^(?:NEW|SAN|SANTA|LOS|LAS|FORT|FT\.?|SAINT|ST\.?|MOUNT|MT\.?|PORT|LAKE|WEST|EAST|NORTH|SOUTH|EL|LA|DE|DES|GRAND|GREAT|LITTLE)\s+/i;

const NOISE_WORDS = new Set([
  'TRUE',
  'FALSE',
  'YES',
  'NO',
  'NULL',
  'NONE',
  'UNDEFINED',
  'N/A',
  'NA',
  'UNKNOWN',
]);

type HeaderField =
  | 'pan'
  | 'bin'
  | 'last4'
  | 'exp'
  | 'expMonth'
  | 'expYear'
  | 'cvv'
  | 'name'
  | 'address'
  | 'city'
  | 'state'
  | 'zip'
  | 'country'
  | 'phone'
  | 'email'
  | 'ip'
  | 'dob'
  | 'ssn'
  | 'ua'
  | 'brand'
  | 'type'
  | 'level'
  | 'issuer'
  | 'price'
  | 'refundable'
  | 'ignore';

const HEADER_ALIASES: Record<string, HeaderField> = {
  CARD: 'pan',
  CARDNUMBER: 'pan',
  CC: 'pan',
  CCNUM: 'pan',
  PAN: 'pan',
  NUMBER: 'pan',
  ACCT: 'pan',
  ACCOUNT: 'pan',
  BIN: 'bin',
  IIN: 'bin',
  LAST4: 'last4',
  EXP: 'exp',
  EXPIRY: 'exp',
  EXPIRATION: 'exp',
  EXPDATE: 'exp',
  MM: 'expMonth',
  MONTH: 'expMonth',
  EXPMONTH: 'expMonth',
  YY: 'expYear',
  YYYY: 'expYear',
  YEAR: 'expYear',
  EXPYEAR: 'expYear',
  CVV: 'cvv',
  CVC: 'cvv',
  CVV2: 'cvv',
  CVC2: 'cvv',
  PIN: 'cvv',
  NAME: 'name',
  FULLNAME: 'name',
  HOLDER: 'name',
  CARDHOLDER: 'name',
  CARDHOLDERNAME: 'name',
  FNAME: 'name',
  LNAME: 'name',
  ADDRESS: 'address',
  ADDR: 'address',
  STREET: 'address',
  STREETADDRESS: 'address',
  CITY: 'city',
  TOWN: 'city',
  STATE: 'state',
  PROVINCE: 'state',
  REGION: 'state',
  ZIP: 'zip',
  ZIPCODE: 'zip',
  POSTAL: 'zip',
  POSTALCODE: 'zip',
  COUNTRY: 'country',
  CNTRY: 'country',
  PHONE: 'phone',
  TEL: 'phone',
  MOBILE: 'phone',
  EMAIL: 'email',
  MAIL: 'email',
  IP: 'ip',
  IPADDRESS: 'ip',
  DOB: 'dob',
  BIRTHDAY: 'dob',
  BIRTHDATE: 'dob',
  SSN: 'ssn',
  SIN: 'ssn',
  UA: 'ua',
  USERAGENT: 'ua',
  BRAND: 'brand',
  NETWORK: 'brand',
  SCHEME: 'brand',
  TYPE: 'type',
  CARDTYPE: 'type',
  LEVEL: 'level',
  TIER: 'level',
  ISSUER: 'issuer',
  BANK: 'issuer',
  BANKNAME: 'issuer',
  ISSUERBANK: 'issuer',
  PRICE: 'price',
  COST: 'price',
  AMOUNT: 'price',
  REFUNDABLE: 'refundable',
};

export function detectBrandFromBin(binOrPan: string): string {
  const digits = binOrPan.replace(/\D/g, '');
  if (!digits) return '';
  if (/^4/.test(digits)) return 'VISA';
  if (/^(?:5[1-5]|222[1-9]|22[3-9]\d|2[3-6]\d{2}|27[01]\d|2720)/.test(digits)) {
    return 'MASTERCARD';
  }
  if (/^3[47]/.test(digits)) return 'AMEX';
  if (/^(?:6011|65|64[4-9])/.test(digits)) return 'DISCOVER';
  if (/^35(?:2[89]|[3-8]\d)/.test(digits)) return 'JCB';
  if (/^3(?:0[0-5]|[689])/.test(digits)) return 'DINERS';
  if (/^62/.test(digits)) return 'UNIONPAY';
  return '';
}

export function extractPriceFromBaseName(baseName: string): string | null {
  const usdMatch = baseName.match(/(\d+(?:\.\d{1,2})?)\s*USD\b/i);
  if (usdMatch) {
    const val = Number.parseFloat(usdMatch[1]);
    if (Number.isFinite(val) && val > 0 && val <= 10000) {
      return val.toFixed(2);
    }
  }
  const dollarMatch = baseName.match(/\$\s*(\d+(?:\.\d{1,2})?)/);
  if (dollarMatch) {
    const val = Number.parseFloat(dollarMatch[1]);
    if (Number.isFinite(val) && val > 0 && val <= 10000) {
      return val.toFixed(2);
    }
  }
  return null;
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function splitCardTokens(rawLine: string): string[] {
  const trimmed = rawLine.trim();
  if (!trimmed) return [];

  if (trimmed.includes('|')) {
    return trimmed.split('|').map((t) => t.trim());
  }
  if (trimmed.includes('\t')) {
    return trimmed.split('\t').map((t) => t.trim());
  }
  if (trimmed.includes(';')) {
    return trimmed.split(';').map((t) => t.trim());
  }
  if (trimmed.includes(',')) {
    return splitCsvLine(trimmed);
  }
  const colonCount = (trimmed.match(/:/g) || []).length;
  if (colonCount >= 2 && !trimmed.includes('://')) {
    return trimmed.split(':').map((t) => t.trim());
  }
  return trimmed.split(/\s+/).map((t) => t.trim());
}

function tryParsePanToken(
  token: string
): { bin: string; last4: string; isFullOrMaskedPan: boolean } | null {
  const cleaned = token.trim();
  if (!cleaned) return null;

  const maskedMatch = cleaned.match(/^(\d{6,8})[\s\-*_xX•.]+(\d{4})$/);
  if (maskedMatch) {
    return {
      bin: maskedMatch[1].slice(0, 8),
      last4: maskedMatch[2],
      isFullOrMaskedPan: true,
    };
  }

  if (/^[\d\s-]+$/.test(cleaned)) {
    const digits = cleaned.replace(/\D/g, '');
    if (digits.length >= 13 && digits.length <= 19) {
      return {
        bin: digits.slice(0, 6),
        last4: digits.slice(-4),
        isFullOrMaskedPan: true,
      };
    }
  }

  return null;
}

function tryParseBrandTypeLevel(token: string): {
  brand?: string;
  type?: string;
  level?: string;
} | null {
  const upper = token.trim().toUpperCase().replace(/[/_]+/g, ' ');
  if (!upper) return null;

  if (KNOWN_BRANDS[upper]) {
    return { brand: KNOWN_BRANDS[upper] };
  }
  if (KNOWN_TYPES.has(upper)) {
    return { type: upper };
  }
  if (KNOWN_LEVELS.has(upper)) {
    return { level: upper };
  }

  const words = upper.split(/\s+/).filter(Boolean);
  if (words.length < 2 || words.length > 5) return null;

  let brand: string | undefined;
  let type: string | undefined;
  const levelParts: string[] = [];
  let matchedAny = false;

  for (let i = 0; i < words.length; i += 1) {
    const twoWords = i + 1 < words.length ? `${words[i]} ${words[i + 1]}` : '';
    if (twoWords && KNOWN_BRANDS[twoWords]) {
      brand = KNOWN_BRANDS[twoWords];
      matchedAny = true;
      i += 1;
      continue;
    }
    if (twoWords && KNOWN_LEVELS.has(twoWords)) {
      levelParts.push(twoWords);
      matchedAny = true;
      i += 1;
      continue;
    }
    const word = words[i];
    if (KNOWN_BRANDS[word]) {
      brand = KNOWN_BRANDS[word];
      matchedAny = true;
    } else if (KNOWN_TYPES.has(word)) {
      type = word;
      matchedAny = true;
    } else if (KNOWN_LEVELS.has(word)) {
      levelParts.push(word);
      matchedAny = true;
    } else {
      return null;
    }
  }

  if (!matchedAny) return null;
  return {
    brand,
    type,
    level: levelParts.length > 0 ? levelParts.join(' ') : undefined,
  };
}

function isExpiryToken(token: string): boolean {
  const t = token.trim();
  return (
    /^(?:0?[1-9]|1[0-2])\s*[/\-]\s*(?:\d{2}|20\d{2})$/.test(t) ||
    /^20\d{2}\s*[/\-]\s*(?:0?[1-9]|1[0-2])$/.test(t)
  );
}

function isEmailToken(token: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(token.trim());
}

function isIpv4Token(token: string): boolean {
  return /^(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)$/.test(
    token.trim()
  );
}

function isUserAgentToken(token: string): boolean {
  return /\b(?:Mozilla\/|AppleWebKit\/|Chrome\/|Firefox\/|Safari\/|Edg\/|Opera\/)\S+/i.test(
    token
  );
}

function isSsnToken(token: string): boolean {
  return /^\d{3}-\d{2}-\d{4}$/.test(token.trim());
}

function isDobToken(token: string): boolean {
  const t = token.trim();
  return (
    /^(?:19[2-9]\d|20[01]\d)[/\-.](?:0?[1-9]|1[0-2])[/\-.](?:0?[1-9]|[12]\d|3[01])$/.test(
      t
    ) ||
    /^(?:0?[1-9]|1[0-2])[/\-.](?:0?[1-9]|[12]\d|3[01])[/\-.](?:19[2-9]\d|20[01]\d)$/.test(
      t
    ) ||
    /^(?:0?[1-9]|[12]\d|3[01])[/\-.](?:0?[1-9]|1[0-2])[/\-.](?:19[2-9]\d|20[01]\d)$/.test(
      t
    )
  );
}

function isZipToken(token: string): boolean {
  const t = token.trim();
  return (
    /^\d{5}(?:-\d{4})?$/.test(t) ||
    /^[A-Z]\d[A-Z]\s?\d[A-Z]\d$/i.test(t) ||
    /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i.test(t)
  );
}

function isPhoneToken(token: string): boolean {
  const t = token.trim();
  if (isZipToken(t) || isSsnToken(t) || isDobToken(t)) return false;
  if (!/^[+\d\s().-]+$/.test(t)) return false;
  const digits = t.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

function isAddressToken(token: string): boolean {
  const t = token.trim();
  if (!t) return false;
  if (UNIT_ONLY_PATTERN.test(t)) return true;
  if (STREET_PATTERN.test(t) && /[A-Za-z]{2,}/.test(t)) return true;
  if (STREET_SUFFIX_PATTERN.test(t) && /\d/.test(t)) return true;
  return false;
}

function isNumericOrNonAlphabetic(token: string): boolean {
  const t = token.trim();
  if (!t) return true;
  if (!/[A-Za-z]/.test(t)) return true;
  if (/^[\d\s.,%+\-/#()*]+$/.test(t)) return true;
  return false;
}

function looksLikePersonName(token: string): boolean {
  const t = token.trim();
  if (!t || /\d/.test(t) || t.includes('@')) return false;
  if (BANK_KEYWORDS_PATTERN.test(t)) return false;
  if (CITY_PREFIX_PATTERN.test(t)) return false;
  const words = t.split(/\s+/).filter(Boolean);
  if (words.length < 2 || words.length > 4) return false;
  return words.every((w) => /^[A-Za-z][A-Za-z.'-]{0,30}$/.test(w));
}

function looksLikeOrganizationOrBank(token: string): boolean {
  const t = token.trim();
  if (!t || isNumericOrNonAlphabetic(t)) return false;
  if (BANK_KEYWORDS_PATTERN.test(t)) return true;
  if (/[&,]/.test(t)) return true;
  return false;
}

function tryDetectHeaderMapping(tokens: string[]): HeaderField[] | null {
  if (tokens.length < 3) return null;
  if (tokens.some((t) => /\d{4,}/.test(t))) return null;

  const fields: HeaderField[] = [];
  let matchedCount = 0;

  for (const token of tokens) {
    const normalized = token.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const mapped = HEADER_ALIASES[normalized];
    if (mapped) {
      fields.push(mapped);
      matchedCount += 1;
    } else {
      fields.push('ignore');
    }
  }

  return matchedCount >= 3 ? fields : null;
}

function finalizeParsedDraft(
  rawLine: string,
  rowIndex: number,
  defaults: CardParseDefaults,
  fields: {
    last4: string;
    bin: string;
    brand: string;
    type: string;
    level: string;
    issuer: string;
    country: string;
    city: string;
    state: string;
    zip: string;
    pricePerCard: string;
    refundable: boolean;
    hasEmail: boolean;
    hasPhone: boolean;
    hasName: boolean;
    hasFullAddress: boolean;
    hasDob: boolean;
    hasSsn: boolean;
    hasIpAddress: boolean;
    hasUserAgent: boolean;
  }
): ParsedCardDraft {
  let {
    last4,
    bin,
    brand,
    type,
    level,
    issuer,
    country,
    city,
    state,
    zip,
    pricePerCard,
    refundable,
    hasEmail,
    hasPhone,
    hasName,
    hasFullAddress,
    hasDob,
    hasSsn,
    hasIpAddress,
    hasUserAgent,
  } = fields;

  const explicitFields = {
    brand: Boolean(brand),
    type: Boolean(type),
    level: Boolean(level),
    issuer: Boolean(
      issuer &&
        !isNumericOrNonAlphabetic(issuer) &&
        !/^\d+$/.test(issuer) &&
        !looksLikePersonName(issuer)
    ),
    country: Boolean(country),
  };

  if (!brand && bin) {
    brand = detectBrandFromBin(bin) || 'VISA';
  }
  if (!brand) {
    brand = 'VISA';
  }
  if (!type) {
    type = 'CREDIT';
  }
  if (!level) {
    level = 'TRADITIONAL';
  }
  if (!country) {
    country = (defaults.fallbackCountry ?? 'USA').trim() || 'USA';
  }

  if (
    !city ||
    city === '-' ||
    isNumericOrNonAlphabetic(city) ||
    /^\d+$/.test(city) ||
    isZipToken(city) ||
    STATE_CODES.has(city.toUpperCase())
  ) {
    city = '-';
  }
  if (
    !issuer ||
    isNumericOrNonAlphabetic(issuer) ||
    /^\d+$/.test(issuer) ||
    looksLikePersonName(issuer)
  ) {
    issuer = (defaults.fallbackIssuer ?? 'UNKNOWN BANK').trim() || 'UNKNOWN BANK';
  }

  const baseName = defaults.baseName.trim();
  const check = validateNewCardListingInput({
    last4,
    bin,
    brand,
    type,
    level,
    issuer,
    country,
    city,
    baseName,
    pricePerCard,
  });

  return {
    rowIndex,
    rawLine,
    last4: last4.slice(0, 4),
    bin: bin.slice(0, 8),
    brand: brand.toUpperCase().slice(0, 40),
    type: type.toUpperCase().slice(0, 40),
    level: level.toUpperCase().slice(0, 60),
    issuer: issuer.slice(0, 160),
    country: country.toUpperCase().slice(0, 40),
    city: city.slice(0, 80),
    state: state.slice(0, 40),
    zip: zip.slice(0, 24),
    baseName,
    pricePerCard,
    refundable,
    hasEmail,
    hasPhone,
    hasName,
    hasFullAddress,
    hasDob,
    hasSsn,
    hasIpAddress,
    hasUserAgent,
    valid: check.valid,
    error: check.valid ? null : check.message,
    explicitFields,
  };
}

function parseLineWithHeaders(
  rawLine: string,
  tokens: string[],
  headers: HeaderField[],
  rowIndex: number,
  defaults: CardParseDefaults
): ParsedCardDraft {
  let last4 = '';
  let bin = '';
  let brand = '';
  let type = '';
  let level = '';
  let issuer = '';
  let country = '';
  let city = '';
  let state = '';
  let zip = '';
  let pricePerCard = defaults.pricePerCard.trim();
  let refundable = defaults.refundable;

  let hasEmail = false;
  let hasPhone = false;
  let hasName = false;
  let hasFullAddress = false;
  let hasDob = false;
  let hasSsn = false;
  let hasIpAddress = false;
  let hasUserAgent = false;

  for (let i = 0; i < headers.length; i += 1) {
    const field = headers[i];
    const val = (tokens[i] ?? '').trim();
    if (!val || val === '-' || NOISE_WORDS.has(val.toUpperCase())) continue;

    switch (field) {
      case 'pan': {
        const pan = tryParsePanToken(val);
        if (pan) {
          bin = pan.bin;
          last4 = pan.last4;
        }
        break;
      }
      case 'bin': {
        const digits = val.replace(/\D/g, '');
        if (digits.length >= 6) bin = digits.slice(0, 8);
        break;
      }
      case 'last4': {
        const digits = val.replace(/\D/g, '');
        if (digits.length >= 4) last4 = digits.slice(-4);
        break;
      }
      case 'brand': {
        const btl = tryParseBrandTypeLevel(val);
        brand = btl?.brand ?? KNOWN_BRANDS[val.toUpperCase()] ?? val.toUpperCase();
        if (btl?.type && !type) type = btl.type;
        if (btl?.level && !level) level = btl.level;
        break;
      }
      case 'type':
        type = val.toUpperCase();
        break;
      case 'level':
        level = val.toUpperCase();
        break;
      case 'issuer':
        if (!isNumericOrNonAlphabetic(val)) issuer = val;
        break;
      case 'country':
        country = COUNTRY_ALIASES[val.toUpperCase()] ?? val.toUpperCase();
        break;
      case 'city':
        if (!isNumericOrNonAlphabetic(val)) city = val;
        break;
      case 'state':
        state = val.toUpperCase();
        break;
      case 'zip':
        zip = val.toUpperCase();
        break;
      case 'name':
        if (!isNumericOrNonAlphabetic(val)) hasName = true;
        break;
      case 'address':
        hasFullAddress = true;
        break;
      case 'phone':
        hasPhone = true;
        break;
      case 'email':
        hasEmail = true;
        break;
      case 'ip':
        hasIpAddress = true;
        break;
      case 'dob':
        hasDob = true;
        break;
      case 'ssn':
        hasSsn = true;
        break;
      case 'ua':
        hasUserAgent = true;
        break;
      case 'price': {
        const num = val.replace(/[^\d.]/g, '');
        if (num) pricePerCard = num;
        break;
      }
      case 'refundable':
        refundable = !/^(false|no|0|non-refundable)$/i.test(val);
        break;
      default:
        break;
    }
  }

  return finalizeParsedDraft(rawLine, rowIndex, defaults, {
    last4,
    bin,
    brand,
    type,
    level,
    issuer,
    country,
    city,
    state,
    zip,
    pricePerCard,
    refundable,
    hasEmail,
    hasPhone,
    hasName,
    hasFullAddress,
    hasDob,
    hasSsn,
    hasIpAddress,
    hasUserAgent,
  });
}

export function parseCardLine(
  rawLine: string,
  rowIndex: number,
  defaults: CardParseDefaults
): ParsedCardDraft {
  const tokens = splitCardTokens(rawLine);

  let last4 = '';
  let bin = '';
  let brand = '';
  let type = '';
  let level = '';
  let issuer = '';
  let country = '';
  let city = '';
  let state = '';
  let zip = '';
  let pricePerCard = defaults.pricePerCard.trim();
  let refundable = defaults.refundable;

  let hasEmail = false;
  let hasPhone = false;
  let hasName = false;
  let hasFullAddress = false;
  let hasDob = false;
  let hasSsn = false;
  let hasIpAddress = false;
  let hasUserAgent = false;

  let panMatched = false;
  let panIndex = -1;
  let addressTokenIndex = -1;
  let locationTokenIndex = -1;
  const unclassified: { index: number; value: string }[] = [];

  const hasExplicitUsToken = tokens.some((t) =>
    /^(US|USA|UNITED STATES|UNITED STATES OF AMERICA)$/i.test(t.trim())
  );
  const hasExplicitNonUsCountryName = tokens.some((t) => {
    const up = t.trim().toUpperCase();
    return up.length > 2 && Boolean(COUNTRY_ALIASES[up]) && COUNTRY_ALIASES[up] !== 'USA';
  });

  for (let idx = 0; idx < tokens.length; idx += 1) {
    const token = tokens[idx];
    if (!token || token === '-' || NOISE_WORDS.has(token.toUpperCase())) {
      continue;
    }

    // Explicit KEY: VALUE or KEY=VALUE
    const kvMatch = token.match(
      /^(BIN|LAST4|BRAND|TYPE|LEVEL|ISSUER|BANK|COUNTRY|CITY|STATE|ZIP|POSTAL|PRICE|DOB|SSN|IP|UA|USER[-_\s]?AGENT|EMAIL|PHONE|NAME|ADDRESS|ADDR|REFUNDABLE)\s*[:=]\s*(.+)$/i
    );
    if (kvMatch) {
      const key = kvMatch[1].toUpperCase().replace(/[\s_-]+/g, '');
      const val = kvMatch[2].trim();
      switch (key) {
        case 'BIN': {
          const digits = val.replace(/\D/g, '');
          if (digits.length >= 6) bin = digits.slice(0, 8);
          break;
        }
        case 'LAST4': {
          const digits = val.replace(/\D/g, '');
          if (digits.length >= 4) last4 = digits.slice(-4);
          break;
        }
        case 'BRAND':
          brand = KNOWN_BRANDS[val.toUpperCase()] ?? val.toUpperCase();
          break;
        case 'TYPE':
          type = val.toUpperCase();
          break;
        case 'LEVEL':
          level = val.toUpperCase();
          break;
        case 'ISSUER':
        case 'BANK':
          if (!isNumericOrNonAlphabetic(val)) issuer = val;
          break;
        case 'COUNTRY':
          country = COUNTRY_ALIASES[val.toUpperCase()] ?? val.toUpperCase();
          locationTokenIndex = idx;
          break;
        case 'CITY':
          if (!isNumericOrNonAlphabetic(val)) city = val;
          locationTokenIndex = idx;
          break;
        case 'STATE':
          state = val.toUpperCase();
          locationTokenIndex = idx;
          break;
        case 'ZIP':
        case 'POSTAL':
          zip = val.toUpperCase();
          locationTokenIndex = idx;
          break;
        case 'PRICE': {
          const num = val.replace(/[^\d.]/g, '');
          if (num) pricePerCard = num;
          break;
        }
        case 'DOB':
          if (val) hasDob = true;
          break;
        case 'SSN':
          if (val) hasSsn = true;
          break;
        case 'IP':
          if (val) hasIpAddress = true;
          break;
        case 'UA':
        case 'USERAGENT':
          if (val) hasUserAgent = true;
          break;
        case 'EMAIL':
          if (val) hasEmail = true;
          break;
        case 'PHONE':
          if (val) hasPhone = true;
          break;
        case 'NAME':
          if (val && !isNumericOrNonAlphabetic(val)) hasName = true;
          break;
        case 'ADDRESS':
        case 'ADDR':
          if (val) {
            hasFullAddress = true;
            addressTokenIndex = idx;
          }
          break;
        case 'REFUNDABLE':
          refundable = !/^(false|no|0|non-refundable)$/i.test(val);
          break;
        default:
          break;
      }
      continue;
    }

    // 1. PAN or masked PAN
    const pan = tryParsePanToken(token);
    if (pan && !panMatched) {
      bin = pan.bin;
      last4 = pan.last4;
      panMatched = true;
      panIndex = idx;
      continue;
    }

    // 2. Email / IP / User-Agent / SSN / DOB
    if (isEmailToken(token)) {
      hasEmail = true;
      continue;
    }
    if (isIpv4Token(token)) {
      hasIpAddress = true;
      continue;
    }
    if (isUserAgentToken(token)) {
      hasUserAgent = true;
      continue;
    }
    if (isSsnToken(token)) {
      hasSsn = true;
      continue;
    }
    if (isDobToken(token)) {
      hasDob = true;
      continue;
    }

    // 3. Combined or split expiry tokens & CVV immediately after PAN
    if (isExpiryToken(token)) {
      continue;
    }
    if (panIndex !== -1 && idx > panIndex && idx <= panIndex + 4) {
      if (
        /^(?:0?[1-9]|1[0-2])$/.test(token) ||
        /^(?:2[0-9]|3[0-9]|4[0-9])$/.test(token) ||
        /^20[2-4]\d$/.test(token) ||
        /^\d{3,4}$/.test(token)
      ) {
        continue;
      }
    }

    // 4. Explicit price tag ($1.35 or 1.35USD)
    const explicitPriceMatch = token.match(
      /^(?:\$\s*(\d+(?:\.\d{1,2})?)|(\d+(?:\.\d{1,2})?)\s*USD)$/i
    );
    if (explicitPriceMatch) {
      const p = explicitPriceMatch[1] || explicitPriceMatch[2];
      const num = Number.parseFloat(p);
      if (Number.isFinite(num) && num > 0 && num <= 10000) {
        pricePerCard = num.toFixed(2);
      }
      continue;
    }

    // 5. Refundable flag keyword
    if (/^(?:REFUNDABLE)$/i.test(token)) {
      refundable = true;
      continue;
    }
    if (/^(?:NON-REFUNDABLE|NO\s*REFUND)$/i.test(token)) {
      refundable = false;
      continue;
    }

    // 6. Brand / Type / Level
    const btl = tryParseBrandTypeLevel(token);
    if (btl) {
      if (btl.brand && !brand) brand = btl.brand;
      if (btl.type && !type) type = btl.type;
      if (btl.level && !level) level = btl.level;
      continue;
    }

    // Also check if token matches known levels or types directly
    const upperTokenClean = token.trim().toUpperCase();
    if (KNOWN_TYPES.has(upperTokenClean) && !type) {
      type = upperTokenClean;
      continue;
    }
    if (KNOWN_LEVELS.has(upperTokenClean) && !level) {
      level = upperTokenClean;
      continue;
    }

    // 7. Standalone BIN (6-8 digits) or Last4 (4 digits) when PAN wasn't already parsed
    if (/^\d{6,8}$/.test(token)) {
      if (!bin) bin = token;
      continue;
    }
    if (/^\d{4}$/.test(token)) {
      if (!panMatched && !last4 && !/^20\d{2}$/.test(token)) {
        last4 = token;
      }
      continue;
    }
    if (/^\d{3}$/.test(token)) {
      continue;
    }

    // 8. Combined "City, ST 12345" inside a single pipe/tab token
    const cityStateZipMatch = token.match(
      /^([A-Za-z][A-Za-z .'-]{1,60}),\s*([A-Z]{2})(?:\s+(\d{5}(?:-\d{4})?))?$/
    );
    if (cityStateZipMatch && STATE_CODES.has(cityStateZipMatch[2].toUpperCase())) {
      if (!city) city = cityStateZipMatch[1].trim();
      if (!state) state = cityStateZipMatch[2].toUpperCase();
      if (cityStateZipMatch[3] && !zip) zip = cityStateZipMatch[3];
      locationTokenIndex = idx;
      continue;
    }

    // 9. ZIP / Postal code
    if (isZipToken(token)) {
      if (!zip) zip = token.toUpperCase();
      locationTokenIndex = idx;
      continue;
    }

    // 10. Phone
    if (isPhoneToken(token)) {
      hasPhone = true;
      continue;
    }

    // 11. Any remaining numeric/symbol-only token (counts, IDs, stray MM/YY, etc.) must NOT become City/Name/Issuer
    if (isNumericOrNonAlphabetic(token)) {
      continue;
    }

    // 12. Country (avoid stealing ambiguous 2-letter US state codes like CO, DE, IN, CA in US lines)
    const upperToken = token.toUpperCase();
    const isNextTokenUsZip =
      idx + 1 < tokens.length &&
      /^\d{5}(?:-\d{4})?$/.test(tokens[idx + 1].trim());
    const preferUsState =
      !state &&
      upperToken.length === 2 &&
      STATE_CODES.has(upperToken) &&
      (hasExplicitUsToken || (isNextTokenUsZip && !hasExplicitNonUsCountryName));

    if (COUNTRY_ALIASES[upperToken] && !country && !preferUsState) {
      country = COUNTRY_ALIASES[upperToken];
      locationTokenIndex = idx;
      continue;
    }

    // 13. 2-letter State
    if (STATE_CODES.has(upperToken) && !state) {
      state = upperToken;
      locationTokenIndex = idx;
      continue;
    }

    // 14. Street Address or Apt/Suite
    if (isAddressToken(token)) {
      hasFullAddress = true;
      addressTokenIndex = idx;
      continue;
    }

    // 15. Bank / Issuer keyword match
    if (BANK_KEYWORDS_PATTERN.test(token) && !issuer) {
      issuer = token;
      continue;
    }

    unclassified.push({ index: idx, value: token });
  }

  // Resolve unclassified alphabetic tokens (Name, City, trailing Issuer) cleanly:
  // 1) Never assign pure numbers (already filtered above).
  // 2) Never put a cardholder name under Issuer.
  const consumed = new Set<number>();

  // First, mark cardholder name(s) that appear before the street address
  if (addressTokenIndex !== -1) {
    for (const item of unclassified) {
      if (item.index < addressTokenIndex) {
        hasName = true;
        consumed.add(item.index);
      }
    }
  } else if (locationTokenIndex !== -1) {
    const beforeLocation = unclassified.filter(
      (item) => item.index < locationTokenIndex
    );
    if (beforeLocation.length >= 2) {
      // Earliest item(s) before location are cardholder name; the item immediately before State/ZIP/Country is City
      for (let i = 0; i < beforeLocation.length - 1; i += 1) {
        hasName = true;
        consumed.add(beforeLocation[i].index);
      }
    }
  }

  // Next, pick City (between address and location, or closest immediately before location, or right after address)
  if (!city) {
    const cityCandidates = unclassified.filter((item) => !consumed.has(item.index));
    let picked: { index: number; value: string } | undefined;

    if (locationTokenIndex !== -1) {
      const beforeLocation = cityCandidates.filter(
        (item) =>
          item.index < locationTokenIndex &&
          (addressTokenIndex === -1 || item.index > addressTokenIndex)
      );
      if (beforeLocation.length > 0) {
        picked = beforeLocation[beforeLocation.length - 1];
      }
    } else if (addressTokenIndex !== -1) {
      picked = cityCandidates.find((item) => item.index > addressTokenIndex);
    }

    if (picked) {
      city = picked.value;
      consumed.add(picked.index);
    }
  }

  // If Name is still unset, consume remaining person-like names
  for (const item of unclassified) {
    if (consumed.has(item.index)) continue;
    if (!hasName && looksLikePersonName(item.value)) {
      hasName = true;
      consumed.add(item.index);
    }
  }

  // Only promote an unconsumed token to Issuer if it explicitly looks like a bank/org
  // OR sits AFTER location metadata and does NOT look like a person's name.
  if (!issuer) {
    for (const item of unclassified) {
      if (consumed.has(item.index)) continue;
      const isTrailingBankSlot =
        locationTokenIndex !== -1 && item.index > locationTokenIndex;
      if (
        looksLikeOrganizationOrBank(item.value) ||
        (isTrailingBankSlot && !looksLikePersonName(item.value))
      ) {
        issuer = item.value;
        consumed.add(item.index);
        break;
      }
    }
  }

  return finalizeParsedDraft(rawLine, rowIndex, defaults, {
    last4,
    bin,
    brand,
    type,
    level,
    issuer,
    country,
    city,
    state,
    zip,
    pricePerCard,
    refundable,
    hasEmail,
    hasPhone,
    hasName,
    hasFullAddress,
    hasDob,
    hasSsn,
    hasIpAddress,
    hasUserAgent,
  });
}

export function revalidateParsedCardDraft(
  draft: ParsedCardDraft
): ParsedCardDraft {
  const check = validateNewCardListingInput({
    last4: draft.last4,
    bin: draft.bin,
    brand: draft.brand,
    type: draft.type,
    level: draft.level,
    issuer: draft.issuer,
    country: draft.country,
    city: draft.city,
    baseName: draft.baseName,
    pricePerCard: draft.pricePerCard,
  });
  return {
    ...draft,
    valid: check.valid,
    error: check.valid ? null : check.message,
  };
}

export function parseBulkCardsInput(
  rawText: string,
  defaults: CardParseDefaults
): ParsedCardDraft[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#') && !line.startsWith('//'));

  if (lines.length === 0) return [];

  const firstTokens = splitCardTokens(lines[0]);
  const headerMapping = tryDetectHeaderMapping(firstTokens);
  if (headerMapping) {
    return lines.slice(1).map((line, idx) =>
      parseLineWithHeaders(
        line,
        splitCardTokens(line),
        headerMapping,
        idx + 1,
        defaults
      )
    );
  }

  return lines.map((line, index) => parseCardLine(line, index + 1, defaults));
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectBrandFromBin,
  extractPriceFromBaseName,
  parseBulkCardsInput,
  parseCardLine,
  type CardParseDefaults,
} from './cardParser';
import { applyBinMetadataToDraft } from './binLookup';

const DEFAULT_OPTS: CardParseDefaults = {
  baseName: 'US-AVS + AUTH (95%)-1.35USD',
  pricePerCard: '1.35',
  refundable: true,
  fallbackIssuer: 'UNKNOWN BANK',
  fallbackCountry: 'USA',
};

test('detectBrandFromBin and extractPriceFromBaseName detect common card networks and base prices', () => {
  assert.equal(detectBrandFromBin('486117'), 'VISA');
  assert.equal(detectBrandFromBin('532839'), 'MASTERCARD');
  assert.equal(detectBrandFromBin('222100'), 'MASTERCARD');
  assert.equal(detectBrandFromBin('371449'), 'AMEX');
  assert.equal(detectBrandFromBin('601100'), 'DISCOVER');

  assert.equal(extractPriceFromBaseName('US-AVS + AUTH (95%)-1.35USD'), '1.35');
  assert.equal(extractPriceFromBaseName('US-GOOD(95%)-0.95USD'), '0.95');
  assert.equal(extractPriceFromBaseName('FRESH PHISH $2.00'), '2.00');
  assert.equal(extractPriceFromBaseName('VIP MIXED'), null);
});

test('parseCardLine auto-parses full pipe-delimited card export lines with data flags', () => {
  const line =
    '5328391234563862 | 09/28 | 412 | John Carter | 742 Evergreen Ter | Wichita | KS | 67207 | USA | 316-555-0192 | john@example.com | 192.168.1.44 | MASTERCARD CREDIT WORLD | CAPITAL ONE, NATIONAL ASSOCIATION';
  const parsed = parseCardLine(line, 1, DEFAULT_OPTS);

  assert.equal(parsed.valid, true);
  assert.equal(parsed.bin, '532839');
  assert.equal(parsed.last4, '3862');
  assert.equal(parsed.brand, 'MASTERCARD');
  assert.equal(parsed.type, 'CREDIT');
  assert.equal(parsed.level, 'WORLD');
  assert.equal(parsed.issuer, 'CAPITAL ONE, NATIONAL ASSOCIATION');
  assert.equal(parsed.city, 'Wichita');
  assert.equal(parsed.state, 'KS');
  assert.equal(parsed.zip, '67207');
  assert.equal(parsed.country, 'USA');
  assert.equal(parsed.hasName, true);
  assert.equal(parsed.hasFullAddress, true);
  assert.equal(parsed.hasPhone, true);
  assert.equal(parsed.hasEmail, true);
  assert.equal(parsed.hasIpAddress, true);
  assert.equal(parsed.hasDob, false);
  assert.equal(parsed.hasSsn, false);
  assert.equal(parsed.hasUserAgent, false);
});

test('parseCardLine handles masked PAN, DOB, SSN, User-Agent, and key-value lines', () => {
  const maskedLine =
    '486117******0760|VISA|DEBIT|CLASSIC|CHASE BANK|USA|Austin|TX|78701|1991-04-12|123-45-6789|Mozilla/5.0 (Windows NT 10.0)';
  const masked = parseCardLine(maskedLine, 1, DEFAULT_OPTS);
  assert.equal(masked.valid, true);
  assert.equal(masked.bin, '486117');
  assert.equal(masked.last4, '0760');
  assert.equal(masked.brand, 'VISA');
  assert.equal(masked.type, 'DEBIT');
  assert.equal(masked.level, 'CLASSIC');
  assert.equal(masked.issuer, 'CHASE BANK');
  assert.equal(masked.city, 'Austin');
  assert.equal(masked.state, 'TX');
  assert.equal(masked.zip, '78701');
  assert.equal(masked.hasDob, true);
  assert.equal(masked.hasSsn, true);
  assert.equal(masked.hasUserAgent, true);

  const kvLine =
    'BIN: 371449 | Last4: 1005 | Bank: AMEX CENTURION BANK | City: Miami | State: FL | Zip: 33101 | Price: 3.50';
  const kv = parseCardLine(kvLine, 2, DEFAULT_OPTS);
  assert.equal(kv.valid, true);
  assert.equal(kv.bin, '371449');
  assert.equal(kv.last4, '1005');
  assert.equal(kv.brand, 'AMEX');
  assert.equal(kv.issuer, 'AMEX CENTURION BANK');
  assert.equal(kv.city, 'Miami');
  assert.equal(kv.state, 'FL');
  assert.equal(kv.zip, '33101');
  assert.equal(kv.pricePerCard, '3.50');
});

test('parseBulkCardsInput skips comment/empty lines and marks invalid rows clearly', () => {
  const raw = [
    '# batch 1',
    '',
    '4532015112830366|05/29|789|Alice Brown|100 Main St|Denver|CO|80202|USA',
    'invalid-line-without-digits',
  ].join('\n');

  const rows = parseBulkCardsInput(raw, DEFAULT_OPTS);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].valid, true);
  assert.equal(rows[0].brand, 'VISA');
  assert.equal(rows[0].city, 'Denver');
  assert.equal(rows[0].state, 'CO');
  assert.equal(rows[1].valid, false);
  assert.ok(rows[1].error);
});

test('applyBinMetadataToDraft enriches inferred fields while preserving explicit tokens and expanded countries', () => {
  const minimalLine = '4571736012345678|08/29|123';
  const draft = parseCardLine(minimalLine, 1, DEFAULT_OPTS);

  assert.equal(draft.explicitFields?.brand, false);
  assert.equal(draft.explicitFields?.type, false);
  assert.equal(draft.explicitFields?.country, false);

  const enriched = applyBinMetadataToDraft(draft, {
    bin: '457173',
    brand: 'VISA',
    type: 'DEBIT',
    level: 'DANKORT',
    issuer: 'JYSKE BANK',
    country: 'DK',
    source: 'handyapi',
  });

  assert.equal(enriched.valid, true);
  assert.equal(enriched.brand, 'VISA');
  assert.equal(enriched.type, 'DEBIT');
  assert.equal(enriched.level, 'DANKORT');
  assert.equal(enriched.issuer, 'JYSKE BANK');
  assert.equal(enriched.country, 'DK');

  const explicitCountryLine =
    '4571736012345678|08/29|123|DENMARK|CREDIT';
  const explicitDraft = parseCardLine(explicitCountryLine, 2, DEFAULT_OPTS);
  assert.equal(explicitDraft.country, 'DK');
  assert.equal(explicitDraft.type, 'CREDIT');
  assert.equal(explicitDraft.explicitFields?.country, true);
  assert.equal(explicitDraft.explicitFields?.type, true);

  const enrichedExplicit = applyBinMetadataToDraft(explicitDraft, {
    bin: '457173',
    brand: 'VISA',
    type: 'DEBIT',
    level: 'CLASSIC',
    issuer: 'JYSKE BANK',
    country: 'DE',
    source: 'binlist',
  });

  assert.equal(enrichedExplicit.country, 'DK');
  assert.equal(enrichedExplicit.type, 'CREDIT');
  assert.equal(enrichedExplicit.issuer, 'JYSKE BANK');
  assert.equal(enrichedExplicit.level, 'CLASSIC');
});

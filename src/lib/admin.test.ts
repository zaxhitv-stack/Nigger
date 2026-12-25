import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateDepositsForLeaderboard,
  formatMaskedLeaderboardDisplay,
  generateBulkPromoCodes,
  generatePromoCode,
  parseBulkPromoCodesInput,
  validateBulkRedeemCodeCreateInput,
  validateCardBaseName,
  validateNewCardListingInput,
  validateRedeemCodeCreateInput,
} from './admin';

test('generatePromoCode produces valid uppercase alphanumeric code', () => {
  const code = generatePromoCode(12);
  assert.match(code, /^[A-Z0-9]{12}$/);
  const prefixed = generatePromoCode(8, 'rulf-');
  assert.match(prefixed, /^RULF-[A-Z0-9]{8}$/);
});

test('generateBulkPromoCodes, parseBulkPromoCodesInput, and validateBulkRedeemCodeCreateInput handle bulk lists', () => {
  const generated = generateBulkPromoCodes({ count: 5, prefix: 'DROP-' });
  assert.equal(generated.length, 5);
  assert.equal(new Set(generated).size, 5);
  for (const code of generated) {
    assert.match(code, /^DROP-[A-Z0-9]{10}$/);
  }

  const parsed = parseBulkPromoCodesInput(' code1, CODE2 \n code1 \n RULF-99 ');
  assert.deepEqual(parsed, ['CODE1', 'CODE2', 'RULF-99']);

  const validated = validateBulkRedeemCodeCreateInput({
    codes: parsed,
    amount: '12.5',
  });
  assert.deepEqual(validated, {
    valid: true,
    normalizedCodes: ['CODE1', 'CODE2', 'RULF-99'],
    parsedAmount: 12.5,
  });

  assert.equal(
    validateBulkRedeemCodeCreateInput({ codes: ['bad!'], amount: '10' }).valid,
    false
  );
});

test('formatMaskedLeaderboardDisplay and aggregateDepositsForLeaderboard aggregate deposits automatically', () => {
  assert.equal(
    formatMaskedLeaderboardDisplay({
      email: 'itsmvsic@gmail.com',
      username: 'itsmvsic',
    }),
    'its***@gmail.com'
  );
  assert.equal(
    formatMaskedLeaderboardDisplay({ email: null, username: 'noitactv' }),
    'noi***'
  );

  const aggregated = aggregateDepositsForLeaderboard(
    [
      {
        id: 'd1',
        ownerId: 'u1',
        userDisplay: 'noi***',
        amount: 45,
        weekStart: '2026-12-21',
        source: 'admin_deposit',
        status: 'confirmed',
        createdAt: '2026-12-22T00:00:00.000Z',
      },
      {
        id: 'd2',
        ownerId: 'u1',
        userDisplay: 'noi***',
        amount: 55.5,
        weekStart: '2026-12-21',
        source: 'crypto_deposit',
        status: 'confirmed',
        createdAt: '2026-12-23T00:00:00.000Z',
      },
      {
        id: 'd3',
        ownerId: 'u2',
        userDisplay: 'old***',
        amount: 999,
        weekStart: '2026-12-14',
        source: 'admin_deposit',
        status: 'confirmed',
        createdAt: '2026-12-15T00:00:00.000Z',
      },
    ],
    '2026-12-21',
    new Map([['u1', true]])
  );

  assert.deepEqual(aggregated, [
    {
      entryId: '2026-12-21_u1',
      ownerId: 'u1',
      weekStart: '2026-12-21',
      userDisplay: 'noi***',
      weeklyDeposits: 100.5,
      isVip: true,
    },
  ]);
});

test('validateRedeemCodeCreateInput validates format and amount bounds', () => {
  assert.equal(
    validateRedeemCodeCreateInput({ code: 'abc', amount: '10' }).valid,
    false
  );
  assert.equal(
    validateRedeemCodeCreateInput({ code: 'RULF-PROMO25', amount: '0' }).valid,
    false
  );
  assert.deepEqual(
    validateRedeemCodeCreateInput({ code: ' rulf-drop-10 ', amount: '10.5' }),
    {
      valid: true,
      normalizedCode: 'RULF-DROP-10',
      parsedAmount: 10.5,
    }
  );
});

test('validateNewCardListingInput enforces required fields and numeric price', () => {
  assert.equal(
    validateNewCardListingInput({
      last4: '12a4',
      bin: '486117',
      brand: 'VISA',
      type: 'DEBIT',
      level: 'CLASSIC',
      issuer: 'CHASE BANK',
      country: 'USA',
      city: 'Austin',
      baseName: 'US-GOOD(95%)-0.95USD',
      pricePerCard: '0.95',
    }).valid,
    false
  );

  assert.deepEqual(
    validateNewCardListingInput({
      last4: '3862',
      bin: '532839',
      brand: 'MASTERCARD',
      type: 'CREDIT',
      level: 'WORLD',
      issuer: 'CAPITAL ONE',
      country: 'USA',
      city: 'Wichita',
      baseName: 'US-AVS-1.35USD',
      pricePerCard: '1.35',
    }),
    {
      valid: true,
      parsedPrice: 1.35,
    }
  );
});

test('validateCardBaseName trims and validates group base names', () => {
  assert.equal(validateCardBaseName('   ').valid, false);
  assert.equal(validateCardBaseName('a'.repeat(161)).valid, false);
  assert.deepEqual(validateCardBaseName('  US-AVS + AUTH (95%)-1.35USD  '), {
    valid: true,
    normalizedName: 'US-AVS + AUTH (95%)-1.35USD',
  });
});

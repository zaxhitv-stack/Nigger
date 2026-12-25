import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeRedeemCode, validateRedeemCode } from './redeemCode';

test('normalizeRedeemCode trims whitespace and uppercases input', () => {
  assert.equal(normalizeRedeemCode('  a1b2c3d4e5f6 '), 'A1B2C3D4E5F6');
  assert.equal(normalizeRedeemCode('rulf-2026'), 'RULF-2026');
});

test('validateRedeemCode enforces length and character rules', () => {
  assert.equal(validateRedeemCode('   ').valid, false);
  assert.equal(validateRedeemCode('abc').valid, false);
  assert.equal(validateRedeemCode('BAD CODE!').valid, false);

  const ok = validateRedeemCode(' a1b2c3d4e5f6 ');
  assert.equal(ok.valid, true);
  assert.equal(ok.normalized, 'A1B2C3D4E5F6');
});

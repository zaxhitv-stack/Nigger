import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluatePasswordStrength,
  generateSecurePassword,
  normalizeEmail,
  normalizeUsername,
  resolveRoutePath,
  validateConfirmPassword,
  validateEmail,
  validateIdentifier,
  validatePassword,
  validateUsername,
} from './validation';

test('validateUsername enforces length and character rules', () => {
  assert.equal(validateUsername('rulf_42').valid, true);
  assert.equal(validateUsername('abc').valid, true);
  assert.equal(validateUsername('ab').valid, false);
  assert.equal(validateUsername('a'.repeat(25)).valid, false);
  assert.equal(validateUsername('RulfUser').valid, false);
  assert.equal(validateUsername('user-name').valid, false);
  assert.equal(validateUsername('user name').valid, false);
  assert.equal(validateUsername('').valid, false);
});

test('validateIdentifier accepts usernames and valid emails', () => {
  assert.equal(validateIdentifier('rulf_42').valid, true);
  assert.equal(validateIdentifier('alex@rulf.pro').valid, true);
  assert.equal(validateIdentifier('alex@invalid').valid, false);
  assert.equal(validateIdentifier('   ').valid, false);
});

test('validateEmail validates standard email addresses', () => {
  assert.equal(validateEmail('member@rulf.pro').valid, true);
  assert.equal(validateEmail('MEMBER@RULF.PRO').valid, true);
  assert.equal(validateEmail('bad-email').valid, false);
  assert.equal(validateEmail('').valid, false);
  assert.equal(normalizeEmail('  Test@Rulf.PRO '), 'test@rulf.pro');
  assert.equal(normalizeUsername('  Rulf_42 '), 'rulf_42');
});

test('validatePassword and validateConfirmPassword enforce policy', () => {
  assert.equal(validatePassword('').valid, false);
  assert.equal(validatePassword('short').valid, false);
  assert.equal(validatePassword('StrongPass1!').valid, true);
  assert.equal(validateConfirmPassword('StrongPass1!', '').valid, false);
  assert.equal(validateConfirmPassword('StrongPass1!', 'different').valid, false);
  assert.equal(
    validateConfirmPassword('StrongPass1!', 'StrongPass1!').valid,
    true
  );
});

test('generateSecurePassword creates strong mixed-character passwords', () => {
  const pw = generateSecurePassword(16);
  assert.equal(pw.length, 16);
  assert.match(pw, /[a-z]/);
  assert.match(pw, /[A-Z]/);
  assert.match(pw, /\d/);
  assert.match(pw, /[^a-zA-Z0-9]/);
  assert.equal(evaluatePasswordStrength(pw).label, 'Strong');
});

test('resolveRoutePath maps auth and legal routes accurately', () => {
  assert.equal(resolveRoutePath('/'), '/auth/login');
  assert.equal(resolveRoutePath('/auth/login'), '/auth/login');
  assert.equal(resolveRoutePath('/auth/register'), '/auth/register');
  assert.equal(resolveRoutePath('/signup'), '/auth/register');
  assert.equal(resolveRoutePath('/auth/forgot-password'), '/auth/forgot-password');
  assert.equal(resolveRoutePath('/auth/tos'), '/auth/tos');
  assert.equal(resolveRoutePath('/auth/terms'), '/auth/terms');
  assert.equal(resolveRoutePath('/auth/privacy'), '/auth/terms');
  assert.equal(resolveRoutePath('/account'), '/account');
  assert.equal(resolveRoutePath('/unknown'), '/auth/login');
});

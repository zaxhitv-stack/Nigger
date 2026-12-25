import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReferralUrl,
  deriveReferralCode,
  extractReferralCodeFromSearch,
  isValidReferralCodeFormat,
  summarizeReferrals,
} from './referral';

test('deriveReferralCode generates deterministic 8-char uppercase hex codes', () => {
  const codeA = deriveReferralCode('1UJn8WfWXfcJled7taXY2MXV9BG3');
  const codeB = deriveReferralCode('1UJn8WfWXfcJled7taXY2MXV9BG3');
  const codeC = deriveReferralCode('differentUserUid12345');

  assert.equal(codeA, codeB);
  assert.notEqual(codeA, codeC);
  assert.equal(codeA.length, 8);
  assert.equal(isValidReferralCodeFormat(codeA), true);
});

test('buildReferralUrl and extractReferralCodeFromSearch round-trip cleanly', () => {
  const url = buildReferralUrl('https://rulf.pro/', '1f9ec195');
  assert.equal(url, 'https://rulf.pro/auth/register?ref=1F9EC195');
  assert.equal(extractReferralCodeFromSearch('?ref=1f9ec195'), '1F9EC195');
  assert.equal(extractReferralCodeFromSearch('?ref=bad!'), null);
  assert.equal(extractReferralCodeFromSearch(''), null);
});

test('summarizeReferrals computes totals accurately from real records', () => {
  assert.deepEqual(summarizeReferrals([]), {
    totalReferrals: 0,
    paidReferrals: 0,
    pendingReferrals: 0,
    totalRewards: 0,
    totalDeposits: 0,
  });

  const summary = summarizeReferrals([
    {
      id: 'u1',
      referrerId: 'owner',
      referredId: 'u1',
      referralCode: '1F9EC195',
      status: 'paid',
      depositTotal: 200,
      rewardTotal: 10,
      createdAt: '2026-12-23T00:00:00.000Z',
    },
    {
      id: 'u2',
      referrerId: 'owner',
      referredId: 'u2',
      referralCode: '1F9EC195',
      status: 'pending',
      depositTotal: 40,
      rewardTotal: 0,
      createdAt: '2026-12-23T01:00:00.000Z',
    },
  ]);

  assert.deepEqual(summary, {
    totalReferrals: 2,
    paidReferrals: 1,
    pendingReferrals: 1,
    totalRewards: 10,
    totalDeposits: 240,
  });
});

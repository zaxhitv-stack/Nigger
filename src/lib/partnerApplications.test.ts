import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getRoleEligibility,
  sortApplicationsNewestFirst,
  validateApplicationMessage,
  validatePartnerChatMessage,
  validatePartnerImageFile,
  type PartnerApplication,
} from './partnerApplications';

function makeApp(
  overrides: Partial<PartnerApplication>
): PartnerApplication {
  return {
    id: overrides.id ?? 'app_1',
    ownerId: overrides.ownerId ?? 'uid_1',
    role: overrides.role ?? 'seller',
    status: overrides.status ?? 'pending',
    message: overrides.message ?? '',
    messageCount: overrides.messageCount ?? 0,
    createdAt: overrides.createdAt ?? '2026-12-20T10:00:00.000Z',
    updatedAt: overrides.updatedAt ?? '2026-12-20T10:00:00.000Z',
  };
}

test('sortApplicationsNewestFirst orders descending by createdAt', () => {
  const apps = [
    makeApp({ id: 'old', createdAt: '2026-12-10T10:00:00.000Z' }),
    makeApp({ id: 'newest', createdAt: '2026-12-22T10:00:00.000Z' }),
    makeApp({ id: 'mid', createdAt: '2026-12-15T10:00:00.000Z' }),
  ];

  const sorted = sortApplicationsNewestFirst(apps);
  assert.deepEqual(
    sorted.map((a) => a.id),
    ['newest', 'mid', 'old']
  );
});

test('getRoleEligibility defaults to not applied when list is empty', () => {
  const seller = getRoleEligibility([], 'seller');
  const reseller = getRoleEligibility([], 'reseller');
  assert.equal(seller.allowed, true);
  assert.equal(seller.statusLabel, 'Not a seller yet');
  assert.equal(reseller.allowed, true);
  assert.equal(reseller.statusLabel, 'Not a reseller yet');
});

test('getRoleEligibility blocks duplicate pending role without blocking other role', () => {
  const apps = [makeApp({ role: 'seller', status: 'pending' })];
  const seller = getRoleEligibility(apps, 'seller');
  const reseller = getRoleEligibility(apps, 'reseller');
  assert.equal(seller.allowed, false);
  assert.equal(seller.statusLabel, 'Pending review');
  assert.equal(reseller.allowed, true);
  assert.equal(reseller.statusLabel, 'Not a reseller yet');
});

test('getRoleEligibility allows re-apply after rejection and blocks after approval', () => {
  const rejectedApps = [makeApp({ role: 'reseller', status: 'rejected' })];
  const rejected = getRoleEligibility(rejectedApps, 'reseller');
  assert.equal(rejected.allowed, true);
  assert.equal(rejected.statusLabel, 'Rejected (you can re-apply)');

  const approvedApps = [
    makeApp({
      id: 'older_reject',
      role: 'seller',
      status: 'rejected',
      createdAt: '2026-12-10T10:00:00.000Z',
    }),
    makeApp({
      id: 'newer_approve',
      role: 'seller',
      status: 'approved',
      createdAt: '2026-12-21T10:00:00.000Z',
    }),
  ];
  const approved = getRoleEligibility(approvedApps, 'seller');
  assert.equal(approved.allowed, false);
  assert.equal(approved.statusLabel, 'Approved seller');
});

test('validateApplicationMessage enforces optional length bound', () => {
  assert.deepEqual(validateApplicationMessage('  '), {
    valid: true,
    normalized: '',
  });
  assert.equal(validateApplicationMessage('a'.repeat(1001)).valid, false);
});

test('validatePartnerChatMessage requires text or image attachment', () => {
  assert.equal(
    validatePartnerChatMessage({ body: '  ', attachmentNames: [] }).valid,
    false
  );
  assert.equal(
    validatePartnerChatMessage({ body: 'Hello admin', attachmentNames: [] }).valid,
    true
  );
  assert.equal(
    validatePartnerChatMessage({ body: '', attachmentNames: ['proof.png'] })
      .valid,
    true
  );
});

test('validatePartnerImageFile rejects invalid mime type and oversize files', () => {
  assert.equal(
    validatePartnerImageFile({ name: 'doc.pdf', size: 1024, type: 'application/pdf' }).valid,
    false
  );
  assert.equal(
    validatePartnerImageFile({
      name: 'huge.png',
      size: 4 * 1024 * 1024,
      type: 'image/png',
    }).valid,
    false
  );
  assert.equal(
    validatePartnerImageFile({
      name: 'proof.webp',
      size: 500_000,
      type: 'image/webp',
    }).valid,
    true
  );
});

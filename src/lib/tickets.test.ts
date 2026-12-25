import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TICKET_MAX_IMAGE_BYTES,
  countRecentTickets,
  filterAndSortTickets,
  validateProofFile,
  validateTicketSubmission,
  type SupportTicket,
} from './tickets';

test('validateTicketSubmission enforces required fields and max lengths', () => {
  assert.equal(
    validateTicketSubmission({ subject: '  ', message: 'details' }).valid,
    false
  );
  assert.equal(
    validateTicketSubmission({ subject: 'card invalid', message: '' }).valid,
    false
  );
  assert.equal(
    validateTicketSubmission({
      subject: 'a'.repeat(201),
      message: 'details',
    }).valid,
    false
  );
  assert.equal(
    validateTicketSubmission({
      subject: 'card invalid',
      message: 'Card failed at checkout',
    }).valid,
    true
  );
});

test('validateProofFile checks MIME type and ~2.5MB size limit', () => {
  assert.equal(
    validateProofFile({
      name: 'proof.png',
      size: 1024,
      type: 'image/png',
    }).valid,
    true
  );
  assert.equal(
    validateProofFile({
      name: 'doc.pdf',
      size: 1024,
      type: 'application/pdf',
    }).valid,
    false
  );
  assert.equal(
    validateProofFile({
      name: 'huge.jpg',
      size: TICKET_MAX_IMAGE_BYTES + 1,
      type: 'image/jpeg',
    }).valid,
    false
  );
});

test('countRecentTickets counts tickets created in the last 24 hours', () => {
  const now = Date.parse('2026-12-23T20:00:00Z');
  const recent = countRecentTickets(
    [
      { createdAt: '2026-12-23T19:00:00Z' },
      { createdAt: '2026-12-22T21:00:00Z' },
      { createdAt: '2026-12-22T19:00:00Z' },
    ],
    now
  );
  assert.equal(recent, 2);
});

test('filterAndSortTickets filters by status and sorts newest first', () => {
  const sample: SupportTicket[] = [
    {
      id: 't1',
      ownerId: 'u1',
      subject: 'Older open',
      issueType: 'Other',
      relatedPurchase: 'None',
      orderRef: '',
      status: 'open',
      messageCount: 2,
      proofNames: [],
      createdAt: '2026-12-22T10:00:00Z',
      updatedAt: '2026-12-22T10:00:00Z',
      closedAt: null,
    },
    {
      id: 't2',
      ownerId: 'u1',
      subject: 'Newer closed',
      issueType: 'Deposit Issue',
      relatedPurchase: 'Deposit',
      orderRef: '',
      status: 'closed',
      messageCount: 3,
      proofNames: [],
      createdAt: '2026-12-23T10:00:00Z',
      updatedAt: '2026-12-23T11:00:00Z',
      closedAt: '2026-12-23T11:00:00Z',
    },
  ];

  const all = filterAndSortTickets(sample, 'all');
  assert.deepEqual(
    all.map((t) => t.id),
    ['t2', 't1']
  );

  const openOnly = filterAndSortTickets(sample, 'open');
  assert.deepEqual(
    openOnly.map((t) => t.id),
    ['t1']
  );
});

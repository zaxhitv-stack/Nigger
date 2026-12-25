import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRefundCheckSummary,
  filterAndSortOrders,
  formatOrdersExportText,
  formatSingleOrderExportText,
  truncateOrderId,
  type CardOrder,
  type PurchasedCard,
} from './orders';

function makeCard(overrides: Partial<PurchasedCard> = {}): PurchasedCard {
  return {
    cardNumber: overrides.cardNumber ?? '4861170011341758',
    cvv: overrides.cvv ?? '841',
    expiry: overrides.expiry ?? '10/27',
    name: overrides.name ?? 'Jeffrey beard',
    email: overrides.email ?? 'simijab3060@yahoo.com',
    phone: overrides.phone ?? '7479269947',
    address: overrides.address ?? '2460 alpaugh Ave',
    city: overrides.city ?? 'Crescent city',
    state: overrides.state ?? 'CA',
    zip: overrides.zip ?? '95531',
    bin: overrides.bin ?? '486117',
    brand: overrides.brand ?? 'VISA',
    type: overrides.type ?? 'DEBIT',
    level: overrides.level ?? 'CLASSIC',
    issuer: overrides.issuer ?? 'COAST CENTRAL CREDIT UNION',
    country: overrides.country ?? 'US',
    ipAddress: overrides.ipAddress ?? '85.170.99.246',
  };
}

function makeOrder(overrides: Partial<CardOrder> = {}): CardOrder {
  return {
    id: overrides.id ?? '6b221989260147976b803556',
    ownerId: overrides.ownerId ?? 'uid_1',
    baseName: overrides.baseName ?? 'US-GOOD(95%)-0.95USD',
    quantity: overrides.quantity ?? 1,
    bins: overrides.bins ?? ['486117'],
    pricePerCard: overrides.pricePerCard ?? 0.95,
    totalAmount: overrides.totalAmount ?? 0.95,
    status: overrides.status ?? 'Completed',
    refundPolicy: overrides.refundPolicy ?? 'Refundable',
    cards: overrides.cards ?? [makeCard()],
    createdAt: overrides.createdAt ?? '2026-12-15T21:54:33.000Z',
  };
}

test('filterAndSortOrders searches across id, baseName, bins, and status and sorts newest first', () => {
  const older = makeOrder({
    id: '6b21e8c7f23b9fff6dda5eed',
    baseName: 'FRESH PHISH 2.00USD',
    bins: ['415417'],
    createdAt: '2026-12-15T18:26:31.000Z',
  });
  const newer = makeOrder({
    id: '6b221989260147976b803556',
    baseName: 'US-GOOD(95%)-0.95USD',
    bins: ['486117'],
    createdAt: '2026-12-15T21:54:33.000Z',
  });

  const sorted = filterAndSortOrders([older, newer], '');
  assert.deepEqual(
    sorted.map((o) => o.id),
    ['6b221989260147976b803556', '6b21e8c7f23b9fff6dda5eed']
  );

  assert.equal(filterAndSortOrders([older, newer], '415417').length, 1);
  assert.equal(filterAndSortOrders([older, newer], 'us-good').length, 1);
  assert.equal(filterAndSortOrders([older, newer], '6b21e8').length, 1);
  assert.equal(filterAndSortOrders([older, newer], 'missing').length, 0);
});

test('computeRefundCheckSummary calculates daily and monthly remaining checks', () => {
  const now = Date.parse('2026-12-23T19:00:00.000Z');
  assert.deepEqual(computeRefundCheckSummary([], now), {
    leftNow: 4,
    usedToday: 0,
    dailyLimit: 4,
    usedThisMonth: 0,
    monthlyLimit: 30,
  });

  const checks = [
    '2026-12-23T01:00:00.000Z',
    '2026-12-23T08:00:00.000Z',
    '2026-12-10T12:00:00.000Z',
    '2026-11-30T12:00:00.000Z',
  ];
  assert.deepEqual(computeRefundCheckSummary(checks, now), {
    leftNow: 2,
    usedToday: 2,
    dailyLimit: 4,
    usedThisMonth: 3,
    monthlyLimit: 30,
  });
});

test('formatOrdersExportText and truncateOrderId format order payloads cleanly', () => {
  const order = makeOrder();
  const singleText = formatSingleOrderExportText(order);
  const allText = formatOrdersExportText([order]);
  assert.equal(singleText, allText);
  assert.match(singleText, /4861170011341758/);
  assert.match(singleText, /US-GOOD\(95%\)-0\.95USD/);
  assert.equal(truncateOrderId('6b221989260147976b803556'), '6b221989...');
  assert.equal(truncateOrderId('short_id'), 'short_id');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_BUY_CARD_FILTERS,
  calculateSelectedTotal,
  countActiveDrawerFilters,
  extractBaseOptions,
  extractFacetOptions,
  filterCardListings,
  type CardListing,
} from './buyCards';

function makeListing(overrides: Partial<CardListing> = {}): CardListing {
  return {
    id: overrides.id ?? 'card_1',
    last4: overrides.last4 ?? '3862',
    bin: overrides.bin ?? '532839',
    brand: overrides.brand ?? 'MASTERCARD',
    type: overrides.type ?? 'CREDIT',
    level: overrides.level ?? 'WORLD',
    issuer: overrides.issuer ?? 'CAPITAL ONE, NATIONAL ASSOCIATION',
    country: overrides.country ?? 'USA',
    city: overrides.city ?? 'Wichita',
    state: overrides.state ?? 'KS',
    zip: overrides.zip ?? '67207',
    baseName: overrides.baseName ?? 'US-AVS + AUTH (95%)-1.35USD',
    pricePerCard: overrides.pricePerCard ?? 1.35,
    refundable: overrides.refundable ?? true,
    hasEmail: overrides.hasEmail ?? true,
    hasPhone: overrides.hasPhone ?? true,
    hasName: overrides.hasName ?? true,
    hasFullAddress: overrides.hasFullAddress ?? true,
    hasDob: overrides.hasDob ?? false,
    hasSsn: overrides.hasSsn ?? false,
    hasIpAddress: overrides.hasIpAddress ?? true,
    hasUserAgent: overrides.hasUserAgent ?? false,
    status: 'available',
    createdAt: overrides.createdAt ?? '2026-12-20T12:00:00.000Z',
  };
}

test('extractBaseOptions and extractFacetOptions summarize available listings', () => {
  const listings = [
    makeListing({ id: 'c1', baseName: 'Base A', country: 'USA', state: 'KS', brand: 'MASTERCARD' }),
    makeListing({ id: 'c2', baseName: 'Base A', country: 'USA', state: 'NY', brand: 'VISA' }),
    makeListing({ id: 'c3', baseName: 'Base B', country: 'CA', state: '-', brand: 'VISA' }),
  ];

  const bases = extractBaseOptions(listings);
  assert.deepEqual(bases, [
    { baseName: 'Base A', count: 2 },
    { baseName: 'Base B', count: 1 },
  ]);

  const basesWithEmptyGroup = extractBaseOptions(listings, [
    { id: 'b1', name: 'Base A', createdAt: '2026-12-20T00:00:00.000Z' },
    { id: 'b2', name: 'Empty New Base', createdAt: '2026-12-21T00:00:00.000Z' },
  ]);
  assert.deepEqual(basesWithEmptyGroup, [
    { baseName: 'Base A', count: 2 },
    { baseName: 'Base B', count: 1 },
    { baseName: 'Empty New Base', count: 0 },
  ]);

  const facets = extractFacetOptions(listings);
  assert.deepEqual(facets.countries, ['CA', 'USA']);
  assert.deepEqual(facets.states, ['KS', 'NY']);
  assert.deepEqual(facets.brands, ['MASTERCARD', 'VISA']);
});

test('filterCardListings filters by search, comma-separated BINs, baseName, and data attributes', () => {
  const c1 = makeListing({
    id: 'c1',
    bin: '532839',
    brand: 'MASTERCARD',
    baseName: 'US-AVS + AUTH (95%)-1.35USD',
    hasDob: false,
  });
  const c2 = makeListing({
    id: 'c2',
    last4: '0760',
    bin: '482812',
    brand: 'VISA',
    baseName: 'US-GOOD(95%)-0.95USD',
    pricePerCard: 0.95,
    hasDob: true,
    refundable: false,
  });

  assert.equal(
    filterCardListings([c1, c2], { ...DEFAULT_BUY_CARD_FILTERS, search: '482812' }).length,
    1
  );
  assert.equal(
    filterCardListings([c1, c2], { ...DEFAULT_BUY_CARD_FILTERS, binQuery: '5328, 4828' }).length,
    2
  );
  assert.equal(
    filterCardListings([c1, c2], { ...DEFAULT_BUY_CARD_FILTERS, dob: 'yes' }).length,
    1
  );
  assert.equal(
    filterCardListings([c1, c2], {
      ...DEFAULT_BUY_CARD_FILTERS,
      refundable: 'non-refundable',
    }).length,
    1
  );
});

test('countActiveDrawerFilters and calculateSelectedTotal compute counts accurately', () => {
  assert.equal(countActiveDrawerFilters(DEFAULT_BUY_CARD_FILTERS), 0);
  assert.equal(
    countActiveDrawerFilters({
      ...DEFAULT_BUY_CARD_FILTERS,
      country: 'USA',
      binQuery: '486117',
      ssn: 'yes',
    }),
    3
  );

  const c1 = makeListing({ id: 'c1', pricePerCard: 1.35 });
  const c2 = makeListing({ id: 'c2', pricePerCard: 0.95 });
  const total = calculateSelectedTotal([c1, c2], new Set(['c1', 'c2']));
  assert.equal(total.count, 2);
  assert.ok(Math.abs(total.totalAmount - 2.3) < 0.0001);
});

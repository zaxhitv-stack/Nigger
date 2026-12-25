import assert from 'node:assert/strict';
import test from 'node:test';
import {
  HOME_ANNOUNCEMENTS,
  buildDailySeries,
  buildMonthlySeries,
  buildWeeklySeries,
  createEmptyHomeSummary,
  wrapCarouselIndex,
} from './dashboardMetrics';

test('buildDailySeries generates chronological zeroed points for the last 30 days', () => {
  const fixedNow = new Date('2026-12-23T12:00:00Z');
  const series = buildDailySeries(30, fixedNow);
  assert.equal(series.length, 30);
  assert.equal(series[0].date, 'Nov 24');
  assert.equal(series[29].date, 'Dec 23');
  assert.ok(series.every((p) => p.orders === 0 && p.amount === 0 && p.deposits === 0 && p.paidAmount === 0));
});

test('buildMonthlySeries generates YYYY-MM labels ending on the current month', () => {
  const fixedNow = new Date('2026-12-23T12:00:00Z');
  const series = buildMonthlySeries(7, fixedNow);
  assert.equal(series.length, 7);
  assert.equal(series[0].month, '2026-06');
  assert.equal(series[6].month, '2026-12');
  assert.ok(series.every((p) => p.amount === 0 && p.items === 0 && p.refunded === 0));
});

test('buildWeeklySeries generates ISO week labels ending on the current week', () => {
  const fixedNow = new Date('2026-12-23T12:00:00Z');
  const series = buildWeeklySeries(6, fixedNow);
  assert.equal(series.length, 6);
  assert.equal(series[5].week, 'Week 52, 2026');
  assert.ok(series.every((p) => p.orders === 0 && p.deposits === 0));
});

test('createEmptyHomeSummary keeps real balance and honest zeros', () => {
  const summary = createEmptyHomeSummary(25.5);
  assert.equal(summary.balance, 25.5);
  assert.equal(summary.ordersTotal, 0);
  assert.equal(summary.spentTotal, 0);
  assert.equal(summary.depositsTotal, 0);

  const invalid = createEmptyHomeSummary(Number.NaN);
  assert.equal(invalid.balance, 0);
});

test('wrapCarouselIndex loops forward and backward cleanly', () => {
  assert.equal(wrapCarouselIndex(0, -1, 3), 2);
  assert.equal(wrapCarouselIndex(2, 1, 3), 0);
  assert.equal(wrapCarouselIndex(1, 1, 3), 2);
  assert.equal(wrapCarouselIndex(0, 1, 0), 0);
});

test('HOME_ANNOUNCEMENTS contains clean rulf.pro notices with no banned branding', () => {
  assert.ok(HOME_ANNOUNCEMENTS.length >= 1);
  for (const notice of HOME_ANNOUNCEMENTS) {
    const combined = `${notice.title} ${notice.message}`.toLowerCase();
    assert.ok(!combined.includes('spidercc'));
    assert.ok(!combined.includes('rxeuhq'));
    assert.ok(!combined.includes('christmas'));
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DASHBOARD_GROUPS,
  DASHBOARD_SECTIONS,
  dashboardPathForSection,
  formatCurrency,
  getDashboardSectionById,
  getDashboardSectionsByGroup,
  getInitials,
  resolveDashboardSectionFromPath,
} from './dashboardNav';

test('dashboard sections have unique IDs and valid group references', () => {
  const ids = new Set<string>();
  const groupIds = new Set(DASHBOARD_GROUPS.map((g) => g.id));

  for (const section of DASHBOARD_SECTIONS) {
    assert.equal(ids.has(section.id), false, `Duplicate id: ${section.id}`);
    ids.add(section.id);
    if (section.group) {
      assert.equal(
        groupIds.has(section.group),
        true,
        `Unknown group ${section.group} on ${section.id}`
      );
    }
  }
  assert.ok(getDashboardSectionsByGroup('main').length >= 3);
  assert.ok(getDashboardSectionsByGroup('account').some((s) => s.id === 'account-settings'));
});

test('resolveDashboardSectionFromPath and dashboardPathForSection round-trip cleanly', () => {
  assert.equal(resolveDashboardSectionFromPath('/dashboard'), 'home');
  assert.equal(resolveDashboardSectionFromPath('/account'), 'account-settings');
  assert.equal(resolveDashboardSectionFromPath('/dashboard/buy-cards'), 'buy-cards');
  assert.equal(getDashboardSectionById('buy-cards').label, 'Buy Cards');
  assert.equal(resolveDashboardSectionFromPath('/dashboard/buy-logs'), 'buy-logs');
  assert.equal(getDashboardSectionById('buy-logs').label, 'Buy Logs');
  assert.equal(resolveDashboardSectionFromPath('/dashboard/unknown-section'), 'home');
  assert.equal(dashboardPathForSection('home'), '/dashboard');
  assert.equal(dashboardPathForSection('account-settings'), '/account');
  assert.equal(dashboardPathForSection('my-tickets'), '/dashboard/my-tickets');
  assert.equal(getDashboardSectionById('deposit').subtitle, 'Deposit Funds');
  assert.equal(resolveDashboardSectionFromPath('/dashboard/vip-rewards'), 'home');
  assert.equal(resolveDashboardSectionFromPath('/dashboard/casino'), 'home');
  assert.equal(resolveDashboardSectionFromPath('/dashboard/blackjack'), 'home');
  assert.equal(DASHBOARD_GROUPS.some((g) => g.label === 'CASINO'), false);
});

test('getInitials and formatCurrency format display values safely', () => {
  assert.equal(getInitials('noitactv'), 'NO');
  assert.equal(getInitials('rulf_42'), 'RU');
  assert.equal(getInitials('a'), 'A');
  assert.equal(getInitials('   '), 'RU');
  assert.equal(formatCurrency(0), '$0.00');
  assert.equal(formatCurrency(12.5), '$12.50');
  assert.equal(formatCurrency(Number.NaN), '$0.00');
});

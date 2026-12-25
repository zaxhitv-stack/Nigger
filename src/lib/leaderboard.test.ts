import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LEADERBOARD_TIER_REWARDS,
  getDailyFreeCcForRank,
  getUtcLeaderboardWeekRange,
  maskLeaderboardIdentity,
  rankLeaderboardRecords,
} from './leaderboard';

test('getUtcLeaderboardWeekRange computes Monday-to-Monday UTC window', () => {
  const wednesdayNight = new Date('2026-12-24T03:26:30Z');
  const range = getUtcLeaderboardWeekRange(wednesdayNight);
  assert.equal(range.startDate, '2026-12-21');
  assert.equal(range.endDate, '2026-12-28');
  assert.equal(range.label, '2026-12-21 → 2026-12-28 UTC');

  const sundayUtc = new Date('2026-12-27T23:59:59Z');
  assert.equal(getUtcLeaderboardWeekRange(sundayUtc).startDate, '2026-12-21');

  const nextMonday = new Date('2026-12-28T00:00:00Z');
  assert.equal(getUtcLeaderboardWeekRange(nextMonday).label, '2026-12-28 → 2027-01-04 UTC');
});

test('getDailyFreeCcForRank maps ranks and VIP status accurately', () => {
  assert.equal(getDailyFreeCcForRank(1, false), 12);
  assert.equal(getDailyFreeCcForRank(2, true), 10);
  assert.equal(getDailyFreeCcForRank(3, false), 8);
  assert.equal(getDailyFreeCcForRank(4, false), 5);
  assert.equal(getDailyFreeCcForRank(10, true), 5);
  assert.equal(getDailyFreeCcForRank(11, true), 3);
  assert.equal(getDailyFreeCcForRank(11, false), 1);
});

test('maskLeaderboardIdentity hides synthetic and private email characters', () => {
  assert.equal(maskLeaderboardIdentity(null), '***');
  assert.equal(maskLeaderboardIdentity('noitactv@users.rulf.fo'), '***');
  assert.equal(maskLeaderboardIdentity('uhqmember@gmail.com'), 'uhq***@gmail.com');
  assert.equal(maskLeaderboardIdentity('ab@domain.com'), 'ab***@domain.com');
});

test('rankLeaderboardRecords sorts, caps, masks, and assigns daily CC tiers', () => {
  assert.equal(LEADERBOARD_TIER_REWARDS.length, 6);
  assert.deepEqual(rankLeaderboardRecords([]), []);

  const ranked = rankLeaderboardRecords([
    { userDisplay: 'zero@gmail.com', weeklyDeposits: 0, isVip: false },
    { userDisplay: 'second@gmail.com', weeklyDeposits: 120, isVip: false },
    { userDisplay: 'first@gmail.com', weeklyDeposits: 300, isVip: true },
  ]);

  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].rank, 1);
  assert.equal(ranked[0].userDisplay, 'fir***@gmail.com');
  assert.equal(ranked[0].dailyFreeCc, 12);
  assert.equal(ranked[0].isVip, true);
  assert.equal(ranked[1].rank, 2);
  assert.equal(ranked[1].userDisplay, 'sec***@gmail.com');
  assert.equal(ranked[1].dailyFreeCc, 10);
  assert.equal(ranked[1].isVip, false);
});

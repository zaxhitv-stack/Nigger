export interface LeaderboardTierReward {
  id: string;
  label: string;
  rewardCount: number;
}

export interface RawLeaderboardRecord {
  userDisplay: string;
  weeklyDeposits: number;
  isVip: boolean;
}

export interface LeaderboardEntry {
  rank: number;
  userDisplay: string;
  weeklyDeposits: number;
  dailyFreeCc: number;
  isVip: boolean;
}

export const LEADERBOARD_TIER_REWARDS: LeaderboardTierReward[] = [
  { id: 'rank-1', label: '1st · free CC / day', rewardCount: 12 },
  { id: 'rank-2', label: '2nd · free CC / day', rewardCount: 10 },
  { id: 'rank-3', label: '3rd · free CC / day', rewardCount: 8 },
  { id: 'rank-4-10', label: '4–10 · free CC / day', rewardCount: 5 },
  { id: 'other-vip', label: 'Other VIP · free CC / day', rewardCount: 3 },
  { id: 'normal', label: 'Normal · free CC / day', rewardCount: 1 },
];

export function getDailyFreeCcForRank(rank: number, isVip: boolean): number {
  if (rank === 1) return 12;
  if (rank === 2) return 10;
  if (rank === 3) return 8;
  if (rank >= 4 && rank <= 10) return 5;
  return isVip ? 3 : 1;
}

export function maskLeaderboardIdentity(raw?: string | null): string {
  const trimmed = (raw ?? '').trim().toLowerCase();
  if (!trimmed || trimmed.endsWith('@users.rulf.fo')) {
    return '***';
  }
  const atIdx = trimmed.indexOf('@');
  if (atIdx <= 0) {
    return '***';
  }
  const local = trimmed.slice(0, atIdx);
  const domain = trimmed.slice(atIdx + 1);
  if (!domain) {
    return '***';
  }
  const prefix = local.slice(0, Math.min(3, local.length));
  return `${prefix}***@${domain}`;
}

function formatUtcDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getUtcLeaderboardWeekRange(now: Date = new Date()): {
  startDate: string;
  endDate: string;
  label: string;
} {
  const utcDay = now.getUTCDay(); // 0 = Sun, 1 = Mon, ... 6 = Sat
  const daysSinceMonday = (utcDay + 6) % 7;

  const mondayUtc = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() - daysSinceMonday
    )
  );
  const nextMondayUtc = new Date(
    Date.UTC(
      mondayUtc.getUTCFullYear(),
      mondayUtc.getUTCMonth(),
      mondayUtc.getUTCDate() + 7
    )
  );

  const startDate = formatUtcDate(mondayUtc);
  const endDate = formatUtcDate(nextMondayUtc);

  return {
    startDate,
    endDate,
    label: `${startDate} → ${endDate} UTC`,
  };
}

export function rankLeaderboardRecords(
  records: RawLeaderboardRecord[],
  maxRows = 10
): LeaderboardEntry[] {
  return [...records]
    .filter((r) => Number.isFinite(r.weeklyDeposits) && r.weeklyDeposits > 0)
    .sort((a, b) => b.weeklyDeposits - a.weeklyDeposits)
    .slice(0, maxRows)
    .map((record, index) => {
      const rank = index + 1;
      const display = record.userDisplay.includes('*')
        ? record.userDisplay
        : maskLeaderboardIdentity(record.userDisplay);
      return {
        rank,
        userDisplay: display,
        weeklyDeposits: record.weeklyDeposits,
        dailyFreeCc: getDailyFreeCcForRank(rank, record.isVip),
        isVip: Boolean(record.isVip),
      };
    });
}

export type HomeTabId = 'overview' | 'purchases' | 'deposits';

export interface HomeAnnouncement {
  id: string;
  title: string;
  message: string;
  metaLabel: string;
}

export interface DailyMetricPoint {
  date: string;
  orders: number;
  amount: number;
  deposits: number;
  paidAmount: number;
}

export interface MonthlyMetricPoint {
  month: string;
  amount: number;
  items: number;
  refunded: number;
  totalDeposits: number;
  paidDeposits: number;
}

export interface WeeklyMetricPoint {
  week: string;
  orders: number;
  amount: number;
  deposits: number;
  paidAmount: number;
}

export interface HomeSummary {
  balance: number;
  ordersTotal: number;
  ordersCompleted: number;
  ordersRefunded: number;
  ordersPartial: number;
  spentTotal: number;
  refundedTotal: number;
  itemsTotal: number;
  depositsTotal: number;
  depositsPaidCount: number;
  depositsPendingCount: number;
  depositsPaidAmount: number;
  depositsPendingAmount: number;
  depositsAverage: number;
  depositsLargest: number;
}

export const HOME_ANNOUNCEMENTS: HomeAnnouncement[] = [
  {
    id: 'welcome',
    title: 'Welcome to rulf.pro',
    message:
      'Your account dashboard is ready. Track orders, deposits, and balance activity in one place.',
    metaLabel: 'Status · Active',
  },
  {
    id: 'security',
    title: 'Account Security',
    message:
      'Add a recovery email in Account Settings so you can restore access if you forget your password.',
    metaLabel: 'Security · Recommended',
  },
  {
    id: 'support',
    title: 'Need Help?',
    message:
      'Use the Support section to open a ticket anytime, or check the sidebar for quick Telegram updates.',
    metaLabel: 'Support · Available',
  },
];

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function getIsoWeekNumber(date: Date): { week: number; year: number } {
  const target = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );
  const dayNumber = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNumber);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const week = Math.ceil(
    ((target.getTime() - yearStart.getTime()) / 86400000 + 1) / 7
  );
  return { week, year: target.getUTCFullYear() };
}

export function buildDailySeries(
  days = 30,
  now: Date = new Date()
): DailyMetricPoint[] {
  const safeDays = Math.max(2, Math.floor(days));
  const points: DailyMetricPoint[] = [];
  for (let i = safeDays - 1; i >= 0; i -= 1) {
    const d = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i)
    );
    const label = `${SHORT_MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
    points.push({
      date: label,
      orders: 0,
      amount: 0,
      deposits: 0,
      paidAmount: 0,
    });
  }
  return points;
}

export function buildMonthlySeries(
  months = 7,
  now: Date = new Date()
): MonthlyMetricPoint[] {
  const safeMonths = Math.max(2, Math.floor(months));
  const points: MonthlyMetricPoint[] = [];
  for (let i = safeMonths - 1; i >= 0; i -= 1) {
    const d = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)
    );
    const monthNum = String(d.getUTCMonth() + 1).padStart(2, '0');
    points.push({
      month: `${d.getUTCFullYear()}-${monthNum}`,
      amount: 0,
      items: 0,
      refunded: 0,
      totalDeposits: 0,
      paidDeposits: 0,
    });
  }
  return points;
}

export function buildWeeklySeries(
  weeks = 6,
  now: Date = new Date()
): WeeklyMetricPoint[] {
  const safeWeeks = Math.max(2, Math.floor(weeks));
  const points: WeeklyMetricPoint[] = [];
  for (let i = safeWeeks - 1; i >= 0; i -= 1) {
    const d = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i * 7)
    );
    const { week, year } = getIsoWeekNumber(d);
    points.push({
      week: `Week ${week}, ${year}`,
      orders: 0,
      amount: 0,
      deposits: 0,
      paidAmount: 0,
    });
  }
  return points;
}

export function createEmptyHomeSummary(balance: number): HomeSummary {
  const safeBalance = Number.isFinite(balance) ? balance : 0;
  return {
    balance: safeBalance,
    ordersTotal: 0,
    ordersCompleted: 0,
    ordersRefunded: 0,
    ordersPartial: 0,
    spentTotal: 0,
    refundedTotal: 0,
    itemsTotal: 0,
    depositsTotal: 0,
    depositsPaidCount: 0,
    depositsPendingCount: 0,
    depositsPaidAmount: 0,
    depositsPendingAmount: 0,
    depositsAverage: 0,
    depositsLargest: 0,
  };
}

export function wrapCarouselIndex(current: number, delta: number, length: number): number {
  if (length <= 0) return 0;
  return ((current + delta) % length + length) % length;
}

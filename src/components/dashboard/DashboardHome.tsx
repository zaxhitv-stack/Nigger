import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  DollarSign,
  Megaphone,
  MessageSquare,
  Package,
  Plus,
  ShoppingBag,
  TrendingUp,
  Wallet,
  XCircle,
} from 'lucide-react';
import type { AdminAnnouncementRecord } from '../../lib/admin';
import {
  formatCurrency,
  resolveDashboardSectionFromPath,
  type DashboardSectionId,
} from '../../lib/dashboardNav';
import {
  buildDailySeries,
  buildMonthlySeries,
  buildWeeklySeries,
  createEmptyHomeSummary,
  wrapCarouselIndex,
  type HomeTabId,
} from '../../lib/dashboardMetrics';
import type { RoutePath } from '../../lib/validation';
import {
  DashboardDualAxisChart,
  type DualAxisSeriesConfig,
} from './DashboardCharts';

interface DashboardHomeProps {
  balance: number;
  theme: 'dark' | 'light';
  announcements: AdminAnnouncementRecord[];
  announcementsLoading?: boolean;
  onSelectSection: (section: DashboardSectionId) => void;
  onNavigateLegal?: (path: Extract<RoutePath, '/auth/terms' | '/auth/tos'>) => void;
}

interface KpiCardProps {
  label: string;
  value: string;
  caption: string;
  icon: typeof ShoppingBag;
  valueClassName?: string;
}

function KpiCard({
  label,
  value,
  caption,
  icon: Icon,
  valueClassName = 'text-zinc-950 dark:text-white',
}: KpiCardProps) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800/80 dark:bg-[#111114]">
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
          {label}
        </p>
        <p
          className={`mt-1.5 font-display text-[24px] font-bold tracking-tight tabular-nums leading-tight ${valueClassName}`}
        >
          {value}
        </p>
        <p className="mt-1.5 truncate text-[12px] text-zinc-500 dark:text-zinc-400">
          {caption}
        </p>
      </div>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200/90 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-[#18181c] dark:text-zinc-300">
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
    </div>
  );
}

const DAILY_PURCHASES_SERIES: DualAxisSeriesConfig[] = [
  { dataKey: 'orders', name: 'Orders', color: '#3b82f6', yAxisId: 'left' },
  { dataKey: 'amount', name: 'Amount ($)', color: '#10b981', yAxisId: 'right', isCurrency: true },
];

const DAILY_DEPOSITS_SERIES: DualAxisSeriesConfig[] = [
  { dataKey: 'deposits', name: 'Deposits', color: '#f59e0b', yAxisId: 'left' },
  { dataKey: 'paidAmount', name: 'Amount ($)', color: '#a855f7', yAxisId: 'right', isCurrency: true },
];

const MONTHLY_PURCHASES_SERIES: DualAxisSeriesConfig[] = [
  { dataKey: 'amount', name: 'Amount ($)', color: '#3b82f6', yAxisId: 'left', isCurrency: true },
  { dataKey: 'items', name: 'Items', color: '#10b981', yAxisId: 'right' },
  { dataKey: 'refunded', name: 'Refunded ($)', color: '#f59e0b', yAxisId: 'left', isCurrency: true },
];

const WEEKLY_PURCHASES_SERIES: DualAxisSeriesConfig[] = [
  { dataKey: 'orders', name: 'Orders', color: '#3b82f6', yAxisId: 'left' },
  { dataKey: 'amount', name: 'Amount ($)', color: '#10b981', yAxisId: 'right', isCurrency: true },
];

const MONTHLY_DEPOSITS_SERIES: DualAxisSeriesConfig[] = [
  { dataKey: 'totalDeposits', name: 'Total', color: '#3b82f6', yAxisId: 'left', isCurrency: true },
  { dataKey: 'paidDeposits', name: 'Paid', color: '#10b981', yAxisId: 'left', isCurrency: true },
];

const WEEKLY_DEPOSITS_SERIES: DualAxisSeriesConfig[] = [
  { dataKey: 'deposits', name: 'Deposits', color: '#f59e0b', yAxisId: 'left' },
  { dataKey: 'paidAmount', name: 'Paid', color: '#a855f7', yAxisId: 'right', isCurrency: true },
];

const TABS: { id: HomeTabId; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'purchases', label: 'Purchases' },
  { id: 'deposits', label: 'Deposits' },
];

export function DashboardHome({
  balance,
  theme,
  announcements,
  announcementsLoading = false,
  onSelectSection,
  onNavigateLegal,
}: DashboardHomeProps) {
  const [activeTab, setActiveTab] = useState<HomeTabId>('overview');
  const [announcementIdx, setAnnouncementIdx] = useState(0);

  const summary = useMemo(() => createEmptyHomeSummary(balance), [balance]);
  const dailyData = useMemo(() => buildDailySeries(30), []);
  const monthlyData = useMemo(() => buildMonthlySeries(7), []);
  const weeklyData = useMemo(() => buildWeeklySeries(6), []);

  const safeAnnouncementIdx =
    announcements.length > 0 ? announcementIdx % announcements.length : 0;
  const currentAnnouncement = announcements[safeAnnouncementIdx] ?? null;

  const handleStepAnnouncement = (delta: number) => {
    if (announcements.length <= 1) return;
    setAnnouncementIdx((prev) =>
      wrapCarouselIndex(prev, delta, announcements.length)
    );
  };

  const formatNoticeDate = (iso: string) => {
    const ts = Date.parse(iso);
    if (!Number.isFinite(ts)) return 'Active';
    return new Date(ts).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-6 lg:px-7">
      {/* Page Title */}
      <div className="mb-5">
        <h1 className="font-display text-[26px] font-bold tracking-tight text-zinc-950 dark:text-white">
          Dashboard
        </h1>
        <p className="mt-0.5 text-[13.5px] text-zinc-500 dark:text-zinc-400">
          Your account overview
        </p>
      </div>

      {/* Announcements Carousel Card */}
      <section
        aria-label="Announcements"
        className="rounded-xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800/80 dark:bg-[#111114]"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Megaphone
                className="h-4 w-4 shrink-0 text-zinc-700 dark:text-zinc-300"
                aria-hidden="true"
              />
              <h2 className="font-display text-[15px] font-semibold text-zinc-950 dark:text-white">
                Announcements
              </h2>
            </div>
            <p className="mt-0.5 text-[12px] text-zinc-500 tabular-nums dark:text-zinc-400">
              {announcementsLoading
                ? 'Loading announcements...'
                : announcements.length === 0
                  ? 'No active announcements from rulf.pro'
                  : `${announcements.length} active from rulf.pro · ${safeAnnouncementIdx + 1} of ${announcements.length}`}
            </p>
          </div>

          {announcements.length > 1 && (
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleStepAnnouncement(-1)}
                aria-label="Previous announcement"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:border-zinc-800 dark:bg-[#17171b] dark:text-zinc-400 dark:hover:bg-[#1f1f24] dark:hover:text-white"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => handleStepAnnouncement(1)}
                aria-label="Next announcement"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950 dark:border-zinc-800 dark:bg-[#17171b] dark:text-zinc-400 dark:hover:bg-[#1f1f24] dark:hover:text-white"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        <div className="mt-4 rounded-lg border border-zinc-200/80 bg-zinc-50/70 px-4 py-3.5 dark:border-zinc-800/80 dark:bg-[#0b0b0e]">
          {currentAnnouncement ? (
            <div className="flex items-start gap-2.5">
              <span
                className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: currentAnnouncement.bannerColor }}
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] leading-relaxed text-zinc-900 dark:text-zinc-100">
                  {currentAnnouncement.message}
                </p>
                {currentAnnouncement.link && (
                  /^https?:\/\//i.test(currentAnnouncement.link) ? (
                    <a
                      href={currentAnnouncement.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex items-center gap-1 text-[12.5px] font-semibold text-zinc-900 underline decoration-zinc-400 underline-offset-2 hover:decoration-zinc-900 dark:text-white dark:decoration-zinc-500 dark:hover:decoration-white"
                    >
                      <span>Open link</span>
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        onSelectSection(
                          resolveDashboardSectionFromPath(currentAnnouncement.link)
                        )
                      }
                      className="mt-2 inline-flex cursor-pointer items-center gap-1 text-[12.5px] font-semibold text-zinc-900 underline decoration-zinc-400 underline-offset-2 hover:decoration-zinc-900 dark:text-white dark:decoration-zinc-500 dark:hover:decoration-white"
                    >
                      <span>View details</span>
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )
                )}
              </div>
            </div>
          ) : (
            <p className="text-[13px] text-zinc-500 dark:text-zinc-400">
              {announcementsLoading
                ? 'Checking for updates...'
                : 'No announcements have been posted yet.'}
            </p>
          )}
        </div>

        {currentAnnouncement && (
          <div className="mt-3 flex items-center justify-between gap-4">
            <p className="text-[11.5px] text-zinc-500 tabular-nums dark:text-zinc-400">
              Posted · {formatNoticeDate(currentAnnouncement.createdAt)}
            </p>
            {announcements.length > 1 && (
              <div
                className="flex items-center gap-1.5"
                role="tablist"
                aria-label="Announcement slides"
              >
                {announcements.map((notice, idx) => {
                  const isActive = idx === safeAnnouncementIdx;
                  return (
                    <button
                      key={notice.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-label={`Show announcement ${idx + 1}`}
                      onClick={() => setAnnouncementIdx(idx)}
                      className={`h-1.5 cursor-pointer rounded-full transition-all ${
                        isActive
                          ? 'w-3.5 bg-zinc-900 dark:bg-zinc-100'
                          : 'w-1.5 bg-zinc-300 hover:bg-zinc-400 dark:bg-zinc-700 dark:hover:bg-zinc-500'
                      }`}
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Available Balance Card */}
      <section
        aria-label="Available balance"
        className="mt-4 flex flex-col gap-5 rounded-xl border border-zinc-200/80 bg-white p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6 dark:border-zinc-800/80 dark:bg-[#111114]"
      >
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Available Balance
          </p>
          <p className="mt-1 font-display text-[32px] font-bold tracking-tight tabular-nums leading-none text-zinc-950 sm:text-[34px] dark:text-white">
            {formatCurrency(summary.balance)}
          </p>
          <p className="mt-2 text-[13px] text-zinc-500 dark:text-zinc-400">
            Orders, deposits, and spend at a glance
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectSection('deposit')}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-zinc-800 whitespace-nowrap dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Deposit</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectSection('buy-cards')}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 text-[13px] font-medium text-zinc-900 transition-colors hover:bg-zinc-100 whitespace-nowrap dark:border-zinc-800 dark:bg-[#18181c] dark:text-zinc-100 dark:hover:bg-[#222227]"
          >
            <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Buy Cards</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectSection('my-tickets')}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 text-[13px] font-medium text-zinc-900 transition-colors hover:bg-zinc-100 whitespace-nowrap dark:border-zinc-800 dark:bg-[#18181c] dark:text-zinc-100 dark:hover:bg-[#222227]"
          >
            <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Support</span>
          </button>
        </div>
      </section>

      {/* Segmented Tabs */}
      <div className="mt-5 flex items-center">
        <div
          role="tablist"
          aria-label="Dashboard sections"
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-200/80 bg-zinc-100 p-1 dark:border-zinc-800/80 dark:bg-[#111114]"
        >
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`dashboard-tab-${tab.id}`}
                aria-selected={isActive}
                aria-controls={`dashboard-panel-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`cursor-pointer rounded-md px-3.5 py-1.5 text-[13px] font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-white text-zinc-950 shadow-xs dark:bg-[#222226] dark:text-white'
                    : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Panels */}
      {activeTab === 'overview' && (
        <div
          id="dashboard-panel-overview"
          role="tabpanel"
          aria-labelledby="dashboard-tab-overview"
          className="mt-5 space-y-4"
        >
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="Orders"
              value={String(summary.ordersTotal)}
              caption={`${summary.ordersCompleted} completed`}
              icon={ShoppingBag}
            />
            <KpiCard
              label="Spent"
              value={formatCurrency(summary.spentTotal)}
              caption={`${formatCurrency(summary.refundedTotal)} refunded`}
              icon={DollarSign}
            />
            <KpiCard
              label="Items"
              value={String(summary.itemsTotal)}
              caption="Total purchased"
              icon={Package}
            />
            <KpiCard
              label="Deposits"
              value={String(summary.depositsTotal)}
              caption={`${summary.depositsPaidCount} paid · ${summary.depositsPendingCount} pending`}
              icon={Wallet}
            />
          </div>

          <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
            <section
              aria-label="Deposit amount"
              className="flex flex-col justify-between rounded-xl border border-zinc-200/80 bg-white p-5 sm:p-6 dark:border-zinc-800/80 dark:bg-[#111114]"
            >
              <div className="flex items-center gap-2 text-zinc-950 dark:text-white">
                <TrendingUp
                  className="h-4 w-4 text-zinc-600 dark:text-zinc-400"
                  aria-hidden="true"
                />
                <h2 className="font-display text-[15px] font-semibold">
                  Deposit amount
                </h2>
              </div>
              <div className="mt-6">
                <p className="font-display text-[28px] font-bold tracking-tight tabular-nums text-zinc-950 dark:text-white">
                  {formatCurrency(summary.depositsPaidAmount)}
                </p>
                <p className="mt-1 text-[12.5px] text-zinc-500 dark:text-zinc-400">
                  Avg {formatCurrency(summary.depositsAverage)}
                </p>
              </div>
            </section>

            <section
              aria-label="Order status"
              className="rounded-xl border border-zinc-200/80 bg-white p-5 sm:p-6 dark:border-zinc-800/80 dark:bg-[#111114]"
            >
              <div className="flex items-center gap-2 text-zinc-950 dark:text-white">
                <CheckCircle2
                  className="h-4 w-4 text-zinc-600 dark:text-zinc-400"
                  aria-hidden="true"
                />
                <h2 className="font-display text-[15px] font-semibold">
                  Order status
                </h2>
              </div>
              <ul className="mt-4 space-y-2.5">
                <li className="flex items-center justify-between text-[13.5px]">
                  <span className="flex items-center gap-2 text-zinc-600 dark:text-zinc-300">
                    <CheckCircle2
                      className="h-4 w-4 text-emerald-500"
                      aria-hidden="true"
                    />
                    <span>Completed</span>
                  </span>
                  <span className="min-w-[28px] rounded-md bg-zinc-100 px-2 py-0.5 text-center text-[12px] font-semibold tabular-nums text-zinc-900 dark:bg-[#1f1f24] dark:text-zinc-100">
                    {summary.ordersCompleted}
                  </span>
                </li>
                <li className="flex items-center justify-between text-[13.5px]">
                  <span className="flex items-center gap-2 text-zinc-600 dark:text-zinc-300">
                    <XCircle
                      className="h-4 w-4 text-red-500"
                      aria-hidden="true"
                    />
                    <span>Refunded</span>
                  </span>
                  <span className="min-w-[28px] rounded-md bg-zinc-100 px-2 py-0.5 text-center text-[12px] font-semibold tabular-nums text-zinc-900 dark:bg-[#1f1f24] dark:text-zinc-100">
                    {summary.ordersRefunded}
                  </span>
                </li>
                <li className="flex items-center justify-between text-[13.5px]">
                  <span className="flex items-center gap-2 text-zinc-600 dark:text-zinc-300">
                    <AlertCircle
                      className="h-4 w-4 text-amber-500"
                      aria-hidden="true"
                    />
                    <span>Partial</span>
                  </span>
                  <span className="min-w-[28px] rounded-md bg-zinc-100 px-2 py-0.5 text-center text-[12px] font-semibold tabular-nums text-zinc-900 dark:bg-[#1f1f24] dark:text-zinc-100">
                    {summary.ordersPartial}
                  </span>
                </li>
              </ul>
            </section>
          </div>

          <DashboardDualAxisChart
            title="Daily purchases"
            subtitle="Last 30 days · orders and amount"
            data={dailyData}
            xKey="date"
            series={DAILY_PURCHASES_SERIES}
            leftFormat="count"
            rightFormat="currency"
            leftMaxDefault={4}
            rightMaxDefault={60}
            theme={theme}
          />

          <DashboardDualAxisChart
            title="Daily deposits"
            subtitle="Last 30 days · deposits and paid amount"
            data={dailyData}
            xKey="date"
            series={DAILY_DEPOSITS_SERIES}
            leftFormat="count"
            rightFormat="currency"
            leftMaxDefault={4}
            rightMaxDefault={40}
            theme={theme}
          />
        </div>
      )}

      {activeTab === 'purchases' && (
        <div
          id="dashboard-panel-purchases"
          role="tabpanel"
          aria-labelledby="dashboard-tab-purchases"
          className="mt-5 space-y-4"
        >
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="Orders"
              value={String(summary.ordersTotal)}
              caption={`All time ${summary.ordersTotal}`}
              icon={ShoppingBag}
            />
            <KpiCard
              label="Spent"
              value={formatCurrency(summary.spentTotal)}
              caption={`All time ${formatCurrency(summary.spentTotal)}`}
              icon={DollarSign}
            />
            <KpiCard
              label="Items"
              value={String(summary.itemsTotal)}
              caption={`All time ${summary.itemsTotal}`}
              icon={Package}
            />
            <KpiCard
              label="Refunded"
              value={formatCurrency(summary.refundedTotal)}
              caption={`${summary.ordersRefunded} full · ${summary.ordersPartial} partial`}
              icon={XCircle}
              valueClassName="text-red-500"
            />
          </div>

          <div>
            <button
              type="button"
              onClick={() => onSelectSection('orders')}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 text-[13px] font-medium text-zinc-900 transition-colors hover:bg-zinc-50 whitespace-nowrap dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-100 dark:hover:bg-[#1c1c21]"
            >
              <span>View my orders</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <DashboardDualAxisChart
            title="Monthly purchases"
            subtitle="Amount, items, refunded"
            data={monthlyData}
            xKey="month"
            series={MONTHLY_PURCHASES_SERIES}
            leftFormat="currency"
            rightFormat="count"
            leftMaxDefault={120}
            rightMaxDefault={24}
            theme={theme}
          />

          <DashboardDualAxisChart
            title="Weekly purchases"
            subtitle="Orders and amount by week"
            data={weeklyData}
            xKey="week"
            series={WEEKLY_PURCHASES_SERIES}
            leftFormat="count"
            rightFormat="currency"
            leftMaxDefault={4}
            rightMaxDefault={60}
            theme={theme}
          />
        </div>
      )}

      {activeTab === 'deposits' && (
        <div
          id="dashboard-panel-deposits"
          role="tabpanel"
          aria-labelledby="dashboard-tab-deposits"
          className="mt-5 space-y-4"
        >
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="Total"
              value={String(summary.depositsTotal)}
              caption={`All time ${summary.depositsTotal}`}
              icon={Wallet}
            />
            <KpiCard
              label="Paid"
              value={formatCurrency(summary.depositsPaidAmount)}
              caption={`${summary.depositsPaidCount} deposits`}
              icon={CheckCircle2}
            />
            <KpiCard
              label="Pending"
              value={formatCurrency(summary.depositsPendingAmount)}
              caption={`${summary.depositsPendingCount} pending`}
              icon={AlertCircle}
              valueClassName="text-amber-500"
            />
            <KpiCard
              label="Average"
              value={formatCurrency(summary.depositsAverage)}
              caption={`Largest ${formatCurrency(summary.depositsLargest)}`}
              icon={TrendingUp}
            />
          </div>

          <div>
            <button
              type="button"
              onClick={() => onSelectSection('my-deposits')}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 text-[13px] font-medium text-zinc-900 transition-colors hover:bg-zinc-50 whitespace-nowrap dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-100 dark:hover:bg-[#1c1c21]"
            >
              <span>View my deposits</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <DashboardDualAxisChart
            title="Monthly deposits"
            subtitle="Total vs paid amount"
            data={monthlyData}
            xKey="month"
            series={MONTHLY_DEPOSITS_SERIES}
            leftFormat="currency"
            leftMaxDefault={120}
            showRightAxis={false}
            theme={theme}
          />

          <DashboardDualAxisChart
            title="Weekly deposits"
            subtitle="Deposits and paid amount by week"
            data={weeklyData}
            xKey="week"
            series={WEEKLY_DEPOSITS_SERIES}
            leftFormat="count"
            rightFormat="currency"
            leftMaxDefault={4}
            rightMaxDefault={60}
            theme={theme}
          />
        </div>
      )}

      {/* Compact Dashboard Footer */}
      <footer className="mt-10 border-t border-zinc-200/80 pt-6 pb-4 text-center dark:border-zinc-800/80">
        <div className="flex items-center justify-center gap-2 text-[12.5px] text-zinc-500 dark:text-zinc-400">
          <button
            type="button"
            onClick={() => onNavigateLegal?.('/auth/terms')}
            className="cursor-pointer transition-colors hover:text-zinc-950 dark:hover:text-zinc-100"
          >
            Privacy Policy
          </button>
          <span aria-hidden="true" className="text-zinc-400 dark:text-zinc-600">
            •
          </span>
          <button
            type="button"
            onClick={() => onNavigateLegal?.('/auth/tos')}
            className="cursor-pointer transition-colors hover:text-zinc-950 dark:hover:text-zinc-100"
          >
            Terms of Service
          </button>
        </div>
        <p className="mt-2 text-[11.5px] text-zinc-400 dark:text-zinc-500">
          © {new Date().getFullYear()} rulf.pro. All rights reserved.
        </p>
      </footer>
    </div>
  );
}

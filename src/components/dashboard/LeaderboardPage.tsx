import { useCallback, useEffect, useState } from 'react';
import { Crown, RefreshCw, Trophy } from 'lucide-react';
import { formatCurrency } from '../../lib/dashboardNav';
import { loadWeeklyLeaderboard } from '../../lib/firebase';
import {
  LEADERBOARD_TIER_REWARDS,
  getUtcLeaderboardWeekRange,
  rankLeaderboardRecords,
  type LeaderboardEntry,
} from '../../lib/leaderboard';

export function LeaderboardPage() {
  const [weekRange, setWeekRange] = useState(() => getUtcLeaderboardWeekRange());
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchLeaderboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    const nextRange = getUtcLeaderboardWeekRange();
    setWeekRange(nextRange);

    try {
      const records = await loadWeeklyLeaderboard(nextRange.startDate);
      setEntries(rankLeaderboardRecords(records));
    } catch {
      setEntries([]);
      setError('Unable to load leaderboard rankings right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchLeaderboard();
  }, [fetchLeaderboard]);

  return (
    <div className="mx-auto w-full px-4 py-6 sm:px-6 lg:px-7">
      {/* Page Title */}
      <div>
        <h1 className="font-display text-[26px] font-bold tracking-tight text-zinc-950 dark:text-white">
          Weekly Leaderboard
        </h1>
        <p className="mt-1 text-[13.5px] text-zinc-500 dark:text-zinc-400">
          Deposit rankings · Monday 00:00 UTC → next Monday (UTC)
        </p>
      </div>

      {/* Week Range & Actions */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] tabular-nums text-zinc-500 dark:text-zinc-400">
          {weekRange.label}
        </p>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchLeaderboard()}
            disabled={loading}
            aria-busy={loading}
            className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 text-[13px] font-semibold text-zinc-900 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5c16c] dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-100 dark:hover:bg-[#1d1d22]"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Reward Tiers Strip */}
      <section
        aria-label="Daily free CC reward tiers"
        className="mt-4 grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6"
      >
        {LEADERBOARD_TIER_REWARDS.map((tier) => (
          <div
            key={tier.id}
            className="rounded-xl border border-zinc-200/80 bg-white px-5 py-5 dark:border-zinc-800/80 dark:bg-[#111114]"
          >
            <p className="truncate text-[12.5px] font-medium text-zinc-500 dark:text-zinc-400">
              {tier.label}
            </p>
            <p className="mt-2.5 font-display text-[22px] font-bold tracking-tight tabular-nums leading-none text-zinc-950 dark:text-white">
              {tier.rewardCount}
            </p>
          </div>
        ))}
      </section>

      {/* Top Depositors Table Card */}
      <section
        aria-label="Top depositors this week"
        className="mt-4 rounded-xl border border-zinc-200/80 bg-white p-5 sm:p-6 dark:border-zinc-800/80 dark:bg-[#111114]"
      >
        <div>
          <div className="flex items-center gap-2">
            <Trophy
              className="h-4 w-4 shrink-0 text-zinc-700 dark:text-zinc-300"
              aria-hidden="true"
            />
            <h2 className="font-display text-[15px] font-semibold text-zinc-950 dark:text-white">
              Top depositors this week
            </h2>
          </div>
          <p className="mt-1 text-[12.5px] text-zinc-500 dark:text-zinc-400">
            Emails are masked on the public leaderboard
          </p>
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="border-b border-zinc-200/80 text-[12.5px] font-medium text-zinc-500 dark:border-zinc-800/80 dark:text-zinc-400">
                <th scope="col" className="w-[13%] py-3 pr-4 font-medium">
                  Rank
                </th>
                <th scope="col" className="w-[34%] py-3 pr-4 font-medium">
                  User
                </th>
                <th scope="col" className="w-[27%] py-3 pr-4 font-medium">
                  Weekly deposits
                </th>
                <th scope="col" className="w-[17%] py-3 pr-4 font-medium">
                  Daily free CC
                </th>
                <th scope="col" className="w-[9%] py-3 font-medium">
                  VIP
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr
                    key={`skeleton-${idx}`}
                    className="border-b border-zinc-200/60 last:border-b-0 dark:border-zinc-800/60"
                  >
                    <td className="py-3.5 pr-4">
                      <span className="inline-block h-4 w-8 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
                    </td>
                    <td className="py-3.5 pr-4">
                      <span className="inline-block h-4 w-36 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
                    </td>
                    <td className="py-3.5 pr-4">
                      <span className="inline-block h-4 w-20 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
                    </td>
                    <td className="py-3.5 pr-4">
                      <span className="inline-block h-4 w-8 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
                    </td>
                    <td className="py-3.5">
                      <span className="inline-block h-5 w-12 animate-pulse rounded-full bg-zinc-200 dark:bg-zinc-800" />
                    </td>
                  </tr>
                ))
              ) : error ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center">
                    <p className="text-[13.5px] font-medium text-red-600 dark:text-red-400">
                      {error}
                    </p>
                  </td>
                </tr>
              ) : entries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center">
                    <p className="text-[13.5px] font-medium text-zinc-700 dark:text-zinc-300">
                      No deposits recorded this week yet
                    </p>
                    <p className="mt-1 text-[12.5px] text-zinc-500 dark:text-zinc-400">
                      Confirmed deposits for {weekRange.label} will appear here automatically.
                    </p>
                  </td>
                </tr>
              ) : (
                entries.map((entry) => (
                  <tr
                    key={entry.rank}
                    className="border-b border-zinc-200/60 text-[13.5px] transition-colors last:border-b-0 hover:bg-zinc-50/90 dark:border-zinc-800/60 dark:hover:bg-[#16161b]"
                  >
                    <td className="py-3.5 pr-4 font-semibold tabular-nums text-zinc-950 dark:text-white">
                      #{entry.rank}
                    </td>
                    <td className="py-3.5 pr-4 font-medium text-zinc-800 dark:text-zinc-200">
                      {entry.userDisplay}
                    </td>
                    <td className="py-3.5 pr-4 font-medium tabular-nums text-zinc-900 dark:text-zinc-100">
                      {formatCurrency(entry.weeklyDeposits)}
                    </td>
                    <td className="py-3.5 pr-4 tabular-nums text-zinc-700 dark:text-zinc-300">
                      {entry.dailyFreeCc}
                    </td>
                    <td className="py-3.5">
                      {entry.isVip ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-zinc-900 px-2.5 py-0.5 text-[11.5px] font-semibold text-white dark:bg-zinc-100 dark:text-zinc-950">
                          <Crown className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>VIP</span>
                        </span>
                      ) : (
                        <span
                          aria-label="Standard member"
                          className="inline-flex items-center justify-center rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-[11.5px] text-zinc-400 dark:border-zinc-800 dark:bg-[#18181c] dark:text-zinc-400"
                        >
                          —
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

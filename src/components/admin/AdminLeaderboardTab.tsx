import { useState, type FormEvent } from 'react';
import { Check, Loader2, Plus, RefreshCw, Trash2 } from 'lucide-react';
import {
  formatAdminMetricCurrency,
  type AdminLeaderboardRecord,
} from '../../lib/admin';
import {
  adminDeleteLeaderboardEntry,
  adminSyncWeeklyLeaderboardFromDeposits,
  adminUpsertLeaderboardEntry,
} from '../../lib/firebase';
import { getUtcLeaderboardWeekRange } from '../../lib/leaderboard';

interface AdminLeaderboardTabProps {
  entries: AdminLeaderboardRecord[];
  onChange: (next: AdminLeaderboardRecord[]) => void;
}

export function AdminLeaderboardTab({
  entries,
  onChange,
}: AdminLeaderboardTabProps) {
  const defaultWeek = getUtcLeaderboardWeekRange();
  const [weekStart, setWeekStart] = useState(defaultWeek.startDate);
  const [userDisplay, setUserDisplay] = useState('');
  const [weeklyDeposits, setWeeklyDeposits] = useState('100.00');
  const [isVip, setIsVip] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const handleAutoSyncWeek = async () => {
    setError(null);
    setSyncMessage(null);
    setSyncing(true);
    try {
      const updated = await adminSyncWeeklyLeaderboardFromDeposits(
        defaultWeek.startDate
      );
      onChange(updated);
      setSyncMessage(
        `Synced weekly leaderboard from confirmed deposits (${defaultWeek.startDate}).`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to sync leaderboard from deposits.'
      );
    } finally {
      setSyncing(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSyncMessage(null);
    setSubmitting(true);
    try {
      const saved = await adminUpsertLeaderboardEntry({
        weekStart,
        userDisplay,
        weeklyDeposits,
        isVip,
      });
      onChange([saved, ...entries.filter((item) => item.id !== saved.id)]);
      setUserDisplay('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save leaderboard entry.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    setDeletingId(id);
    try {
      await adminDeleteLeaderboardEntry(id);
      onChange(entries.filter((item) => item.id !== id));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to delete leaderboard entry.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800/80 dark:bg-[#111114]">
        <div>
          <h2 className="font-display text-[15px] font-semibold text-zinc-950 dark:text-white">
            Weekly Deposit Leaderboard Sync
          </h2>
          <p className="mt-1 text-[13px] text-zinc-500 dark:text-zinc-400">
            Active window:{' '}
            <span className="font-mono text-zinc-800 dark:text-zinc-200">
              {defaultWeek.label}
            </span>
          </p>
        </div>

        <button
          type="button"
          disabled={syncing}
          onClick={() => void handleAutoSyncWeek()}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-rose-700 px-4 text-[13px] font-semibold text-white hover:bg-rose-600 disabled:opacity-60 whitespace-nowrap"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>Recalculate from Deposits</span>
        </button>
      </div>

      {syncMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
          <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{syncMessage}</span>
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="rounded-xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800/80 dark:bg-[#111114]"
      >
        <h3 className="font-display text-[14px] font-semibold text-zinc-950 dark:text-white">
          Manual Leaderboard Adjustment
        </h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-4">
          <input
            type="text"
            value={weekStart}
            onChange={(e) => setWeekStart(e.target.value)}
            placeholder="YYYY-MM-DD"
            className="h-9 rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono text-[13px] text-zinc-950 dark:border-zinc-800 dark:bg-[#16161a] dark:text-white"
          />
          <input
            type="text"
            value={userDisplay}
            onChange={(e) => setUserDisplay(e.target.value)}
            placeholder="Display (e.g. usr***)"
            className="h-9 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] text-zinc-950 dark:border-zinc-800 dark:bg-[#16161a] dark:text-white"
          />
          <input
            type="number"
            step="0.01"
            min="0"
            value={weeklyDeposits}
            onChange={(e) => setWeeklyDeposits(e.target.value)}
            placeholder="Weekly Deposits ($)"
            className="h-9 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] tabular-nums text-zinc-950 dark:border-zinc-800 dark:bg-[#16161a] dark:text-white"
          />
          <div className="flex items-center justify-between gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-zinc-700 dark:text-zinc-300">
              <input
                type="checkbox"
                checked={isVip}
                onChange={(e) => setIsVip(e.target.checked)}
                className="h-4 w-4 accent-rose-600"
              />
              <span>VIP</span>
            </label>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 text-[13px] font-semibold text-zinc-900 hover:bg-zinc-100 disabled:opacity-60 whitespace-nowrap dark:border-zinc-700 dark:bg-[#18181c] dark:text-white dark:hover:bg-[#222228]"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Add</span>
            </button>
          </div>
        </div>
        {error && (
          <p className="mt-3 text-[12.5px] font-medium text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
      </form>

      <div className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-[#111114]">
        <div className="border-b border-zinc-200/80 px-5 py-3.5 dark:border-zinc-800/80">
          <h3 className="font-display text-[14px] font-semibold text-zinc-950 dark:text-white">
            Leaderboard Rankings ({entries.length})
          </h3>
        </div>
        {entries.length === 0 ? (
          <div className="px-6 py-10 text-center text-[13px] text-zinc-500 dark:text-zinc-400">
            No leaderboard entries recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-zinc-200/80 bg-zinc-50/70 text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:border-zinc-800/80 dark:bg-[#151519] dark:text-zinc-400">
                <tr>
                  <th className="px-4 py-2.5">Week Start</th>
                  <th className="px-4 py-2.5">User Display</th>
                  <th className="px-4 py-2.5">Weekly Deposits</th>
                  <th className="px-4 py-2.5">Tier</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                {entries.map((row) => (
                  <tr
                    key={row.id}
                    className="hover:bg-zinc-50/80 dark:hover:bg-[#16161b]"
                  >
                    <td className="px-4 py-2.5 font-mono text-[12.5px] text-zinc-700 dark:text-zinc-300">
                      {row.weekStart}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-zinc-950 dark:text-white">
                      {row.userDisplay}
                    </td>
                    <td className="px-4 py-2.5 font-semibold tabular-nums text-zinc-950 dark:text-white">
                      {formatAdminMetricCurrency(row.weeklyDeposits)}
                    </td>
                    <td className="px-4 py-2.5 text-[12px] font-semibold">
                      <span
                        className={
                          row.isVip
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-zinc-500 dark:text-zinc-400'
                        }
                      >
                        {row.isVip ? 'VIP' : 'Normal'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        disabled={deletingId === row.id}
                        onClick={() => void handleDelete(row.id)}
                        aria-label={`Delete leaderboard entry ${row.userDisplay}`}
                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-zinc-200 text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:border-zinc-700 dark:text-rose-400 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

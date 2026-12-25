import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, History, RefreshCw } from 'lucide-react';
import { formatAdminDate, type AdminDepositRecord } from '../../lib/admin';
import {
  MANUAL_METHOD_LABELS,
  effectiveRequestStatus,
  mapGatewayStatusLabel,
  type DepositRequestRecord,
} from '../../lib/deposits';
import {
  loadUserConfirmedDeposits,
  loadUserDepositRequests,
} from '../../lib/depositFirebase';
import { formatCurrency, type DashboardSectionId } from '../../lib/dashboardNav';
import type { RoutePath } from '../../lib/validation';

interface MyDepositsPageProps {
  userId: string;
  onSelectSection: (section: DashboardSectionId) => void;
  onNavigateLegal: (path: Extract<RoutePath, '/auth/terms' | '/auth/tos'>) => void;
}

export function MyDepositsPage({
  userId,
  onSelectSection,
  onNavigateLegal,
}: MyDepositsPageProps) {
  const [requests, setRequests] = useState<DepositRequestRecord[]>([]);
  const [confirmed, setConfirmed] = useState<AdminDepositRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [reqs, deps] = await Promise.all([
        loadUserDepositRequests(userId),
        loadUserConfirmedDeposits(userId),
      ]);
      setRequests(reqs);
      setConfirmed(deps);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load deposit history.'
      );
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  return (
    <div className="mx-auto flex min-h-[calc(100vh-56px)] w-full flex-col justify-between px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-[1160px] space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-[26px] font-bold tracking-tight text-zinc-950 dark:text-white">
              My Deposits
            </h1>
            <p className="mt-0.5 text-[13.5px] text-zinc-500 dark:text-zinc-400">
              Track your crypto invoices, manual requests, and confirmed top-ups
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadData()}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 text-[13px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-[#1a1a20]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectSection('deposit')}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 text-[13px] font-semibold text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
            >
              <span>New Deposit</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
          >
            {error}
          </div>
        )}

        {/* Confirmed Credits */}
        <section className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-[#111114]">
          <div className="border-b border-zinc-200/80 px-5 py-3.5 dark:border-zinc-800/80">
            <h2 className="font-display text-[15px] font-semibold text-zinc-950 dark:text-white">
              Confirmed Deposits
            </h2>
          </div>
          {loading ? (
            <div className="px-5 py-10 text-center text-[13px] text-zinc-500">
              Loading deposits...
            </div>
          ) : confirmed.length === 0 ? (
            <div className="flex flex-col items-center px-5 py-12 text-center">
              <History className="h-6 w-6 text-zinc-400" aria-hidden="true" />
              <p className="mt-2.5 text-[13.5px] font-medium text-zinc-800 dark:text-zinc-200">
                No confirmed deposits yet
              </p>
              <p className="mt-1 text-[12.5px] text-zinc-500 dark:text-zinc-400">
                Credited top-ups will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead className="border-b border-zinc-200/80 bg-zinc-50/70 text-[11.5px] font-semibold uppercase tracking-wide text-zinc-500 dark:border-zinc-800/80 dark:bg-[#151519] dark:text-zinc-400">
                  <tr>
                    <th className="px-5 py-3">Method</th>
                    <th className="px-5 py-3">Amount</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                  {confirmed.map((dep) => (
                    <tr key={dep.id}>
                      <td className="px-5 py-3 font-medium text-zinc-900 dark:text-zinc-100">
                        {dep.source === 'crypto_deposit' ? 'Crypto' : 'Credited Deposit'}
                      </td>
                      <td className="px-5 py-3 font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                        +{formatCurrency(dep.amount)}
                      </td>
                      <td className="px-5 py-3 capitalize text-emerald-600 dark:text-emerald-400">
                        {dep.status}
                      </td>
                      <td className="px-5 py-3 tabular-nums text-[12px] text-zinc-500 dark:text-zinc-400">
                        {formatAdminDate(dep.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Deposit Requests / Invoices */}
        <section className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-[#111114]">
          <div className="border-b border-zinc-200/80 px-5 py-3.5 dark:border-zinc-800/80">
            <h2 className="font-display text-[15px] font-semibold text-zinc-950 dark:text-white">
              Deposit Requests &amp; Invoices
            </h2>
          </div>
          {loading ? (
            <div className="px-5 py-10 text-center text-[13px] text-zinc-500">
              Loading requests...
            </div>
          ) : requests.length === 0 ? (
            <div className="px-5 py-10 text-center text-[13px] text-zinc-500 dark:text-zinc-400">
              No deposit invoices or requests created yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead className="border-b border-zinc-200/80 bg-zinc-50/70 text-[11.5px] font-semibold uppercase tracking-wide text-zinc-500 dark:border-zinc-800/80 dark:bg-[#151519] dark:text-zinc-400">
                  <tr>
                    <th className="px-5 py-3">Method</th>
                    <th className="px-5 py-3">Amount</th>
                    <th className="px-5 py-3">Reference</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                  {requests.map((req) => {
                    const eff = effectiveRequestStatus(req);
                    const methodLabel =
                      req.method === 'crypto'
                        ? `${req.coinSymbol || 'Crypto'} (${req.networkLabel || 'NOWPayments'})`
                        : MANUAL_METHOD_LABELS[req.method];
                    const refText = req.paymentId || req.noteCode || req.id.slice(0, 10);
                    return (
                      <tr key={req.id}>
                        <td className="px-5 py-3 font-medium text-zinc-900 dark:text-zinc-100">
                          {methodLabel}
                        </td>
                        <td className="px-5 py-3 font-semibold tabular-nums text-zinc-950 dark:text-white">
                          {formatCurrency(req.amount)}
                        </td>
                        <td className="px-5 py-3 font-mono text-[12px] text-zinc-600 dark:text-zinc-300">
                          {refText}
                        </td>
                        <td className="px-5 py-3 capitalize text-[12.5px]">
                          <span
                            className={
                              eff === 'confirmed'
                                ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                                : eff === 'expired' || eff === 'rejected'
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-zinc-700 dark:text-zinc-300'
                            }
                          >
                            {eff === 'pending' && req.method === 'crypto' && req.gatewayStatus
                              ? mapGatewayStatusLabel(req.gatewayStatus)
                              : eff}
                          </span>
                        </td>
                        <td className="px-5 py-3 tabular-nums text-[12px] text-zinc-500 dark:text-zinc-400">
                          {formatAdminDate(req.createdAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <footer className="mt-12 border-t border-zinc-200/80 pt-6 pb-4 text-center dark:border-zinc-800/80">
        <div className="flex items-center justify-center gap-2 text-[12.5px] text-zinc-500 dark:text-zinc-400">
          <button
            type="button"
            onClick={() => onNavigateLegal('/auth/terms')}
            className="cursor-pointer transition-colors hover:text-zinc-950 dark:hover:text-zinc-100"
          >
            Privacy Policy
          </button>
          <span aria-hidden="true" className="text-zinc-400 dark:text-zinc-600">
            •
          </span>
          <button
            type="button"
            onClick={() => onNavigateLegal('/auth/tos')}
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

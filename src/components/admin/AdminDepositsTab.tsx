import { useMemo, useState } from 'react';
import { CheckCircle2, Loader2, RefreshCw, Search, XCircle } from 'lucide-react';
import {
  formatAdminDate,
  formatAdminMetricCurrency,
  type AdminDepositRecord,
  type AdminLeaderboardRecord,
  type AdminUserRecord,
} from '../../lib/admin';
import {
  MANUAL_METHOD_LABELS,
  effectiveRequestStatus,
  mapGatewayStatusLabel,
  type DepositRequestRecord,
} from '../../lib/deposits';
import {
  adminApproveDepositRequest,
  adminUpdateDepositRequestStatus,
  checkNowPaymentsStatus,
} from '../../lib/depositFirebase';

interface AdminDepositsTabProps {
  deposits: AdminDepositRecord[];
  requests: DepositRequestRecord[];
  users: AdminUserRecord[];
  loading: boolean;
  onRefresh: () => void;
  onRequestsChange: (next: DepositRequestRecord[]) => void;
  onApproved: (
    deposit: AdminDepositRecord,
    lbEntry: AdminLeaderboardRecord
  ) => void;
}

export function AdminDepositsTab({
  deposits,
  requests,
  users,
  loading,
  onRefresh,
  onRequestsChange,
  onApproved,
}: AdminDepositsTabProps) {
  const [subTab, setSubTab] = useState<'requests' | 'confirmed'>('requests');
  const [sourceFilter, setSourceFilter] = useState<
    'all' | 'admin_deposit' | 'crypto_deposit'
  >('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const userByUid = useMemo(
    () => new Map(users.map((u) => [u.uid, u])),
    [users]
  );

  const filteredRequests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((req) => {
      if (!q) return true;
      return [
        req.username,
        req.ownerId,
        req.method,
        req.noteCode,
        req.paymentId,
        req.coinSymbol,
        req.status,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [requests, search]);

  const filteredDeposits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return deposits.filter((dep) => {
      if (sourceFilter !== 'all' && dep.source !== sourceFilter) return false;
      if (!q) return true;
      return [dep.userDisplay, dep.ownerId, dep.weekStart, dep.source]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [deposits, sourceFilter, search]);

  const pendingCount = useMemo(
    () => requests.filter((r) => effectiveRequestStatus(r) === 'pending').length,
    [requests]
  );
  const totalConfirmed = filteredDeposits.reduce((sum, d) => sum + d.amount, 0);

  const handleCheckCryptoStatus = async (req: DepositRequestRecord) => {
    if (!req.paymentId) return;
    setError(null);
    setNotice(null);
    setBusyId(req.id);
    try {
      const status = await checkNowPaymentsStatus(req.paymentId, {
        asAdmin: true,
      });
      await adminUpdateDepositRequestStatus(
        req.id,
        req.status === 'confirmed' ? 'pending' : req.status,
        status.paymentStatus
      );
      onRequestsChange(
        requests.map((item) =>
          item.id === req.id
            ? { ...item, gatewayStatus: status.paymentStatus }
            : item
        )
      );
      setNotice(
        `Invoice ${req.paymentId}: ${mapGatewayStatusLabel(status.paymentStatus)}.`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to check NOWPayments status.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleApprove = async (req: DepositRequestRecord) => {
    setError(null);
    setNotice(null);
    setBusyId(req.id);
    try {
      const userRec = userByUid.get(req.ownerId);
      const result = await adminApproveDepositRequest({
        request: req,
        email: userRec?.email ?? null,
      });
      onRequestsChange(
        requests.map((item) =>
          item.id === req.id
            ? {
                ...item,
                status: 'confirmed',
                gatewayStatus: req.method === 'crypto' ? 'finished' : 'verified',
              }
            : item
        )
      );
      onApproved(result.depositRecord, result.leaderboardEntry);
      setNotice(
        `Credited ${formatAdminMetricCurrency(req.amount)} to @${req.username || req.ownerId.slice(0, 8)}.`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to approve deposit request.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (req: DepositRequestRecord) => {
    setError(null);
    setNotice(null);
    setBusyId(req.id);
    try {
      await adminUpdateDepositRequestStatus(req.id, 'rejected', 'rejected');
      onRequestsChange(
        requests.map((item) =>
          item.id === req.id
            ? { ...item, status: 'rejected', gatewayStatus: 'rejected' }
            : item
        )
      );
      setNotice('Deposit request marked rejected.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to reject deposit request.'
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab('requests')}
            className={`h-8 cursor-pointer rounded-md px-3 text-[12.5px] font-medium transition-colors whitespace-nowrap ${
              subTab === 'requests'
                ? 'bg-rose-700 text-white dark:bg-rose-600'
                : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-400 dark:hover:bg-[#18181d] dark:hover:text-zinc-200'
            }`}
          >
            Requests ({pendingCount})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('confirmed')}
            className={`h-8 cursor-pointer rounded-md px-3 text-[12.5px] font-medium transition-colors whitespace-nowrap ${
              subTab === 'confirmed'
                ? 'bg-rose-700 text-white dark:bg-rose-600'
                : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-400 dark:hover:bg-[#18181d] dark:hover:text-zinc-200'
            }`}
          >
            Confirmed Ledger ({deposits.length})
          </button>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={onRefresh}
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 text-[12.5px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 whitespace-nowrap dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-[#1a1a20]"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
        >
          {error}
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300"
        >
          {notice}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              subTab === 'requests'
                ? 'Search user, note code, or track ID...'
                : 'Search user, UID, or week...'
            }
            className="h-9 w-full rounded-lg border border-zinc-200 bg-white pr-3 pl-9 text-[13px] text-zinc-950 placeholder:text-zinc-400 dark:border-zinc-800 dark:bg-[#111114] dark:text-white"
          />
        </div>
        {subTab === 'confirmed' ? (
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'admin_deposit', label: 'Manual / Admin' },
                  { id: 'crypto_deposit', label: 'Crypto' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSourceFilter(item.id)}
                  className={`h-7 cursor-pointer rounded px-2.5 text-[11.5px] font-medium ${
                    sourceFilter === item.id
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                      : 'border border-zinc-200 text-zinc-600 dark:border-zinc-800 dark:text-zinc-400'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <p className="text-[12.5px] text-zinc-500 tabular-nums dark:text-zinc-400">
              <span className="font-semibold text-zinc-950 dark:text-white">
                {formatAdminMetricCurrency(totalConfirmed)}
              </span>{' '}
              total
            </p>
          </div>
        ) : (
          <p className="text-[12.5px] text-zinc-500 tabular-nums dark:text-zinc-400">
            {filteredRequests.length} requests
          </p>
        )}
      </div>

      {subTab === 'requests' ? (
        <div className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-[#111114]">
          {filteredRequests.length === 0 ? (
            <div className="px-6 py-12 text-center text-[13.5px] text-zinc-500 dark:text-zinc-400">
              No deposit requests submitted yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-[13px]">
                <thead className="border-b border-zinc-200/80 bg-zinc-50/70 text-[11.5px] font-semibold uppercase tracking-wide text-zinc-500 dark:border-zinc-800/80 dark:bg-[#151519] dark:text-zinc-400">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Method</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Reference</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                  {filteredRequests.map((req) => {
                    const effStatus = effectiveRequestStatus(req);
                    const isBusy = busyId === req.id;
                    const methodLabel =
                      req.method === 'crypto'
                        ? `${req.coinSymbol || 'Crypto'} (${req.networkLabel || 'NOWPayments'})`
                        : MANUAL_METHOD_LABELS[req.method];
                    return (
                      <tr
                        key={req.id}
                        className="transition-colors hover:bg-zinc-50/80 dark:hover:bg-[#16161b]"
                      >
                        <td className="px-4 py-3">
                          <p className="font-medium text-zinc-950 dark:text-white">
                            @{req.username || 'member'}
                          </p>
                          <p className="font-mono text-[11px] text-zinc-400 dark:text-zinc-500">
                            {req.ownerId.slice(0, 14)}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-[12.5px] text-zinc-700 dark:text-zinc-300">
                          {methodLabel}
                        </td>
                        <td className="px-4 py-3 font-semibold tabular-nums text-zinc-950 dark:text-white">
                          {formatAdminMetricCurrency(req.amount)}
                        </td>
                        <td className="px-4 py-3 font-mono text-[12px] text-zinc-600 dark:text-zinc-300">
                          {req.paymentId || req.noteCode || '—'}
                        </td>
                        <td className="px-4 py-3 text-[12px]">
                          <span
                            className={
                              effStatus === 'confirmed'
                                ? 'font-semibold capitalize text-emerald-600 dark:text-emerald-400'
                                : effStatus === 'rejected' || effStatus === 'expired'
                                ? 'capitalize text-red-600 dark:text-red-400'
                                : 'capitalize text-amber-600 dark:text-amber-400'
                            }
                          >
                            {req.method === 'crypto' &&
                            effStatus === 'pending' &&
                            req.gatewayStatus
                              ? mapGatewayStatusLabel(req.gatewayStatus)
                              : effStatus}
                          </span>
                        </td>
                        <td className="px-4 py-3 tabular-nums text-[12px] text-zinc-500 dark:text-zinc-400">
                          {formatAdminDate(req.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            {req.method === 'crypto' && req.paymentId && req.status !== 'confirmed' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleCheckCryptoStatus(req)}
                                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded border border-zinc-300 bg-white px-2 text-[11.5px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-[#19191f] dark:text-zinc-200"
                              >
                                <RefreshCw className={`h-3 w-3 ${isBusy ? 'animate-spin' : ''}`} />
                                <span>Check</span>
                              </button>
                            )}
                            {req.status !== 'confirmed' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleApprove(req)}
                                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded bg-emerald-600 px-2.5 text-[11.5px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                              >
                                {isBusy ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <CheckCircle2 className="h-3 w-3" />
                                )}
                                <span>Approve &amp; Credit</span>
                              </button>
                            )}
                            {req.status === 'pending' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleReject(req)}
                                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded border border-red-300 bg-white px-2 text-[11.5px] font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 dark:border-red-900/60 dark:bg-transparent dark:text-red-400"
                              >
                                <XCircle className="h-3 w-3" />
                                <span>Reject</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-[#111114]">
          {filteredDeposits.length === 0 ? (
            <div className="px-6 py-12 text-center text-[13.5px] text-zinc-500 dark:text-zinc-400">
              No confirmed deposits recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead className="border-b border-zinc-200/80 bg-zinc-50/70 text-[11.5px] font-semibold uppercase tracking-wide text-zinc-500 dark:border-zinc-800/80 dark:bg-[#151519] dark:text-zinc-400">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Week</th>
                    <th className="px-4 py-3">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                  {filteredDeposits.map((dep) => (
                    <tr
                      key={dep.id}
                      className="transition-colors hover:bg-zinc-50/80 dark:hover:bg-[#16161b]"
                    >
                      <td className="px-4 py-3">
                        <p className="font-medium text-zinc-950 dark:text-white">
                          {dep.userDisplay}
                        </p>
                        <p className="font-mono text-[11px] text-zinc-400 dark:text-zinc-500">
                          {dep.ownerId.slice(0, 14)}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-[12.5px] text-zinc-600 dark:text-zinc-300">
                        {dep.source === 'crypto_deposit' ? 'Crypto' : 'Admin Credit'}
                      </td>
                      <td className="px-4 py-3 font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                        +{formatAdminMetricCurrency(dep.amount)}
                      </td>
                      <td className="px-4 py-3 text-[12.5px] font-medium capitalize text-emerald-600 dark:text-emerald-400">
                        {dep.status}
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] text-zinc-500 dark:text-zinc-400">
                        {dep.weekStart}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-[12px] text-zinc-500 dark:text-zinc-400">
                        {formatAdminDate(dep.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

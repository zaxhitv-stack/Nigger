import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Crown,
  Eye,
  Loader2,
  Search,
  Shield,
  ShieldOff,
} from 'lucide-react';
import {
  isBootstrapAdminEmail,
  formatAdminDate,
  formatAdminMetricCurrency,
  type AdminDepositRecord,
  type AdminLeaderboardRecord,
  type AdminUserRecord,
} from '../../lib/admin';
import {
  adminSetUserAdminPrivilege,
  adminUpdateOrderStatus,
  adminUpdateUserWallet,
} from '../../lib/firebase';
import type { CardOrder, OrderStatus } from '../../lib/orders';

interface AdminUsersTabProps {
  currentUserId: string;
  users: AdminUserRecord[];
  orders: CardOrder[];
  onUsersChange: (next: AdminUserRecord[]) => void;
  onOrdersChange: (next: CardOrder[]) => void;
  onDepositSynced: (
    deposit: AdminDepositRecord | null,
    leaderboardEntry: AdminLeaderboardRecord | null
  ) => void;
}

export function AdminUsersTab({
  currentUserId,
  users,
  orders,
  onUsersChange,
  onOrdersChange,
  onDepositSynced,
}: AdminUsersTabProps) {
  const [search, setSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [adminBusyUid, setAdminBusyUid] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [walletMode, setWalletMode] = useState<'deposit' | 'set_balance'>(
    'deposit'
  );
  const [amountInput, setAmountInput] = useState('50.00');
  const [vipInput, setVipInput] = useState(false);
  const [savingWallet, setSavingWallet] = useState(false);

  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [orderBusyId, setOrderBusyId] = useState<string | null>(null);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.username.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q) ||
        (u.email ?? '').toLowerCase().includes(q)
    );
  }, [users, search]);

  const selectedUser = selectedUserId
    ? users.find((u) => u.uid === selectedUserId) ?? null
    : null;

  const selectedUserOrders = useMemo(() => {
    if (!selectedUser) return [];
    return orders.filter((order) => order.ownerId === selectedUser.uid);
  }, [orders, selectedUser]);

  const openUserDetail = (user: AdminUserRecord) => {
    setSelectedUserId(user.uid);
    setWalletMode('deposit');
    setAmountInput('50.00');
    setVipInput(user.isVip);
    setExpandedOrderId(null);
    setError(null);
    setStatusMessage(null);
  };

  const handleToggleAdmin = async (target: AdminUserRecord) => {
    setError(null);
    setStatusMessage(null);
    const isSelfBootstrap =
      target.uid === currentUserId && isBootstrapAdminEmail(target.email);
    if (isSelfBootstrap && target.isAdmin) {
      setError('Bootstrap admin email cannot be revoked from the panel.');
      return;
    }

    const nextGrant = !target.isAdmin;
    setAdminBusyUid(target.uid);
    try {
      await adminSetUserAdminPrivilege({
        targetUid: target.uid,
        grantorUid: currentUserId,
        grantAdmin: nextGrant,
      });
      onUsersChange(
        users.map((u) =>
          u.uid === target.uid ? { ...u, isAdmin: nextGrant } : u
        )
      );
      setStatusMessage(
        nextGrant
          ? `Granted admin privileges to @${target.username}.`
          : `Revoked admin privileges from @${target.username}.`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to update admin privileges.'
      );
    } finally {
      setAdminBusyUid(null);
    }
  };

  const handleSaveWallet = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    setError(null);
    setStatusMessage(null);
    setSavingWallet(true);
    try {
      const result = await adminUpdateUserWallet({
        targetUser: selectedUser,
        mode: walletMode,
        amount: amountInput,
        isVip: vipInput,
      });

      onUsersChange(
        users.map((u) =>
          u.uid === selectedUser.uid
            ? { ...u, balance: result.nextBalance, isVip: vipInput }
            : u
        )
      );
      onDepositSynced(result.depositRecorded, result.syncedLeaderboardEntry);
      setStatusMessage(
        walletMode === 'deposit'
          ? `Credited deposit to @${selectedUser.username} (${formatAdminMetricCurrency(
              result.nextBalance
            )} balance) and updated leaderboard.`
          : `Updated @${selectedUser.username} balance to ${formatAdminMetricCurrency(
              result.nextBalance
            )}.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update user balance.'
      );
    } finally {
      setSavingWallet(false);
    }
  };

  const handleOrderStatusChange = async (
    orderId: string,
    status: OrderStatus
  ) => {
    setError(null);
    setOrderBusyId(orderId);
    try {
      await adminUpdateOrderStatus(orderId, status);
      onOrdersChange(
        orders.map((order) =>
          order.id === orderId ? { ...order, status } : order
        )
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update order status.'
      );
    } finally {
      setOrderBusyId(null);
    }
  };

  if (selectedUser) {
    const isSelfBootstrap =
      selectedUser.uid === currentUserId &&
      isBootstrapAdminEmail(selectedUser.email);

    return (
      <div className="space-y-5">
        <button
          type="button"
          onClick={() => {
            setSelectedUserId(null);
            setError(null);
            setStatusMessage(null);
          }}
          className="inline-flex cursor-pointer items-center gap-1.5 text-[13px] font-medium text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Users</span>
        </button>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
            {error}
          </div>
        )}
        {statusMessage && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
            <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{statusMessage}</span>
          </div>
        )}

        <div className="rounded-xl border border-zinc-200/80 bg-white p-6 dark:border-zinc-800/80 dark:bg-[#111114]">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-200/80 pb-5 dark:border-zinc-800/80">
            <div>
              <h2 className="font-display text-[20px] font-bold tracking-tight text-zinc-950 dark:text-white">
                @{selectedUser.username || 'user'}
              </h2>
              <p className="mt-1 text-[13px] text-zinc-500 dark:text-zinc-400">
                {selectedUser.email ?? 'No recovery email'} ·{' '}
                {selectedUser.isAdmin ? 'Admin' : 'Member'}
                {selectedUser.isVip ? ' · VIP' : ''} · Joined{' '}
                {formatAdminDate(selectedUser.createdAt)}
              </p>
              <p className="mt-1 font-mono text-[11.5px] text-zinc-400 dark:text-zinc-500">
                UID: {selectedUser.uid}
              </p>
            </div>

            <button
              type="button"
              disabled={
                adminBusyUid === selectedUser.uid ||
                (isSelfBootstrap && selectedUser.isAdmin)
              }
              onClick={() => void handleToggleAdmin(selectedUser)}
              className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-3.5 text-[13px] font-semibold disabled:opacity-45 whitespace-nowrap ${
                selectedUser.isAdmin
                  ? 'border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800/70 dark:text-rose-300 dark:hover:bg-rose-950/40'
                  : 'border-zinc-200 text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-[#1e1e24]'
              }`}
            >
              {selectedUser.isAdmin ? (
                <>
                  <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Revoke Admin</span>
                </>
              ) : (
                <>
                  <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Make Admin</span>
                </>
              )}
            </button>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <div>
              <p className="text-[11.5px] font-medium uppercase tracking-wide text-zinc-400 dark:text-zinc-500">
                Wallet Balance
              </p>
              <p className="mt-1 font-display text-[22px] font-bold tabular-nums text-zinc-950 dark:text-white">
                {formatAdminMetricCurrency(selectedUser.balance)}
              </p>
            </div>
            <div>
              <p className="text-[11.5px] font-medium uppercase tracking-wide text-zinc-400 dark:text-zinc-500">
                Orders Placed
              </p>
              <p className="mt-1 font-display text-[22px] font-bold tabular-nums text-zinc-950 dark:text-white">
                {selectedUser.orderCount}
              </p>
            </div>
            <div>
              <p className="text-[11.5px] font-medium uppercase tracking-wide text-zinc-400 dark:text-zinc-500">
                Total Spent
              </p>
              <p className="mt-1 font-display text-[22px] font-bold tabular-nums text-zinc-950 dark:text-white">
                {formatAdminMetricCurrency(selectedUser.totalSpent)}
              </p>
            </div>
          </div>

          <form
            onSubmit={handleSaveWallet}
            className="mt-6 space-y-4 border-t border-zinc-200/80 pt-5 dark:border-zinc-800/80"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-[14.5px] font-semibold text-zinc-950 dark:text-white">
                Adjust Wallet & VIP Status
              </h3>
              <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-1 dark:border-zinc-800 dark:bg-[#18181d]">
                <button
                  type="button"
                  onClick={() => {
                    setWalletMode('deposit');
                    setAmountInput('50.00');
                  }}
                  className={`h-8 cursor-pointer rounded-md px-3 text-[12px] font-semibold transition-colors whitespace-nowrap ${
                    walletMode === 'deposit'
                      ? 'bg-rose-700 text-white dark:bg-rose-600'
                      : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
                  }`}
                >
                  Credit Deposit (+$)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWalletMode('set_balance');
                    setAmountInput(selectedUser.balance.toFixed(2));
                  }}
                  className={`h-8 cursor-pointer rounded-md px-3 text-[12px] font-semibold transition-colors whitespace-nowrap ${
                    walletMode === 'set_balance'
                      ? 'bg-rose-700 text-white dark:bg-rose-600'
                      : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
                  }`}
                >
                  Set Exact Balance
                </button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-[200px_auto_1fr] sm:items-center">
              <input
                type="number"
                step="0.01"
                min={walletMode === 'deposit' ? '0.01' : '0'}
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                aria-label={
                  walletMode === 'deposit'
                    ? 'Deposit amount in USD'
                    : 'New exact balance in USD'
                }
                className="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13.5px] tabular-nums text-zinc-950 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-[#18181c] dark:text-white"
              />

              <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-zinc-700 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={vipInput}
                  onChange={(e) => setVipInput(e.target.checked)}
                  className="h-4 w-4 accent-rose-600"
                />
                <Crown className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                <span>VIP Status</span>
              </label>

              <div className="flex sm:justify-end">
                <button
                  type="submit"
                  disabled={savingWallet}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-rose-700 px-4 text-[13px] font-semibold text-white hover:bg-rose-600 disabled:opacity-60 whitespace-nowrap"
                >
                  {savingWallet && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  )}
                  <span>
                    {walletMode === 'deposit' ? 'Credit & Sync' : 'Save Balance'}
                  </span>
                </button>
              </div>
            </div>
            <p className="text-[12px] text-zinc-500 dark:text-zinc-400">
              {walletMode === 'deposit'
                ? 'Adds funds, records a confirmed deposit, and syncs the Weekly Leaderboard.'
                : 'Sets the exact wallet balance without logging a new weekly deposit.'}
            </p>
          </form>
        </div>

        {/* Past Orders */}
        <div className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-[#111114]">
          <div className="border-b border-zinc-200/80 px-5 py-3.5 dark:border-zinc-800/80">
            <h3 className="font-display text-[14px] font-semibold text-zinc-950 dark:text-white">
              Past Orders ({selectedUserOrders.length})
            </h3>
          </div>
          {selectedUserOrders.length === 0 ? (
            <div className="px-6 py-10 text-center text-[13px] text-zinc-500 dark:text-zinc-400">
              No orders placed by this user yet.
            </div>
          ) : (
            <ul className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
              {selectedUserOrders.map((order) => {
                const isExpanded = expandedOrderId === order.id;
                return (
                  <li key={order.id} className="px-5 py-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-display text-[13.5px] font-semibold text-zinc-950 dark:text-white">
                          {order.baseName || 'Card Order'}
                        </p>
                        <p className="mt-0.5 text-[12px] text-zinc-500 tabular-nums dark:text-zinc-400">
                          #{order.id.slice(0, 12)} · {formatAdminDate(order.createdAt)} ·{' '}
                          {order.refundPolicy}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold tabular-nums text-[13px] text-zinc-950 dark:text-white">
                          {order.quantity} cards ·{' '}
                          {formatAdminMetricCurrency(order.totalAmount)}
                        </span>
                        <select
                          value={order.status}
                          disabled={orderBusyId === order.id}
                          onChange={(e) =>
                            void handleOrderStatusChange(
                              order.id,
                              e.target.value as OrderStatus
                            )
                          }
                          aria-label={`Status for order ${order.id}`}
                          className="h-8 rounded-md border border-zinc-200 bg-zinc-50 px-2 text-[12px] font-medium text-zinc-900 dark:border-zinc-700 dark:bg-[#18181c] dark:text-zinc-100"
                        >
                          <option value="Completed">Completed</option>
                          <option value="Pending">Pending</option>
                          <option value="Refunded">Refunded</option>
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedOrderId(isExpanded ? null : order.id)
                          }
                          className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md border border-zinc-200 px-2.5 text-[12px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-[#1e1e24]"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{isExpanded ? 'Hide' : 'Cards'}</span>
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="mt-3 border-t border-zinc-200/70 pt-3 font-mono text-[12px] text-zinc-700 dark:border-zinc-800/70 dark:text-zinc-300">
                        {order.cards.length === 0 ? (
                          <p className="text-zinc-500 dark:text-zinc-400">
                            BINs: {order.bins.join(', ') || 'None recorded'}
                          </p>
                        ) : (
                          <ul className="space-y-1.5">
                            {order.cards.map((card, idx) => (
                              <li key={`${order.id}-${idx}`} className="break-all">
                                {card.cardNumber} | {card.expiry} | {card.cvv} |{' '}
                                {card.name} | {card.city} {card.state} {card.zip}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-md">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by username, email, or UID..."
            className="h-10 w-full rounded-lg border border-zinc-200 bg-white pr-3 pl-10 text-[13px] text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-[#111114] dark:text-white dark:focus:border-zinc-600"
          />
        </div>
        <p className="text-[12.5px] tabular-nums text-zinc-500 dark:text-zinc-400">
          {filteredUsers.length} user{filteredUsers.length === 1 ? '' : 's'}
        </p>
      </div>

      <div className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-[#111114]">
        {filteredUsers.length === 0 ? (
          <div className="px-6 py-12 text-center text-[13.5px] text-zinc-500 dark:text-zinc-400">
            No matching users found.
          </div>
        ) : (
          <ul className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
            {filteredUsers.map((user) => (
              <li key={user.uid}>
                <button
                  type="button"
                  onClick={() => openUserDetail(user)}
                  className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-zinc-50 dark:hover:bg-[#16161b]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-semibold text-zinc-950 dark:text-white">
                      @{user.username || 'user'}
                      {user.isAdmin && (
                        <span className="ml-2 text-[11.5px] font-medium text-rose-600 dark:text-rose-400">
                          Admin
                        </span>
                      )}
                      {user.isVip && (
                        <span className="ml-2 text-[11.5px] font-medium text-amber-600 dark:text-amber-400">
                          VIP
                        </span>
                      )}
                    </p>
                    <p className="truncate text-[12px] text-zinc-500 tabular-nums dark:text-zinc-400">
                      {user.email ?? user.uid.slice(0, 14)} · {user.orderCount}{' '}
                      {user.orderCount === 1 ? 'order' : 'orders'} · Joined{' '}
                      {formatAdminDate(user.createdAt)}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    <span className="font-display text-[14px] font-bold tabular-nums text-zinc-950 dark:text-white">
                      {formatAdminMetricCurrency(user.balance)}
                    </span>
                    <ChevronRight
                      className="h-4 w-4 text-zinc-400 dark:text-zinc-500"
                      aria-hidden="true"
                    />
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

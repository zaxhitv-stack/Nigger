import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Loader2,
  RotateCcw,
  Search,
} from 'lucide-react';
import {
  formatAdminDate,
  formatAdminMetricCurrency,
  type AdminUserRecord,
} from '../../lib/admin';
import { adminRefundOrderToBalance } from '../../lib/adminFirebase';
import { adminUpdateOrderStatus } from '../../lib/firebase';
import type { CardOrder, OrderStatus } from '../../lib/orders';

interface AdminOrdersTabProps {
  orders: CardOrder[];
  users: AdminUserRecord[];
  onChange: (next: CardOrder[]) => void;
  onUsersChange: (next: AdminUserRecord[]) => void;
}

export function AdminOrdersTab({
  orders,
  users,
  onChange,
  onUsersChange,
}: AdminOrdersTabProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | OrderStatus>('All');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refunding, setRefunding] = useState(false);
  const [confirmRefund, setConfirmRefund] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const userById = useMemo(() => {
    const map = new Map<string, AdminUserRecord>();
    for (const u of users) map.set(u.uid, u);
    return map;
  }, [users]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== 'All' && order.status !== statusFilter) return false;
      if (!q) return true;
      const owner = userById.get(order.ownerId);
      const haystack = [
        order.id,
        order.baseName,
        order.ownerId,
        order.status,
        owner?.username ?? '',
        owner?.email ?? '',
        ...order.bins,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [orders, search, statusFilter, userById]);

  const selectedOrder = selectedOrderId
    ? orders.find((o) => o.id === selectedOrderId) ?? null
    : null;

  const handleStatusChange = async (orderId: string, status: OrderStatus) => {
    setError(null);
    setMessage(null);
    setBusyId(orderId);
    try {
      await adminUpdateOrderStatus(orderId, status);
      onChange(
        orders.map((item) => (item.id === orderId ? { ...item, status } : item))
      );
      setMessage(`Order status updated to ${status}.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update order status.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleRefundToBalance = async (order: CardOrder) => {
    setError(null);
    setMessage(null);
    setRefunding(true);
    try {
      const { nextBalance } = await adminRefundOrderToBalance({
        orderId: order.id,
        ownerId: order.ownerId,
        amount: order.totalAmount,
      });
      onChange(
        orders.map((item) =>
          item.id === order.id ? { ...item, status: 'Refunded' } : item
        )
      );
      onUsersChange(
        users.map((u) =>
          u.uid === order.ownerId ? { ...u, balance: nextBalance } : u
        )
      );
      setConfirmRefund(false);
      setMessage(
        `Refunded ${formatAdminMetricCurrency(order.totalAmount)} to user wallet (new balance ${formatAdminMetricCurrency(nextBalance)}).`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to refund order to balance.'
      );
    } finally {
      setRefunding(false);
    }
  };

  const statusTextClass = (status: OrderStatus) => {
    if (status === 'Completed') return 'text-emerald-600 dark:text-emerald-400';
    if (status === 'Pending') return 'text-amber-600 dark:text-amber-400';
    return 'text-rose-600 dark:text-rose-400';
  };

  if (selectedOrder) {
    const owner = userById.get(selectedOrder.ownerId);
    return (
      <div className="space-y-5">
        <button
          type="button"
          onClick={() => {
            setSelectedOrderId(null);
            setConfirmRefund(false);
            setError(null);
            setMessage(null);
          }}
          className="inline-flex cursor-pointer items-center gap-1.5 text-[13px] font-medium text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Orders</span>
        </button>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
            {error}
          </div>
        )}
        {message && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
            <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{message}</span>
          </div>
        )}

        <div className="rounded-xl border border-zinc-200/80 bg-white p-6 dark:border-zinc-800/80 dark:bg-[#111114]">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-200/80 pb-5 dark:border-zinc-800/80">
            <div>
              <p className="font-mono text-[12px] text-zinc-500 dark:text-zinc-400">
                Order #{selectedOrder.id}
              </p>
              <h2 className="mt-1 font-display text-[20px] font-bold tracking-tight text-zinc-950 dark:text-white">
                {selectedOrder.baseName || 'Card Order'}
              </h2>
              <p className="mt-1 text-[13px] text-zinc-500 tabular-nums dark:text-zinc-400">
                @{owner?.username ?? 'user'}
                {owner?.email ? ` · ${owner.email}` : ''} ·{' '}
                {formatAdminDate(selectedOrder.createdAt)}
              </p>
            </div>
            <div className="text-right">
              <p className="font-display text-[24px] font-bold tabular-nums text-zinc-950 dark:text-white">
                {formatAdminMetricCurrency(selectedOrder.totalAmount)}
              </p>
              <p
                className={`mt-0.5 text-[12.5px] font-semibold ${statusTextClass(
                  selectedOrder.status
                )}`}
              >
                {selectedOrder.status}
              </p>
            </div>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-[11.5px] font-medium uppercase tracking-wide text-zinc-400 dark:text-zinc-500">
                Quantity
              </p>
              <p className="mt-1 text-[14px] font-semibold tabular-nums text-zinc-950 dark:text-white">
                {selectedOrder.quantity} cards
              </p>
            </div>
            <div>
              <p className="text-[11.5px] font-medium uppercase tracking-wide text-zinc-400 dark:text-zinc-500">
                Price / Card
              </p>
              <p className="mt-1 text-[14px] font-semibold tabular-nums text-zinc-950 dark:text-white">
                {formatAdminMetricCurrency(selectedOrder.pricePerCard)}
              </p>
            </div>
            <div>
              <p className="text-[11.5px] font-medium uppercase tracking-wide text-zinc-400 dark:text-zinc-500">
                Policy
              </p>
              <p className="mt-1 text-[14px] font-semibold text-zinc-950 dark:text-white">
                {selectedOrder.refundPolicy}
              </p>
            </div>
            <div>
              <p className="text-[11.5px] font-medium uppercase tracking-wide text-zinc-400 dark:text-zinc-500">
                Owner UID
              </p>
              <p className="mt-1 truncate font-mono text-[12px] text-zinc-700 dark:text-zinc-300">
                {selectedOrder.ownerId}
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-zinc-200/80 pt-5 dark:border-zinc-800/80">
            <label
              htmlFor="admin-order-detail-status"
              className="text-[12.5px] font-medium text-zinc-500 dark:text-zinc-400"
            >
              Update Status
            </label>
            <select
              id="admin-order-detail-status"
              value={selectedOrder.status}
              disabled={busyId === selectedOrder.id}
              onChange={(e) =>
                void handleStatusChange(
                  selectedOrder.id,
                  e.target.value as OrderStatus
                )
              }
              className="h-9 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] font-medium text-zinc-950 dark:border-zinc-700 dark:bg-[#18181c] dark:text-white"
            >
              <option value="Completed">Completed</option>
              <option value="Pending">Pending</option>
              <option value="Refunded">Refunded</option>
            </select>

            {selectedOrder.status !== 'Refunded' && !confirmRefund && (
              <button
                type="button"
                onClick={() => setConfirmRefund(true)}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3.5 text-[13px] font-semibold text-rose-700 hover:bg-rose-100 whitespace-nowrap dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-900/50"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Refund to Balance</span>
              </button>
            )}

            {confirmRefund && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[12.5px] text-zinc-600 dark:text-zinc-300">
                  Credit {formatAdminMetricCurrency(selectedOrder.totalAmount)} back?
                </span>
                <button
                  type="button"
                  disabled={refunding}
                  onClick={() => void handleRefundToBalance(selectedOrder)}
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md bg-rose-600 px-3 text-[12px] font-semibold text-white hover:bg-rose-500 disabled:opacity-50 whitespace-nowrap"
                >
                  {refunding && <Loader2 className="h-3 w-3 animate-spin" />}
                  <span>Confirm Refund</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRefund(false)}
                  className="h-8 cursor-pointer rounded-md border border-zinc-200 px-2.5 text-[12px] font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-[#1e1e24]"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800/80 dark:bg-[#111114]">
          <h3 className="font-display text-[14px] font-semibold text-zinc-950 dark:text-white">
            Delivered Items ({selectedOrder.cards.length})
          </h3>
          {selectedOrder.cards.length === 0 ? (
            <p className="mt-3 text-[13px] text-zinc-500 dark:text-zinc-400">
              BINs: {selectedOrder.bins.join(', ') || 'None recorded'}
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-zinc-200/70 font-mono text-[12px] text-zinc-700 dark:divide-zinc-800/70 dark:text-zinc-300">
              {selectedOrder.cards.map((card, idx) => (
                <li key={`${selectedOrder.id}-${idx}`} className="py-2.5 break-all">
                  {card.cardNumber} | {card.expiry} | {card.cvv} | {card.name} |{' '}
                  {card.city} {card.state} {card.zip}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="relative w-full">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400"
          aria-hidden="true"
        />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by order ID, username, base, or BIN..."
          className="h-10 w-full rounded-lg border border-zinc-200 bg-white pr-3 pl-10 text-[13px] text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-[#111114] dark:text-white dark:focus:border-zinc-600"
        />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(['All', 'Pending', 'Completed', 'Refunded'] as const).map((status) => {
          const active = statusFilter === status;
          return (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`h-8 cursor-pointer rounded-md px-3 text-[12.5px] font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-rose-700 text-white dark:bg-rose-600'
                  : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-400 dark:hover:bg-[#18181d] dark:hover:text-zinc-200'
              }`}
            >
              {status}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-[#111114]">
        <div className="flex items-center justify-between border-b border-zinc-200/80 px-4 py-2.5 text-[11.5px] font-medium text-zinc-500 dark:border-zinc-800/80 dark:text-zinc-400">
          <div className="flex items-center gap-6">
            <span className="w-16">$</span>
            <span>Order / Customer</span>
          </div>
          <span>Status</span>
        </div>

        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center text-[13.5px] text-zinc-500 dark:text-zinc-400">
            No orders match your filter.
          </div>
        ) : (
          <ul className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
            {filtered.map((order) => {
              const owner = userById.get(order.ownerId);
              return (
                <li key={order.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedOrderId(order.id);
                      setConfirmRefund(false);
                      setError(null);
                      setMessage(null);
                    }}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 px-4 py-3 text-left transition-colors hover:bg-zinc-50 dark:hover:bg-[#16161b]"
                  >
                    <div className="flex min-w-0 items-center gap-6">
                      <span className="w-16 shrink-0 font-display text-[13.5px] font-bold tabular-nums text-zinc-950 dark:text-white">
                        {formatAdminMetricCurrency(order.totalAmount)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold text-zinc-950 dark:text-white">
                          @{owner?.username ?? 'user'}{' '}
                          <span className="font-mono text-[12px] font-normal text-zinc-500 dark:text-zinc-400">
                            {order.id.slice(0, 12)}
                          </span>
                        </p>
                        <p className="truncate text-[12px] text-zinc-500 tabular-nums dark:text-zinc-400">
                          {order.baseName || 'Card Order'} · {order.quantity} cards ·{' '}
                          {formatAdminDate(order.createdAt)}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`text-[12.5px] font-semibold ${statusTextClass(
                          order.status
                        )}`}
                      >
                        {order.status}
                      </span>
                      <ChevronRight
                        className="h-4 w-4 text-zinc-400 dark:text-zinc-500"
                        aria-hidden="true"
                      />
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

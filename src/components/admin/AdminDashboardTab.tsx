import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  DollarSign,
  Loader2,
  Package,
  ShoppingBag,
  Users,
  X,
} from 'lucide-react';
import {
  formatAdminDate,
  formatAdminMetricCurrency,
  type AdminTabId,
  type AdminUserRecord,
} from '../../lib/admin';
import type { CardBase, CardListing } from '../../lib/buyCards';
import type { CardOrder } from '../../lib/orders';
import type { SupportTicket } from '../../lib/tickets';

interface AdminDashboardTabProps {
  users: AdminUserRecord[];
  orders: CardOrder[];
  cards: CardListing[];
  bases: CardBase[];
  tickets: SupportTicket[];
  onNavigate: (tab: AdminTabId) => void;
  onClearInventory: () => Promise<void>;
}

export function AdminDashboardTab({
  users,
  orders,
  cards,
  bases,
  tickets,
  onNavigate,
  onClearInventory,
}: AdminDashboardTabProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [clearing, setClearing] = useState(false);
  const [clearError, setClearError] = useState<string | null>(null);
  const [clearSuccess, setClearSuccess] = useState<string | null>(null);

  const totalSales = orders
    .filter((o) => o.status !== 'Refunded')
    .reduce((sum, o) => sum + o.totalAmount, 0);
  const pendingOrdersCount = orders.filter((o) => o.status === 'Pending').length;
  const availableCards = cards.filter((c) => c.status === 'available');
  const stockWorth = availableCards.reduce((sum, c) => sum + c.pricePerCard, 0);
  const openTickets = tickets.filter((t) => t.status === 'open');

  const kpis = [
    {
      label: 'Total Users',
      value: String(users.length),
      tab: 'users' as AdminTabId,
      icon: Users,
    },
    {
      label: 'Total Orders',
      value: String(orders.length),
      tab: 'orders' as AdminTabId,
      icon: ShoppingBag,
    },
    {
      label: 'Total Sales',
      value: formatAdminMetricCurrency(totalSales),
      tab: 'orders' as AdminTabId,
      icon: DollarSign,
    },
    {
      label: 'Pending Orders',
      value: String(pendingOrdersCount),
      tab: 'orders' as AdminTabId,
      icon: Clock,
    },
    {
      label: 'Stock Worth',
      value: formatAdminMetricCurrency(stockWorth),
      tab: 'inventory' as AdminTabId,
      icon: Package,
    },
  ];

  const handleConfirmClear = async () => {
    if (confirmText.trim().toUpperCase() !== 'CLEAR') return;
    setClearError(null);
    setClearSuccess(null);
    setClearing(true);
    try {
      await onClearInventory();
      setConfirmOpen(false);
      setConfirmText('');
      setClearSuccess('Cleared all card inventory listings and bases.');
    } catch (err) {
      setClearError(
        err instanceof Error ? err.message : 'Unable to clear inventory.'
      );
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => onNavigate(item.tab)}
              className="flex cursor-pointer items-center justify-between rounded-xl border border-zinc-200/80 bg-white px-5 py-4 text-left transition-colors hover:border-zinc-300 hover:bg-zinc-50/80 dark:border-zinc-800/80 dark:bg-[#111114] dark:hover:border-zinc-700 dark:hover:bg-[#16161b]"
            >
              <div>
                <p className="text-[12px] font-medium text-zinc-500 dark:text-zinc-400">
                  {item.label}
                </p>
                <p className="mt-1 font-display text-[22px] font-bold tracking-tight tabular-nums text-zinc-950 dark:text-white">
                  {item.value}
                </p>
              </div>
              <Icon
                className="h-5 w-5 shrink-0 text-rose-600/85 dark:text-rose-400/85"
                aria-hidden="true"
              />
            </button>
          );
        })}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800/80 dark:bg-[#111114]">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[14.5px] font-semibold text-zinc-950 dark:text-white">
              Recent Orders
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="inline-flex cursor-pointer items-center gap-1 text-[12.5px] font-medium text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
            >
              <span>View all</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          {orders.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-zinc-500 dark:text-zinc-400">
              No orders recorded yet.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
              {orders.slice(0, 5).map((order) => (
                <li
                  key={order.id}
                  className="flex items-center justify-between py-2.5 text-[13px]"
                >
                  <div className="min-w-0 pr-3">
                    <p className="truncate font-medium text-zinc-950 dark:text-white">
                      {order.baseName || order.id}
                    </p>
                    <p className="truncate text-[12px] text-zinc-500 tabular-nums dark:text-zinc-400">
                      {order.quantity} cards · {order.status} ·{' '}
                      {formatAdminDate(order.createdAt)}
                    </p>
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums text-zinc-950 dark:text-white">
                    {formatAdminMetricCurrency(order.totalAmount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800/80 dark:bg-[#111114]">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[14.5px] font-semibold text-zinc-950 dark:text-white">
              Open Support Queue
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('tickets')}
              className="inline-flex cursor-pointer items-center gap-1 text-[12.5px] font-medium text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
            >
              <span>Open desk</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          {openTickets.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-zinc-500 dark:text-zinc-400">
              No open support tickets right now.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
              {openTickets.slice(0, 5).map((ticket) => (
                <li
                  key={ticket.id}
                  className="flex items-center justify-between py-2.5 text-[13px]"
                >
                  <div className="min-w-0 pr-3">
                    <p className="truncate font-medium text-zinc-950 dark:text-white">
                      {ticket.subject}
                    </p>
                    <p className="truncate text-[12px] text-zinc-500 dark:text-zinc-400">
                      {ticket.issueType} · {ticket.messageCount} messages
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('tickets')}
                    className="shrink-0 cursor-pointer rounded-md border border-zinc-200 px-2.5 py-1 text-[12px] font-medium text-zinc-700 hover:bg-zinc-100 whitespace-nowrap dark:border-zinc-800 dark:text-zinc-200 dark:hover:bg-[#1e1e24]"
                  >
                    Reply
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Danger Zone */}
      <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-5 dark:border-rose-900/50 dark:bg-[#140d10]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-[14.5px] font-semibold text-rose-700 dark:text-rose-400">
              Danger Zone
            </h2>
            <p className="mt-1 text-[13px] text-zinc-600 dark:text-zinc-400">
              Permanently remove all card inventory listings ({cards.length}) and
              bases ({bases.length}). Orders and user balances remain untouched.
            </p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={cards.length === 0 && bases.length === 0}
            onClick={() => {
              setClearError(null);
              setConfirmText('');
              setConfirmOpen(true);
            }}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-600/10 px-3.5 text-[13px] font-semibold text-rose-700 transition-colors hover:bg-rose-600/20 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap dark:border-rose-800/80 dark:bg-rose-950/60 dark:text-rose-300 dark:hover:bg-rose-900/60"
          >
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear Card Inventory</span>
          </button>
          {clearSuccess && (
            <span className="text-[12.5px] font-medium text-emerald-700 dark:text-emerald-400">
              {clearSuccess}
            </span>
          )}
        </div>
      </div>

      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm clearing card inventory"
        >
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-[#111114]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-[17px] font-bold text-rose-700 dark:text-rose-400">
                  Clear Card Inventory
                </h3>
                <p className="mt-1 text-[13px] text-zinc-600 dark:text-zinc-400">
                  This deletes <strong className="tabular-nums">{cards.length}</strong>{' '}
                  card listings and <strong className="tabular-nums">{bases.length}</strong>{' '}
                  bases permanently. Type <span className="font-mono font-semibold">CLEAR</span> to confirm.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                aria-label="Close confirmation dialog"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <input
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="Type CLEAR"
              className="mt-4 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono text-[13.5px] uppercase text-zinc-950 focus:border-rose-500 focus:outline-none dark:border-zinc-800 dark:bg-[#18181c] dark:text-white"
            />
            {clearError && (
              <p className="mt-2 text-[12.5px] font-medium text-red-600 dark:text-red-400">
                {clearError}
              </p>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="h-9 cursor-pointer rounded-lg border border-zinc-200 px-4 text-[13px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-[#1c1c22]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={clearing || confirmText.trim().toUpperCase() !== 'CLEAR'}
                onClick={() => void handleConfirmClear()}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-rose-600 px-4 text-[13px] font-semibold text-white hover:bg-rose-500 disabled:opacity-45 whitespace-nowrap"
              >
                {clearing && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                <span>Delete Inventory</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

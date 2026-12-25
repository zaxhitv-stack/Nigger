import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  Eye,
  MoreVertical,
  Search,
  ShoppingCart,
} from 'lucide-react';
import {
  formatCurrency,
  type DashboardSectionId,
} from '../../lib/dashboardNav';
import {
  loadUserOrders,
  loadUserRefundCheckTimestamps,
} from '../../lib/firebase';
import {
  DEFAULT_COLUMN_VISIBILITY,
  ORDER_COLUMNS,
  computeRefundCheckSummary,
  filterAndSortOrders,
  formatOrdersExportText,
  formatSingleOrderExportText,
  type CardOrder,
  type OrderColumnId,
} from '../../lib/orders';
import type { RoutePath } from '../../lib/validation';
import { OrderDetailsModal } from './OrderDetailsModal';

interface OrdersPageProps {
  userId: string;
  onSelectSection: (section: DashboardSectionId) => void;
  onNavigateLegal: (path: Extract<RoutePath, '/auth/terms' | '/auth/tos'>) => void;
}

function formatTableDateTime(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '—';
  return new Date(ts).toLocaleString('en-US', {
    month: 'numeric',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });
}

function downloadTextFile(filename: string, text: string) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function OrdersPage({
  userId,
  onSelectSection,
  onNavigateLegal,
}: OrdersPageProps) {
  const [orders, setOrders] = useState<CardOrder[]>([]);
  const [refundTimestamps, setRefundTimestamps] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<string>>(
    () => new Set()
  );
  const [columnVisibility, setColumnVisibility] = useState<
    Record<OrderColumnId, boolean>
  >(DEFAULT_COLUMN_VISIBILITY);
  const [columnsMenuOpen, setColumnsMenuOpen] = useState(false);
  const [openActionOrderId, setOpenActionOrderId] = useState<string | null>(
    null
  );
  const [activeModalOrder, setActiveModalOrder] = useState<CardOrder | null>(
    null
  );
  const [copiedNoticeId, setCopiedNoticeId] = useState<string | null>(null);

  const columnsMenuRef = useRef<HTMLDivElement | null>(null);
  const actionMenuRef = useRef<HTMLDivElement | null>(null);

  const fetchOrdersData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [orderRows, checkRows] = await Promise.all([
        loadUserOrders(userId),
        loadUserRefundCheckTimestamps(userId),
      ]);
      setOrders(orderRows);
      setRefundTimestamps(checkRows);
    } catch {
      setError('Unable to load your order history right now.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void fetchOrdersData();
  }, [fetchOrdersData]);

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (
        columnsMenuOpen &&
        columnsMenuRef.current &&
        !columnsMenuRef.current.contains(e.target as Node)
      ) {
        setColumnsMenuOpen(false);
      }
      if (
        openActionOrderId &&
        actionMenuRef.current &&
        !actionMenuRef.current.contains(e.target as Node)
      ) {
        setOpenActionOrderId(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setColumnsMenuOpen(false);
        setOpenActionOrderId(null);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [columnsMenuOpen, openActionOrderId]);

  const filteredOrders = useMemo(
    () => filterAndSortOrders(orders, searchQuery),
    [orders, searchQuery]
  );

  const refundSummary = useMemo(
    () => computeRefundCheckSummary(refundTimestamps),
    [refundTimestamps]
  );

  const allFilteredSelected =
    filteredOrders.length > 0 &&
    filteredOrders.every((order) => selectedOrderIds.has(order.id));

  const visibleColumnsCount = useMemo(() => {
    return (
      1 +
      ORDER_COLUMNS.filter((col) => columnVisibility[col.id]).length
    );
  }, [columnVisibility]);

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedOrderIds(new Set());
      return;
    }
    setSelectedOrderIds(new Set(filteredOrders.map((order) => order.id)));
  };

  const toggleSelectOne = (orderId: string) => {
    setSelectedOrderIds((prev) => {
      const next = new Set(prev);
      if (next.has(orderId)) {
        next.delete(orderId);
      } else {
        next.add(orderId);
      }
      return next;
    });
  };

  const toggleColumn = (columnId: OrderColumnId) => {
    setColumnVisibility((prev) => ({
      ...prev,
      [columnId]: !prev[columnId],
    }));
  };

  const handleExportCards = () => {
    const targetOrders =
      selectedOrderIds.size > 0
        ? filteredOrders.filter((order) => selectedOrderIds.has(order.id))
        : filteredOrders;
    const content = formatOrdersExportText(targetOrders);
    if (!content) return;
    downloadTextFile(
      selectedOrderIds.size > 0 ? 'selected-cards.txt' : 'all-orders-cards.txt',
      content
    );
  };

  const handleCopyOrderId = async (orderId: string) => {
    try {
      await navigator.clipboard.writeText(orderId);
      setCopiedNoticeId(orderId);
      window.setTimeout(() => {
        setCopiedNoticeId((prev) => (prev === orderId ? null : prev));
      }, 1500);
    } catch {
      // Clipboard unavailable
    } finally {
      setOpenActionOrderId(null);
    }
  };

  const exportableOrdersCount =
    selectedOrderIds.size > 0
      ? filteredOrders.filter(
          (order) => selectedOrderIds.has(order.id) && order.cards.length > 0
        ).length
      : filteredOrders.filter((order) => order.cards.length > 0).length;

  return (
    <div className="mx-auto flex min-h-[calc(100vh-56px)] w-full flex-col justify-between px-4 py-6 sm:px-6 lg:px-7">
      <div>
        {/* Page Header */}
        <div>
          <h1 className="font-display text-[26px] font-bold tracking-tight text-zinc-950 dark:text-white">
            My Orders
          </h1>
          <p className="mt-1 text-[13.5px] text-zinc-500 dark:text-zinc-400">
            View your purchase history
          </p>
        </div>

        {/* Refund Checks Status Bar */}
        <section
          aria-label="Refund checks"
          className="mt-5 rounded-xl border border-zinc-200/80 bg-white px-5 py-3.5 dark:border-zinc-800/80 dark:bg-[#111114]"
        >
          <p className="text-[13px] font-semibold text-zinc-950 dark:text-white">
            Refund checks
          </p>
          <p className="mt-0.5 text-[12.5px] tabular-nums text-zinc-500 dark:text-zinc-400">
            {refundSummary.leftNow} left now · {refundSummary.usedToday} of{' '}
            {refundSummary.dailyLimit} used today · {refundSummary.usedThisMonth}{' '}
            of {refundSummary.monthlyLimit} used this month
          </p>
        </section>

        {/* Search + Export Toolbar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:w-[280px]">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <label htmlFor="orders-search-input" className="sr-only">
              Search orders
            </label>
            <input
              id="orders-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search orders..."
              className="h-9 w-full rounded-lg border border-zinc-200 bg-white pr-3 pl-9 text-[13px] text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-zinc-600"
            />
          </div>

          <button
            type="button"
            onClick={handleExportCards}
            disabled={exportableOrdersCount === 0}
            className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3.5 text-[13px] font-semibold text-zinc-900 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-100 dark:hover:bg-[#1d1d22]"
          >
            <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {selectedOrderIds.size > 0
                ? `Export Selected (${selectedOrderIds.size})`
                : 'Export All Cards'}
            </span>
          </button>
        </div>

        {/* Column Visibility Control */}
        <div ref={columnsMenuRef} className="relative mt-3.5 inline-block">
          <p className="mb-1 text-[11.5px] font-medium text-zinc-700 dark:text-zinc-300">
            Column Visibility
          </p>
          <button
            type="button"
            onClick={() => setColumnsMenuOpen((prev) => !prev)}
            aria-expanded={columnsMenuOpen}
            aria-haspopup="menu"
            className="inline-flex h-8.5 cursor-pointer items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 text-[12.5px] font-semibold text-zinc-900 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-100 dark:hover:bg-[#1d1d22]"
          >
            <span>Columns</span>
            <ChevronDown className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
          </button>

          {columnsMenuOpen && (
            <div
              role="menu"
              aria-label="Column visibility options"
              className="absolute top-[calc(100%+6px)] left-0 z-30 w-44 rounded-lg border border-zinc-200 bg-white p-1.5 shadow-xl shadow-black/10 dark:border-zinc-800 dark:bg-[#141417] dark:shadow-black/50"
            >
              {ORDER_COLUMNS.map((col) => {
                const checked = columnVisibility[col.id];
                return (
                  <button
                    key={col.id}
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={checked}
                    onClick={() => toggleColumn(col.id)}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[12.5px] font-medium text-zinc-800 transition-colors hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-[#1f1f24]"
                  >
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                      {checked && (
                        <Check className="h-3.5 w-3.5 text-zinc-950 dark:text-white" aria-hidden="true" />
                      )}
                    </span>
                    <span>{col.menuLabel}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Orders Table */}
        <section
          aria-label="Orders history"
          className="mt-3 overflow-hidden rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-[#111114]"
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left">
              <thead>
                <tr className="border-b border-zinc-200/80 text-[12.5px] font-medium text-zinc-500 dark:border-zinc-800/80 dark:text-zinc-400">
                  <th scope="col" className="w-10 py-3 pr-2 pl-4">
                    <input
                      type="checkbox"
                      aria-label="Select all orders"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAll}
                      className="h-3.5 w-3.5 cursor-pointer rounded border-zinc-300 bg-transparent accent-zinc-900 dark:border-zinc-700 dark:accent-zinc-200"
                    />
                  </th>
                  {columnVisibility.id && (
                    <th scope="col" className="py-3 pr-4 font-medium">
                      Order ID
                    </th>
                  )}
                  {columnVisibility.baseName && (
                    <th scope="col" className="py-3 pr-4 font-medium">
                      Base Name
                    </th>
                  )}
                  {columnVisibility.quantity && (
                    <th scope="col" className="py-3 pr-4 font-medium">
                      Quantity
                    </th>
                  )}
                  {columnVisibility.bins && (
                    <th scope="col" className="py-3 pr-4 font-medium">
                      BINs
                    </th>
                  )}
                  {columnVisibility.pricePerCard && (
                    <th scope="col" className="py-3 pr-4 font-medium">
                      Price/Card
                    </th>
                  )}
                  {columnVisibility.totalAmount && (
                    <th scope="col" className="py-3 pr-4 font-medium">
                      Total Amount
                    </th>
                  )}
                  {columnVisibility.status && (
                    <th scope="col" className="py-3 pr-4 font-medium">
                      Status
                    </th>
                  )}
                  {columnVisibility.createdAt && (
                    <th scope="col" className="py-3 pr-4 font-medium">
                      Date
                    </th>
                  )}
                  {columnVisibility.actions && (
                    <th scope="col" className="py-3 pr-4 text-right font-medium">
                      Actions
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={visibleColumnsCount}
                      className="py-12 text-center text-[13px] text-zinc-500 dark:text-zinc-400"
                    >
                      Loading orders...
                    </td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td
                      colSpan={visibleColumnsCount}
                      className="py-12 text-center text-[13px] font-medium text-red-600 dark:text-red-400"
                    >
                      {error}
                    </td>
                  </tr>
                ) : filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={visibleColumnsCount} className="px-6 py-14 text-center">
                      <p className="text-[14px] font-semibold text-zinc-800 dark:text-zinc-200">
                        {orders.length === 0
                          ? 'No orders yet'
                          : 'No matching orders found'}
                      </p>
                      <p className="mt-1 text-[12.5px] text-zinc-500 dark:text-zinc-400">
                        {orders.length === 0
                          ? 'When you place an order on rulf.pro, your purchase history and delivered cards will appear here.'
                          : 'Try searching by a different order ID, base name, or BIN.'}
                      </p>
                      {orders.length === 0 && (
                        <button
                          type="button"
                          onClick={() => onSelectSection('buy-cards')}
                          className="mt-4 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
                        >
                          <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Buy Cards</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((order) => {
                    const isChecked = selectedOrderIds.has(order.id);
                    const isActionOpen = openActionOrderId === order.id;

                    return (
                      <tr
                        key={order.id}
                        onClick={() => setActiveModalOrder(order)}
                        className="cursor-pointer border-b border-zinc-200/70 text-[13px] transition-colors last:border-b-0 hover:bg-zinc-50/90 dark:border-zinc-800/70 dark:hover:bg-[#16161b]"
                      >
                        <td
                          className="py-3.5 pr-2 pl-4"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            aria-label={`Select order ${order.id}`}
                            checked={isChecked}
                            onChange={() => toggleSelectOne(order.id)}
                            className="h-3.5 w-3.5 cursor-pointer rounded border-zinc-300 bg-transparent accent-zinc-900 dark:border-zinc-700 dark:accent-zinc-200"
                          />
                        </td>

                        {columnVisibility.id && (
                          <td className="py-3.5 pr-4 font-mono text-[12px] text-zinc-700 dark:text-zinc-300">
                            {order.id}
                          </td>
                        )}

                        {columnVisibility.baseName && (
                          <td className="py-3.5 pr-4 font-medium text-zinc-950 dark:text-white">
                            {order.baseName}
                          </td>
                        )}

                        {columnVisibility.quantity && (
                          <td className="py-3.5 pr-4 tabular-nums text-zinc-700 dark:text-zinc-300">
                            {order.quantity} cards
                          </td>
                        )}

                        {columnVisibility.bins && (
                          <td className="py-3.5 pr-4">
                            <div className="flex flex-wrap gap-1">
                              {order.bins.map((bin) => (
                                <span
                                  key={bin}
                                  className="inline-flex items-center rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11.5px] font-medium text-zinc-800 dark:border-zinc-700 dark:bg-[#18181c] dark:text-zinc-200"
                                >
                                  {bin}
                                </span>
                              ))}
                            </div>
                          </td>
                        )}

                        {columnVisibility.pricePerCard && (
                          <td className="py-3.5 pr-4 font-medium tabular-nums text-zinc-900 dark:text-zinc-100">
                            {formatCurrency(order.pricePerCard)}
                          </td>
                        )}

                        {columnVisibility.totalAmount && (
                          <td className="py-3.5 pr-4 font-semibold tabular-nums text-zinc-950 dark:text-white">
                            {formatCurrency(order.totalAmount)}
                          </td>
                        )}

                        {columnVisibility.status && (
                          <td className="py-3.5 pr-4">
                            <span
                              className={`inline-flex items-center rounded-md px-2.5 py-0.5 text-[11.5px] font-semibold ${
                                order.status === 'Completed'
                                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                                  : order.status === 'Refunded'
                                    ? 'border border-amber-500/40 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-300'
                                    : 'border border-zinc-300 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-[#1f1f24] dark:text-zinc-300'
                              }`}
                            >
                              {order.status}
                            </span>
                          </td>
                        )}

                        {columnVisibility.createdAt && (
                          <td className="py-3.5 pr-4 tabular-nums text-zinc-600 dark:text-zinc-300">
                            {formatTableDateTime(order.createdAt)}
                          </td>
                        )}

                        {columnVisibility.actions && (
                          <td
                            className="relative py-3.5 pr-4 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div
                              ref={isActionOpen ? actionMenuRef : null}
                              className="relative inline-block"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setOpenActionOrderId((prev) =>
                                    prev === order.id ? null : order.id
                                  )
                                }
                                aria-label={`Actions for order ${order.id}`}
                                aria-expanded={isActionOpen}
                                aria-haspopup="menu"
                                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-[#1f1f24] dark:hover:text-white"
                              >
                                <MoreVertical
                                  className="h-4 w-4"
                                  aria-hidden="true"
                                />
                              </button>

                              {isActionOpen && (
                                <div
                                  role="menu"
                                  className="absolute right-0 top-[calc(100%+4px)] z-30 w-44 rounded-lg border border-zinc-200 bg-white p-1 text-left shadow-xl shadow-black/15 dark:border-zinc-800 dark:bg-[#141417] dark:shadow-black/50"
                                >
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setOpenActionOrderId(null);
                                      setActiveModalOrder(order);
                                    }}
                                    className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-[12.5px] font-medium text-zinc-800 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-[#1f1f24]"
                                  >
                                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>View Details</span>
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    disabled={order.cards.length === 0}
                                    onClick={() => {
                                      setOpenActionOrderId(null);
                                      const text = formatSingleOrderExportText(order);
                                      if (text) {
                                        downloadTextFile(`order-${order.id}.txt`, text);
                                      }
                                    }}
                                    className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-[12.5px] font-medium text-zinc-800 hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 dark:text-zinc-200 dark:hover:bg-[#1f1f24]"
                                  >
                                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Export This Order</span>
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => void handleCopyOrderId(order.id)}
                                    className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-[12.5px] font-medium text-zinc-800 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-[#1f1f24]"
                                  >
                                    {copiedNoticeId === order.id ? (
                                      <Check
                                        className="h-3.5 w-3.5 text-emerald-500"
                                        aria-hidden="true"
                                      />
                                    ) : (
                                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                    )}
                                    <span>
                                      {copiedNoticeId === order.id
                                        ? 'Copied Order ID'
                                        : 'Copy Order ID'}
                                    </span>
                                  </button>
                                </div>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Compact Dashboard Footer */}
      <footer className="mt-10 border-t border-zinc-200/80 pt-6 pb-4 text-center dark:border-zinc-800/80">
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

      {activeModalOrder && (
        <OrderDetailsModal
          order={activeModalOrder}
          onClose={() => setActiveModalOrder(null)}
        />
      )}
    </div>
  );
}

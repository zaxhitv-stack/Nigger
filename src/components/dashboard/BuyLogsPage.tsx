import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUp,
  Check,
  ChevronDown,
  Copy,
  LayoutGrid,
  Loader2,
  MessageSquare,
  Minus,
  Package,
  Plus,
  Search,
  Send,
  ShoppingBag,
  Wallet,
  X,
} from 'lucide-react';
import type { AuthUser } from '../../lib/api';
import {
  DEFAULT_LOGS_STORE_CONFIG,
  LOG_LIMITS,
  filterLogProducts,
  formatLogPrice,
  type LogCategory,
  type LogOrder,
  type LogProduct,
  type LogsStoreConfig,
} from '../../lib/buyLogs';
import { formatCurrency, type DashboardSectionId } from '../../lib/dashboardNav';
import {
  loadActiveLogProducts,
  loadLogCategories,
  loadLogsStoreConfig,
  loadUserLogOrders,
  purchaseLogProduct,
} from '../../lib/logsFirebase';
import type { RoutePath } from '../../lib/validation';
import { LogCardBanner, LogTileSurface } from './LogCardVisuals';

interface BuyLogsPageProps {
  user: AuthUser;
  balance: number;
  isAdmin: boolean;
  onSelectSection: (section: DashboardSectionId) => void;
  onNavigateLegal: (path: Extract<RoutePath, '/auth/terms' | '/auth/tos'>) => void;
}

type StoreTab = 'all' | 'featured' | 'grid' | 'orders';

function formatOrderDate(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '—';
  return new Date(ts).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function orderStatusTextClass(status: LogOrder['status']): string {
  if (status === 'Completed') return 'text-emerald-600 dark:text-emerald-400';
  if (status === 'Refunded') return 'text-sky-600 dark:text-sky-400';
  return 'text-amber-600 dark:text-amber-400';
}

export function BuyLogsPage({
  user,
  balance,
  isAdmin,
  onSelectSection,
  onNavigateLegal,
}: BuyLogsPageProps) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [storeConfig, setStoreConfig] = useState<LogsStoreConfig>(
    DEFAULT_LOGS_STORE_CONFIG
  );
  const [categories, setCategories] = useState<LogCategory[]>([]);
  const [products, setProducts] = useState<LogProduct[]>([]);
  const [myOrders, setMyOrders] = useState<LogOrder[]>([]);

  const [search, setSearch] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState('all');
  const [activeTab, setActiveTab] = useState<StoreTab>('all');

  const [activeProduct, setActiveProduct] = useState<LogProduct | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [purchasing, setPurchasing] = useState(false);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);
  const [purchaseSuccess, setPurchaseSuccess] = useState<LogOrder | null>(null);

  const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);

  const loadStoreData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [cfg, cats, prods, orders] = await Promise.all([
        loadLogsStoreConfig().catch(() => ({ ...DEFAULT_LOGS_STORE_CONFIG })),
        loadLogCategories().catch(() => [] as LogCategory[]),
        loadActiveLogProducts(),
        loadUserLogOrders(user.id).catch(() => [] as LogOrder[]),
      ]);
      setStoreConfig(cfg);
      setCategories(cats);
      setProducts(prods);
      setMyOrders(orders);
    } catch {
      setLoadError('Unable to load the logs catalog right now. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [user.id]);

  useEffect(() => {
    void loadStoreData();
  }, [loadStoreData]);

  useEffect(() => {
    const onScroll = () => {
      setShowScrollTop(window.scrollY > 240);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const filteredProducts = useMemo(
    () =>
      filterLogProducts(products, {
        search,
        categoryId: selectedCategoryId,
        onlyActive: true,
      }),
    [products, search, selectedCategoryId]
  );

  const featuredProducts = useMemo(
    () => filteredProducts.filter((p) => p.layoutStyle === 'featured' || p.isHot),
    [filteredProducts]
  );

  const tileProducts = useMemo(
    () => filteredProducts.filter((p) => p.layoutStyle === 'tile'),
    [filteredProducts]
  );

  const gridFallbackProducts = useMemo(
    () => (activeTab === 'grid' ? filteredProducts : tileProducts),
    [activeTab, filteredProducts, tileProducts]
  );

  const openPurchaseModal = (product: LogProduct) => {
    setActiveProduct(product);
    setQuantity(1);
    setPurchaseError(null);
    setPurchaseSuccess(null);
  };

  const closePurchaseModal = () => {
    if (purchasing) return;
    setActiveProduct(null);
    setPurchaseError(null);
    setPurchaseSuccess(null);
  };

  const maxOrderQty = activeProduct
    ? Math.max(1, Math.min(activeProduct.stock, LOG_LIMITS.maxQuantityPerOrder))
    : 1;
  const computedTotal = activeProduct
    ? Number((activeProduct.price * quantity).toFixed(2))
    : 0;
  const hasSufficientBalance = balance + 0.0001 >= computedTotal;

  const handleConfirmPurchase = async () => {
    if (!activeProduct || purchasing) return;
    setPurchasing(true);
    setPurchaseError(null);
    try {
      const result = await purchaseLogProduct({
        uid: user.id,
        username: user.username,
        productId: activeProduct.id,
        quantity,
      });
      setProducts((prev) =>
        prev.map((item) =>
          item.id === activeProduct.id
            ? {
                ...item,
                stock: result.nextStock,
                soldCount: item.soldCount + quantity,
              }
            : item
        )
      );
      setActiveProduct((prev) =>
        prev ? { ...prev, stock: result.nextStock } : null
      );
      setMyOrders((prev) => [result.order, ...prev]);
      setPurchaseSuccess(result.order);
    } catch (err) {
      const rawMsg =
        err instanceof Error ? err.message : 'Unable to complete purchase.';
      setPurchaseError(
        rawMsg.startsWith('{')
          ? 'Purchase was declined. Please refresh and try again.'
          : rawMsg
      );
    } finally {
      setPurchasing(false);
    }
  };

  const handleCopyContent = async (order: LogOrder) => {
    if (!order.deliveryContent) return;
    try {
      await navigator.clipboard.writeText(order.deliveryContent);
      setCopiedOrderId(order.id);
      window.setTimeout(() => {
        setCopiedOrderId((prev) => (prev === order.id ? null : prev));
      }, 1800);
    } catch {
      // Clipboard blocked in some iframe policies
    }
  };

  const handleTelegramClick = () => {
    if (
      storeConfig.telegramUrl &&
      /^https?:\/\//i.test(storeConfig.telegramUrl)
    ) {
      const anchor = document.createElement('a');
      anchor.href = storeConfig.telegramUrl;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.click();
      return;
    }
    onSelectSection('community');
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="relative mx-auto flex min-h-[calc(100vh-56px)] w-full max-w-[980px] flex-col justify-between px-4 py-6 sm:px-6 lg:py-8">
      <div>
        {/* Centered Hero Header matching reference screenshot */}
        <header className="text-center">
          <h1 className="font-display text-[32px] font-extrabold tracking-tight text-[#2563eb] sm:text-[38px] dark:text-[#2b74ff]">
            {storeConfig.heroTitle}
          </h1>
          {storeConfig.heroSubtitle && (
            <p className="mt-1.5 text-[14.5px] font-medium text-zinc-600 dark:text-zinc-400">
              {storeConfig.heroSubtitle}
            </p>
          )}
        </header>

        {/* Full-width Search Bar & Category Dropdown matching reference screenshot */}
        <div className="mx-auto mt-6 max-w-[780px] space-y-2.5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#2563eb] dark:text-[#2b74ff]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                if (activeTab === 'orders') setActiveTab('all');
              }}
              placeholder="Search for a Product"
              aria-label="Search for a Product"
              className="h-11 w-full rounded-lg border border-zinc-300 bg-white pr-10 pl-10 text-[14px] text-zinc-900 placeholder:text-zinc-500 transition-colors focus:border-[#2563eb] focus:outline-none dark:border-[#2a2d36] dark:bg-[#0d0f13] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-[#2b74ff]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="relative">
            <LayoutGrid
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#2563eb] dark:text-[#2b74ff]"
              aria-hidden="true"
            />
            <select
              value={selectedCategoryId}
              onChange={(e) => {
                setSelectedCategoryId(e.target.value);
                if (activeTab === 'orders') setActiveTab('all');
              }}
              aria-label="Filter by category"
              className="h-11 w-full cursor-pointer appearance-none rounded-lg border border-zinc-300 bg-white pr-10 pl-10 text-[14px] font-medium text-zinc-900 transition-colors focus:border-[#2563eb] focus:outline-none dark:border-[#2a2d36] dark:bg-[#0d0f13] dark:text-zinc-100 dark:focus:border-[#2b74ff]"
            >
              <option value="all">All</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-zinc-500 dark:text-zinc-400"
              aria-hidden="true"
            />
          </div>

          {/* Minimal interactive view switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5">
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'featured', label: 'Hot' },
                  { id: 'grid', label: 'Grid' },
                  { id: 'orders', label: `My Orders (${myOrders.length})` },
                ] as const
              ).map((tab) => {
                const isSelected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`h-8 cursor-pointer rounded-md px-3 text-[12.5px] font-semibold transition-colors whitespace-nowrap tabular-nums ${
                      isSelected
                        ? 'bg-[#2563eb] text-white dark:bg-[#2563eb]'
                        : 'text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-[#171920] dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 text-[12.5px] text-zinc-500 dark:text-zinc-400">
              <Wallet className="h-3.5 w-3.5 text-[#2563eb] dark:text-[#2b74ff]" aria-hidden="true" />
              <span className="font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
                {formatCurrency(balance)}
              </span>
            </div>
          </div>
        </div>

        {/* Error banner */}
        {loadError && (
          <div className="mx-auto mt-6 max-w-[780px] rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
            {loadError}
          </div>
        )}

        {/* Main Content */}
        {loading ? (
          <div className="flex items-center justify-center py-24">
            <Loader2 className="h-6 w-6 animate-spin text-[#2563eb]" />
          </div>
        ) : activeTab === 'orders' ? (
          <section className="mx-auto mt-8 max-w-[780px]">
            <h2 className="mb-4 text-center font-display text-[20px] font-bold tracking-tight text-zinc-950 dark:text-white">
              My Log Orders
            </h2>

            {myOrders.length === 0 ? (
              <div className="rounded-xl border border-zinc-200 bg-white px-6 py-14 text-center dark:border-[#1d2333] dark:bg-[#0e1118]">
                <ShoppingBag className="mx-auto h-7 w-7 text-zinc-400 dark:text-zinc-500" aria-hidden="true" />
                <p className="mt-3 text-[15px] font-semibold text-zinc-900 dark:text-white">
                  No log orders yet
                </p>
                <p className="mt-1 text-[13px] text-zinc-500 dark:text-zinc-400">
                  Purchased items and admin deliveries will appear here.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('all')}
                  className="mt-4 inline-flex h-9 cursor-pointer items-center rounded-lg bg-[#2563eb] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#1d4ed8]"
                >
                  Browse Products
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {myOrders.map((order) => (
                  <article
                    key={order.id}
                    className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-[#1e2638] dark:bg-[#0e1118]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-[15px] font-bold text-zinc-950 dark:text-white">
                          {order.productTitle}
                        </h3>
                        <p className="mt-0.5 text-[12.5px] text-zinc-500 tabular-nums dark:text-zinc-400">
                          {order.categoryName} · Qty {order.quantity} ·{' '}
                          {formatOrderDate(order.createdAt)} · #{order.id.slice(0, 8)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[15px] font-bold text-zinc-950 tabular-nums dark:text-white">
                          {formatLogPrice(order.totalAmount)}
                        </p>
                        <p
                          className={`mt-0.5 text-[12px] font-semibold ${orderStatusTextClass(
                            order.status
                          )}`}
                        >
                          {order.status}
                        </p>
                      </div>
                    </div>

                    {order.deliveryNote && (
                      <p className="mt-2.5 text-[12.5px] text-zinc-600 dark:text-zinc-400">
                        {order.deliveryNote}
                      </p>
                    )}

                    {order.deliveryContent ? (
                      <div className="mt-3 rounded-lg border border-zinc-200 bg-zinc-50 p-3 dark:border-[#242c3e] dark:bg-[#080a0f]">
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-zinc-500 dark:text-zinc-400">
                            Delivered Content
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopyContent(order)}
                            className="inline-flex cursor-pointer items-center gap-1 text-[12px] font-semibold text-[#2563eb] hover:underline dark:text-[#60a5fa]"
                          >
                            {copiedOrderId === order.id ? (
                              <>
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                        <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-all font-mono text-[12px] text-zinc-800 dark:text-zinc-200">
                          {order.deliveryContent}
                        </pre>
                      </div>
                    ) : (
                      <p className="mt-2.5 text-[12px] text-zinc-400 dark:text-zinc-500">
                        {order.status === 'Refunded'
                          ? 'Order refunded to your wallet balance.'
                          : 'Awaiting fulfillment from admin.'}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        ) : filteredProducts.length === 0 ? (
          <div className="mx-auto mt-10 max-w-[540px] rounded-xl border border-zinc-200 bg-white px-6 py-16 text-center dark:border-[#1d2333] dark:bg-[#0e1118]">
            <Package className="mx-auto h-8 w-8 text-zinc-400 dark:text-zinc-500" aria-hidden="true" />
            <h2 className="mt-3 font-display text-[17px] font-bold text-zinc-950 dark:text-white">
              {products.length === 0 ? 'Catalog is empty' : 'No matching products'}
            </h2>
            <p className="mt-1.5 text-[13px] text-zinc-500 dark:text-zinc-400">
              {products.length === 0
                ? 'Products added in the Admin Panel under Logs will show up here instantly.'
                : 'Try clearing your search term or switching back to All categories.'}
            </p>
            {products.length === 0 && isAdmin ? (
              <button
                type="button"
                onClick={() => onSelectSection('admin')}
                className="mt-5 inline-flex h-9 cursor-pointer items-center rounded-lg bg-[#2563eb] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#1d4ed8]"
              >
                Open Admin Panel
              </button>
            ) : products.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setSelectedCategoryId('all');
                }}
                className="mt-5 inline-flex h-9 cursor-pointer items-center rounded-lg bg-[#2563eb] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#1d4ed8]"
              >
                Reset Filters
              </button>
            ) : null}
          </div>
        ) : (
          <div className="mt-8 space-y-10">
            {/* Hot Products — Featured Dark Topographic Cards matching IMG_6972 & IMG_1210 */}
            {(activeTab === 'all' || activeTab === 'featured') &&
              featuredProducts.length > 0 && (
                <section aria-labelledby="hot-products-heading">
                  <h2
                    id="hot-products-heading"
                    className="mb-5 text-center font-display text-[21px] font-bold tracking-tight text-zinc-950 dark:text-white"
                  >
                    {storeConfig.hotSectionTitle}
                  </h2>

                  <div
                    className={`mx-auto grid gap-5 ${
                      featuredProducts.length === 1
                        ? 'max-w-[460px] grid-cols-1'
                        : 'max-w-[780px] grid-cols-1 md:grid-cols-2'
                    }`}
                  >
                    {featuredProducts.map((product) => {
                      const soldOut = product.stock <= 0;
                      return (
                        <article
                          key={product.id}
                          className="flex flex-col rounded-xl border border-blue-200/80 bg-[#0d1730] p-3.5 shadow-lg shadow-black/15 transition-transform duration-150 hover:-translate-y-0.5 dark:border-[#1e3564] dark:bg-[#0c1428] dark:shadow-black/45"
                        >
                          <LogCardBanner
                            cardLabel={product.cardLabel}
                            accentColor={product.accentColor}
                            labelColor={product.labelColor}
                            imageUrl={product.imageUrl}
                            watermarkPrefix={storeConfig.watermarkPrefix}
                            watermarkSuffix={storeConfig.watermarkSuffix}
                          />

                          <div className="flex flex-1 flex-col justify-between pt-3.5 text-center">
                            <div>
                              <h3 className="text-[15.5px] font-extrabold uppercase tracking-[0.02em] text-white">
                                {product.title}
                              </h3>
                              {product.subtitle && (
                                <p className="mt-1 line-clamp-1 text-[12px] text-blue-100/70">
                                  {product.subtitle}
                                </p>
                              )}
                            </div>

                            <button
                              type="button"
                              disabled={soldOut}
                              onClick={() => openPurchaseModal(product)}
                              className={`mt-3.5 h-10 w-full cursor-pointer rounded-md text-[13.5px] font-bold tracking-tight text-white transition-colors tabular-nums disabled:cursor-not-allowed ${
                                soldOut
                                  ? 'bg-zinc-700/80 text-zinc-300'
                                  : 'bg-[#2563eb] hover:bg-[#1d4ed8]'
                              }`}
                            >
                              {soldOut
                                ? 'Out of Stock'
                                : `Purchase | ${formatLogPrice(product.price)}`}
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              )}

            {/* Compact Colored Brand Tile Grid matching IMG_5293 */}
            {(activeTab === 'all' || activeTab === 'grid') &&
              gridFallbackProducts.length > 0 && (
                <section aria-labelledby="catalog-grid-heading">
                  <h2
                    id="catalog-grid-heading"
                    className="mb-4 text-center font-display text-[20px] font-bold tracking-tight text-zinc-950 dark:text-white"
                  >
                    {storeConfig.gridSectionTitle}
                  </h2>

                  <div className="mx-auto grid max-w-[780px] grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4">
                    {gridFallbackProducts.map((product) => (
                      <button
                        key={product.id}
                        type="button"
                        onClick={() => openPurchaseModal(product)}
                        className="group cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563eb]"
                      >
                        <div className="transition-transform duration-150 group-hover:-translate-y-0.5">
                          <LogTileSurface product={product} />
                        </div>
                        <p className="mt-2 truncate px-0.5 text-[13px] font-semibold text-zinc-900 dark:text-zinc-100">
                          {product.title}
                        </p>
                        <p className="px-0.5 text-[11.5px] text-zinc-500 tabular-nums dark:text-zinc-400">
                          {product.stock > 0
                            ? `${product.stock} in stock`
                            : 'Out of stock'}
                        </p>
                      </button>
                    ))}
                  </div>
                </section>
              )}

            {/* If user clicks Hot tab and nothing is featured */}
            {activeTab === 'featured' && featuredProducts.length === 0 && (
              <div className="mx-auto max-w-[540px] rounded-xl border border-zinc-200 bg-white px-6 py-12 text-center dark:border-[#1d2333] dark:bg-[#0e1118]">
                <p className="text-[14px] font-semibold text-zinc-900 dark:text-white">
                  No hot products marked right now
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('all')}
                  className="mt-3 cursor-pointer text-[13px] font-semibold text-[#2563eb] hover:underline dark:text-[#60a5fa]"
                >
                  View all products
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Floating Bottom-Right Actions matching IMG_6972 & IMG_5293 */}
      <div className="pointer-events-none fixed right-4 bottom-5 z-40 flex flex-col items-end gap-2.5 sm:right-6">
        {storeConfig.showBackToTop && showScrollTop && (
          <button
            type="button"
            onClick={scrollToTop}
            className="pointer-events-auto inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#2563eb] px-3.5 text-[13px] font-bold text-white shadow-lg shadow-blue-950/35 transition-colors hover:bg-[#1d4ed8]"
          >
            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back To Top</span>
          </button>
        )}

        {storeConfig.showFloatingSupport && (
          <div className="pointer-events-auto flex flex-col items-end gap-2.5">
            <button
              type="button"
              onClick={handleTelegramClick}
              aria-label="Open Telegram community"
              title="Telegram"
              className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-[#2aabee] text-white shadow-lg shadow-black/30 transition-transform hover:scale-105"
            >
              <Send className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onSelectSection('my-tickets')}
              aria-label="Open Support Tickets"
              title="Support"
              className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-[#ff0018] text-white shadow-lg shadow-black/30 transition-transform hover:scale-105"
            >
              <MessageSquare className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Footer with subtle watermark pill matching IMG_6972 */}
      <footer className="mt-14 border-t border-zinc-200/80 pt-6 pb-4 text-center dark:border-zinc-800/80">
        <div className="mb-4 flex justify-center">
          <span className="inline-flex items-center rounded-full border border-zinc-300 bg-zinc-100/90 px-5 py-1.5 text-[13px] font-semibold tracking-tight text-zinc-700 dark:border-zinc-700/80 dark:bg-zinc-900/90 dark:text-zinc-200">
            {storeConfig.watermarkPrefix}
            {storeConfig.watermarkSuffix}
          </span>
        </div>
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

      {/* Purchase Modal */}
      {activeProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label={`Purchase ${activeProduct.title}`}
          onClick={closePurchaseModal}
        >
          <div
            className="w-full max-w-[440px] overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-[#1e3564] dark:bg-[#0c1428]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative p-3.5 pb-0">
              {activeProduct.layoutStyle === 'tile' ? (
                <LogTileSurface product={activeProduct} compact />
              ) : (
                <LogCardBanner
                  cardLabel={activeProduct.cardLabel}
                  accentColor={activeProduct.accentColor}
                  labelColor={activeProduct.labelColor}
                  imageUrl={activeProduct.imageUrl}
                  watermarkPrefix={storeConfig.watermarkPrefix}
                  watermarkSuffix={storeConfig.watermarkSuffix}
                  compact
                />
              )}
              <button
                type="button"
                onClick={closePurchaseModal}
                aria-label="Close purchase modal"
                className="absolute top-5 right-5 z-20 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-black/60 text-white transition-colors hover:bg-black/80"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-5">
              {purchaseSuccess ? (
                <div className="text-center">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                    <Check className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-3 font-display text-[19px] font-bold text-zinc-950 dark:text-white">
                    Order Placed
                  </h3>
                  <p className="mt-1 text-[13px] text-zinc-600 tabular-nums dark:text-zinc-300">
                    {purchaseSuccess.quantity} × {purchaseSuccess.productTitle} for{' '}
                    <span className="font-bold">
                      {formatLogPrice(purchaseSuccess.totalAmount)}
                    </span>
                  </p>
                  <p className="mt-2 text-[12px] text-zinc-500 dark:text-zinc-400">
                    Order #{purchaseSuccess.id.slice(0, 8)} is now pending fulfillment.
                    {purchaseSuccess.deliveryNote
                      ? ` ${purchaseSuccess.deliveryNote}`
                      : ''}
                  </p>
                  <div className="mt-5 grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        closePurchaseModal();
                        setActiveTab('orders');
                      }}
                      className="h-10 cursor-pointer rounded-lg bg-[#2563eb] text-[13px] font-bold text-white transition-colors hover:bg-[#1d4ed8]"
                    >
                      View My Orders
                    </button>
                    <button
                      type="button"
                      onClick={closePurchaseModal}
                      className="h-10 cursor-pointer rounded-lg border border-zinc-300 bg-transparent text-[13px] font-semibold text-zinc-800 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-white/5"
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#2563eb] dark:text-[#60a5fa]">
                        {activeProduct.categoryName}
                      </p>
                      <h3 className="mt-0.5 font-display text-[19px] font-bold text-zinc-950 dark:text-white">
                        {activeProduct.title}
                      </h3>
                    </div>
                    <p className="shrink-0 text-[18px] font-extrabold text-zinc-950 tabular-nums dark:text-white">
                      {formatLogPrice(activeProduct.price)}
                    </p>
                  </div>

                  {activeProduct.description && (
                    <p className="mt-2.5 text-[13px] leading-relaxed text-zinc-600 dark:text-zinc-300">
                      {activeProduct.description}
                    </p>
                  )}

                  {activeProduct.deliveryNote && (
                    <p className="mt-2 text-[12px] text-zinc-500 dark:text-zinc-400">
                      Delivery: {activeProduct.deliveryNote}
                    </p>
                  )}

                  <div className="mt-4 flex items-center justify-between border-y border-zinc-200 py-3 dark:border-[#1e2c4a]">
                    <div>
                      <span className="text-[12.5px] font-semibold text-zinc-700 dark:text-zinc-200">
                        Quantity
                      </span>
                      <p className="text-[11.5px] text-zinc-500 tabular-nums dark:text-zinc-400">
                        {activeProduct.stock} available
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={quantity <= 1 || purchasing}
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        aria-label="Decrease quantity"
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-zinc-300 text-zinc-700 transition-colors hover:bg-zinc-100 disabled:opacity-40 dark:border-[#2a3b61] dark:text-zinc-200 dark:hover:bg-white/10"
                      >
                        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={maxOrderQty}
                        value={quantity}
                        onChange={(e) => {
                          const parsed = Number.parseInt(e.target.value, 10);
                          if (Number.isFinite(parsed)) {
                            setQuantity(Math.max(1, Math.min(maxOrderQty, parsed)));
                          }
                        }}
                        aria-label="Order quantity"
                        className="h-8 w-14 rounded-md border border-zinc-300 bg-transparent text-center text-[13.5px] font-bold text-zinc-950 tabular-nums focus:border-[#2563eb] focus:outline-none dark:border-[#2a3b61] dark:text-white"
                      />
                      <button
                        type="button"
                        disabled={quantity >= maxOrderQty || purchasing}
                        onClick={() =>
                          setQuantity((q) => Math.min(maxOrderQty, q + 1))
                        }
                        aria-label="Increase quantity"
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-zinc-300 text-zinc-700 transition-colors hover:bg-zinc-100 disabled:opacity-40 dark:border-[#2a3b61] dark:text-zinc-200 dark:hover:bg-white/10"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 space-y-1 text-[13px]">
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-500 dark:text-zinc-400">Total</span>
                      <span className="text-[16px] font-extrabold text-zinc-950 tabular-nums dark:text-white">
                        {formatLogPrice(computedTotal)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-500 dark:text-zinc-400">
                        Your balance
                      </span>
                      <span
                        className={`font-semibold tabular-nums ${
                          hasSufficientBalance
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {formatCurrency(balance)}
                      </span>
                    </div>
                  </div>

                  {purchaseError && (
                    <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] text-red-700 dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-300">
                      {purchaseError}
                    </div>
                  )}

                  {activeProduct.stock <= 0 ? (
                    <button
                      type="button"
                      disabled
                      className="mt-4 h-10 w-full rounded-lg bg-zinc-300 text-[13.5px] font-bold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                    >
                      Out of Stock
                    </button>
                  ) : !hasSufficientBalance ? (
                    <button
                      type="button"
                      onClick={() => {
                        closePurchaseModal();
                        onSelectSection('deposit');
                      }}
                      className="mt-4 h-10 w-full cursor-pointer rounded-lg bg-[#2563eb] text-[13.5px] font-bold text-white transition-colors hover:bg-[#1d4ed8]"
                    >
                      Deposit Funds to Purchase
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={purchasing}
                      onClick={() => void handleConfirmPurchase()}
                      className="mt-4 flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#2563eb] text-[13.5px] font-bold text-white transition-colors hover:bg-[#1d4ed8] disabled:opacity-65"
                    >
                      {purchasing && (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      )}
                      <span>
                        {purchasing
                          ? 'Processing...'
                          : `Purchase | ${formatLogPrice(computedTotal)}`}
                      </span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

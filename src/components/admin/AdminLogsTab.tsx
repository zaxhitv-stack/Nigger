import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  Eye,
  EyeOff,
  Flame,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatLogPrice,
  type LogCategory,
  type LogLayoutStyle,
  type LogOrder,
  type LogOrderStatus,
  type LogPricePrefix,
  type LogProduct,
  type LogProductFormInput,
  type LogsStoreConfig,
} from '../../lib/buyLogs';
import {
  adminCreateLogCategory,
  adminCreateLogProduct,
  adminDeleteLogCategory,
  adminDeleteLogProduct,
  adminRefundLogOrderToBalance,
  adminSaveLogsStoreConfig,
  adminSeedStarterLogCatalog,
  adminToggleLogProductActive,
  adminToggleLogProductHot,
  adminUpdateLogCategory,
  adminUpdateLogOrder,
  adminUpdateLogProduct,
} from '../../lib/logsFirebase';
import { formatAdminDate } from '../../lib/admin';
import { LogCardBanner, LogTileSurface } from '../dashboard/LogCardVisuals';

interface AdminLogsTabProps {
  categories: LogCategory[];
  products: LogProduct[];
  orders: LogOrder[];
  storeConfig: LogsStoreConfig;
  onCategoriesChange: (next: LogCategory[]) => void;
  onProductsChange: (next: LogProduct[]) => void;
  onOrdersChange: (next: LogOrder[]) => void;
  onStoreConfigChange: (next: LogsStoreConfig) => void;
}

type LogsSubTab = 'products' | 'categories' | 'orders' | 'storefront';

const EMPTY_PRODUCT_FORM: LogProductFormInput = {
  title: '',
  cardLabel: '',
  subtitle: '',
  description: '',
  categoryId: 'general',
  categoryName: 'General',
  price: '5.00',
  pricePrefix: 'exact',
  stock: '25',
  isHot: false,
  layoutStyle: 'featured',
  accentColor: '#2563eb',
  labelColor: '#ffffff',
  imageUrl: '',
  badgeText: '',
  deliveryNote: 'Delivered in My Orders after fulfillment.',
  sortOrder: '0',
  active: true,
};

function readableError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  if (err.message.startsWith('{')) return fallback;
  return err.message;
}

function productStatusText(status: LogOrderStatus): string {
  if (status === 'Completed') return 'text-emerald-600 dark:text-emerald-400';
  if (status === 'Refunded') return 'text-sky-600 dark:text-sky-400';
  return 'text-amber-600 dark:text-amber-400';
}

export function AdminLogsTab({
  categories,
  products,
  orders,
  storeConfig,
  onCategoriesChange,
  onProductsChange,
  onOrdersChange,
  onStoreConfigChange,
}: AdminLogsTabProps) {
  const [subTab, setSubTab] = useState<LogsSubTab>('products');
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  // Products state
  const [productSearch, setProductSearch] = useState('');
  const [productCatFilter, setProductCatFilter] = useState('all');
  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productForm, setProductForm] = useState<LogProductFormInput>(EMPTY_PRODUCT_FORM);
  const [savingProduct, setSavingProduct] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [confirmDeleteProdId, setConfirmDeleteProdId] = useState<string | null>(null);

  // Categories state
  const [newCatName, setNewCatName] = useState('');
  const [newCatSort, setNewCatSort] = useState('0');
  const [savingCat, setSavingCat] = useState(false);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState('');
  const [editingCatSort, setEditingCatSort] = useState('0');
  const [busyCatId, setBusyCatId] = useState<string | null>(null);

  // Orders state
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | LogOrderStatus>('all');
  const [activeOrder, setActiveOrder] = useState<LogOrder | null>(null);
  const [orderDraftStatus, setOrderDraftStatus] = useState<LogOrderStatus>('Pending');
  const [orderDraftContent, setOrderDraftContent] = useState('');
  const [orderDraftNote, setOrderDraftNote] = useState('');
  const [savingOrder, setSavingOrder] = useState(false);
  const [refundingOrderId, setRefundingOrderId] = useState<string | null>(null);

  // Storefront config state
  const [cfgForm, setCfgForm] = useState<Omit<LogsStoreConfig, 'updatedAt'>>({
    heroTitle: storeConfig.heroTitle,
    heroSubtitle: storeConfig.heroSubtitle,
    watermarkPrefix: storeConfig.watermarkPrefix,
    watermarkSuffix: storeConfig.watermarkSuffix,
    hotSectionTitle: storeConfig.hotSectionTitle,
    gridSectionTitle: storeConfig.gridSectionTitle,
    telegramUrl: storeConfig.telegramUrl,
    showFloatingSupport: storeConfig.showFloatingSupport,
    showBackToTop: storeConfig.showBackToTop,
  });
  const [savingCfg, setSavingCfg] = useState(false);

  useEffect(() => {
    setCfgForm({
      heroTitle: storeConfig.heroTitle,
      heroSubtitle: storeConfig.heroSubtitle,
      watermarkPrefix: storeConfig.watermarkPrefix,
      watermarkSuffix: storeConfig.watermarkSuffix,
      hotSectionTitle: storeConfig.hotSectionTitle,
      gridSectionTitle: storeConfig.gridSectionTitle,
      telegramUrl: storeConfig.telegramUrl,
      showFloatingSupport: storeConfig.showFloatingSupport,
      showBackToTop: storeConfig.showBackToTop,
    });
  }, [storeConfig]);

  const flash = (kind: 'success' | 'error', text: string) => {
    setNotice({ kind, text });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  };

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter((item) => {
      if (productCatFilter !== 'all' && item.categoryId !== productCatFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.cardLabel.toLowerCase().includes(q) ||
        item.categoryName.toLowerCase().includes(q)
      );
    });
  }, [products, productSearch, productCatFilter]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((order) => {
      if (orderStatusFilter !== 'all' && order.status !== orderStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        order.productTitle.toLowerCase().includes(q) ||
        order.ownerUsername.toLowerCase().includes(q) ||
        order.id.toLowerCase().includes(q)
      );
    });
  }, [orders, orderSearch, orderStatusFilter]);

  const pendingOrdersCount = orders.filter((o) => o.status === 'Pending').length;
  const activeProductsCount = products.filter((p) => p.active).length;

  const openCreateProduct = () => {
    const firstCat = categories[0];
    setEditingProductId(null);
    setProductForm({
      ...EMPTY_PRODUCT_FORM,
      categoryId: firstCat?.id ?? 'general',
      categoryName: firstCat?.name ?? 'General',
      sortOrder: String(products.length + 1),
    });
    setShowProductForm(true);
  };

  const openEditProduct = (item: LogProduct) => {
    setEditingProductId(item.id);
    setProductForm({
      title: item.title,
      cardLabel: item.cardLabel,
      subtitle: item.subtitle,
      description: item.description,
      categoryId: item.categoryId,
      categoryName: item.categoryName,
      price: item.price.toFixed(2),
      pricePrefix: item.pricePrefix,
      stock: String(item.stock),
      isHot: item.isHot,
      layoutStyle: item.layoutStyle,
      accentColor: item.accentColor,
      labelColor: item.labelColor,
      imageUrl: item.imageUrl,
      badgeText: item.badgeText,
      deliveryNote: item.deliveryNote,
      sortOrder: String(item.sortOrder),
      active: item.active,
    });
    setShowProductForm(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingProduct) return;
    setSavingProduct(true);
    try {
      if (editingProductId) {
        const updated = await adminUpdateLogProduct(editingProductId, productForm);
        onProductsChange(
          products.map((item) =>
            item.id === editingProductId ? { ...item, ...updated } : item
          )
        );
        flash('success', 'Product updated.');
      } else {
        const created = await adminCreateLogProduct(productForm);
        onProductsChange([created, ...products]);
        flash('success', 'Product created.');
      }
      setShowProductForm(false);
      setEditingProductId(null);
    } catch (err) {
      flash('error', readableError(err, 'Unable to save product.'));
    } finally {
      setSavingProduct(false);
    }
  };

  const handleToggleActive = async (item: LogProduct) => {
    setBusyProductId(item.id);
    try {
      await adminToggleLogProductActive(item.id, !item.active);
      onProductsChange(
        products.map((p) => (p.id === item.id ? { ...p, active: !item.active } : p))
      );
    } catch (err) {
      flash('error', readableError(err, 'Unable to update visibility.'));
    } finally {
      setBusyProductId(null);
    }
  };

  const handleToggleHot = async (item: LogProduct) => {
    setBusyProductId(item.id);
    try {
      await adminToggleLogProductHot(item.id, !item.isHot);
      onProductsChange(
        products.map((p) => (p.id === item.id ? { ...p, isHot: !item.isHot } : p))
      );
    } catch (err) {
      flash('error', readableError(err, 'Unable to toggle featured flag.'));
    } finally {
      setBusyProductId(null);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    setBusyProductId(id);
    try {
      await adminDeleteLogProduct(id);
      onProductsChange(products.filter((p) => p.id !== id));
      setConfirmDeleteProdId(null);
      flash('success', 'Product deleted.');
    } catch (err) {
      flash('error', readableError(err, 'Unable to delete product.'));
    } finally {
      setBusyProductId(null);
    }
  };

  const handleSeedStarter = async () => {
    if (seeding) return;
    setSeeding(true);
    try {
      const result = await adminSeedStarterLogCatalog(categories);
      onCategoriesChange(result.categories);
      onProductsChange([...products, ...result.products]);
      flash('success', `Loaded ${result.products.length} starter items.`);
    } catch (err) {
      flash('error', readableError(err, 'Unable to load starter catalog.'));
    } finally {
      setSeeding(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingCat) return;
    setSavingCat(true);
    try {
      const created = await adminCreateLogCategory({
        name: newCatName,
        sortOrder: newCatSort,
      });
      onCategoriesChange(
        [...categories, created].sort((a, b) => a.sortOrder - b.sortOrder)
      );
      setNewCatName('');
      setNewCatSort(String(categories.length + 1));
      flash('success', 'Category added.');
    } catch (err) {
      flash('error', readableError(err, 'Unable to create category.'));
    } finally {
      setSavingCat(false);
    }
  };

  const handleSaveCategoryEdit = async (id: string) => {
    setBusyCatId(id);
    try {
      const updated = await adminUpdateLogCategory({
        id,
        name: editingCatName,
        sortOrder: editingCatSort,
      });
      onCategoriesChange(
        categories
          .map((cat) => (cat.id === id ? { ...cat, ...updated } : cat))
          .sort((a, b) => a.sortOrder - b.sortOrder)
      );
      setEditingCatId(null);
      flash('success', 'Category updated.');
    } catch (err) {
      flash('error', readableError(err, 'Unable to update category.'));
    } finally {
      setBusyCatId(null);
    }
  };

  const handleDeleteCategory = async (id: string) => {
    setBusyCatId(id);
    try {
      await adminDeleteLogCategory(id);
      onCategoriesChange(categories.filter((c) => c.id !== id));
      flash('success', 'Category deleted.');
    } catch (err) {
      flash('error', readableError(err, 'Unable to delete category.'));
    } finally {
      setBusyCatId(null);
    }
  };

  const openOrderEditor = (order: LogOrder) => {
    setActiveOrder(order);
    setOrderDraftStatus(order.status);
    setOrderDraftContent(order.deliveryContent);
    setOrderDraftNote(order.deliveryNote);
  };

  const handleSaveOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder || savingOrder) return;
    setSavingOrder(true);
    try {
      const res = await adminUpdateLogOrder({
        orderId: activeOrder.id,
        status: orderDraftStatus,
        deliveryContent: orderDraftContent,
        deliveryNote: orderDraftNote,
      });
      const updatedOrder: LogOrder = {
        ...activeOrder,
        status: orderDraftStatus,
        deliveryContent: res.deliveryContent,
        deliveryNote: res.deliveryNote,
        updatedAt: res.updatedAt,
      };
      onOrdersChange(
        orders.map((o) => (o.id === activeOrder.id ? updatedOrder : o))
      );
      setActiveOrder(updatedOrder);
      flash('success', 'Order updated.');
    } catch (err) {
      flash('error', readableError(err, 'Unable to update order.'));
    } finally {
      setSavingOrder(false);
    }
  };

  const handleRefundOrder = async (order: LogOrder) => {
    if (refundingOrderId || order.status === 'Refunded') return;
    setRefundingOrderId(order.id);
    try {
      const res = await adminRefundLogOrderToBalance(order.id);
      const updated: LogOrder = {
        ...order,
        status: 'Refunded',
        updatedAt: res.updatedAt,
      };
      onOrdersChange(orders.map((o) => (o.id === order.id ? updated : o)));
      if (activeOrder?.id === order.id) {
        setActiveOrder(updated);
        setOrderDraftStatus('Refunded');
      }
      flash(
        'success',
        `Refunded ${formatLogPrice(order.totalAmount)} to @${order.ownerUsername}.`
      );
    } catch (err) {
      flash('error', readableError(err, 'Unable to refund order.'));
    } finally {
      setRefundingOrderId(null);
    }
  };

  const handleSaveStoreConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingCfg) return;
    setSavingCfg(true);
    try {
      const saved = await adminSaveLogsStoreConfig(cfgForm);
      onStoreConfigChange(saved);
      flash('success', 'Storefront appearance saved.');
    } catch (err) {
      flash('error', readableError(err, 'Unable to save storefront settings.'));
    } finally {
      setSavingCfg(false);
    }
  };

  const inputClass =
    'h-9 w-full rounded-lg border border-zinc-200 bg-white px-3 text-[13px] text-zinc-900 placeholder:text-zinc-400 focus:border-rose-500 focus:outline-none dark:border-zinc-800 dark:bg-[#0c0c0f] dark:text-zinc-100 dark:placeholder:text-zinc-500';
  const labelClass =
    'mb-1 block text-[11.5px] font-semibold text-zinc-600 dark:text-zinc-400';

  return (
    <div className="space-y-5">
      {/* Compact metrics line */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-zinc-200/80 bg-white px-4 py-3 dark:border-zinc-800/80 dark:bg-[#111114]">
          <p className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
            Active Products
          </p>
          <p className="mt-0.5 text-[20px] font-bold text-zinc-950 tabular-nums dark:text-white">
            {activeProductsCount}
            <span className="ml-1 text-[12px] font-medium text-zinc-400">
              / {products.length}
            </span>
          </p>
        </div>
        <div className="rounded-xl border border-zinc-200/80 bg-white px-4 py-3 dark:border-zinc-800/80 dark:bg-[#111114]">
          <p className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
            Categories
          </p>
          <p className="mt-0.5 text-[20px] font-bold text-zinc-950 tabular-nums dark:text-white">
            {categories.length}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-200/80 bg-white px-4 py-3 dark:border-zinc-800/80 dark:bg-[#111114]">
          <p className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
            Pending Orders
          </p>
          <p className="mt-0.5 text-[20px] font-bold text-amber-600 tabular-nums dark:text-amber-400">
            {pendingOrdersCount}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-200/80 bg-white px-4 py-3 dark:border-zinc-800/80 dark:bg-[#111114]">
          <p className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
            Total Log Revenue
          </p>
          <p className="mt-0.5 text-[20px] font-bold text-zinc-950 tabular-nums dark:text-white">
            {formatLogPrice(
              orders
                .filter((o) => o.status !== 'Refunded')
                .reduce((sum, o) => sum + o.totalAmount, 0)
            )}
          </p>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200/80 pb-3 dark:border-zinc-800/80">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'products', label: 'Products' },
              { id: 'categories', label: 'Categories' },
              {
                id: 'orders',
                label:
                  pendingOrdersCount > 0
                    ? `Orders (${pendingOrdersCount})`
                    : 'Orders',
              },
              { id: 'storefront', label: 'Storefront' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`h-8 cursor-pointer rounded-lg border px-3 text-[12.5px] font-semibold transition-colors whitespace-nowrap tabular-nums ${
                subTab === tab.id
                  ? 'border-rose-300/80 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/12 dark:text-rose-300'
                  : 'border-transparent text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-[#17171c] dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {subTab === 'products' && (
          <div className="flex items-center gap-2">
            {products.length === 0 && (
              <button
                type="button"
                disabled={seeding}
                onClick={() => void handleSeedStarter()}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-[12.5px] font-semibold text-zinc-700 transition-colors hover:bg-zinc-50 disabled:opacity-60 dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-200 dark:hover:bg-[#1c1c22]"
              >
                {seeding ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Load Starter Catalog</span>
              </button>
            )}
            <button
              type="button"
              onClick={openCreateProduct}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-rose-600 px-3 text-[12.5px] font-semibold text-white transition-colors hover:bg-rose-500"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Product</span>
            </button>
          </div>
        )}
      </div>

      {notice && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-[13px] ${
            notice.kind === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/35 dark:text-emerald-300'
              : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-300'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* ---------------------------- PRODUCTS ---------------------------- */}
      {subTab === 'products' && (
        <div className="space-y-4">
          {showProductForm && (
            <form
              onSubmit={(e) => void handleSaveProduct(e)}
              className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#111114]"
            >
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-[16px] font-bold text-zinc-950 dark:text-white">
                  {editingProductId ? 'Edit Product' : 'Create Product'}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowProductForm(false)}
                  aria-label="Close product form"
                  className="cursor-pointer rounded-md p-1 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-white"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="grid gap-5 lg:grid-cols-[1fr_290px]">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className={labelClass}>Product Title</label>
                    <input
                      type="text"
                      required
                      value={productForm.title}
                      onChange={(e) =>
                        setProductForm((f) => ({ ...f, title: e.target.value }))
                      }
                      placeholder="e.g. Starter Fresh Pack [INSTANT]"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Card Banner / Tile Label</label>
                    <input
                      type="text"
                      value={productForm.cardLabel}
                      onChange={(e) =>
                        setProductForm((f) => ({ ...f, cardLabel: e.target.value }))
                      }
                      placeholder="e.g. STARTER"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Category</label>
                    <select
                      value={productForm.categoryId}
                      onChange={(e) => {
                        const cat = categories.find((c) => c.id === e.target.value);
                        setProductForm((f) => ({
                          ...f,
                          categoryId: cat?.id ?? 'general',
                          categoryName: cat?.name ?? 'General',
                        }));
                      }}
                      className={inputClass}
                    >
                      {categories.length === 0 && (
                        <option value="general">General</option>
                      )}
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelClass}>Layout Style</label>
                    <select
                      value={productForm.layoutStyle}
                      onChange={(e) =>
                        setProductForm((f) => ({
                          ...f,
                          layoutStyle: e.target.value as LogLayoutStyle,
                        }))
                      }
                      className={inputClass}
                    >
                      <option value="featured">Featured Topographic Card</option>
                      <option value="tile">Compact Brand Tile</option>
                    </select>
                  </div>

                  <div>
                    <label className={labelClass}>Price (USD)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={productForm.price}
                      onChange={(e) =>
                        setProductForm((f) => ({ ...f, price: e.target.value }))
                      }
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Price Label Mode</label>
                    <select
                      value={productForm.pricePrefix}
                      onChange={(e) =>
                        setProductForm((f) => ({
                          ...f,
                          pricePrefix: e.target.value as LogPricePrefix,
                        }))
                      }
                      className={inputClass}
                    >
                      <option value="exact">Exact ($X.XX)</option>
                      <option value="from">Starting at (From $X.XX)</option>
                    </select>
                  </div>

                  <div>
                    <label className={labelClass}>Stock Quantity</label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      required
                      value={productForm.stock}
                      onChange={(e) =>
                        setProductForm((f) => ({ ...f, stock: e.target.value }))
                      }
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Sort Order</label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={productForm.sortOrder}
                      onChange={(e) =>
                        setProductForm((f) => ({ ...f, sortOrder: e.target.value }))
                      }
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>
                      {productForm.layoutStyle === 'tile'
                        ? 'Tile Background Color'
                        : 'Accent Glow & Bar Color'}
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={
                          /^#[0-9a-fA-F]{6}$/.test(productForm.accentColor)
                            ? productForm.accentColor
                            : '#2563eb'
                        }
                        onChange={(e) =>
                          setProductForm((f) => ({
                            ...f,
                            accentColor: e.target.value,
                          }))
                        }
                        className="h-9 w-11 cursor-pointer rounded-md border border-zinc-200 bg-transparent p-0.5 dark:border-zinc-700"
                      />
                      <input
                        type="text"
                        value={productForm.accentColor}
                        onChange={(e) =>
                          setProductForm((f) => ({
                            ...f,
                            accentColor: e.target.value,
                          }))
                        }
                        className={`${inputClass} font-mono`}
                      />
                    </div>
                  </div>
                  <div>
                    <label className={labelClass}>Label Text Color</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={
                          /^#[0-9a-fA-F]{6}$/.test(productForm.labelColor)
                            ? productForm.labelColor
                            : '#ffffff'
                        }
                        onChange={(e) =>
                          setProductForm((f) => ({
                            ...f,
                            labelColor: e.target.value,
                          }))
                        }
                        className="h-9 w-11 cursor-pointer rounded-md border border-zinc-200 bg-transparent p-0.5 dark:border-zinc-700"
                      />
                      <input
                        type="text"
                        value={productForm.labelColor}
                        onChange={(e) =>
                          setProductForm((f) => ({
                            ...f,
                            labelColor: e.target.value,
                          }))
                        }
                        className={`${inputClass} font-mono`}
                      />
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <label className={labelClass}>Optional Logo / Image URL</label>
                    <input
                      type="url"
                      value={productForm.imageUrl}
                      onChange={(e) =>
                        setProductForm((f) => ({ ...f, imageUrl: e.target.value }))
                      }
                      placeholder="https://... (optional; falls back to text label)"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Subtitle (optional)</label>
                    <input
                      type="text"
                      value={productForm.subtitle}
                      onChange={(e) =>
                        setProductForm((f) => ({ ...f, subtitle: e.target.value }))
                      }
                      placeholder="Short one-line caption"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Custom Tile Badge (optional)</label>
                    <input
                      type="text"
                      value={productForm.badgeText}
                      onChange={(e) =>
                        setProductForm((f) => ({ ...f, badgeText: e.target.value }))
                      }
                      placeholder="Defaults to price"
                      className={inputClass}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className={labelClass}>Description</label>
                    <textarea
                      rows={2}
                      value={productForm.description}
                      onChange={(e) =>
                        setProductForm((f) => ({
                          ...f,
                          description: e.target.value,
                        }))
                      }
                      placeholder="Shown inside the buyer purchase modal"
                      className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-[13px] text-zinc-900 placeholder:text-zinc-400 focus:border-rose-500 focus:outline-none dark:border-zinc-800 dark:bg-[#0c0c0f] dark:text-zinc-100"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className={labelClass}>Delivery Note</label>
                    <input
                      type="text"
                      value={productForm.deliveryNote}
                      onChange={(e) =>
                        setProductForm((f) => ({
                          ...f,
                          deliveryNote: e.target.value,
                        }))
                      }
                      placeholder="Shown after purchase and inside My Orders"
                      className={inputClass}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-5 pt-1 sm:col-span-2">
                    <label className="flex cursor-pointer items-center gap-2 text-[13px] font-medium text-zinc-700 dark:text-zinc-300">
                      <input
                        type="checkbox"
                        checked={productForm.isHot}
                        onChange={(e) =>
                          setProductForm((f) => ({ ...f, isHot: e.target.checked }))
                        }
                        className="h-4 w-4 accent-rose-600"
                      />
                      <span>Feature in Hot Products</span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 text-[13px] font-medium text-zinc-700 dark:text-zinc-300">
                      <input
                        type="checkbox"
                        checked={productForm.active}
                        onChange={(e) =>
                          setProductForm((f) => ({
                            ...f,
                            active: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 accent-rose-600"
                      />
                      <span>Visible on storefront</span>
                    </label>
                  </div>
                </div>

                {/* Live card preview */}
                <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-[#0a0b0e]">
                  <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-zinc-500">
                    Live Preview
                  </p>
                  {productForm.layoutStyle === 'tile' ? (
                    <div className="mx-auto max-w-[210px]">
                      <LogTileSurface
                        compact
                        product={{
                          cardLabel: productForm.cardLabel || productForm.title || 'Tile',
                          accentColor: productForm.accentColor,
                          labelColor: productForm.labelColor,
                          imageUrl: productForm.imageUrl,
                          badgeText: productForm.badgeText,
                          price: Number(productForm.price) || 0,
                          pricePrefix: productForm.pricePrefix,
                          stock: Number(productForm.stock) || 0,
                        }}
                      />
                      <p className="mt-2 truncate text-[12.5px] font-semibold text-zinc-900 dark:text-white">
                        {productForm.title || 'Product title'}
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-[#1e3564] bg-[#0c1428] p-2.5">
                      <LogCardBanner
                        compact
                        cardLabel={productForm.cardLabel || productForm.title || 'LABEL'}
                        accentColor={productForm.accentColor}
                        labelColor={productForm.labelColor}
                        imageUrl={productForm.imageUrl}
                        watermarkPrefix={storeConfig.watermarkPrefix}
                        watermarkSuffix={storeConfig.watermarkSuffix}
                      />
                      <p className="mt-2.5 text-center text-[12.5px] font-extrabold uppercase text-white">
                        {productForm.title || 'PRODUCT TITLE'}
                      </p>
                      <div className="mt-2 flex h-8 items-center justify-center rounded-md bg-[#2563eb] text-[12px] font-bold text-white tabular-nums">
                        Purchase | {formatLogPrice(Number(productForm.price) || 0)}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-5 flex items-center justify-end gap-2 border-t border-zinc-200 pt-4 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setShowProductForm(false)}
                  className="h-9 cursor-pointer rounded-lg border border-zinc-200 px-3.5 text-[13px] font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-rose-600 px-4 text-[13px] font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
                >
                  {savingProduct && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  )}
                  <span>{editingProductId ? 'Save Changes' : 'Create Product'}</span>
                </button>
              </div>
            </form>
          )}

          {/* Filter bar */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[200px] flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Search products..."
                className="h-9 w-full rounded-lg border border-zinc-200 bg-white pr-3 pl-9 text-[13px] text-zinc-900 placeholder:text-zinc-400 focus:border-rose-500 focus:outline-none dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100"
              />
            </div>
            <select
              value={productCatFilter}
              onChange={(e) => setProductCatFilter(e.target.value)}
              className="h-9 rounded-lg border border-zinc-200 bg-white px-3 text-[13px] text-zinc-900 focus:border-rose-500 focus:outline-none dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100"
            >
              <option value="all">All categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          {/* Product table */}
          <div className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-[#111114]">
            {filteredProducts.length === 0 ? (
              <div className="px-6 py-12 text-center text-[13px] text-zinc-500 dark:text-zinc-400">
                No log products yet. Click Add Product or Load Starter Catalog.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] text-left text-[13px]">
                  <thead className="border-b border-zinc-200/80 bg-zinc-50/70 text-[11px] font-semibold uppercase tracking-[0.05em] text-zinc-500 dark:border-zinc-800/80 dark:bg-[#0d0d10] dark:text-zinc-400">
                    <tr>
                      <th className="px-4 py-2.5">Product</th>
                      <th className="px-4 py-2.5">Category</th>
                      <th className="px-4 py-2.5">Style</th>
                      <th className="px-4 py-2.5">Price</th>
                      <th className="px-4 py-2.5">Stock / Sold</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                    {filteredProducts.map((item) => (
                      <tr
                        key={item.id}
                        className="hover:bg-zinc-50/60 dark:hover:bg-[#16161b]/60"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <span
                              className="h-7 w-7 shrink-0 rounded-md border border-black/10"
                              style={{ backgroundColor: item.accentColor }}
                              aria-hidden="true"
                            />
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-zinc-950 dark:text-white">
                                {item.title}
                              </p>
                              <p className="truncate text-[11.5px] text-zinc-500 dark:text-zinc-400">
                                {item.cardLabel}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-zinc-600 dark:text-zinc-300">
                          {item.categoryName}
                        </td>
                        <td className="px-4 py-3 text-zinc-600 capitalize dark:text-zinc-300">
                          {item.layoutStyle}
                        </td>
                        <td className="px-4 py-3 font-semibold text-zinc-950 tabular-nums dark:text-white">
                          {item.pricePrefix === 'from' ? 'From ' : ''}
                          {formatLogPrice(item.price)}
                        </td>
                        <td className="px-4 py-3 text-zinc-600 tabular-nums dark:text-zinc-300">
                          {item.stock} / {item.soldCount}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`text-[12px] font-semibold ${
                              item.active
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-zinc-400 dark:text-zinc-500'
                            }`}
                          >
                            {item.active ? 'Live' : 'Hidden'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              disabled={busyProductId === item.id}
                              onClick={() => void handleToggleHot(item)}
                              title={item.isHot ? 'Remove from Hot' : 'Mark as Hot'}
                              className={`cursor-pointer rounded-md p-1.5 transition-colors ${
                                item.isHot
                                  ? 'text-amber-500 hover:bg-amber-500/10'
                                  : 'text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200'
                              }`}
                            >
                              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={busyProductId === item.id}
                              onClick={() => void handleToggleActive(item)}
                              title={item.active ? 'Hide product' : 'Publish product'}
                              className="cursor-pointer rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                            >
                              {item.active ? (
                                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditProduct(item)}
                              title="Edit product"
                              className="cursor-pointer rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                            >
                              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            {confirmDeleteProdId === item.id ? (
                              <button
                                type="button"
                                disabled={busyProductId === item.id}
                                onClick={() => void handleDeleteProduct(item.id)}
                                className="cursor-pointer rounded-md bg-red-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-500"
                              >
                                Confirm
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteProdId(item.id)}
                                title="Delete product"
                                className="cursor-pointer rounded-md p-1.5 text-zinc-400 hover:bg-red-500/10 hover:text-red-500"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* --------------------------- CATEGORIES --------------------------- */}
      {subTab === 'categories' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => void handleCreateCategory(e)}
            className="flex flex-wrap items-end gap-2.5 rounded-xl border border-zinc-200/80 bg-white p-4 dark:border-zinc-800/80 dark:bg-[#111114]"
          >
            <div className="min-w-[200px] flex-1">
              <label className={labelClass}>New Category Name</label>
              <input
                type="text"
                required
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="e.g. Featured Bundles"
                className={inputClass}
              />
            </div>
            <div className="w-28">
              <label className={labelClass}>Sort Order</label>
              <input
                type="number"
                min="0"
                value={newCatSort}
                onChange={(e) => setNewCatSort(e.target.value)}
                className={`${inputClass} tabular-nums`}
              />
            </div>
            <button
              type="submit"
              disabled={savingCat}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-rose-600 px-4 text-[13px] font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
            >
              {savingCat ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Add</span>
            </button>
          </form>

          <div className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-[#111114]">
            {categories.length === 0 ? (
              <p className="px-6 py-10 text-center text-[13px] text-zinc-500 dark:text-zinc-400">
                No categories created yet.
              </p>
            ) : (
              <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                {categories.map((cat) => {
                  const isEditing = editingCatId === cat.id;
                  const count = products.filter((p) => p.categoryId === cat.id).length;
                  return (
                    <div
                      key={cat.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                    >
                      {isEditing ? (
                        <div className="flex flex-1 flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={editingCatName}
                            onChange={(e) => setEditingCatName(e.target.value)}
                            className="h-8 min-w-[180px] flex-1 rounded-md border border-zinc-300 bg-white px-2.5 text-[13px] dark:border-zinc-700 dark:bg-[#0c0c0f] dark:text-white"
                          />
                          <input
                            type="number"
                            min="0"
                            value={editingCatSort}
                            onChange={(e) => setEditingCatSort(e.target.value)}
                            className="h-8 w-20 rounded-md border border-zinc-300 bg-white px-2 text-[13px] tabular-nums dark:border-zinc-700 dark:bg-[#0c0c0f] dark:text-white"
                          />
                          <button
                            type="button"
                            disabled={busyCatId === cat.id}
                            onClick={() => void handleSaveCategoryEdit(cat.id)}
                            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md bg-rose-600 px-3 text-[12px] font-semibold text-white"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingCatId(null)}
                            className="h-8 cursor-pointer rounded-md border border-zinc-200 px-2.5 text-[12px] text-zinc-600 dark:border-zinc-700 dark:text-zinc-300"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          <div>
                            <p className="text-[13.5px] font-semibold text-zinc-950 dark:text-white">
                              {cat.name}
                            </p>
                            <p className="text-[11.5px] text-zinc-500 tabular-nums dark:text-zinc-400">
                              Order {cat.sortOrder} · {count} product
                              {count === 1 ? '' : 's'}
                            </p>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCatId(cat.id);
                                setEditingCatName(cat.name);
                                setEditingCatSort(String(cat.sortOrder));
                              }}
                              title="Edit category"
                              className="cursor-pointer rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                            >
                              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={busyCatId === cat.id}
                              onClick={() => void handleDeleteCategory(cat.id)}
                              title="Delete category"
                              className="cursor-pointer rounded-md p-1.5 text-zinc-400 hover:bg-red-500/10 hover:text-red-500"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ----------------------------- ORDERS ----------------------------- */}
      {subTab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[200px] flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Search by user, product, or order ID..."
                className="h-9 w-full rounded-lg border border-zinc-200 bg-white pr-3 pl-9 text-[13px] text-zinc-900 placeholder:text-zinc-400 focus:border-rose-500 focus:outline-none dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100"
              />
            </div>
            <select
              value={orderStatusFilter}
              onChange={(e) =>
                setOrderStatusFilter(e.target.value as 'all' | LogOrderStatus)
              }
              className="h-9 rounded-lg border border-zinc-200 bg-white px-3 text-[13px] text-zinc-900 focus:border-rose-500 focus:outline-none dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100"
            >
              <option value="all">All statuses</option>
              <option value="Pending">Pending</option>
              <option value="Completed">Completed</option>
              <option value="Refunded">Refunded</option>
            </select>
          </div>

          <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
            <div className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-[#111114]">
              {filteredOrders.length === 0 ? (
                <p className="px-6 py-12 text-center text-[13px] text-zinc-500 dark:text-zinc-400">
                  No log orders match the current filters.
                </p>
              ) : (
                <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                  {filteredOrders.map((order) => {
                    const selected = activeOrder?.id === order.id;
                    return (
                      <button
                        key={order.id}
                        type="button"
                        onClick={() => openOrderEditor(order)}
                        className={`flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${
                          selected
                            ? 'bg-rose-50/70 dark:bg-rose-500/10'
                            : 'hover:bg-zinc-50/70 dark:hover:bg-[#16161b]'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[13.5px] font-semibold text-zinc-950 dark:text-white">
                            {order.productTitle}
                          </p>
                          <p className="mt-0.5 text-[12px] text-zinc-500 tabular-nums dark:text-zinc-400">
                            @{order.ownerUsername} · Qty {order.quantity} ·{' '}
                            {formatAdminDate(order.createdAt)}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-[13.5px] font-bold text-zinc-950 tabular-nums dark:text-white">
                            {formatLogPrice(order.totalAmount)}
                          </p>
                          <p
                            className={`text-[11.5px] font-semibold ${productStatusText(
                              order.status
                            )}`}
                          >
                            {order.status}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Order fulfillment side panel */}
            <div className="rounded-xl border border-zinc-200/80 bg-white p-4 dark:border-zinc-800/80 dark:bg-[#111114]">
              {activeOrder ? (
                <form onSubmit={(e) => void handleSaveOrder(e)} className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-zinc-500">
                        Order #{activeOrder.id.slice(0, 8)}
                      </p>
                      <h3 className="text-[14.5px] font-bold text-zinc-950 dark:text-white">
                        {activeOrder.productTitle}
                      </h3>
                      <p className="text-[12px] text-zinc-500 tabular-nums dark:text-zinc-400">
                        @{activeOrder.ownerUsername} · Qty {activeOrder.quantity} ·{' '}
                        {formatLogPrice(activeOrder.totalAmount)}
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className={labelClass}>Order Status</label>
                    <select
                      value={orderDraftStatus}
                      onChange={(e) =>
                        setOrderDraftStatus(e.target.value as LogOrderStatus)
                      }
                      className={inputClass}
                    >
                      <option value="Pending">Pending</option>
                      <option value="Completed">Completed</option>
                      <option value="Refunded">Refunded</option>
                    </select>
                  </div>

                  <div>
                    <label className={labelClass}>Delivered Content</label>
                    <textarea
                      rows={5}
                      value={orderDraftContent}
                      onChange={(e) => setOrderDraftContent(e.target.value)}
                      placeholder="Paste fulfilled log payload or account credentials shown to the buyer..."
                      className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 font-mono text-[12px] text-zinc-900 placeholder:text-zinc-400 focus:border-rose-500 focus:outline-none dark:border-zinc-800 dark:bg-[#0c0c0f] dark:text-zinc-100"
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Delivery Note</label>
                    <input
                      type="text"
                      value={orderDraftNote}
                      onChange={(e) => setOrderDraftNote(e.target.value)}
                      className={inputClass}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={savingOrder}
                    className="flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-rose-600 text-[13px] font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
                  >
                    {savingOrder && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    )}
                    <span>Save Fulfillment</span>
                  </button>

                  {activeOrder.status !== 'Refunded' && (
                    <button
                      type="button"
                      disabled={refundingOrderId === activeOrder.id}
                      onClick={() => void handleRefundOrder(activeOrder)}
                      className="flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 text-[13px] font-semibold text-sky-700 hover:bg-sky-100 disabled:opacity-60 dark:border-sky-500/40 dark:bg-sky-500/10 dark:text-sky-300 dark:hover:bg-sky-500/20"
                    >
                      {refundingOrderId === activeOrder.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>
                        Refund {formatLogPrice(activeOrder.totalAmount)} to Balance
                      </span>
                    </button>
                  )}
                </form>
              ) : (
                <p className="py-12 text-center text-[13px] text-zinc-500 dark:text-zinc-400">
                  Select an order to deliver content, update status, or refund.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* --------------------------- STOREFRONT --------------------------- */}
      {subTab === 'storefront' && (
        <form
          onSubmit={(e) => void handleSaveStoreConfig(e)}
          className="max-w-[680px] space-y-4 rounded-xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800/80 dark:bg-[#111114]"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className={labelClass}>Header Title</label>
              <input
                type="text"
                required
                value={cfgForm.heroTitle}
                onChange={(e) =>
                  setCfgForm((c) => ({ ...c, heroTitle: e.target.value }))
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Header Subtitle</label>
              <input
                type="text"
                value={cfgForm.heroSubtitle}
                onChange={(e) =>
                  setCfgForm((c) => ({ ...c, heroSubtitle: e.target.value }))
                }
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Card Watermark Prefix (Blue)</label>
              <input
                type="text"
                value={cfgForm.watermarkPrefix}
                onChange={(e) =>
                  setCfgForm((c) => ({ ...c, watermarkPrefix: e.target.value }))
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Card Watermark Suffix (White)</label>
              <input
                type="text"
                value={cfgForm.watermarkSuffix}
                onChange={(e) =>
                  setCfgForm((c) => ({ ...c, watermarkSuffix: e.target.value }))
                }
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Featured Section Heading</label>
              <input
                type="text"
                value={cfgForm.hotSectionTitle}
                onChange={(e) =>
                  setCfgForm((c) => ({ ...c, hotSectionTitle: e.target.value }))
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Grid Section Heading</label>
              <input
                type="text"
                value={cfgForm.gridSectionTitle}
                onChange={(e) =>
                  setCfgForm((c) => ({ ...c, gridSectionTitle: e.target.value }))
                }
                className={inputClass}
              />
            </div>

            <div className="sm:col-span-2">
              <label className={labelClass}>
                Floating Telegram URL (optional)
              </label>
              <input
                type="url"
                value={cfgForm.telegramUrl}
                onChange={(e) =>
                  setCfgForm((c) => ({ ...c, telegramUrl: e.target.value }))
                }
                placeholder="https://t.me/... (blank routes to in-app Community)"
                className={inputClass}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-1">
            <label className="flex cursor-pointer items-center gap-2 text-[13px] font-medium text-zinc-700 dark:text-zinc-300">
              <input
                type="checkbox"
                checked={cfgForm.showFloatingSupport}
                onChange={(e) =>
                  setCfgForm((c) => ({
                    ...c,
                    showFloatingSupport: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-rose-600"
              />
              <span>Show floating Telegram &amp; Support buttons</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-[13px] font-medium text-zinc-700 dark:text-zinc-300">
              <input
                type="checkbox"
                checked={cfgForm.showBackToTop}
                onChange={(e) =>
                  setCfgForm((c) => ({ ...c, showBackToTop: e.target.checked }))
                }
                className="h-4 w-4 accent-rose-600"
              />
              <span>Show Back To Top button</span>
            </label>
          </div>

          <div className="border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <button
              type="submit"
              disabled={savingCfg}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-rose-600 px-4 text-[13px] font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
            >
              {savingCfg && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              )}
              <span>Save Storefront Settings</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

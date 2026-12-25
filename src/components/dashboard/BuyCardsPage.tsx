import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Filter,
  Info,
  Loader2,
  Search,
  ShoppingCart,
  X,
} from 'lucide-react';
import {
  formatCurrency,
  type DashboardSectionId,
} from '../../lib/dashboardNav';
import { auth, loadAvailableCardListings, loadCardBases, purchaseCardListings } from '../../lib/firebase';
import {
  BUY_CARD_COLUMNS,
  DEFAULT_BUY_CARD_COLUMNS,
  DEFAULT_BUY_CARD_FILTERS,
  calculateSelectedTotal,
  countActiveDrawerFilters,
  extractBaseOptions,
  extractFacetOptions,
  filterCardListings,
  type BuyCardColumnId,
  type BuyCardFilters,
  type CardBase,
  type CardListing,
} from '../../lib/buyCards';
import type { RoutePath } from '../../lib/validation';
import { BuyCardsFiltersDrawer } from './BuyCardsFiltersDrawer';

interface BuyCardsPageProps {
  balance: number;
  onSelectSection: (section: DashboardSectionId) => void;
  onNavigateLegal: (path: Extract<RoutePath, '/auth/terms' | '/auth/tos'>) => void;
}

export function BuyCardsPage({
  balance,
  onSelectSection,
  onNavigateLegal,
}: BuyCardsPageProps) {
  const [listings, setListings] = useState<CardListing[]>([]);
  const [bases, setBases] = useState<CardBase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [filters, setFilters] = useState<BuyCardFilters>(
    DEFAULT_BUY_CARD_FILTERS
  );
  const [columnVisibility, setColumnVisibility] = useState<
    Record<BuyCardColumnId, boolean>
  >(DEFAULT_BUY_CARD_COLUMNS);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  const [baseMenuOpen, setBaseMenuOpen] = useState(false);
  const [columnsMenuOpen, setColumnsMenuOpen] = useState(false);
  const [filtersDrawerOpen, setFiltersDrawerOpen] = useState(false);
  const [purchasing, setPurchasing] = useState(false);
  const [buyingCardId, setBuyingCardId] = useState<string | null>(null);
  const [infoCard, setInfoCard] = useState<CardListing | null>(null);
  const [checkoutMessage, setCheckoutMessage] = useState<{
    kind: 'error' | 'info';
    text: string;
  } | null>(null);

  const baseMenuRef = useRef<HTMLDivElement | null>(null);
  const columnsMenuRef = useRef<HTMLDivElement | null>(null);

  const fetchListings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rows, loadedBases] = await Promise.all([
        loadAvailableCardListings(),
        loadCardBases().catch(() => [] as CardBase[]),
      ]);
      setListings(rows);
      setBases(loadedBases);
    } catch {
      setError('Unable to load available card listings right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchListings();
  }, [fetchListings]);

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (
        baseMenuOpen &&
        baseMenuRef.current &&
        !baseMenuRef.current.contains(e.target as Node)
      ) {
        setBaseMenuOpen(false);
      }
      if (
        columnsMenuOpen &&
        columnsMenuRef.current &&
        !columnsMenuRef.current.contains(e.target as Node)
      ) {
        setColumnsMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setBaseMenuOpen(false);
        setColumnsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [baseMenuOpen, columnsMenuOpen]);

  const baseOptions = useMemo(
    () => extractBaseOptions(listings, bases),
    [listings, bases]
  );
  const facets = useMemo(() => extractFacetOptions(listings), [listings]);
  const filteredListings = useMemo(
    () => filterCardListings(listings, filters),
    [listings, filters]
  );
  const activeDrawerCount = useMemo(
    () => countActiveDrawerFilters(filters),
    [filters]
  );
  const selectionSummary = useMemo(
    () => calculateSelectedTotal(listings, selectedIds),
    [listings, selectedIds]
  );

  const allFilteredSelected =
    filteredListings.length > 0 &&
    filteredListings.every((item) => selectedIds.has(item.id));

  const visibleColumnCount = useMemo(
    () =>
      1 +
      BUY_CARD_COLUMNS.filter((col) => columnVisibility[col.id]).length,
    [columnVisibility]
  );

  const toggleSelectAll = () => {
    setCheckoutMessage(null);
    if (allFilteredSelected) {
      setSelectedIds(new Set());
      return;
    }
    setSelectedIds(new Set(filteredListings.map((item) => item.id)));
  };

  const toggleSelectOne = (id: string) => {
    setCheckoutMessage(null);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleColumn = (columnId: BuyCardColumnId) => {
    setColumnVisibility((prev) => ({
      ...prev,
      [columnId]: !prev[columnId],
    }));
  };

  const executePurchase = async (cardIds: string[], totalAmount: number) => {
    if (cardIds.length === 0 || purchasing) return;

    if (balance < totalAmount) {
      setCheckoutMessage({
        kind: 'error',
        text: `Insufficient balance (${formatCurrency(balance)}) for ${cardIds.length} selected ${
          cardIds.length === 1 ? 'card' : 'cards'
        } (${formatCurrency(totalAmount)}). Please deposit funds first.`,
      });
      return;
    }

    const uid = auth.currentUser?.uid;
    if (!uid) {
      setCheckoutMessage({
        kind: 'error',
        text: 'Please sign in to complete your purchase.',
      });
      return;
    }

    setPurchasing(true);
    if (cardIds.length === 1) {
      setBuyingCardId(cardIds[0]);
    }
    setCheckoutMessage(null);
    try {
      const result = await purchaseCardListings(uid, cardIds);
      setCheckoutMessage({
        kind: 'info',
        text: `Successfully purchased ${result.count} ${
          result.count === 1 ? 'card' : 'cards'
        } for ${formatCurrency(result.totalAmount)}! Order ID: ${result.orderId}. View your cards in My Orders.`,
      });
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const id of cardIds) next.delete(id);
        return next;
      });
      if (infoCard && cardIds.includes(infoCard.id)) {
        setInfoCard(null);
      }
      await fetchListings();
    } catch (err: unknown) {
      const errMsg =
        err instanceof Error ? err.message : 'Checkout fulfillment failed.';
      setCheckoutMessage({
        kind: 'error',
        text: errMsg,
      });
    } finally {
      setPurchasing(false);
      setBuyingCardId(null);
    }
  };

  const handleBuySelected = () =>
    executePurchase(Array.from(selectedIds), selectionSummary.totalAmount);

  const handleBuySingle = (card: CardListing) =>
    executePurchase([card.id], card.pricePerCard);

  const selectedBaseLabel =
    filters.baseName === 'all' ? 'All Bases' : filters.baseName;

  return (
    <div className="mx-auto flex min-h-[calc(100vh-56px)] w-full flex-col justify-between px-4 py-6 sm:px-6 lg:px-7">
      <div>
        {/* Page Header */}
        <div>
          <h1 className="font-display text-[26px] font-bold tracking-tight text-zinc-950 dark:text-white">
            Buy Cards
          </h1>
          <p className="mt-1 text-[13.5px] text-zinc-500 dark:text-zinc-400">
            Purchase credit cards from available bases
          </p>
        </div>

        {/* Search + Filter by Base + Filters Row */}
        <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <label htmlFor="buy-cards-search" className="sr-only">
              Search cards, base name, BIN, brand
            </label>
            <input
              id="buy-cards-search"
              type="text"
              value={filters.search}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, search: e.target.value }))
              }
              placeholder="Search cards, base name, BIN, brand..."
              className="h-10 w-full rounded-lg border border-zinc-200 bg-white pr-3 pl-9 text-[13px] text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-zinc-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-[12.5px] font-medium text-zinc-500 dark:text-zinc-400">
              Filter by Base:
            </span>

            {/* Base Selector Dropdown */}
            <div ref={baseMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setBaseMenuOpen((prev) => !prev)}
                aria-expanded={baseMenuOpen}
                aria-haspopup="listbox"
                className="inline-flex h-10 min-w-[165px] cursor-pointer items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-white px-3 text-[13px] font-medium text-zinc-900 transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100 dark:hover:bg-[#18181c]"
              >
                <span className="max-w-[180px] truncate">{selectedBaseLabel}</span>
                <ChevronDown
                  className="h-3.5 w-3.5 shrink-0 text-zinc-500"
                  aria-hidden="true"
                />
              </button>

              {baseMenuOpen && (
                <div
                  role="listbox"
                  aria-label="Filter by Base"
                  className="rulf-scrollbar absolute right-0 top-[calc(100%+6px)] z-30 max-h-80 w-80 max-w-[85vw] overflow-y-auto rounded-lg border border-zinc-200 bg-white p-1.5 shadow-xl shadow-black/15 dark:border-zinc-800 dark:bg-[#141417] dark:shadow-black/50"
                >
                  <button
                    type="button"
                    role="option"
                    aria-selected={filters.baseName === 'all'}
                    onClick={() => {
                      setFilters((prev) => ({ ...prev, baseName: 'all' }));
                      setBaseMenuOpen(false);
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between rounded-md px-2.5 py-2 text-left text-[12.5px] font-medium transition-colors ${
                      filters.baseName === 'all'
                        ? 'bg-zinc-100 text-zinc-950 dark:bg-[#222227] dark:text-white'
                        : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-[#1d1d22]'
                    }`}
                  >
                    <span>All Bases</span>
                    {filters.baseName === 'all' && (
                      <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                  </button>

                  {baseOptions.map((option) => {
                    const isSelected = filters.baseName === option.baseName;
                    return (
                      <button
                        key={option.baseName}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          setFilters((prev) => ({
                            ...prev,
                            baseName: option.baseName,
                          }));
                          setBaseMenuOpen(false);
                        }}
                        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-[12.5px] font-medium transition-colors ${
                          isSelected
                            ? 'bg-zinc-100 text-zinc-950 dark:bg-[#222227] dark:text-white'
                            : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-[#1d1d22]'
                        }`}
                      >
                        <span className="truncate">
                          {option.baseName} ({option.count}{' '}
                          {option.count === 1 ? 'card' : 'cards'})
                        </span>
                        {isSelected && (
                          <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Filters Drawer Toggle */}
            <button
              type="button"
              onClick={() => setFiltersDrawerOpen(true)}
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3.5 text-[13px] font-semibold text-zinc-900 transition-colors hover:bg-zinc-50 whitespace-nowrap shrink-0 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100 dark:hover:bg-[#18181c]"
            >
              <Filter className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {activeDrawerCount > 0
                  ? `Filters (${activeDrawerCount})`
                  : 'Filters'}
              </span>
            </button>
          </div>
        </div>

        {/* Buy Selected Action */}
        <div className="mt-3.5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleBuySelected}
            disabled={selectionSummary.count === 0}
            className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg bg-zinc-900 px-3.5 text-[13px] font-semibold tabular-nums text-white transition-colors hover:bg-zinc-800 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500 whitespace-nowrap dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white dark:disabled:bg-zinc-800 dark:disabled:text-zinc-500"
          >
            <ShoppingCart className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              Buy Selected ({selectionSummary.count})
              {selectionSummary.count > 0
                ? ` · ${formatCurrency(selectionSummary.totalAmount)}`
                : ''}
            </span>
          </button>

          {checkoutMessage && (
            <div
              role={checkoutMessage.kind === 'error' ? 'alert' : 'status'}
              className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-[12.5px] ${
                checkoutMessage.kind === 'error'
                  ? 'border-red-300 bg-red-50 text-red-800 dark:border-red-500/40 dark:bg-red-950/35 dark:text-red-200'
                  : 'border-zinc-200 bg-zinc-100 text-zinc-800 dark:border-zinc-800 dark:bg-[#16161b] dark:text-zinc-200'
              }`}
            >
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{checkoutMessage.text}</span>
              {checkoutMessage.kind === 'error' && (
                <button
                  type="button"
                  onClick={() => onSelectSection('deposit')}
                  className="ml-1 cursor-pointer font-semibold underline underline-offset-2"
                >
                  Deposit
                </button>
              )}
            </div>
          )}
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
              className="rulf-scrollbar absolute top-[calc(100%+6px)] left-0 z-30 max-h-80 w-44 overflow-y-auto rounded-lg border border-zinc-200 bg-white p-1.5 shadow-xl shadow-black/15 dark:border-zinc-800 dark:bg-[#141417] dark:shadow-black/50"
            >
              {BUY_CARD_COLUMNS.map((col) => {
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
                        <Check
                          className="h-3.5 w-3.5 text-zinc-950 dark:text-white"
                          aria-hidden="true"
                        />
                      )}
                    </span>
                    <span>{col.menuLabel}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Cards Catalog Table */}
        <section
          aria-label="Available cards catalog"
          className="mt-3 overflow-hidden rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-[#111114]"
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1180px] border-collapse text-left">
              <thead>
                <tr className="border-b border-zinc-200/80 text-[12.5px] font-medium text-zinc-500 dark:border-zinc-800/80 dark:text-zinc-400">
                  <th scope="col" className="w-10 py-3 pr-2 pl-4">
                    <input
                      type="checkbox"
                      aria-label="Select all cards"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAll}
                      className="h-3.5 w-3.5 cursor-pointer rounded border-zinc-300 bg-transparent accent-zinc-900 dark:border-zinc-700 dark:accent-zinc-200"
                    />
                  </th>
                  {BUY_CARD_COLUMNS.map(
                    (col) =>
                      columnVisibility[col.id] && (
                        <th
                          key={col.id}
                          scope="col"
                          className={`py-3 pr-4 font-medium ${
                            col.id === 'pricePerCard' ? 'text-right' : ''
                          }`}
                        >
                          {col.headerLabel}
                        </th>
                      )
                  )}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={visibleColumnCount}
                      className="py-14 text-center text-[13px] text-zinc-500 dark:text-zinc-400"
                    >
                      Loading available cards...
                    </td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td
                      colSpan={visibleColumnCount}
                      className="py-14 text-center text-[13px] font-medium text-red-600 dark:text-red-400"
                    >
                      {error}
                    </td>
                  </tr>
                ) : filteredListings.length === 0 ? (
                  <tr>
                    <td colSpan={visibleColumnCount} className="px-6 py-16 text-center">
                      <p className="text-[14px] font-semibold text-zinc-800 dark:text-zinc-200">
                        {listings.length === 0
                          ? 'No cards available yet'
                          : 'No matching cards found'}
                      </p>
                      <p className="mt-1 text-[12.5px] text-zinc-500 dark:text-zinc-400">
                        {listings.length === 0
                          ? 'Available card bases and masked listings will appear here once stocked.'
                          : 'Try adjusting your search query, base filter, or drawer filters.'}
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredListings.map((card) => {
                    const isSelected = selectedIds.has(card.id);
                    return (
                      <tr
                        key={card.id}
                        onClick={() => toggleSelectOne(card.id)}
                        className="cursor-pointer border-b border-zinc-200/70 text-[12.5px] transition-colors last:border-b-0 hover:bg-zinc-50/90 dark:border-zinc-800/70 dark:hover:bg-[#16161b]"
                      >
                        <td
                          className="py-3 pr-2 pl-4"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            aria-label={`Select card ending ${card.last4}`}
                            checked={isSelected}
                            onChange={() => toggleSelectOne(card.id)}
                            className="h-3.5 w-3.5 cursor-pointer rounded border-zinc-300 bg-transparent accent-zinc-900 dark:border-zinc-700 dark:accent-zinc-200"
                          />
                        </td>

                        {columnVisibility.number && (
                          <td className="py-3 pr-4 font-mono font-medium text-blue-600 dark:text-blue-400">
                            {card.last4}
                          </td>
                        )}
                        {columnVisibility.bin && (
                          <td className="py-3 pr-4 font-mono tabular-nums text-zinc-800 dark:text-zinc-200">
                            {card.bin}
                          </td>
                        )}
                        {columnVisibility.brand && (
                          <td className="py-3 pr-4">
                            <span className="inline-flex items-center rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-semibold uppercase text-zinc-700 dark:border-zinc-700 dark:bg-[#18181c] dark:text-zinc-200">
                              {card.brand}
                            </span>
                          </td>
                        )}
                        {columnVisibility.type && (
                          <td className="py-3 pr-4 uppercase text-zinc-700 dark:text-zinc-300">
                            {card.type}
                          </td>
                        )}
                        {columnVisibility.level && (
                          <td className="py-3 pr-4 uppercase text-zinc-700 dark:text-zinc-300">
                            {card.level}
                          </td>
                        )}
                        {columnVisibility.issuer && (
                          <td className="max-w-[260px] truncate py-3 pr-4 uppercase text-zinc-700 dark:text-zinc-300">
                            {card.issuer}
                          </td>
                        )}
                        {columnVisibility.country && (
                          <td className="py-3 pr-4 text-zinc-700 dark:text-zinc-300">
                            {card.country}
                          </td>
                        )}
                        {columnVisibility.city && (
                          <td className="py-3 pr-4 text-zinc-700 dark:text-zinc-300">
                            {card.city}
                          </td>
                        )}
                        {columnVisibility.state && (
                          <td className="py-3 pr-4 text-zinc-700 dark:text-zinc-300">
                            {card.state || '-'}
                          </td>
                        )}
                        {columnVisibility.zip && (
                          <td className="py-3 pr-4 tabular-nums text-zinc-700 dark:text-zinc-300">
                            {card.zip}
                          </td>
                        )}
                        {columnVisibility.baseName && (
                          <td className="py-3 pr-4">
                            <div className="flex items-center gap-2 whitespace-nowrap">
                              <span className="max-w-[210px] truncate font-semibold text-zinc-950 dark:text-white">
                                {card.baseName}
                              </span>
                              <span className="inline-flex shrink-0 items-center rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-600 dark:border-zinc-700/80 dark:bg-[#17171b] dark:text-zinc-300">
                                {card.refundable ? 'Refundable' : 'Non-refundable'}
                              </span>
                            </div>
                          </td>
                        )}
                        {columnVisibility.pricePerCard && (
                          <td className="py-3 pr-4 text-right font-semibold tabular-nums whitespace-nowrap text-zinc-950 dark:text-white">
                            {formatCurrency(card.pricePerCard)}
                          </td>
                        )}
                        {columnVisibility.actions && (
                          <td
                            className="py-2.5 pr-4"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-2 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setInfoCard(card)}
                                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-[12.5px] font-medium text-zinc-800 transition-colors hover:bg-zinc-100 whitespace-nowrap dark:border-zinc-700 dark:bg-[#141417] dark:text-zinc-100 dark:hover:bg-[#1e1e24]"
                              >
                                <Info
                                  className="h-3.5 w-3.5 shrink-0"
                                  aria-hidden="true"
                                />
                                <span>Info</span>
                              </button>
                              <button
                                type="button"
                                disabled={purchasing}
                                onClick={() => void handleBuySingle(card)}
                                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
                              >
                                {buyingCardId === card.id ? (
                                  <Loader2
                                    className="h-3.5 w-3.5 shrink-0 animate-spin"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <ShoppingCart
                                    className="h-3.5 w-3.5 shrink-0"
                                    aria-hidden="true"
                                  />
                                )}
                                <span>Buy</span>
                              </button>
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

      <BuyCardsFiltersDrawer
        open={filtersDrawerOpen}
        filters={filters}
        facets={facets}
        resultCount={filteredListings.length}
        activeFilterCount={activeDrawerCount}
        onChangeFilters={setFilters}
        onClose={() => setFiltersDrawerOpen(false)}
      />

      {infoCard && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label="Card details"
          onClick={() => setInfoCard(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-[#111114]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-zinc-200/80 pb-4 dark:border-zinc-800/80">
              <div>
                <p className="font-mono text-[13px] font-semibold text-zinc-950 dark:text-white">
                  {infoCard.bin}••••{infoCard.last4}
                </p>
                <p className="mt-0.5 text-[12.5px] text-zinc-500 dark:text-zinc-400">
                  {infoCard.baseName} ·{' '}
                  {infoCard.refundable ? 'Refundable' : 'Non-refundable'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInfoCard(null)}
                aria-label="Close card details"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5 text-[12.5px]">
              <div>
                <dt className="text-zinc-500 dark:text-zinc-400">Brand / Type</dt>
                <dd className="font-medium uppercase text-zinc-950 dark:text-zinc-100">
                  {infoCard.brand} · {infoCard.type}
                </dd>
              </div>
              <div>
                <dt className="text-zinc-500 dark:text-zinc-400">Level</dt>
                <dd className="font-medium uppercase text-zinc-950 dark:text-zinc-100">
                  {infoCard.level}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-zinc-500 dark:text-zinc-400">Issuer</dt>
                <dd className="font-medium uppercase text-zinc-950 dark:text-zinc-100">
                  {infoCard.issuer}
                </dd>
              </div>
              <div>
                <dt className="text-zinc-500 dark:text-zinc-400">Location</dt>
                <dd className="font-medium text-zinc-950 dark:text-zinc-100">
                  {[infoCard.city, infoCard.state, infoCard.country]
                    .filter(Boolean)
                    .join(', ') || '-'}
                </dd>
              </div>
              <div>
                <dt className="text-zinc-500 dark:text-zinc-400">ZIP</dt>
                <dd className="font-mono font-medium tabular-nums text-zinc-950 dark:text-zinc-100">
                  {infoCard.zip || '-'}
                </dd>
              </div>
            </dl>

            <div className="mt-4 border-t border-zinc-200/80 pt-4 dark:border-zinc-800/80">
              <p className="mb-2 text-[11.5px] font-semibold uppercase tracking-wide text-zinc-400 dark:text-zinc-500">
                Included Details
              </p>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[12.5px]">
                {[
                  ['Name', infoCard.hasName],
                  ['Full Address', infoCard.hasFullAddress],
                  ['Email', infoCard.hasEmail],
                  ['Phone', infoCard.hasPhone],
                  ['DOB', infoCard.hasDob],
                  ['SSN', infoCard.hasSsn],
                  ['IP Address', infoCard.hasIpAddress],
                  ['User Agent', infoCard.hasUserAgent],
                ].map(([label, present]) => (
                  <div
                    key={label as string}
                    className="flex items-center justify-between"
                  >
                    <span className="text-zinc-600 dark:text-zinc-400">
                      {label as string}
                    </span>
                    <span
                      className={`font-semibold ${
                        present
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-zinc-400 dark:text-zinc-600'
                      }`}
                    >
                      {present ? 'Yes' : 'No'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between gap-3 border-t border-zinc-200/80 pt-4 dark:border-zinc-800/80">
              <div>
                <p className="text-[11.5px] text-zinc-500 dark:text-zinc-400">
                  Price
                </p>
                <p className="font-display text-[20px] font-bold tabular-nums text-zinc-950 dark:text-white">
                  {formatCurrency(infoCard.pricePerCard)}
                </p>
              </div>
              <button
                type="button"
                disabled={purchasing}
                onClick={() => void handleBuySingle(infoCard)}
                className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-zinc-950 px-5 text-[13px] font-semibold text-white transition-colors hover:bg-zinc-800 disabled:opacity-50 whitespace-nowrap dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
              >
                {buyingCardId === infoCard.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                )}
                <span>Buy Now</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

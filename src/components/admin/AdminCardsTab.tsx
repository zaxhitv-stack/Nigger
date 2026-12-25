import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  Check,
  Eye,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { MAX_BULK_CARDS, formatAdminMetricCurrency } from '../../lib/admin';
import {
  adminUpdateCardBase,
  adminUpdateCardListingsBinMetadata,
} from '../../lib/adminFirebase';
import {
  applyBinMetadataToDraft,
  fetchBinMetadataBatch,
  type BinMetadata,
} from '../../lib/binLookup';
import type { CardBase, CardListing } from '../../lib/buyCards';
import {
  extractPriceFromBaseName,
  parseBulkCardsInput,
  type ParsedCardDraft,
} from '../../lib/cardParser';
import {
  adminCreateBulkCardListings,
  adminCreateCardBase,
  adminDeleteCardBase,
  adminDeleteCardListing,
  adminUpdateCardListingStatus,
} from '../../lib/firebase';

interface AdminCardsTabProps {
  cards: CardListing[];
  bases: CardBase[];
  onChange: (next: CardListing[]) => void;
  onBasesChange: (next: CardBase[]) => void;
}

export function AdminCardsTab({
  cards,
  bases,
  onChange,
  onBasesChange,
}: AdminCardsTabProps) {
  const [subTab, setSubTab] = useState<'stock' | 'bases'>('stock');

  // Add card form
  const [rawInput, setRawInput] = useState('');
  const [selectedBaseName, setSelectedBaseName] = useState('');
  const [pricePerCard, setPricePerCard] = useState('5.00');
  const [fallbackIssuer, setFallbackIssuer] = useState('UNKNOWN BANK');
  const [fallbackCountry, setFallbackCountry] = useState('USA');
  const [showFallbackFields, setShowFallbackFields] = useState(false);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [addSuccess, setAddSuccess] = useState<string | null>(null);
  const [binLookupMap, setBinLookupMap] = useState<Record<string, BinMetadata>>({});
  const [lookingUpBins, setLookingUpBins] = useState(false);
  const [syncingStockBins, setSyncingStockBins] = useState(false);
  const [stockNotice, setStockNotice] = useState<string | null>(null);
  const binRequestedRef = useRef<Set<string>>(new Set());
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Stock filter
  const [stockSearch, setStockSearch] = useState('');
  const [stockBaseFilter, setStockBaseFilter] = useState('all');
  const [stockStatusFilter, setStockStatusFilter] = useState<
    'all' | 'available' | 'sold'
  >('all');
  const [busyCardId, setBusyCardId] = useState<string | null>(null);

  // Bases management
  const [newBaseName, setNewBaseName] = useState('');
  const [newBaseRefundable, setNewBaseRefundable] = useState(true);
  const [creatingBase, setCreatingBase] = useState(false);
  const [baseError, setBaseError] = useState<string | null>(null);
  const [baseSuccess, setBaseSuccess] = useState<string | null>(null);
  const [rateDrafts, setRateDrafts] = useState<Record<string, string>>({});
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [busyBaseId, setBusyBaseId] = useState<string | null>(null);

  const activeBase = useMemo(
    () => bases.find((b) => b.name === selectedBaseName) ?? null,
    [bases, selectedBaseName]
  );

  const rawParsedPreview: ParsedCardDraft[] = useMemo(() => {
    if (!rawInput.trim() || !selectedBaseName) return [];
    return parseBulkCardsInput(rawInput, {
      baseName: selectedBaseName,
      pricePerCard,
      refundable: activeBase?.refundable ?? true,
      fallbackIssuer,
      fallbackCountry,
    }).slice(0, MAX_BULK_CARDS);
  }, [rawInput, selectedBaseName, pricePerCard, activeBase, fallbackIssuer, fallbackCountry]);

  useEffect(() => {
    const missingBins = Array.from(
      new Set(
        rawParsedPreview
          .map((d) => d.bin.replace(/\D/g, '').slice(0, 8))
          .filter(
            (b) =>
              /^\d{6,8}$/.test(b) &&
              !binLookupMap[b] &&
              !binRequestedRef.current.has(b)
          )
      )
    );
    if (missingBins.length === 0) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      missingBins.forEach((b) => binRequestedRef.current.add(b));
      setLookingUpBins(true);
      void fetchBinMetadataBatch(missingBins)
        .then((fetched) => {
          if (cancelled || Object.keys(fetched).length === 0) return;
          setBinLookupMap((prev) => ({ ...prev, ...fetched }));
        })
        .finally(() => {
          if (!cancelled) setLookingUpBins(false);
        });
    }, 400);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [rawParsedPreview, binLookupMap]);

  const parsedPreview: ParsedCardDraft[] = useMemo(
    () =>
      rawParsedPreview.map((draft) =>
        applyBinMetadataToDraft(draft, binLookupMap[draft.bin])
      ),
    [rawParsedPreview, binLookupMap]
  );

  const uniquePreviewBins = useMemo(
    () =>
      Array.from(
        new Set(
          parsedPreview
            .map((d) => d.bin.replace(/\D/g, '').slice(0, 8))
            .filter((b) => /^\d{6,8}$/.test(b))
        )
      ),
    [parsedPreview]
  );

  const matchedPreviewBinsCount = useMemo(
    () => uniquePreviewBins.filter((b) => Boolean(binLookupMap[b])).length,
    [uniquePreviewBins, binLookupMap]
  );

  const validPreviewCount = parsedPreview.filter((d) => d.valid).length;

  const baseStats = useMemo(() => {
    const map = new Map<string, { available: number; sold: number; avgPrice: number; totalPrice: number }>();
    for (const c of cards) {
      const prev = map.get(c.baseName) ?? { available: 0, sold: 0, avgPrice: 0, totalPrice: 0 };
      if (c.status === 'available') {
        prev.available += 1;
        prev.totalPrice += c.pricePerCard;
      } else {
        prev.sold += 1;
      }
      map.set(c.baseName, prev);
    }
    for (const [, val] of map.entries()) {
      val.avgPrice = val.available > 0 ? val.totalPrice / val.available : 0;
    }
    return map;
  }, [cards]);

  const filteredStock = useMemo(() => {
    const q = stockSearch.trim().toLowerCase();
    return cards.filter((card) => {
      if (stockBaseFilter !== 'all' && card.baseName !== stockBaseFilter) return false;
      if (stockStatusFilter !== 'all' && card.status !== stockStatusFilter) return false;
      if (!q) return true;
      return [
        card.last4,
        card.bin,
        card.brand,
        card.type,
        card.level,
        card.issuer,
        card.country,
        card.city,
        card.baseName,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [cards, stockSearch, stockBaseFilter, stockStatusFilter]);

  const availableCount = cards.filter((c) => c.status === 'available').length;

  const handleSelectBase = (name: string) => {
    setSelectedBaseName(name);
    const extracted = extractPriceFromBaseName(name);
    if (extracted) {
      setPricePerCard(extracted);
    }
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAddError(null);
    try {
      const text = await file.text();
      setRawInput(text);
    } catch {
      setAddError('Unable to read the uploaded file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleAddCards = async (e: FormEvent) => {
    e.preventDefault();
    setAddError(null);
    setAddSuccess(null);

    if (!selectedBaseName) {
      setAddError('Select a base before adding listings.');
      return;
    }
    if (!rawInput.trim()) {
      setAddError('Paste at least one line to add.');
      return;
    }

    const drafts = parseBulkCardsInput(rawInput, {
      baseName: selectedBaseName,
      pricePerCard,
      refundable: activeBase?.refundable ?? true,
      fallbackIssuer,
      fallbackCountry,
    }).slice(0, MAX_BULK_CARDS);

    const initialValidDrafts = drafts.filter((d) => d.valid);
    if (initialValidDrafts.length === 0) {
      setAddError(
        drafts[0]?.error || 'No valid lines could be parsed. Check format and base selection.'
      );
      return;
    }

    setAdding(true);
    try {
      const uniqueBins = Array.from(
        new Set(
          initialValidDrafts
            .map((d) => d.bin.replace(/\D/g, '').slice(0, 8))
            .filter((b) => /^\d{6,8}$/.test(b) && !binLookupMap[b])
        )
      );

      let resolvedMap = binLookupMap;
      if (uniqueBins.length > 0) {
        const fetched = await fetchBinMetadataBatch(uniqueBins);
        if (Object.keys(fetched).length > 0) {
          resolvedMap = { ...binLookupMap, ...fetched };
          setBinLookupMap(resolvedMap);
        }
      }

      const validDrafts = initialValidDrafts
        .map((d) => applyBinMetadataToDraft(d, resolvedMap[d.bin]))
        .filter((d) => d.valid);

      if (validDrafts.length === 0) {
        setAddError('No valid listings remained after BIN verification.');
        return;
      }

      const created = await adminCreateBulkCardListings(
        validDrafts.map((d) => ({
          last4: d.last4,
          bin: d.bin,
          brand: d.brand,
          type: d.type,
          level: d.level,
          issuer: d.issuer,
          country: d.country,
          city: d.city,
          state: d.state,
          zip: d.zip,
          baseName: d.baseName,
          pricePerCard: d.pricePerCard,
          refundable: d.refundable,
          hasEmail: d.hasEmail,
          hasPhone: d.hasPhone,
          hasName: d.hasName,
          hasFullAddress: d.hasFullAddress,
          hasDob: d.hasDob,
          hasSsn: d.hasSsn,
          hasIpAddress: d.hasIpAddress,
          hasUserAgent: d.hasUserAgent,
        }))
      );
      onChange([...created, ...cards]);
      setRawInput('');
      setAddSuccess(
        `Added ${created.length} listing${created.length === 1 ? '' : 's'} to ${selectedBaseName}${
          drafts.length > validDrafts.length
            ? ` (${drafts.length - validDrafts.length} skipped)`
            : ''
        }.`
      );
    } catch (err) {
      setAddError(
        err instanceof Error ? err.message : 'Unable to add card listings.'
      );
    } finally {
      setAdding(false);
    }
  };

  const handleSyncStockBins = async () => {
    const targetCards = filteredStock.filter((c) =>
      /^\d{6,8}$/.test(c.bin.replace(/\D/g, '').slice(0, 8))
    );
    if (targetCards.length === 0) {
      setStockNotice('No stocked cards with valid 6–8 digit BINs in this view.');
      return;
    }

    setSyncingStockBins(true);
    setStockNotice(null);
    setAddError(null);
    try {
      const bins = Array.from(
        new Set(targetCards.map((c) => c.bin.replace(/\D/g, '').slice(0, 8)))
      );
      const fetched = await fetchBinMetadataBatch(bins);
      const mergedMap = { ...binLookupMap, ...fetched };
      if (Object.keys(fetched).length > 0) {
        setBinLookupMap(mergedMap);
      }

      const updates: Array<{
        id: string;
        brand: string;
        type: string;
        level: string;
        issuer: string;
        country: string;
      }> = [];
      let matchedCount = 0;

      for (const card of targetCards) {
        const cleanBin = card.bin.replace(/\D/g, '').slice(0, 8);
        const meta = mergedMap[cleanBin];
        if (!meta) continue;
        matchedCount += 1;

        const nextBrand = meta.brand ? meta.brand.toUpperCase().slice(0, 40) : card.brand;
        const nextType = meta.type ? meta.type.toUpperCase().slice(0, 40) : card.type;
        const nextLevel = meta.level ? meta.level.toUpperCase().slice(0, 60) : card.level;
        const nextIssuer = meta.issuer ? meta.issuer.trim().slice(0, 160) : card.issuer;
        const nextCountry = meta.country ? meta.country.toUpperCase().slice(0, 40) : card.country;

        if (
          nextBrand !== card.brand ||
          nextType !== card.type ||
          nextLevel !== card.level ||
          nextIssuer !== card.issuer ||
          nextCountry !== card.country
        ) {
          updates.push({
            id: card.id,
            brand: nextBrand,
            type: nextType,
            level: nextLevel,
            issuer: nextIssuer,
            country: nextCountry,
          });
        }
      }

      if (updates.length > 0) {
        await adminUpdateCardListingsBinMetadata(updates);
        const updateById = new Map(updates.map((u) => [u.id, u]));
        onChange(
          cards.map((c) => {
            const u = updateById.get(c.id);
            return u
              ? {
                  ...c,
                  brand: u.brand,
                  type: u.type,
                  level: u.level,
                  issuer: u.issuer,
                  country: u.country,
                }
              : c;
          })
        );
        setStockNotice(
          `Updated ${updates.length} of ${targetCards.length} stocked card${
            targetCards.length === 1 ? '' : 's'
          } with live BIN data.`
        );
      } else if (matchedCount === 0) {
        setStockNotice('No live BIN records matched the cards in this view.');
      } else {
        setStockNotice(
          `All ${matchedCount} matched card${
            matchedCount === 1 ? '' : 's'
          } already have up-to-date BIN data.`
        );
      }
    } catch (err) {
      setAddError(
        err instanceof Error ? err.message : 'Unable to sync BIN data for stock.'
      );
    } finally {
      setSyncingStockBins(false);
    }
  };

  const handleToggleCardStatus = async (card: CardListing) => {
    setBusyCardId(card.id);
    setAddError(null);
    const nextStatus = card.status === 'available' ? 'sold' : 'available';
    try {
      await adminUpdateCardListingStatus(card.id, nextStatus);
      onChange(
        cards.map((c) => (c.id === card.id ? { ...c, status: nextStatus } : c))
      );
    } catch (err) {
      setAddError(
        err instanceof Error ? err.message : 'Unable to update listing status.'
      );
    } finally {
      setBusyCardId(null);
    }
  };

  const handleDeleteCard = async (cardId: string) => {
    setBusyCardId(cardId);
    setAddError(null);
    try {
      await adminDeleteCardListing(cardId);
      onChange(cards.filter((c) => c.id !== cardId));
    } catch (err) {
      setAddError(
        err instanceof Error ? err.message : 'Unable to delete listing.'
      );
    } finally {
      setBusyCardId(null);
    }
  };

  const handleCreateBase = async (e: FormEvent) => {
    e.preventDefault();
    setBaseError(null);
    setBaseSuccess(null);
    setCreatingBase(true);
    try {
      const created = await adminCreateCardBase(newBaseName);
      if (!newBaseRefundable) {
        await adminUpdateCardBase({
          baseId: created.id,
          name: created.name,
          refundable: false,
          validRate: 80,
        });
      }
      const nextBase: CardBase = {
        ...created,
        refundable: newBaseRefundable,
        validRate: 80,
      };
      onBasesChange([nextBase, ...bases]);
      setNewBaseName('');
      if (!selectedBaseName) {
        setSelectedBaseName(nextBase.name);
      }
      setBaseSuccess(`Created base "${nextBase.name}".`);
    } catch (err) {
      setBaseError(
        err instanceof Error ? err.message : 'Unable to create base.'
      );
    } finally {
      setCreatingBase(false);
    }
  };

  const handleSaveBaseRate = async (base: CardBase) => {
    const rawRate = rateDrafts[base.id] ?? String(base.validRate ?? 80);
    const numeric = Number.parseFloat(rawRate);
    if (!Number.isFinite(numeric) || numeric < 0 || numeric > 100) {
      setBaseError('Valid rate must be between 0 and 100%.');
      return;
    }
    setBusyBaseId(base.id);
    setBaseError(null);
    setBaseSuccess(null);
    try {
      await adminUpdateCardBase({
        baseId: base.id,
        name: base.name,
        refundable: base.refundable ?? true,
        validRate: numeric,
      });
      onBasesChange(
        bases.map((b) =>
          b.id === base.id ? { ...b, validRate: Math.round(numeric) } : b
        )
      );
      setBaseSuccess(`Updated rate for "${base.name}" to ${Math.round(numeric)}%.`);
    } catch (err) {
      setBaseError(err instanceof Error ? err.message : 'Unable to save rate.');
    } finally {
      setBusyBaseId(null);
    }
  };

  const handleToggleBaseRefundable = async (base: CardBase) => {
    const nextRefundable = !(base.refundable ?? true);
    setBusyBaseId(base.id);
    setBaseError(null);
    try {
      await adminUpdateCardBase({
        baseId: base.id,
        name: base.name,
        refundable: nextRefundable,
        validRate: base.validRate ?? 80,
      });
      onBasesChange(
        bases.map((b) =>
          b.id === base.id ? { ...b, refundable: nextRefundable } : b
        )
      );
    } catch (err) {
      setBaseError(
        err instanceof Error ? err.message : 'Unable to update refund policy.'
      );
    } finally {
      setBusyBaseId(null);
    }
  };

  const handleCommitRename = async (base: CardBase) => {
    const trimmed = renameText.trim();
    if (!trimmed || trimmed === base.name) {
      setRenamingId(null);
      return;
    }
    setBusyBaseId(base.id);
    setBaseError(null);
    try {
      await adminUpdateCardBase({
        baseId: base.id,
        name: trimmed,
        refundable: base.refundable ?? true,
        validRate: base.validRate ?? 80,
      });
      onBasesChange(
        bases.map((b) => (b.id === base.id ? { ...b, name: trimmed } : b))
      );
      if (selectedBaseName === base.name) setSelectedBaseName(trimmed);
      setRenamingId(null);
      setBaseSuccess(`Renamed base to "${trimmed}".`);
    } catch (err) {
      setBaseError(err instanceof Error ? err.message : 'Unable to rename base.');
    } finally {
      setBusyBaseId(null);
    }
  };

  const handleDeleteBase = async (base: CardBase) => {
    setBusyBaseId(base.id);
    setBaseError(null);
    try {
      await adminDeleteCardBase(base.id);
      onBasesChange(bases.filter((b) => b.id !== base.id));
      if (selectedBaseName === base.name) setSelectedBaseName('');
    } catch (err) {
      setBaseError(err instanceof Error ? err.message : 'Unable to delete base.');
    } finally {
      setBusyBaseId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Add Card Form */}
      <form
        onSubmit={handleAddCards}
        className="rounded-xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800/80 dark:bg-[#111114]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[11.5px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Add Card
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowFallbackFields((v) => !v)}
              className="cursor-pointer text-[12px] font-medium text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
            >
              {showFallbackFields ? 'Hide fallbacks' : 'Fallback defaults'}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.csv"
              onChange={(e) => void handleFileUpload(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 text-[12px] font-medium text-zinc-700 hover:bg-zinc-100 whitespace-nowrap dark:border-zinc-800 dark:bg-[#18181c] dark:text-zinc-200 dark:hover:bg-[#222228]"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Import file</span>
            </button>
          </div>
        </div>

        <div className="mt-4">
          <label
            htmlFor="admin-cards-bulk-input"
            className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400"
          >
            Full Delivery Item
          </label>
          <textarea
            id="admin-cards-bulk-input"
            rows={4}
            value={rawInput}
            onChange={(e) => setRawInput(e.target.value)}
            placeholder="4111111111111111|12/25|123|John Doe|123 Main St|City|12345&#10;4222222222222222|12/26|456|Jane Doe|456 Oak Ave|City|54321"
            className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2.5 font-mono text-[12.5px] text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-[#16161a] dark:text-zinc-100 dark:placeholder:text-zinc-600 dark:focus:border-zinc-600"
          />
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-zinc-500 dark:text-zinc-400">
            <span>Paste one item per line (up to {MAX_BULK_CARDS}). Blank lines are ignored.</span>
            {parsedPreview.length > 0 && (
              <span className="inline-flex items-center gap-2 tabular-nums font-medium text-zinc-700 dark:text-zinc-300">
                {lookingUpBins && (
                  <span className="inline-flex items-center gap-1 text-zinc-500 dark:text-zinc-400">
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    Looking up BIN data…
                  </span>
                )}
                {!lookingUpBins && uniquePreviewBins.length > 0 && (
                  <span className="text-zinc-500 dark:text-zinc-400">
                    BIN data: {matchedPreviewBinsCount}/{uniquePreviewBins.length} matched
                  </span>
                )}
                <span>
                  {validPreviewCount} of {parsedPreview.length} ready to parse
                </span>
              </span>
            )}
          </div>
          {parsedPreview.some((d) => d.valid && binLookupMap[d.bin]) && (
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-zinc-200/70 bg-zinc-50/80 px-3 py-2 font-mono text-[11.5px] text-zinc-700 dark:border-zinc-800/80 dark:bg-[#16161a] dark:text-zinc-300">
              {parsedPreview
                .filter((d) => d.valid && binLookupMap[d.bin])
                .slice(0, 3)
                .map((d) => (
                  <span key={`${d.rowIndex}-${d.bin}-${d.last4}`}>
                    {d.bin} · {d.brand} · {d.type} · {d.country}
                  </span>
                ))}
            </div>
          )}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="admin-cards-base-select"
              className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400"
            >
              Base *
            </label>
            <select
              id="admin-cards-base-select"
              value={selectedBaseName}
              onChange={(e) => handleSelectBase(e.target.value)}
              className="h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] text-zinc-950 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-[#16161a] dark:text-white"
            >
              <option value="">— Select base —</option>
              {bases.map((base) => (
                <option key={base.id} value={base.name}>
                  {base.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="admin-cards-price"
              className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400"
            >
              Price ($)
            </label>
            <input
              id="admin-cards-price"
              type="number"
              step="0.01"
              min="0.01"
              value={pricePerCard}
              onChange={(e) => setPricePerCard(e.target.value)}
              className="h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13.5px] tabular-nums text-zinc-950 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-[#16161a] dark:text-white"
            />
          </div>
        </div>

        {showFallbackFields && (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="admin-cards-issuer-fallback"
                className="mb-1 block text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
              >
                Fallback Issuer
              </label>
              <input
                id="admin-cards-issuer-fallback"
                type="text"
                value={fallbackIssuer}
                onChange={(e) => setFallbackIssuer(e.target.value)}
                className="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] text-zinc-950 dark:border-zinc-800 dark:bg-[#16161a] dark:text-white"
              />
            </div>
            <div>
              <label
                htmlFor="admin-cards-country-fallback"
                className="mb-1 block text-[11px] font-medium text-zinc-500 dark:text-zinc-400"
              >
                Fallback Country
              </label>
              <input
                id="admin-cards-country-fallback"
                type="text"
                value={fallbackCountry}
                onChange={(e) => setFallbackCountry(e.target.value)}
                className="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] text-zinc-950 dark:border-zinc-800 dark:bg-[#16161a] dark:text-white"
              />
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={adding}
          className="mt-4 inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-rose-700 px-4 text-[13px] font-semibold text-white transition-colors hover:bg-rose-600 disabled:opacity-60"
        >
          {adding && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          <span>
            Add Card{validPreviewCount > 1 ? `s (${validPreviewCount})` : ''}
          </span>
        </button>

        {addError && (
          <p className="mt-3 text-[12.5px] font-medium text-red-600 dark:text-red-400">
            {addError}
          </p>
        )}
        {addSuccess && (
          <p className="mt-3 flex items-center gap-1.5 text-[12.5px] font-medium text-emerald-700 dark:text-emerald-400">
            <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{addSuccess}</span>
          </p>
        )}
      </form>

      {/* Stock / Bases Tabs */}
      <div>
        <div className="flex items-center gap-5 border-b border-zinc-200/80 dark:border-zinc-800/80">
          <button
            type="button"
            onClick={() => setSubTab('stock')}
            className={`-mb-px cursor-pointer border-b-2 px-1 pb-2.5 text-[13px] font-semibold transition-colors whitespace-nowrap ${
              subTab === 'stock'
                ? 'border-rose-600 text-zinc-950 dark:border-rose-500 dark:text-white'
                : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            Stock
          </button>
          <button
            type="button"
            onClick={() => setSubTab('bases')}
            className={`-mb-px cursor-pointer border-b-2 px-1 pb-2.5 text-[13px] font-semibold transition-colors whitespace-nowrap ${
              subTab === 'bases'
                ? 'border-rose-600 text-zinc-950 dark:border-rose-500 dark:text-white'
                : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            Bases ({bases.length})
          </button>
        </div>

        {subTab === 'stock' ? (
          <div className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[12.5px] tabular-nums text-zinc-500 dark:text-zinc-400">
                {availableCount} {availableCount === 1 ? 'card' : 'cards'} in stock
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={stockSearch}
                    onChange={(e) => setStockSearch(e.target.value)}
                    placeholder="Filter BIN, brand, bank..."
                    className="h-8 rounded-lg border border-zinc-200 bg-white pr-2.5 pl-8 text-[12.5px] text-zinc-950 placeholder:text-zinc-400 dark:border-zinc-800 dark:bg-[#111114] dark:text-white"
                  />
                </div>
                <select
                  value={stockBaseFilter}
                  onChange={(e) => setStockBaseFilter(e.target.value)}
                  aria-label="Filter stock by base"
                  className="h-8 rounded-lg border border-zinc-200 bg-white px-2.5 text-[12.5px] text-zinc-900 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100"
                >
                  <option value="all">All bases</option>
                  {bases.map((b) => (
                    <option key={b.id} value={b.name}>
                      {b.name}
                    </option>
                  ))}
                </select>
                <select
                  value={stockStatusFilter}
                  onChange={(e) =>
                    setStockStatusFilter(
                      e.target.value as 'all' | 'available' | 'sold'
                    )
                  }
                  aria-label="Filter stock by status"
                  className="h-8 rounded-lg border border-zinc-200 bg-white px-2.5 text-[12.5px] text-zinc-900 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100"
                >
                  <option value="all">All status</option>
                  <option value="available">Available</option>
                  <option value="sold">Sold</option>
                </select>
                <button
                  type="button"
                  disabled={syncingStockBins || filteredStock.length === 0}
                  onClick={() => void handleSyncStockBins()}
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 text-[12px] font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 whitespace-nowrap dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-200 dark:hover:bg-[#1f1f26]"
                >
                  {syncingStockBins ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>Sync BIN Data</span>
                </button>
              </div>
            </div>

            {stockNotice && (
              <p className="text-[12.5px] font-medium text-emerald-700 dark:text-emerald-400">
                {stockNotice}
              </p>
            )}

            {filteredStock.length === 0 ? (
              <div className="rounded-xl border border-zinc-200/80 bg-white px-6 py-10 text-center text-[13px] text-zinc-500 dark:border-zinc-800/80 dark:bg-[#111114] dark:text-zinc-400">
                No cards in stock matching this filter.
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-[#111114]">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[12.5px]">
                    <thead className="border-b border-zinc-200/80 bg-zinc-50/70 text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:border-zinc-800/80 dark:bg-[#151519] dark:text-zinc-400">
                      <tr>
                        <th className="px-4 py-2.5">BIN / Last4</th>
                        <th className="px-4 py-2.5">Base</th>
                        <th className="px-4 py-2.5">Issuer / Country</th>
                        <th className="px-4 py-2.5">Price</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                      {filteredStock.slice(0, 150).map((card) => (
                        <tr
                          key={card.id}
                          className="hover:bg-zinc-50/80 dark:hover:bg-[#16161b]"
                        >
                          <td className="px-4 py-2.5 font-mono text-zinc-950 dark:text-white">
                            {card.bin}••••{card.last4}
                            <span className="ml-2 font-sans text-[11.5px] text-zinc-500 dark:text-zinc-400">
                              {card.brand}
                              {card.type ? ` · ${card.type}` : ''}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-300">
                            {card.baseName}
                          </td>
                          <td className="px-4 py-2.5 text-zinc-500 dark:text-zinc-400">
                            {card.issuer} · {card.country}
                          </td>
                          <td className="px-4 py-2.5 font-semibold tabular-nums text-zinc-950 dark:text-white">
                            {formatAdminMetricCurrency(card.pricePerCard)}
                          </td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`text-[12px] font-semibold capitalize ${
                                card.status === 'available'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-zinc-500 dark:text-zinc-400'
                              }`}
                            >
                              {card.status}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={busyCardId === card.id}
                                onClick={() => void handleToggleCardStatus(card)}
                                className="h-7 cursor-pointer rounded-md border border-zinc-200 px-2 text-[11.5px] font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 whitespace-nowrap dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-[#1f1f26]"
                              >
                                {card.status === 'available' ? 'Mark sold' : 'Restore'}
                              </button>
                              <button
                                type="button"
                                disabled={busyCardId === card.id}
                                onClick={() => void handleDeleteCard(card.id)}
                                aria-label={`Delete listing ${card.bin} ${card.last4}`}
                                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-zinc-200 text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:border-zinc-700 dark:text-rose-400 dark:hover:bg-rose-950/40"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <form
              onSubmit={handleCreateBase}
              className="rounded-xl border border-zinc-200/80 bg-white p-4 dark:border-zinc-800/80 dark:bg-[#111114]"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Create Base
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-3">
                <input
                  type="text"
                  value={newBaseName}
                  onChange={(e) => setNewBaseName(e.target.value)}
                  placeholder="Base name (e.g. OG CLOVER)"
                  className="h-9 min-w-[200px] flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] text-zinc-950 placeholder:text-zinc-400 dark:border-zinc-800 dark:bg-[#16161a] dark:text-white"
                />
                <label className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] text-zinc-700 whitespace-nowrap dark:text-zinc-300">
                  <input
                    type="checkbox"
                    checked={newBaseRefundable}
                    onChange={(e) => setNewBaseRefundable(e.target.checked)}
                    className="h-4 w-4 accent-rose-600"
                  />
                  <span>Refundable base</span>
                </label>
                <button
                  type="submit"
                  disabled={creatingBase || !newBaseName.trim()}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-rose-700 px-4 text-[13px] font-semibold text-white hover:bg-rose-600 disabled:opacity-50 whitespace-nowrap"
                >
                  {creatingBase && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Create</span>
                </button>
              </div>
              {baseError && (
                <p className="mt-2 text-[12.5px] font-medium text-red-600 dark:text-red-400">
                  {baseError}
                </p>
              )}
              {baseSuccess && (
                <p className="mt-2 text-[12.5px] font-medium text-emerald-700 dark:text-emerald-400">
                  {baseSuccess}
                </p>
              )}
            </form>

            {bases.length === 0 ? (
              <div className="rounded-xl border border-zinc-200/80 bg-white px-6 py-10 text-center text-[13px] text-zinc-500 dark:border-zinc-800/80 dark:bg-[#111114] dark:text-zinc-400">
                No bases created yet. Create your first base above.
              </div>
            ) : (
              <div className="space-y-2.5">
                {bases.map((base) => {
                  const stats = baseStats.get(base.name) ?? {
                    available: 0,
                    sold: 0,
                    avgPrice: 0,
                    totalPrice: 0,
                  };
                  const refundable = base.refundable ?? true;
                  const rateVal = rateDrafts[base.id] ?? String(base.validRate ?? 80);
                  const numericRate = Number.isFinite(Number(rateVal))
                    ? Number(rateVal)
                    : base.validRate ?? 80;
                  const estimatedProfit = stats.totalPrice * (numericRate / 100);

                  return (
                    <div
                      key={base.id}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zinc-200/80 bg-white px-5 py-3.5 dark:border-zinc-800/80 dark:bg-[#111114]"
                    >
                      <div className="min-w-0">
                        {renamingId === base.id ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={renameText}
                              onChange={(e) => setRenameText(e.target.value)}
                              className="h-8 rounded-md border border-zinc-300 bg-zinc-50 px-2.5 text-[13px] text-zinc-950 dark:border-zinc-700 dark:bg-[#18181c] dark:text-white"
                            />
                            <button
                              type="button"
                              disabled={busyBaseId === base.id}
                              onClick={() => void handleCommitRename(base)}
                              className="h-8 cursor-pointer rounded-md bg-rose-700 px-2.5 text-[12px] font-semibold text-white hover:bg-rose-600"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setRenamingId(null)}
                              className="h-8 cursor-pointer rounded-md border border-zinc-200 px-2.5 text-[12px] text-zinc-600 dark:border-zinc-700 dark:text-zinc-300"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span className="font-display text-[14.5px] font-bold text-zinc-950 dark:text-white">
                              {base.name}
                            </span>
                            <span
                              className={`text-[11px] font-semibold uppercase tracking-wide ${
                                refundable
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-zinc-500 dark:text-zinc-400'
                              }`}
                            >
                              {refundable ? 'Refundable' : 'Non-refundable'}
                            </span>
                          </div>
                        )}
                        <p className="mt-0.5 text-[12px] text-zinc-500 tabular-nums dark:text-zinc-400">
                          {stats.available} cards in stock · {base.validRate ?? 80}% valid rate ·{' '}
                          {formatAdminMetricCurrency(estimatedProfit)} est. value
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-1.5 text-[12px] text-zinc-500 dark:text-zinc-400">
                          <span className="uppercase">Rate</span>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={rateVal}
                            onChange={(e) =>
                              setRateDrafts((prev) => ({
                                ...prev,
                                [base.id]: e.target.value,
                              }))
                            }
                            aria-label={`Valid rate for ${base.name}`}
                            className="h-7 w-14 rounded-md border border-zinc-200 bg-zinc-50 px-2 text-center text-[12px] tabular-nums text-zinc-950 dark:border-zinc-700 dark:bg-[#18181c] dark:text-white"
                          />
                          <span>%</span>
                        </div>
                        <button
                          type="button"
                          disabled={busyBaseId === base.id}
                          onClick={() => void handleSaveBaseRate(base)}
                          className="h-7 cursor-pointer rounded-md bg-rose-700 px-2.5 text-[11.5px] font-semibold text-white hover:bg-rose-600 disabled:opacity-50 whitespace-nowrap"
                        >
                          save
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(base.id);
                            setRenameText(base.name);
                          }}
                          className="h-7 cursor-pointer rounded-md border border-zinc-200 px-2.5 text-[11.5px] font-medium text-zinc-700 hover:bg-zinc-100 whitespace-nowrap dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-[#1f1f25]"
                        >
                          rename
                        </button>
                        <button
                          type="button"
                          disabled={busyBaseId === base.id}
                          onClick={() => void handleToggleBaseRefundable(base)}
                          className="h-7 cursor-pointer rounded-md border border-zinc-200 px-2.5 text-[11.5px] font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 whitespace-nowrap dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-[#1f1f25]"
                        >
                          {refundable ? 'refundable' : 'final'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setStockBaseFilter(base.name);
                            setSubTab('stock');
                          }}
                          className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-zinc-200 px-2.5 text-[11.5px] font-medium text-zinc-700 hover:bg-zinc-100 whitespace-nowrap dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-[#1f1f25]"
                        >
                          <Eye className="h-3 w-3" aria-hidden="true" />
                          <span>view</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyBaseId === base.id}
                          onClick={() => void handleDeleteBase(base)}
                          aria-label={`Delete base ${base.name}`}
                          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-zinc-200 text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:border-zinc-700 dark:text-rose-400 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

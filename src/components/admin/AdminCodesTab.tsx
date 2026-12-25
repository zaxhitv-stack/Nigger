import { useState, type FormEvent } from 'react';
import { Check, Copy, Layers, Loader2, Plus, RefreshCw, Trash2 } from 'lucide-react';
import {
  MAX_BULK_REDEEM_CODES,
  formatAdminDate,
  formatAdminMetricCurrency,
  generateBulkPromoCodes,
  generatePromoCode,
  parseBulkPromoCodesInput,
  type AdminDiscountCodeRecord,
  type AdminRedeemCodeRecord,
  type DiscountCodeType,
} from '../../lib/admin';
import {
  adminCreateDiscountCode,
  adminDeleteDiscountCode,
  adminToggleDiscountCode,
} from '../../lib/adminFirebase';
import {
  adminCreateBulkRedeemCodes,
  adminCreateRedeemCode,
  adminDeleteRedeemCode,
} from '../../lib/firebase';

interface AdminCodesTabProps {
  codes: AdminRedeemCodeRecord[];
  discountCodes: AdminDiscountCodeRecord[];
  onChange: (next: AdminRedeemCodeRecord[]) => void;
  onDiscountCodesChange: (next: AdminDiscountCodeRecord[]) => void;
}

export function AdminCodesTab({
  codes,
  discountCodes,
  onChange,
  onDiscountCodesChange,
}: AdminCodesTabProps) {
  const [section, setSection] = useState<'balance' | 'discount'>('balance');

  // Balance codes state
  const [mode, setMode] = useState<'single' | 'bulk'>('single');
  const [codeInput, setCodeInput] = useState('');
  const [amountInput, setAmountInput] = useState('25.00');
  const [bulkCount, setBulkCount] = useState('10');
  const [bulkPrefix, setBulkPrefix] = useState('RULF-');
  const [bulkCodesText, setBulkCodesText] = useState('');
  const [lastCreatedCodes, setLastCreatedCodes] = useState<string[]>([]);
  const [copiedKey, setCopiedKey] = useState<'created' | 'active' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deletingCode, setDeletingCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Discount codes state
  const [discCode, setDiscCode] = useState('');
  const [discType, setDiscType] = useState<DiscountCodeType>('percent');
  const [discValue, setDiscValue] = useState('10');
  const [discMinOrder, setDiscMinOrder] = useState('0');
  const [discMaxUses, setDiscMaxUses] = useState('50');
  const [discExpiry, setDiscExpiry] = useState('');
  const [savingDisc, setSavingDisc] = useState(false);
  const [busyDiscCode, setBusyDiscCode] = useState<string | null>(null);
  const [discError, setDiscError] = useState<string | null>(null);
  const [discSuccess, setDiscSuccess] = useState<string | null>(null);

  const activeCodes = codes.filter((row) => !row.redeemedBy);

  const handleCopyList = async (items: string[], key: 'created' | 'active') => {
    if (items.length === 0) return;
    try {
      await navigator.clipboard.writeText(items.join('\n'));
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setCopiedKey(null);
    }
  };

  const handleFillGeneratedBulk = () => {
    setError(null);
    const parsedCount = Number.parseInt(bulkCount, 10);
    const safeCount = Number.isFinite(parsedCount)
      ? Math.max(1, Math.min(MAX_BULK_REDEEM_CODES, parsedCount))
      : 10;
    const generated = generateBulkPromoCodes({
      count: safeCount,
      prefix: bulkPrefix,
    });
    setBulkCodesText(generated.join('\n'));
  };

  const handleCreateSingle = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLastCreatedCodes([]);
    setSubmitting(true);
    try {
      const created = await adminCreateRedeemCode({
        code: codeInput,
        amount: amountInput,
      });
      onChange([created, ...codes.filter((item) => item.code !== created.code)]);
      setCodeInput('');
      setLastCreatedCodes([created.code]);
      setSuccess(
        `Created code ${created.code} (${formatAdminMetricCurrency(created.amount)}).`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to create redeem code.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateBulk = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLastCreatedCodes([]);
    setSubmitting(true);
    try {
      let targetCodes = parseBulkPromoCodesInput(bulkCodesText);
      if (targetCodes.length === 0) {
        const parsedCount = Number.parseInt(bulkCount, 10);
        const safeCount = Number.isFinite(parsedCount)
          ? Math.max(1, Math.min(MAX_BULK_REDEEM_CODES, parsedCount))
          : 10;
        targetCodes = generateBulkPromoCodes({
          count: safeCount,
          prefix: bulkPrefix,
        });
      }
      const result = await adminCreateBulkRedeemCodes({
        codes: targetCodes,
        amount: amountInput,
      });
      const createdMap = new Map(result.created.map((item) => [item.code, item]));
      onChange([
        ...result.created,
        ...codes.filter((item) => !createdMap.has(item.code)),
      ]);
      setBulkCodesText('');
      setLastCreatedCodes(result.created.map((item) => item.code));
      const skippedNote =
        result.skippedExisting.length > 0
          ? ` (${result.skippedExisting.length} duplicate skipped)`
          : '';
      setSuccess(
        `Created ${result.created.length} redeem codes at ${formatAdminMetricCurrency(
          result.created[0]?.amount ?? 0
        )} each${skippedNote}.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to create bulk codes.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteCode = async (code: string) => {
    setError(null);
    setDeletingCode(code);
    try {
      await adminDeleteRedeemCode(code);
      onChange(codes.filter((item) => item.code !== code));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to delete redeem code.'
      );
    } finally {
      setDeletingCode(null);
    }
  };

  const handleCreateDiscount = async (e: FormEvent) => {
    e.preventDefault();
    setDiscError(null);
    setDiscSuccess(null);
    setSavingDisc(true);
    try {
      const created = await adminCreateDiscountCode({
        code: discCode,
        type: discType,
        value: discValue,
        minOrder: discMinOrder,
        maxUses: discMaxUses,
        expiresAt: discExpiry,
      });
      onDiscountCodesChange([
        created,
        ...discountCodes.filter((d) => d.code !== created.code),
      ]);
      setDiscCode('');
      setDiscSuccess(`Created discount code ${created.code}.`);
    } catch (err) {
      setDiscError(
        err instanceof Error ? err.message : 'Unable to create discount code.'
      );
    } finally {
      setSavingDisc(false);
    }
  };

  const handleToggleDiscount = async (row: AdminDiscountCodeRecord) => {
    setDiscError(null);
    setBusyDiscCode(row.code);
    try {
      await adminToggleDiscountCode(row.code, !row.active);
      onDiscountCodesChange(
        discountCodes.map((d) =>
          d.code === row.code ? { ...d, active: !row.active } : d
        )
      );
    } catch (err) {
      setDiscError(
        err instanceof Error ? err.message : 'Unable to update discount code.'
      );
    } finally {
      setBusyDiscCode(null);
    }
  };

  const handleDeleteDiscount = async (code: string) => {
    setDiscError(null);
    setBusyDiscCode(code);
    try {
      await adminDeleteDiscountCode(code);
      onDiscountCodesChange(discountCodes.filter((d) => d.code !== code));
    } catch (err) {
      setDiscError(
        err instanceof Error ? err.message : 'Unable to delete discount code.'
      );
    } finally {
      setBusyDiscCode(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Primary Codes Type Switcher */}
      <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100 p-1 dark:border-zinc-800 dark:bg-[#141418]">
        <button
          type="button"
          onClick={() => setSection('balance')}
          className={`h-8 cursor-pointer rounded-md px-3.5 text-[12.5px] font-semibold transition-colors whitespace-nowrap ${
            section === 'balance'
              ? 'bg-rose-700 text-white shadow-sm dark:bg-rose-600'
              : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
          }`}
        >
          Balance Codes
        </button>
        <button
          type="button"
          onClick={() => setSection('discount')}
          className={`h-8 cursor-pointer rounded-md px-3.5 text-[12.5px] font-semibold transition-colors whitespace-nowrap ${
            section === 'discount'
              ? 'bg-rose-700 text-white shadow-sm dark:bg-rose-600'
              : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
          }`}
        >
          Discount Codes
        </button>
      </div>

      {section === 'balance' ? (
        <div className="space-y-5">
          <div className="rounded-xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800/80 dark:bg-[#111114]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-[15px] font-semibold text-zinc-950 dark:text-white">
                  Create Balance Codes
                </h2>
                <p className="mt-0.5 text-[12.5px] text-zinc-500 dark:text-zinc-400">
                  Single-use codes that credit member wallet balances on redemption.
                </p>
              </div>
              <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-1 dark:border-zinc-800 dark:bg-[#18181d]">
                <button
                  type="button"
                  onClick={() => {
                    setMode('single');
                    setError(null);
                  }}
                  className={`h-7 cursor-pointer rounded-md px-3 text-[12px] font-semibold transition-colors ${
                    mode === 'single'
                      ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-200 dark:text-zinc-950'
                      : 'text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
                  }`}
                >
                  Single
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('bulk');
                    setError(null);
                  }}
                  className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-3 text-[12px] font-semibold transition-colors ${
                    mode === 'bulk'
                      ? 'bg-white text-zinc-950 shadow-sm dark:bg-zinc-200 dark:text-zinc-950'
                      : 'text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
                  }`}
                >
                  <Layers className="h-3 w-3" aria-hidden="true" />
                  <span>Bulk</span>
                </button>
              </div>
            </div>

            {mode === 'single' ? (
              <form
                onSubmit={handleCreateSingle}
                className="mt-4 grid gap-3 sm:grid-cols-[1fr_160px_auto]"
              >
                <div>
                  <label
                    htmlFor="admin-promo-code"
                    className="mb-1.5 block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400"
                  >
                    Code
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="admin-promo-code"
                      type="text"
                      value={codeInput}
                      onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                      placeholder="RULF-25USD"
                      className="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono text-[13px] uppercase text-zinc-950 dark:border-zinc-800 dark:bg-[#16161a] dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setCodeInput(generatePromoCode(10))}
                      className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[12.5px] font-medium text-zinc-700 hover:bg-zinc-100 whitespace-nowrap dark:border-zinc-800 dark:bg-[#18181c] dark:text-zinc-200 dark:hover:bg-[#222228]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Generate</span>
                    </button>
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="admin-promo-amount"
                    className="mb-1.5 block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400"
                  >
                    Amount (USD)
                  </label>
                  <input
                    id="admin-promo-amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    className="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] tabular-nums text-zinc-950 dark:border-zinc-800 dark:bg-[#16161a] dark:text-white"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-rose-700 px-4 text-[13px] font-semibold text-white hover:bg-rose-600 disabled:opacity-60 whitespace-nowrap sm:w-auto"
                  >
                    {submitting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>Create</span>
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleCreateBulk} className="mt-4 space-y-3">
                <div className="grid gap-3 sm:grid-cols-4">
                  <div>
                    <label
                      htmlFor="admin-bulk-count"
                      className="mb-1 block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400"
                    >
                      Count (1–{MAX_BULK_REDEEM_CODES})
                    </label>
                    <input
                      id="admin-bulk-count"
                      type="number"
                      min={1}
                      max={MAX_BULK_REDEEM_CODES}
                      value={bulkCount}
                      onChange={(e) => setBulkCount(e.target.value)}
                      className="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] tabular-nums text-zinc-950 dark:border-zinc-800 dark:bg-[#16161a] dark:text-white"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="admin-bulk-prefix"
                      className="mb-1 block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400"
                    >
                      Prefix
                    </label>
                    <input
                      id="admin-bulk-prefix"
                      type="text"
                      maxLength={12}
                      value={bulkPrefix}
                      onChange={(e) => setBulkPrefix(e.target.value.toUpperCase())}
                      className="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono text-[13px] uppercase text-zinc-950 dark:border-zinc-800 dark:bg-[#16161a] dark:text-white"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="admin-bulk-amount"
                      className="mb-1 block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400"
                    >
                      Amount Each ($)
                    </label>
                    <input
                      id="admin-bulk-amount"
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                      className="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] tabular-nums text-zinc-950 dark:border-zinc-800 dark:bg-[#16161a] dark:text-white"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={handleFillGeneratedBulk}
                      className="inline-flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[12.5px] font-medium text-zinc-700 hover:bg-zinc-100 whitespace-nowrap dark:border-zinc-800 dark:bg-[#18181c] dark:text-zinc-200 dark:hover:bg-[#222228]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Preview</span>
                    </button>
                  </div>
                </div>
                <textarea
                  rows={3}
                  value={bulkCodesText}
                  onChange={(e) => setBulkCodesText(e.target.value.toUpperCase())}
                  placeholder="Leave blank to auto-generate, or paste codes one per line..."
                  className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-[12.5px] uppercase text-zinc-950 dark:border-zinc-800 dark:bg-[#16161a] dark:text-white"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-rose-700 px-4 text-[13px] font-semibold text-white hover:bg-rose-600 disabled:opacity-60 whitespace-nowrap"
                  >
                    {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Create Batch</span>
                  </button>
                </div>
              </form>
            )}

            {error && (
              <p className="mt-3 text-[12.5px] font-medium text-red-600 dark:text-red-400">
                {error}
              </p>
            )}
            {success && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[12.5px] font-medium text-emerald-700 dark:text-emerald-400">
                <span className="flex items-center gap-1.5">
                  <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {success}
                </span>
                {lastCreatedCodes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleCopyList(lastCreatedCodes, 'created')}
                    className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-emerald-300 px-2.5 text-[12px] text-emerald-800 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300"
                  >
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    <span>
                      {copiedKey === 'created'
                        ? 'Copied'
                        : `Copy (${lastCreatedCodes.length})`}
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-[#111114]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 px-5 py-3.5 dark:border-zinc-800/80">
              <h3 className="font-display text-[14px] font-semibold text-zinc-950 dark:text-white">
                Issued Balance Codes ({codes.length})
              </h3>
              {activeCodes.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyList(
                      activeCodes.map((c) => c.code),
                      'active'
                    )
                  }
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-zinc-200 px-2.5 text-[12px] font-medium text-zinc-700 hover:bg-zinc-100 whitespace-nowrap dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-[#1f1f25]"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {copiedKey === 'active'
                      ? 'Copied Active'
                      : `Copy Active (${activeCodes.length})`}
                  </span>
                </button>
              )}
            </div>
            {codes.length === 0 ? (
              <div className="px-6 py-10 text-center text-[13px] text-zinc-500 dark:text-zinc-400">
                No balance codes issued yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="border-b border-zinc-200/80 bg-zinc-50/70 text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:border-zinc-800/80 dark:bg-[#151519] dark:text-zinc-400">
                    <tr>
                      <th className="px-4 py-2.5">Code</th>
                      <th className="px-4 py-2.5">Amount</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Redeemed By</th>
                      <th className="px-4 py-2.5">Created</th>
                      <th className="px-4 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                    {codes.map((row) => (
                      <tr
                        key={row.code}
                        className="hover:bg-zinc-50/80 dark:hover:bg-[#16161b]"
                      >
                        <td className="px-4 py-2.5 font-mono font-semibold text-zinc-950 dark:text-white">
                          {row.code}
                        </td>
                        <td className="px-4 py-2.5 font-medium tabular-nums text-zinc-800 dark:text-zinc-200">
                          {formatAdminMetricCurrency(row.amount)}
                        </td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`text-[12px] font-semibold ${
                              row.redeemedBy
                                ? 'text-zinc-500 dark:text-zinc-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {row.redeemedBy ? 'Redeemed' : 'Active'}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[12px] text-zinc-500 dark:text-zinc-400">
                          {row.redeemedBy ?? '—'}
                        </td>
                        <td className="px-4 py-2.5 tabular-nums text-[12px] text-zinc-500 dark:text-zinc-400">
                          {formatAdminDate(row.createdAt)}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            disabled={deletingCode === row.code}
                            onClick={() => void handleDeleteCode(row.code)}
                            aria-label={`Delete code ${row.code}`}
                            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-zinc-200 text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:border-zinc-700 dark:text-rose-400 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <form
            onSubmit={handleCreateDiscount}
            className="rounded-xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800/80 dark:bg-[#111114]"
          >
            <h2 className="font-display text-[15px] font-semibold text-zinc-950 dark:text-white">
              Create Discount Code
            </h2>
            <p className="mt-0.5 text-[12.5px] text-zinc-500 dark:text-zinc-400">
              Configure percentage or fixed checkout discounts with usage caps and optional expiry.
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label
                  htmlFor="admin-disc-code"
                  className="mb-1 block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400"
                >
                  Code
                </label>
                <div className="flex gap-2">
                  <input
                    id="admin-disc-code"
                    type="text"
                    value={discCode}
                    onChange={(e) => setDiscCode(e.target.value.toUpperCase())}
                    placeholder="SAVE10"
                    className="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono text-[13px] uppercase text-zinc-950 dark:border-zinc-800 dark:bg-[#16161a] dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setDiscCode(generatePromoCode(8))}
                    className="inline-flex h-9 shrink-0 cursor-pointer items-center rounded-lg border border-zinc-200 px-2.5 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-[#222228]"
                    title="Generate random code"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="admin-disc-type"
                  className="mb-1 block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400"
                >
                  Type
                </label>
                <select
                  id="admin-disc-type"
                  value={discType}
                  onChange={(e) => setDiscType(e.target.value as DiscountCodeType)}
                  className="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] text-zinc-950 dark:border-zinc-800 dark:bg-[#16161a] dark:text-white"
                >
                  <option value="percent">Percent (%)</option>
                  <option value="fixed">Fixed ($)</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="admin-disc-value"
                  className="mb-1 block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400"
                >
                  Value ({discType === 'percent' ? '%' : '$'})
                </label>
                <input
                  id="admin-disc-value"
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={discType === 'percent' ? 100 : 10000}
                  value={discValue}
                  onChange={(e) => setDiscValue(e.target.value)}
                  className="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] tabular-nums text-zinc-950 dark:border-zinc-800 dark:bg-[#16161a] dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-disc-min"
                  className="mb-1 block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400"
                >
                  Min Order ($)
                </label>
                <input
                  id="admin-disc-min"
                  type="number"
                  step="0.01"
                  min="0"
                  value={discMinOrder}
                  onChange={(e) => setDiscMinOrder(e.target.value)}
                  className="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] tabular-nums text-zinc-950 dark:border-zinc-800 dark:bg-[#16161a] dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-disc-max"
                  className="mb-1 block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400"
                >
                  Max Uses
                </label>
                <input
                  id="admin-disc-max"
                  type="number"
                  min="1"
                  value={discMaxUses}
                  onChange={(e) => setDiscMaxUses(e.target.value)}
                  className="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] tabular-nums text-zinc-950 dark:border-zinc-800 dark:bg-[#16161a] dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-disc-expiry"
                  className="mb-1 block text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400"
                >
                  Expiry Date (Optional)
                </label>
                <input
                  id="admin-disc-expiry"
                  type="date"
                  value={discExpiry}
                  onChange={(e) => setDiscExpiry(e.target.value)}
                  className="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] text-zinc-950 dark:border-zinc-800 dark:bg-[#16161a] dark:text-white"
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                {discError && (
                  <p className="text-[12.5px] font-medium text-red-600 dark:text-red-400">
                    {discError}
                  </p>
                )}
                {discSuccess && (
                  <p className="text-[12.5px] font-medium text-emerald-700 dark:text-emerald-400">
                    {discSuccess}
                  </p>
                )}
              </div>
              <button
                type="submit"
                disabled={savingDisc}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-rose-700 px-4 text-[13px] font-semibold text-white hover:bg-rose-600 disabled:opacity-60 whitespace-nowrap"
              >
                {savingDisc ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Create Discount</span>
              </button>
            </div>
          </form>

          <div className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-[#111114]">
            <div className="border-b border-zinc-200/80 px-5 py-3.5 dark:border-zinc-800/80">
              <h3 className="font-display text-[14px] font-semibold text-zinc-950 dark:text-white">
                Discount Codes ({discountCodes.length})
              </h3>
            </div>
            {discountCodes.length === 0 ? (
              <div className="px-6 py-10 text-center text-[13px] text-zinc-500 dark:text-zinc-400">
                No discount codes created yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="border-b border-zinc-200/80 bg-zinc-50/70 text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:border-zinc-800/80 dark:bg-[#151519] dark:text-zinc-400">
                    <tr>
                      <th className="px-4 py-2.5">Code</th>
                      <th className="px-4 py-2.5">Discount</th>
                      <th className="px-4 py-2.5">Uses</th>
                      <th className="px-4 py-2.5">Min Order</th>
                      <th className="px-4 py-2.5">Expires</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                    {discountCodes.map((row) => (
                      <tr
                        key={row.code}
                        className="hover:bg-zinc-50/80 dark:hover:bg-[#16161b]"
                      >
                        <td className="px-4 py-2.5 font-mono font-semibold text-zinc-950 dark:text-white">
                          {row.code}
                        </td>
                        <td className="px-4 py-2.5 font-medium tabular-nums text-zinc-900 dark:text-zinc-100">
                          {row.type === 'percent'
                            ? `${row.value}%`
                            : formatAdminMetricCurrency(row.value)}
                        </td>
                        <td className="px-4 py-2.5 tabular-nums text-zinc-600 dark:text-zinc-300">
                          {row.usedCount} / {row.maxUses}
                        </td>
                        <td className="px-4 py-2.5 tabular-nums text-zinc-600 dark:text-zinc-300">
                          {formatAdminMetricCurrency(row.minOrder)}
                        </td>
                        <td className="px-4 py-2.5 tabular-nums text-[12px] text-zinc-500 dark:text-zinc-400">
                          {row.expiresAt || 'Never'}
                        </td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`text-[12px] font-semibold ${
                              row.active
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-zinc-500 dark:text-zinc-400'
                            }`}
                          >
                            {row.active ? 'Active' : 'Paused'}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyDiscCode === row.code}
                              onClick={() => void handleToggleDiscount(row)}
                              className="h-7 cursor-pointer rounded-md border border-zinc-200 px-2 text-[11.5px] font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-[#1f1f25]"
                            >
                              {row.active ? 'Pause' : 'Enable'}
                            </button>
                            <button
                              type="button"
                              disabled={busyDiscCode === row.code}
                              onClick={() => void handleDeleteDiscount(row.code)}
                              aria-label={`Delete discount ${row.code}`}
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
            )}
          </div>
        </div>
      )}
    </div>
  );
}

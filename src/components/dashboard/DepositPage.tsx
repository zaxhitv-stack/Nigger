import { useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  Landmark,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
} from 'lucide-react';
import type { AuthUser } from '../../lib/api';
import { DEFAULT_SITE_SETTINGS, type AdminSiteSettings } from '../../lib/admin';
import {
  CRYPTO_COINS,
  DEFAULT_MIN_DEPOSIT_USD,
  DEPOSIT_PRESET_AMOUNTS,
  MANUAL_METHOD_LABELS,
  MANUAL_REQUEST_TTL_MINUTES,
  MAX_DEPOSIT_USD,
  buildPaymentQrUri,
  effectiveRequestStatus,
  findCoinById,
  findNetworkOption,
  formatCryptoAmount,
  formatDepositExpiry,
  generateDepositNoteCode,
  mapGatewayStatusLabel,
  minutesRemaining,
  validateDepositAmount,
  type DepositMethod,
  type DepositRequestRecord,
} from '../../lib/deposits';
import {
  checkNowPaymentsStatus,
  createDepositRequestDoc,
  createNowPaymentsInvoice,
  fetchNowPaymentsConfig,
  fetchNowPaymentsEstimate,
  loadPublicPaymentSettings,
  loadUserDepositRequests,
} from '../../lib/depositFirebase';
import { formatCurrency } from '../../lib/dashboardNav';
import type { RoutePath } from '../../lib/validation';

interface DepositPageProps {
  user: AuthUser;
  onNavigateLegal: (path: Extract<RoutePath, '/auth/terms' | '/auth/tos'>) => void;
}

const METHOD_TABS: Array<{
  id: DepositMethod;
  label: string;
  accentClass: string;
}> = [
  { id: 'crypto', label: 'Crypto', accentClass: 'text-amber-400' },
  { id: 'cashapp', label: 'Cash App', accentClass: 'text-emerald-400' },
  { id: 'chime', label: 'Chime', accentClass: 'text-emerald-400' },
  { id: 'paypal', label: 'PayPal', accentClass: 'text-blue-400' },
];

function MethodIcon({ method }: { method: DepositMethod }) {
  if (method === 'crypto') {
    return <Coins className="h-4 w-4 text-amber-400" aria-hidden="true" />;
  }
  if (method === 'cashapp') {
    return (
      <span
        className="flex h-4 w-4 items-center justify-center rounded bg-[#00D632] text-[10px] font-black text-white"
        aria-hidden="true"
      >
        $
      </span>
    );
  }
  if (method === 'chime') {
    return (
      <span
        className="flex h-4 w-4 items-center justify-center rounded bg-[#1EC677] text-[10px] font-black text-white"
        aria-hidden="true"
      >
        C
      </span>
    );
  }
  return <Landmark className="h-4 w-4 text-[#2563eb]" aria-hidden="true" />;
}

function CoinBadge({ symbol, color }: { symbol: string; color: string }) {
  return (
    <span
      className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white"
      style={{ backgroundColor: color }}
      aria-hidden="true"
    >
      {symbol.slice(0, 1)}
    </span>
  );
}

function StatusBadge({ status }: { status: string }) {
  const lower = status.toLowerCase();
  if (lower === 'confirmed' || lower === 'finished') {
    return (
      <span className="inline-flex rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold capitalize text-emerald-600 dark:text-emerald-400">
        {status}
      </span>
    );
  }
  if (lower === 'pending' || lower === 'waiting' || lower === 'confirming') {
    return (
      <span className="inline-flex rounded-md border border-zinc-300 bg-zinc-100 px-2 py-0.5 text-[11px] font-medium capitalize text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
        {status}
      </span>
    );
  }
  return (
    <span className="inline-flex rounded-md border border-red-300/60 bg-red-500/10 px-2 py-0.5 text-[11px] font-medium capitalize text-red-600 dark:border-red-900/60 dark:text-red-400">
      {status}
    </span>
  );
}

function useQrDataUrl(value: string): string {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let active = true;
    if (!value) {
      setUrl('');
      return;
    }
    QRCode.toDataURL(value, {
      width: 240,
      margin: 2,
      color: { dark: '#000000', light: '#ffffff' },
    })
      .then((dataUrl) => {
        if (active) setUrl(dataUrl);
      })
      .catch(() => {
        if (active) setUrl('');
      });
    return () => {
      active = false;
    };
  }, [value]);
  return url;
}

export function DepositPage({ user, onNavigateLegal }: DepositPageProps) {
  const [method, setMethod] = useState<DepositMethod>('crypto');
  const [siteSettings, setSiteSettings] = useState<AdminSiteSettings>(
    DEFAULT_SITE_SETTINGS
  );
  const [npConfigured, setNpConfigured] = useState<boolean | null>(null);
  const [npSandbox, setNpSandbox] = useState(false);

  const [coinId, setCoinId] = useState('');
  const [networkId, setNetworkId] = useState('');
  const [amountInput, setAmountInput] = useState('15.00');
  const [estimate, setEstimate] = useState<number | null>(null);
  const [estimateLoading, setEstimateLoading] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [activeCryptoInvoice, setActiveCryptoInvoice] =
    useState<DepositRequestRecord | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [activeManualRequest, setActiveManualRequest] =
    useState<DepositRequestRecord | null>(null);
  const [requests, setRequests] = useState<DepositRequestRecord[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(true);

  const selectedCoin = useMemo(() => findCoinById(coinId), [coinId]);
  const selectedNetwork = useMemo(
    () => (coinId && networkId ? findNetworkOption(coinId, networkId) : undefined),
    [coinId, networkId]
  );

  const minDepositForMethod = useMemo(() => {
    const pm = siteSettings.paymentMethods[method];
    const configured = pm?.minDeposit ?? DEFAULT_MIN_DEPOSIT_USD;
    return configured > 0 ? configured : DEFAULT_MIN_DEPOSIT_USD;
  }, [siteSettings, method]);

  const manualSetting =
    method === 'crypto' ? null : siteSettings.paymentMethods[method];

  const loadInitialData = useCallback(async () => {
    setLoadingRequests(true);
    try {
      const [settings, npCfg, userReqs] = await Promise.all([
        loadPublicPaymentSettings(),
        fetchNowPaymentsConfig(),
        loadUserDepositRequests(user.id).catch(() => [] as DepositRequestRecord[]),
      ]);
      setSiteSettings(settings);
      setNpConfigured(npCfg.configured);
      setNpSandbox(npCfg.sandbox);
      setRequests(userReqs);
    } finally {
      setLoadingRequests(false);
    }
  }, [user.id]);

  useEffect(() => {
    void loadInitialData();
  }, [loadInitialData]);

  // Auto-select first network when coin changes
  useEffect(() => {
    if (!selectedCoin) {
      setNetworkId('');
      return;
    }
    if (!selectedCoin.networks.some((n) => n.id === networkId)) {
      setNetworkId(selectedCoin.networks[0]?.id ?? '');
    }
  }, [selectedCoin, networkId]);

  // Fetch live crypto estimate when NOWPayments is configured
  useEffect(() => {
    if (
      method !== 'crypto' ||
      !selectedNetwork ||
      !npConfigured ||
      activeCryptoInvoice
    ) {
      setEstimate(null);
      return;
    }
    const parsed = Number.parseFloat(amountInput);
    if (!Number.isFinite(parsed) || parsed < minDepositForMethod) {
      setEstimate(null);
      return;
    }
    let cancelled = false;
    setEstimateLoading(true);
    const timer = window.setTimeout(() => {
      fetchNowPaymentsEstimate(parsed, selectedNetwork.payCurrency)
        .then((val) => {
          if (!cancelled) setEstimate(val);
        })
        .finally(() => {
          if (!cancelled) setEstimateLoading(false);
        });
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    method,
    selectedNetwork,
    amountInput,
    minDepositForMethod,
    npConfigured,
    activeCryptoInvoice,
  ]);

  // Poll active crypto invoice status every 15s while waiting/confirming
  const refreshActiveInvoiceStatus = useCallback(async () => {
    if (!activeCryptoInvoice?.paymentId) return;
    setCheckingStatus(true);
    try {
      const status = await checkNowPaymentsStatus(activeCryptoInvoice.paymentId);
      setActiveCryptoInvoice((prev) =>
        prev && prev.paymentId === status.paymentId
          ? {
              ...prev,
              gatewayStatus: status.paymentStatus,
              payAmount: status.payAmount || prev.payAmount,
            }
          : prev
      );
      setRequests((prev) =>
        prev.map((r) =>
          r.id === activeCryptoInvoice.id
            ? { ...r, gatewayStatus: status.paymentStatus }
            : r
        )
      );
    } catch {
      // Ignore transient poll errors
    } finally {
      setCheckingStatus(false);
    }
  }, [activeCryptoInvoice]);

  useEffect(() => {
    if (!activeCryptoInvoice?.paymentId) return;
    const gs = activeCryptoInvoice.gatewayStatus.toLowerCase();
    if (gs === 'finished' || gs === 'failed' || gs === 'expired' || gs === 'refunded') {
      return;
    }
    const id = window.setInterval(() => {
      void refreshActiveInvoiceStatus();
    }, 15000);
    return () => window.clearInterval(id);
  }, [activeCryptoInvoice, refreshActiveInvoiceStatus]);

  // Auto-dismiss toast
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(id);
  }, [toast]);

  const handleCopy = async (key: string, text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setError('Unable to copy to clipboard.');
    }
  };

  const adjustAmount = (delta: number) => {
    const current = Number.parseFloat(amountInput);
    const base = Number.isFinite(current) ? current : minDepositForMethod;
    const next = Math.max(minDepositForMethod, Math.min(MAX_DEPOSIT_USD, base + delta));
    setAmountInput(next.toFixed(2));
  };

  const handleCreateCryptoDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setToast(null);

    if (!selectedCoin || !selectedNetwork) {
      setError('Please select a coin and network.');
      return;
    }
    const check = validateDepositAmount(amountInput, minDepositForMethod);
    if (!check.valid) {
      setError(check.message);
      return;
    }

    setSubmitting(true);
    try {
      const npInvoice = await createNowPaymentsInvoice({
        amount: check.amount,
        payCurrency: selectedNetwork.payCurrency,
        orderDescription: `rulf.pro deposit for @${user.username}`,
      });

      const saved = await createDepositRequestDoc({
        ownerId: user.id,
        username: user.username,
        method: 'crypto',
        amount: check.amount,
        coinSymbol: selectedCoin.symbol,
        networkLabel: selectedNetwork.label,
        payCurrency: npInvoice.payCurrency,
        payAmount: npInvoice.payAmount,
        payAddress: npInvoice.payAddress,
        paymentId: npInvoice.paymentId,
        gatewayStatus: npInvoice.paymentStatus,
        expiresAt: npInvoice.expirationEstimateDate,
      });

      setActiveCryptoInvoice(saved);
      setRequests((prev) => [saved, ...prev]);
      setToast('Deposit invoice created successfully');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to create deposit invoice right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateManualRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (method === 'crypto') return;
    setError(null);
    setToast(null);

    const cfg = siteSettings.paymentMethods[method];
    const handle = cfg?.handle?.trim() ?? '';
    if (!cfg?.enabled || !handle) {
      setError(
        `${MANUAL_METHOD_LABELS[method]} deposits are not configured yet. Please use another method or check back soon.`
      );
      return;
    }

    const check = validateDepositAmount(amountInput, minDepositForMethod);
    if (!check.valid) {
      setError(check.message);
      return;
    }

    setSubmitting(true);
    try {
      const noteCode = generateDepositNoteCode();
      const expiresAt = new Date(
        Date.now() + MANUAL_REQUEST_TTL_MINUTES * 60 * 1000
      ).toISOString();

      const saved = await createDepositRequestDoc({
        ownerId: user.id,
        username: user.username,
        method,
        amount: check.amount,
        noteCode,
        destination: handle,
        gatewayStatus: 'pending',
        expiresAt,
      });

      setActiveManualRequest(saved);
      setRequests((prev) => [saved, ...prev]);
      setToast(
        'Deposit request created. Include the note in your payment; we will verify and credit your balance.'
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to create deposit request right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const cryptoQrValue = activeCryptoInvoice
    ? buildPaymentQrUri(
        activeCryptoInvoice.coinSymbol,
        activeCryptoInvoice.payAddress,
        activeCryptoInvoice.payAmount
      )
    : '';
  const cryptoQrUrl = useQrDataUrl(cryptoQrValue);

  const manualQrUrl = useQrDataUrl(
    activeManualRequest?.method === method ? activeManualRequest.destination : ''
  );

  const methodRequests = useMemo(
    () =>
      requests.filter((r) =>
        method === 'crypto' ? r.method === 'crypto' : r.method !== 'crypto'
      ),
    [requests, method]
  );

  const activeCoinMeta = activeCryptoInvoice
    ? CRYPTO_COINS.find((c) => c.symbol === activeCryptoInvoice.coinSymbol)
    : undefined;

  const showTwoColumnInvoice = method === 'crypto' && Boolean(activeCryptoInvoice);

  return (
    <div className="mx-auto flex min-h-[calc(100vh-56px)] w-full flex-col justify-between px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-[1160px]">
        {/* Top Toast */}
        {toast && (
          <div
            role="status"
            className="mx-auto mb-5 flex w-fit max-w-lg items-center gap-2.5 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-[13px] font-medium text-zinc-900 shadow-lg dark:border-zinc-700/80 dark:bg-[#17171b] dark:text-zinc-100"
          >
            <CheckCircle2
              className="h-4 w-4 shrink-0 text-emerald-500"
              aria-hidden="true"
            />
            <span>{toast}</span>
          </div>
        )}

        {/* Header */}
        <div className="mb-6">
          <h1 className="font-display text-[26px] font-bold tracking-tight text-zinc-950 dark:text-white">
            Deposit
          </h1>
          <p className="mt-0.5 text-[13.5px] text-zinc-500 dark:text-zinc-400">
            Deposit funds to your account
          </p>
        </div>

        {/* Main Card / 2-Column Invoice Grid */}
        <div
          className={
            showTwoColumnInvoice
              ? 'grid grid-cols-1 gap-5 lg:grid-cols-2'
              : 'mx-auto w-full max-w-[760px]'
          }
        >
          {/* Left / Form Card */}
          <section className="rounded-2xl border border-zinc-200/80 bg-white p-5 sm:p-6 dark:border-zinc-800/80 dark:bg-[#111114]">
            {/* Payment Method Tabs */}
            <div
              role="tablist"
              aria-label="Deposit payment methods"
              className="flex flex-wrap items-center gap-2"
            >
              {METHOD_TABS.map((tab) => {
                const active = method === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setMethod(tab.id);
                      setError(null);
                      setToast(null);
                      if (tab.id !== 'crypto' && activeManualRequest?.method !== tab.id) {
                        setActiveManualRequest(null);
                      }
                    }}
                    className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border px-3.5 text-[13px] font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950'
                        : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-[#0b0b0e] dark:text-zinc-200 dark:hover:bg-[#18181d]'
                    }`}
                  >
                    <MethodIcon method={tab.id} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {error && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-red-300/70 bg-red-50 px-3.5 py-2.5 text-[12.5px] text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
              >
                {error}
              </div>
            )}

            {/* CRYPTO FORM */}
            {method === 'crypto' && (
              <form
                onSubmit={(e) => void handleCreateCryptoDeposit(e)}
                className="mt-5 space-y-4"
              >
                {npConfigured === false && (
                  <div className="rounded-lg border border-amber-300/80 bg-amber-50/80 px-3.5 py-2.5 text-[12.5px] text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/25 dark:text-amber-200">
                    Crypto deposits via NOWPayments are awaiting your{' '}
                    <span className="font-mono font-semibold">NOWPAYMENTS_API_KEY</span>{' '}
                    secret in Settings → Secrets.
                  </div>
                )}

                {npSandbox && npConfigured && (
                  <p className="text-[11.5px] font-medium text-amber-600 dark:text-amber-400">
                    NOWPayments sandbox mode active
                  </p>
                )}

                <div>
                  <label
                    htmlFor="deposit-coin"
                    className="mb-1.5 block text-[12.5px] font-semibold text-zinc-800 dark:text-zinc-200"
                  >
                    Coin
                  </label>
                  <select
                    id="deposit-coin"
                    value={coinId}
                    disabled={Boolean(activeCryptoInvoice)}
                    onChange={(e) => setCoinId(e.target.value)}
                    className="h-11 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13.5px] text-zinc-950 focus:border-zinc-400 focus:outline-none disabled:cursor-not-allowed disabled:opacity-70 dark:border-zinc-800 dark:bg-[#17171c] dark:text-zinc-100"
                  >
                    <option value="">Select coin...</option>
                    {CRYPTO_COINS.map((coin) => (
                      <option key={coin.id} value={coin.id}>
                        {coin.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="deposit-network"
                    className="mb-1.5 block text-[12.5px] font-semibold text-zinc-800 dark:text-zinc-200"
                  >
                    Network
                  </label>
                  <select
                    id="deposit-network"
                    value={networkId}
                    disabled={!selectedCoin || Boolean(activeCryptoInvoice)}
                    onChange={(e) => setNetworkId(e.target.value)}
                    className="h-11 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13.5px] text-zinc-950 focus:border-zinc-400 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-800 dark:bg-[#17171c] dark:text-zinc-100"
                  >
                    {!selectedCoin ? (
                      <option value="">Select network...</option>
                    ) : (
                      selectedCoin.networks.map((net) => (
                        <option key={net.id} value={net.id}>
                          {net.label}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="deposit-amount"
                    className="mb-2 block text-[12.5px] font-semibold text-zinc-800 dark:text-zinc-200"
                  >
                    Amount {activeCryptoInvoice ? `(${activeCryptoInvoice.coinSymbol})` : '(USD)'}
                  </label>

                  <div className="mb-2.5 flex flex-wrap gap-1.5">
                    {DEPOSIT_PRESET_AMOUNTS.map((preset) => {
                      const active = Number.parseFloat(amountInput) === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          disabled={Boolean(activeCryptoInvoice)}
                          onClick={() => setAmountInput(preset.toFixed(2))}
                          className={`h-8 cursor-pointer rounded-md border px-2.5 text-[12px] font-semibold tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                            active
                              ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950'
                              : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-[#17171c] dark:text-zinc-300 dark:hover:bg-[#22222a]'
                          }`}
                        >
                          ${preset}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={Boolean(activeCryptoInvoice)}
                      onClick={() => adjustAmount(-5)}
                      aria-label="Decrease amount"
                      className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-800 dark:bg-[#17171c] dark:text-zinc-300 dark:hover:bg-[#22222a]"
                    >
                      <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <input
                      id="deposit-amount"
                      type="number"
                      min={minDepositForMethod}
                      max={MAX_DEPOSIT_USD}
                      step="0.01"
                      disabled={Boolean(activeCryptoInvoice)}
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                      className="h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-center text-[13.5px] font-semibold tabular-nums text-zinc-950 focus:border-zinc-400 focus:outline-none disabled:cursor-not-allowed disabled:opacity-70 dark:border-zinc-800 dark:bg-[#17171c] dark:text-white"
                    />
                    <button
                      type="button"
                      disabled={Boolean(activeCryptoInvoice)}
                      onClick={() => adjustAmount(5)}
                      aria-label="Increase amount"
                      className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-800 dark:bg-[#17171c] dark:text-zinc-300 dark:hover:bg-[#22222a]"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[12px] text-zinc-500 dark:text-zinc-400">
                    <span>Minimum deposit: {formatCurrency(minDepositForMethod)}</span>
                    {!activeCryptoInvoice && selectedCoin && selectedNetwork && npConfigured && (
                      <span className="tabular-nums">
                        {estimateLoading
                          ? 'Estimating...'
                          : estimate && estimate > 0
                          ? `≈ ${formatCryptoAmount(estimate)} ${selectedCoin.symbol}`
                          : ''}
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting || Boolean(activeCryptoInvoice)}
                  className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-zinc-900 text-[13.5px] font-semibold text-white transition-colors hover:bg-zinc-800 disabled:cursor-not-allowed disabled:bg-zinc-300 disabled:text-zinc-600 dark:bg-zinc-200 dark:text-zinc-950 dark:hover:bg-white dark:disabled:bg-zinc-500/70 dark:disabled:text-zinc-900"
                >
                  {submitting && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  <span>
                    {activeCryptoInvoice ? 'Invoice Created' : 'Create Deposit'}
                  </span>
                </button>
              </form>
            )}

            {/* MANUAL METHODS: CASH APP / CHIME / PAYPAL */}
            {method !== 'crypto' && manualSetting && (
              <div className="mt-5 space-y-4">
                {!manualSetting.enabled || !manualSetting.handle.trim() ? (
                  <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-3 text-[13px] text-zinc-600 dark:border-zinc-800 dark:bg-[#16161b] dark:text-zinc-400">
                    {MANUAL_METHOD_LABELS[method]} deposits are not currently enabled.
                    An admin can enable and configure the payment handle in{' '}
                    <span className="font-semibold text-zinc-900 dark:text-zinc-200">
                      Admin → Settings
                    </span>
                    .
                  </div>
                ) : (
                  <>
                    <p className="text-[13px] leading-relaxed text-zinc-600 dark:text-zinc-400">
                      Send payment to{' '}
                      <span className="font-semibold text-zinc-950 dark:text-white">
                        {manualSetting.handle}
                      </span>{' '}
                      and include the exact note we give you when you create a deposit request.
                    </p>

                    <form
                      onSubmit={(e) => void handleCreateManualRequest(e)}
                      className="space-y-4"
                    >
                      <div>
                        <label
                          htmlFor="manual-deposit-amount"
                          className="mb-1.5 block text-[12.5px] font-semibold text-zinc-800 dark:text-zinc-200"
                        >
                          Amount (USD)
                        </label>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => adjustAmount(-5)}
                            aria-label="Decrease amount"
                            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-[#17171c] dark:text-zinc-300 dark:hover:bg-[#22222a]"
                          >
                            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <input
                            id="manual-deposit-amount"
                            type="number"
                            min={minDepositForMethod}
                            max={MAX_DEPOSIT_USD}
                            step="0.01"
                            value={amountInput}
                            onChange={(e) => setAmountInput(e.target.value)}
                            className="h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-center text-[13.5px] font-semibold tabular-nums text-zinc-950 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-[#17171c] dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={() => adjustAmount(5)}
                            aria-label="Increase amount"
                            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-[#17171c] dark:text-zinc-300 dark:hover:bg-[#22222a]"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                        <p className="mt-1.5 text-[12px] text-zinc-500 dark:text-zinc-400">
                          Min ${minDepositForMethod}, max ${MAX_DEPOSIT_USD}
                        </p>
                      </div>

                      <button
                        type="submit"
                        disabled={submitting}
                        className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-zinc-900 text-[13.5px] font-semibold text-white transition-colors hover:bg-zinc-800 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
                      >
                        {submitting && (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        )}
                        <span>
                          Create {MANUAL_METHOD_LABELS[method]} deposit request
                        </span>
                      </button>
                    </form>
                  </>
                )}

                {/* Active Manual Request Instructions Card */}
                {activeManualRequest && activeManualRequest.method === method && (
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50/80 p-4 dark:border-zinc-800 dark:bg-[#0c0c10]">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-3">
                        <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-zinc-800 dark:text-zinc-200">
                          <span>Send {formatCurrency(activeManualRequest.amount)} to</span>
                          <span className="rounded-md bg-zinc-200/80 px-2 py-0.5 font-mono text-[12.5px] font-semibold text-zinc-950 dark:bg-zinc-800 dark:text-white">
                            {activeManualRequest.destination}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopy(
                                'manual-dest',
                                activeManualRequest.destination
                              )
                            }
                            aria-label="Copy payment tag"
                            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-zinc-300 bg-white text-zinc-600 hover:text-zinc-950 dark:border-zinc-700 dark:bg-[#17171c] dark:text-zinc-300 dark:hover:text-white"
                          >
                            {copiedKey === 'manual-dest' ? (
                              <Check className="h-3.5 w-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>

                        <div>
                          <p className="mb-1.5 text-[12px] text-zinc-500 dark:text-zinc-400">
                            Put this exact note in the payment:
                          </p>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              readOnly
                              value={activeManualRequest.noteCode}
                              aria-label="Payment note code"
                              className="h-9 w-full rounded-md border border-zinc-300 bg-white px-3 font-mono text-[13px] font-bold tracking-wider text-zinc-950 dark:border-zinc-800 dark:bg-[#15151a] dark:text-white"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopy(
                                  'manual-note',
                                  activeManualRequest.noteCode
                                )
                              }
                              aria-label="Copy note code"
                              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md border border-zinc-300 bg-white text-zinc-600 hover:text-zinc-950 dark:border-zinc-700 dark:bg-[#17171c] dark:text-zinc-300 dark:hover:text-white"
                            >
                              {copiedKey === 'manual-note' ? (
                                <Check className="h-3.5 w-3.5 text-emerald-500" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        </div>

                        <p className="text-[12px] text-zinc-500 dark:text-zinc-400">
                          Expires in {minutesRemaining(activeManualRequest.expiresAt)} minutes.
                        </p>
                      </div>

                      {manualQrUrl && (
                        <div className="flex shrink-0 flex-col items-center gap-1.5">
                          <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                            Scan to copy tag
                          </span>
                          <img
                            src={manualQrUrl}
                            alt="Payment tag QR code"
                            className="h-24 w-24 rounded-lg border border-zinc-200 bg-white p-1 dark:border-zinc-700"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Pending Manual Requests List */}
                <div className="pt-2">
                  <h2 className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100">
                    Your pending requests
                  </h2>
                  {loadingRequests ? (
                    <p className="mt-2 text-[12.5px] text-zinc-500 dark:text-zinc-400">
                      Loading requests...
                    </p>
                  ) : methodRequests.length === 0 ? (
                    <p className="mt-2 text-[12.5px] text-zinc-500 dark:text-zinc-400">
                      No requests created yet.
                    </p>
                  ) : (
                    <ul className="mt-2.5 divide-y divide-zinc-200/70 rounded-xl border border-zinc-200/80 dark:divide-zinc-800/70 dark:border-zinc-800/80">
                      {methodRequests.slice(0, 8).map((req) => {
                        const effStatus = effectiveRequestStatus(req);
                        const label =
                          req.method === 'crypto'
                            ? req.coinSymbol
                            : MANUAL_METHOD_LABELS[req.method];
                        return (
                          <li
                            key={req.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-[12.5px]"
                          >
                            <div className="flex flex-wrap items-center gap-1.5 text-zinc-800 dark:text-zinc-200">
                              <span className="font-semibold tabular-nums">
                                {formatCurrency(req.amount)}
                              </span>
                              <span className="text-zinc-400">·</span>
                              <span>{label}</span>
                              {req.noteCode && (
                                <>
                                  <span className="text-zinc-400">·</span>
                                  <span className="font-mono text-zinc-600 dark:text-zinc-300">
                                    Note: {req.noteCode}
                                  </span>
                                </>
                              )}
                            </div>
                            <StatusBadge status={effStatus} />
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Right Column: Active Crypto Deposit Invoice */}
          {showTwoColumnInvoice && activeCryptoInvoice && (
            <section
              aria-label="Deposit invoice"
              className="rounded-2xl border border-zinc-200/80 bg-white p-5 sm:p-6 dark:border-zinc-800/80 dark:bg-[#111114]"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <CoinBadge
                    symbol={activeCryptoInvoice.coinSymbol}
                    color={activeCoinMeta?.badgeColor ?? '#f7931a'}
                  />
                  <CheckCircle2
                    className="h-4 w-4 text-emerald-500"
                    aria-hidden="true"
                  />
                  <h2 className="font-display text-[19px] font-bold tracking-tight text-zinc-950 dark:text-white">
                    Deposit Invoice
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveCryptoInvoice(null);
                    setError(null);
                  }}
                  className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[12px] font-semibold text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-[#1a1a20] dark:text-zinc-200 dark:hover:bg-[#23232b]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Make New Invoice</span>
                </button>
              </div>

              {/* Invoice Summary Rows */}
              <dl className="mt-5 space-y-2.5 text-[13px]">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-zinc-500 dark:text-zinc-400">Currency:</dt>
                  <dd className="font-semibold text-zinc-950 dark:text-white">USD</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-zinc-500 dark:text-zinc-400">Network:</dt>
                  <dd className="font-semibold text-zinc-950 dark:text-white">
                    {activeCryptoInvoice.networkLabel}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-zinc-500 dark:text-zinc-400">Coin:</dt>
                  <dd className="inline-flex items-center gap-1.5 font-semibold text-zinc-950 dark:text-white">
                    <CoinBadge
                      symbol={activeCryptoInvoice.coinSymbol}
                      color={activeCoinMeta?.badgeColor ?? '#f7931a'}
                    />
                    <span>{activeCryptoInvoice.coinSymbol}</span>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-zinc-500 dark:text-zinc-400">Amount:</dt>
                  <dd className="font-semibold tabular-nums text-zinc-950 dark:text-white">
                    {formatCurrency(activeCryptoInvoice.amount)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-zinc-500 dark:text-zinc-400">Pay Amount:</dt>
                  <dd className="inline-flex items-center gap-1.5 font-semibold tabular-nums text-zinc-950 dark:text-white">
                    <span>
                      {formatCryptoAmount(activeCryptoInvoice.payAmount)}{' '}
                      {activeCryptoInvoice.coinSymbol}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy(
                          'inv-amt-inline',
                          formatCryptoAmount(activeCryptoInvoice.payAmount)
                        )
                      }
                      aria-label="Copy pay amount"
                      className="cursor-pointer text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                    >
                      {copiedKey === 'inv-amt-inline' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-zinc-500 dark:text-zinc-400">Track ID:</dt>
                  <dd className="font-mono text-[12px] font-semibold text-zinc-900 dark:text-zinc-200">
                    {activeCryptoInvoice.paymentId}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-zinc-500 dark:text-zinc-400">Expires:</dt>
                  <dd className="text-[12px] font-medium tabular-nums text-zinc-900 dark:text-zinc-200">
                    {formatDepositExpiry(activeCryptoInvoice.expiresAt)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-zinc-500 dark:text-zinc-400">Status:</dt>
                  <dd className="inline-flex items-center gap-2">
                    <StatusBadge
                      status={mapGatewayStatusLabel(
                        activeCryptoInvoice.gatewayStatus
                      )}
                    />
                    <button
                      type="button"
                      disabled={checkingStatus}
                      onClick={() => void refreshActiveInvoiceStatus()}
                      aria-label="Refresh invoice status"
                      className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-zinc-200 text-zinc-500 hover:text-zinc-950 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-400 dark:hover:text-white"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${checkingStatus ? 'animate-spin' : ''}`}
                      />
                    </button>
                  </dd>
                </div>
              </dl>

              {/* Deposit Address */}
              <div className="mt-5 space-y-3">
                <div>
                  <label className="mb-1.5 block text-[12px] font-semibold text-zinc-800 dark:text-zinc-200">
                    Deposit Address
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={activeCryptoInvoice.payAddress}
                      aria-label="Deposit address"
                      className="h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono text-[12px] text-zinc-950 dark:border-zinc-800 dark:bg-[#0b0b0e] dark:text-zinc-100"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy(
                          'inv-address',
                          activeCryptoInvoice.payAddress
                        )
                      }
                      aria-label="Copy deposit address"
                      className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:border-zinc-800 dark:bg-[#17171c] dark:text-zinc-300 dark:hover:bg-[#22222a]"
                    >
                      {copiedKey === 'inv-address' ? (
                        <Check className="h-4 w-4 text-emerald-500" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-[12px] font-semibold text-zinc-800 dark:text-zinc-200">
                    Pay Amount
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={`${formatCryptoAmount(activeCryptoInvoice.payAmount)} ${activeCryptoInvoice.coinSymbol}`}
                      aria-label="Exact crypto pay amount"
                      className="h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono text-[12.5px] font-semibold text-zinc-950 dark:border-zinc-800 dark:bg-[#0b0b0e] dark:text-zinc-100"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy(
                          'inv-amount-box',
                          formatCryptoAmount(activeCryptoInvoice.payAmount)
                        )
                      }
                      aria-label="Copy exact pay amount"
                      className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:border-zinc-800 dark:bg-[#17171c] dark:text-zinc-300 dark:hover:bg-[#22222a]"
                    >
                      {copiedKey === 'inv-amount-box' ? (
                        <Check className="h-4 w-4 text-emerald-500" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* QR Code */}
                <div>
                  <p className="mb-1.5 text-[12px] font-semibold text-zinc-800 dark:text-zinc-200">
                    QR Code
                  </p>
                  <div className="flex items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 py-5 dark:border-zinc-800 dark:bg-[#0b0b0e]">
                    {cryptoQrUrl ? (
                      <img
                        src={cryptoQrUrl}
                        alt={`QR code for ${activeCryptoInvoice.coinSymbol} deposit`}
                        className="h-44 w-44 rounded-lg bg-white p-1.5"
                      />
                    ) : (
                      <Loader2 className="h-5 w-5 animate-spin text-zinc-400" />
                    )}
                  </div>
                </div>

                {/* Important Warning Banner */}
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/50 bg-amber-50/70 px-4 py-3 text-[12.5px] leading-relaxed text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/20 dark:text-amber-300">
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-500"
                    aria-hidden="true"
                  />
                  <p>
                    <strong className="font-semibold">Important:</strong> Only send{' '}
                    <span className="font-semibold">
                      {activeCryptoInvoice.coinSymbol}
                    </span>{' '}
                    to this address on the{' '}
                    <span className="font-semibold">
                      {activeCryptoInvoice.networkLabel}
                    </span>{' '}
                    network. Sending other cryptocurrencies or using the wrong
                    network may result in permanent loss.
                  </p>
                </div>

                {activeCryptoInvoice.gatewayStatus.toLowerCase() === 'finished' && (
                  <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-[12.5px] font-medium text-emerald-700 dark:text-emerald-300">
                    Payment received and confirmed by NOWPayments. Your balance
                    will be credited shortly once verified.
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Footer */}
      <footer className="mt-12 border-t border-zinc-200/80 pt-6 pb-4 text-center dark:border-zinc-800/80">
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
    </div>
  );
}

import { useState } from 'react';
import { Check, Loader2, Save } from 'lucide-react';
import type {
  AdminSiteSettings,
  FeatureVisibilitySettings,
  PaymentMethodKey,
} from '../../lib/admin';
import { adminSaveSiteSettings } from '../../lib/adminFirebase';

interface AdminSettingsTabProps {
  settings: AdminSiteSettings;
  onChange: (next: AdminSiteSettings) => void;
}

const PAYMENT_METHOD_META: Array<{
  key: PaymentMethodKey;
  label: string;
  handlePlaceholder: string;
}> = [
  { key: 'wallet', label: 'Wallet / Balance', handlePlaceholder: 'Internal balance' },
  { key: 'cashapp', label: 'CashApp', handlePlaceholder: '$cashtag' },
  { key: 'venmo', label: 'Venmo', handlePlaceholder: '@handle' },
  { key: 'zelle', label: 'Zelle', handlePlaceholder: 'email or phone' },
  { key: 'chime', label: 'Chime', handlePlaceholder: '$chimesign' },
  { key: 'paypal', label: 'PayPal', handlePlaceholder: 'PayPal email or @paypalme' },
  { key: 'crypto', label: 'Crypto (NOWPayments)', handlePlaceholder: 'Managed via NOWPAYMENTS_API_KEY secret' },
  { key: 'telegramStars', label: 'Telegram Stars', handlePlaceholder: '@channel' },
];

const FEATURE_META: Array<{
  key: keyof FeatureVisibilitySettings;
  label: string;
  description: string;
}> = [
  { key: 'ranks', label: 'Ranks & Leaderboard', description: 'Weekly deposit rankings and VIP tiers' },
  { key: 'logsShop', label: 'Logs Shop', description: 'Show logs section in storefront navigation' },
  { key: 'cards', label: 'Cards', description: 'Enable card base catalog and purchasing' },
  { key: 'cardChecker', label: 'Card Checker', description: 'Allow users to access the checker tool' },
  { key: 'becomeReseller', label: 'Become Reseller', description: 'Display partner and seller applications' },
  { key: 'redeemCode', label: 'Redeem Code', description: 'Enable wallet top-up code redemption' },
  { key: 'supportTickets', label: 'Support Tickets', description: 'Allow members to submit support tickets' },
];

export function AdminSettingsTab({ settings, onChange }: AdminSettingsTabProps) {
  const [draft, setDraft] = useState<AdminSiteSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const handleSave = async () => {
    setError(null);
    setSavedNotice(null);
    setSaving(true);
    try {
      const updated = await adminSaveSiteSettings({
        paymentMethods: draft.paymentMethods,
        featureVisibility: draft.featureVisibility,
      });
      setDraft(updated);
      onChange(updated);
      setSavedNotice('Settings saved.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save settings.'
      );
    } finally {
      setSaving(false);
    }
  };

  const updateMethod = (
    key: PaymentMethodKey,
    patch: Partial<AdminSiteSettings['paymentMethods'][PaymentMethodKey]>
  ) => {
    setDraft((prev) => ({
      ...prev,
      paymentMethods: {
        ...prev.paymentMethods,
        [key]: { ...prev.paymentMethods[key], ...patch },
      },
    }));
  };

  const toggleFeature = (key: keyof FeatureVisibilitySettings) => {
    setDraft((prev) => ({
      ...prev,
      featureVisibility: {
        ...prev.featureVisibility,
        [key]: !prev.featureVisibility[key],
      },
    }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-zinc-500 dark:text-zinc-400">
          Configure payment method toggles, deposit limits, and dashboard feature visibility.
        </p>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-rose-700 px-4 text-[13px] font-semibold text-white hover:bg-rose-600 disabled:opacity-60 whitespace-nowrap"
        >
          {saving ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>Save Settings</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}
      {savedNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
          <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Payment Methods */}
      <div className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-[#111114]">
        <div className="border-b border-zinc-200/80 px-5 py-3.5 dark:border-zinc-800/80">
          <h2 className="font-display text-[14.5px] font-semibold text-zinc-950 dark:text-white">
            Payment Methods
          </h2>
        </div>
        <ul className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
          {PAYMENT_METHOD_META.map((meta) => {
            const pm = draft.paymentMethods[meta.key];
            return (
              <li key={meta.key} className="space-y-3 px-5 py-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[13.5px] font-semibold text-zinc-950 dark:text-white">
                    {meta.label}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={pm.enabled}
                    aria-label={`Toggle ${meta.label}`}
                    onClick={() => updateMethod(meta.key, { enabled: !pm.enabled })}
                    className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors ${
                      pm.enabled
                        ? 'bg-rose-600'
                        : 'bg-zinc-300 dark:bg-zinc-700'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
                        pm.enabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {meta.key !== 'wallet' && (
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                        Handle / Destination
                      </label>
                      <input
                        type="text"
                        value={pm.handle}
                        onChange={(e) =>
                          updateMethod(meta.key, { handle: e.target.value })
                        }
                        placeholder={meta.handlePlaceholder}
                        className="h-8 w-full rounded-md border border-zinc-200 bg-zinc-50 px-2.5 text-[12.5px] text-zinc-950 dark:border-zinc-800 dark:bg-[#16161a] dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                        Min Deposit ($)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="1"
                        value={pm.minDeposit}
                        onChange={(e) =>
                          updateMethod(meta.key, {
                            minDeposit: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="h-8 w-full rounded-md border border-zinc-200 bg-zinc-50 px-2.5 text-[12.5px] tabular-nums text-zinc-950 dark:border-zinc-800 dark:bg-[#16161a] dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                        Fee (%)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.5"
                        value={pm.feePercent}
                        onChange={(e) =>
                          updateMethod(meta.key, {
                            feePercent: Math.max(
                              0,
                              Math.min(100, Number(e.target.value) || 0)
                            ),
                          })
                        }
                        className="h-8 w-full rounded-md border border-zinc-200 bg-zinc-50 px-2.5 text-[12.5px] tabular-nums text-zinc-950 dark:border-zinc-800 dark:bg-[#16161a] dark:text-white"
                      />
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {/* Feature Visibility */}
      <div className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-[#111114]">
        <div className="border-b border-zinc-200/80 px-5 py-3.5 dark:border-zinc-800/80">
          <h2 className="font-display text-[14.5px] font-semibold text-zinc-950 dark:text-white">
            Feature Visibility
          </h2>
        </div>
        <ul className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
          {FEATURE_META.map((feat) => {
            const enabled = draft.featureVisibility[feat.key];
            return (
              <li
                key={feat.key}
                className="flex items-center justify-between gap-4 px-5 py-3.5"
              >
                <div>
                  <p className="text-[13.5px] font-semibold text-zinc-950 dark:text-white">
                    {feat.label}
                  </p>
                  <p className="text-[12px] text-zinc-500 dark:text-zinc-400">
                    {feat.description}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label={`Toggle ${feat.label}`}
                  onClick={() => toggleFeature(feat.key)}
                  className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors ${
                    enabled ? 'bg-rose-600' : 'bg-zinc-300 dark:bg-zinc-700'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
                      enabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

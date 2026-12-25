import { useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Gift } from 'lucide-react';
import { formatCurrency } from '../../lib/dashboardNav';
import { redeemPromotionalCode } from '../../lib/firebase';
import { validateRedeemCode } from '../../lib/redeemCode';
import type { RoutePath } from '../../lib/validation';

interface RedeemCodePageProps {
  onBalanceCredited: (amount: number) => void;
  onNavigateLegal: (path: Extract<RoutePath, '/auth/terms' | '/auth/tos'>) => void;
}

export function RedeemCodePage({
  onBalanceCredited,
  onNavigateLegal,
}: RedeemCodePageProps) {
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const check = validateRedeemCode(code);
    if (!check.valid) {
      setError(check.message ?? 'Enter a valid redeem code.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await redeemPromotionalCode(check.normalized);
      onBalanceCredited(result.amount);
      setCode('');
      setSuccess(
        `Redeemed ${result.code} for ${formatCurrency(result.amount)}.`
      );
    } catch (err) {
      const message =
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Unable to redeem code right now.';
      setError(
        message.includes('Missing or insufficient permissions')
          ? 'Unable to verify redeem code permissions right now.'
          : message
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-56px)] w-full flex-col justify-between px-4 py-6 sm:px-6 lg:px-7">
      <div>
        {/* Page Title */}
        <div>
          <h1 className="font-display text-[26px] font-bold tracking-tight text-zinc-950 dark:text-white">
            Redeem Code
          </h1>
          <p className="mt-1 text-[13.5px] text-zinc-500 dark:text-zinc-400">
            Redeem a one-time code to credit your balance
          </p>
        </div>

        {/* Redeem Card */}
        <section
          aria-label="Redeem code form"
          className="mt-6 rounded-xl border border-zinc-200/80 bg-white p-5 sm:p-6 dark:border-zinc-800/80 dark:bg-[#111114]"
        >
          <div>
            <div className="flex items-center gap-2">
              <Gift
                className="h-4 w-4 shrink-0 text-zinc-700 dark:text-zinc-300"
                aria-hidden="true"
              />
              <h2 className="font-display text-[15px] font-semibold text-zinc-950 dark:text-white">
                Redeem Code
              </h2>
            </div>
            <p className="mt-1 text-[13px] text-zinc-500 dark:text-zinc-400">
              Enter a one-time redeem code from a drop or promotion. The first person to redeem a code receives the full amount to their balance.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-2.5" noValidate>
            <div>
              <label
                htmlFor="redeem-code-input"
                className="block text-[13px] font-medium text-zinc-900 dark:text-zinc-200"
              >
                Code
              </label>
              <input
                id="redeem-code-input"
                type="text"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  if (error) setError(null);
                  if (success) setSuccess(null);
                }}
                placeholder="E.G. A1B2C3D4E5F6"
                autoComplete="off"
                spellCheck={false}
                maxLength={32}
                className="mt-2 h-10 w-full max-w-[340px] rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] font-medium tracking-wide uppercase text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-zinc-600"
              />
              <p className="mt-2 text-[12px] text-zinc-500 dark:text-zinc-400">
                Codes are case-insensitive. Each code can only be used once.
              </p>
            </div>

            {error && (
              <p
                role="alert"
                className="flex items-center gap-1.5 pt-0.5 text-[12.5px] font-medium text-red-600 dark:text-red-400"
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </p>
            )}

            {success && (
              <p
                role="status"
                className="flex items-center gap-1.5 pt-0.5 text-[12.5px] font-medium text-emerald-600 dark:text-emerald-400"
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{success}</span>
              </p>
            )}

            <div className="pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg bg-zinc-900 px-4 text-[13px] font-semibold text-white transition-colors hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5c16c] dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
              >
                <Gift className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{submitting ? 'Redeeming...' : 'Redeem'}</span>
              </button>
            </div>
          </form>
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
    </div>
  );
}

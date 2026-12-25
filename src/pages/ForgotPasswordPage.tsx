import { useState } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { sendFirebasePasswordReset } from '../lib/firebase';
import { validateEmail, type RoutePath } from '../lib/validation';

interface ForgotPasswordPageProps {
  onNavigate: (path: RoutePath) => void;
}

export function ForgotPasswordPage({ onNavigate }: ForgotPasswordPageProps) {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const canSubmit = validateEmail(email).valid && !submitting;

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setConfirmation(null);

    const check = validateEmail(email);
    if (!check.valid) {
      setError(check.message);
      return;
    }

    setSubmitting(true);
    try {
      const message = await sendFirebasePasswordReset(email);
      setConfirmation(message);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to process your request right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto flex w-full max-w-[390px] flex-1 flex-col justify-center px-5 pt-4">
      <div className="mb-7 text-center">
        <h1 className="font-display text-[26px] font-bold tracking-[-0.015em] text-white [text-wrap:balance]">
          Forgot your password?
        </h1>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-zinc-400">
          Enter your email address and we&apos;ll send you a link to reset your
          password
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-md border border-red-500/40 bg-red-950/35 px-3.5 py-2.5 text-[13px] text-red-200"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-red-400"
              aria-hidden="true"
            />
            <span>{error}</span>
          </div>
        )}

        {confirmation && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-md border border-emerald-500/40 bg-emerald-950/35 px-3.5 py-2.5 text-[13px] text-emerald-100"
          >
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400"
              aria-hidden="true"
            />
            <span>{confirmation}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <label
            htmlFor="forgot-email"
            className="block text-[13px] font-semibold text-zinc-200"
          >
            Email{' '}
            <span className="text-red-500" aria-hidden="true">
              *
            </span>
          </label>
          <input
            id="forgot-email"
            name="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Enter your email address"
            autoComplete="email"
            disabled={submitting}
            className="h-11 w-full rounded-md border border-zinc-800 bg-[#111113] px-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 transition-colors focus-visible:border-zinc-500 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#e5c16c]/30 disabled:cursor-not-allowed disabled:opacity-60"
          />
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={!canSubmit}
            className={`h-10 w-full rounded-md text-[13.5px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5c16c] ${
              canSubmit
                ? 'cursor-pointer bg-zinc-200 text-zinc-950 hover:bg-white'
                : 'cursor-not-allowed bg-zinc-500/75 text-zinc-950/75'
            }`}
          >
            {submitting ? 'Sending...' : 'Send Reset Link'}
          </button>
        </div>

        <p className="pt-1 text-center text-[13px] text-zinc-300">
          Remember your password?{' '}
          <a
            href="/auth/login"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/auth/login');
            }}
            className="font-semibold text-white underline underline-offset-4 transition-colors hover:text-[#e5c16c] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5c16c]"
          >
            Back to sign in
          </a>
        </p>
      </form>
    </main>
  );
}

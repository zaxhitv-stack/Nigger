import { useEffect, useState } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import type { AuthUser } from '../lib/api';
import { checkBackendHealth } from '../lib/apiClient';
import { registerWithFirebaseAuth } from '../lib/firebase';
import { extractReferralCodeFromSearch } from '../lib/referral';
import {
  evaluatePasswordStrength,
  generateSecurePassword,
  validateConfirmPassword,
  validatePassword,
  validateUsername,
  type RoutePath,
} from '../lib/validation';
import { PasswordInput } from '../components/PasswordInput';

interface RegisterPageProps {
  onNavigate: (path: RoutePath) => void;
  onAuthenticated: (user: AuthUser) => void;
}

export function RegisterPage({
  onNavigate,
  onAuthenticated,
}: RegisterPageProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [copiedNote, setCopiedNote] = useState(false);
  const [referralCode] = useState<string | null>(() =>
    extractReferralCodeFromSearch(window.location.search)
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [dbMissing, setDbMissing] = useState(false);

  useEffect(() => {
    void checkBackendHealth().then((health) => {
      if (!health.databaseConfigured) {
        setDbMissing(true);
      }
    });
  }, []);

  const usernameCheck = username ? validateUsername(username) : null;
  const passwordCheck = password ? validatePassword(password) : null;
  const confirmCheck = confirmPassword
    ? validateConfirmPassword(password, confirmPassword)
    : null;
  const strength = evaluatePasswordStrength(password);

  const handleGeneratePassword = async () => {
    const next = generateSecurePassword(16);
    setPassword(next);
    setConfirmPassword(next);
    setShowPassword(true);
    setShowConfirmPassword(true);
    setError(null);
    try {
      await navigator.clipboard.writeText(next);
      setCopiedNote(true);
      window.setTimeout(() => setCopiedNote(false), 2600);
    } catch {
      setCopiedNote(false);
    }
  };

  const canSubmit =
    validateUsername(username).valid &&
    validatePassword(password).valid &&
    validateConfirmPassword(password, confirmPassword).valid &&
    acceptTerms &&
    !submitting;

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    const uCheck = validateUsername(username);
    if (!uCheck.valid) {
      setError(uCheck.message);
      return;
    }

    const pCheck = validatePassword(password);
    if (!pCheck.valid) {
      setError(pCheck.message);
      return;
    }

    const cCheck = validateConfirmPassword(password, confirmPassword);
    if (!cCheck.valid) {
      setError(cCheck.message);
      return;
    }

    if (!acceptTerms) {
      setError('You must accept the Terms of Service and Privacy Policy.');
      return;
    }

    setSubmitting(true);
    try {
      const profile = await registerWithFirebaseAuth({
        username,
        password,
        confirmPassword,
        acceptTerms,
        referralCode,
      });
      onAuthenticated({
        id: profile.uid,
        username: profile.username,
        email: profile.email,
        isAdmin: profile.isAdmin,
        createdAt: profile.createdAt,
        authSource: 'supabase',
        session: { rememberMe: false, expiresAt: '' },
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to create your account right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center px-5 pt-2">
      <div className="mb-6 text-center">
        <h1 className="font-display text-[26px] font-bold tracking-[-0.015em] text-white [text-wrap:balance]">
          Create your account
        </h1>
        <p className="mt-1.5 text-[13.5px] text-zinc-400 sm:whitespace-nowrap">
          Pick a username and password. No email verification needed.
        </p>
        {referralCode && (
          <p className="mt-1.5 text-xs font-medium text-[#e5c16c]">
            Referral code applied: {referralCode}
          </p>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {dbMissing && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-md border border-amber-500/40 bg-amber-950/35 px-3.5 py-2.5 text-[12.5px] text-amber-200"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
              aria-hidden="true"
            />
            <span>
              Supabase database not connected yet. Add <code className="font-mono text-amber-100">DATABASE_URL</code> and{' '}
              <code className="font-mono text-amber-100">SESSION_SECRET</code> in your environment variables to create accounts.
            </span>
          </div>
        )}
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

        <div className="space-y-1.5">
          <label
            htmlFor="register-username"
            className="block text-[13px] font-semibold text-zinc-200"
          >
            Username{' '}
            <span className="text-red-500" aria-hidden="true">
              *
            </span>
          </label>
          <input
            id="register-username"
            name="username"
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="rulf_42"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            disabled={submitting}
            aria-invalid={Boolean(usernameCheck && !usernameCheck.valid)}
            aria-describedby="register-username-help"
            className={`h-11 w-full rounded-md border bg-[#111113] px-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 transition-colors focus-visible:outline-none focus-visible:ring-1 ${
              usernameCheck && !usernameCheck.valid
                ? 'border-red-500/80 focus-visible:border-red-400 focus-visible:ring-red-400/50'
                : 'border-zinc-800 focus-visible:border-zinc-500 focus-visible:ring-[#e5c16c]/30'
            } disabled:cursor-not-allowed disabled:opacity-60`}
          />
          <p
            id="register-username-help"
            className={`text-xs ${
              usernameCheck && !usernameCheck.valid
                ? 'text-red-400'
                : 'text-zinc-400'
            }`}
          >
            {usernameCheck && !usernameCheck.valid
              ? usernameCheck.message
              : '3–24 characters · lowercase letters, numbers, underscore'}
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="register-password"
              className="text-[13px] font-semibold text-zinc-200"
            >
              Password{' '}
              <span className="text-red-500" aria-hidden="true">
                *
              </span>
            </label>
            <button
              type="button"
              onClick={handleGeneratePassword}
              disabled={submitting}
              className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-zinc-300 transition-colors hover:text-[#e5c16c] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5c16c] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Generate Password</span>
            </button>
          </div>
          <PasswordInput
            id="register-password"
            name="password"
            value={password}
            onChange={setPassword}
            placeholder="Enter your password"
            autoComplete="new-password"
            disabled={submitting}
            visible={showPassword}
            onToggleVisible={() => setShowPassword((prev) => !prev)}
            error={
              passwordCheck && !passwordCheck.valid
                ? passwordCheck.message
                : undefined
            }
          />
          {(password || copiedNote) && (
            <div className="flex items-center justify-between text-xs">
              <span
                className={
                  passwordCheck && !passwordCheck.valid
                    ? 'text-red-400'
                    : strength.score >= 3
                      ? 'text-emerald-400'
                      : 'text-zinc-400'
                }
              >
                {passwordCheck && !passwordCheck.valid
                  ? passwordCheck.message
                  : `Strength: ${strength.label}`}
              </span>
              {copiedNote && (
                <span className="text-zinc-400">Copied to clipboard</span>
              )}
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="register-confirm-password"
            className="block text-[13px] font-semibold text-zinc-200"
          >
            Confirm Password{' '}
            <span className="text-red-500" aria-hidden="true">
              *
            </span>
          </label>
          <PasswordInput
            id="register-confirm-password"
            name="confirmPassword"
            value={confirmPassword}
            onChange={setConfirmPassword}
            placeholder="Confirm your password"
            autoComplete="new-password"
            disabled={submitting}
            visible={showConfirmPassword}
            onToggleVisible={() => setShowConfirmPassword((prev) => !prev)}
            error={
              confirmCheck && !confirmCheck.valid
                ? confirmCheck.message
                : undefined
            }
          />
          {confirmCheck && !confirmCheck.valid && (
            <p className="text-xs text-red-400">{confirmCheck.message}</p>
          )}
        </div>

        <div className="pt-0.5">
          <label
            htmlFor="accept-terms"
            className="inline-flex cursor-pointer items-start gap-2.5 text-[13px] leading-snug text-zinc-300 select-none"
          >
            <input
              id="accept-terms"
              type="checkbox"
              checked={acceptTerms}
              onChange={(e) => setAcceptTerms(e.target.checked)}
              className="rulf-checkbox mt-0.5"
            />
            <span>
              I accept the{' '}
              <a
                href="/auth/tos"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onNavigate('/auth/tos');
                }}
                className="font-semibold text-white underline underline-offset-4 transition-colors hover:text-[#e5c16c]"
              >
                Terms of Service
              </a>{' '}
              and{' '}
              <a
                href="/auth/terms"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onNavigate('/auth/terms');
                }}
                className="font-semibold text-white underline underline-offset-4 transition-colors hover:text-[#e5c16c]"
              >
                Privacy Policy
              </a>{' '}
              <span className="text-red-500" aria-hidden="true">
                *
              </span>
            </span>
          </label>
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
            {submitting ? 'Creating Account...' : 'Create Account'}
          </button>
        </div>

        <p className="pt-1 text-center text-[13px] text-zinc-300">
          Already have an account?{' '}
          <a
            href="/auth/login"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/auth/login');
            }}
            className="font-semibold text-white underline underline-offset-4 transition-colors hover:text-[#e5c16c] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5c16c]"
          >
            Sign in
          </a>
        </p>
      </form>
    </main>
  );
}

import { useEffect, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import type { AuthUser } from '../lib/api';
import { checkBackendHealth } from '../lib/apiClient';
import { loginWithFirebaseAuth } from '../lib/firebase';
import { validateIdentifier, type RoutePath } from '../lib/validation';
import { PasswordInput } from '../components/PasswordInput';

interface LoginPageProps {
  onNavigate: (path: RoutePath) => void;
  onAuthenticated: (user: AuthUser) => void;
}

export function LoginPage({ onNavigate, onAuthenticated }: LoginPageProps) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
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

  const canSubmit =
    Boolean(identifier.trim()) && Boolean(password) && !submitting;

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    const idValidation = validateIdentifier(identifier);
    if (!idValidation.valid) {
      setError(idValidation.message);
      return;
    }

    if (!password) {
      setError('Enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const profile = await loginWithFirebaseAuth({
        identifier,
        password,
        rememberMe,
      });
      onAuthenticated({
        id: profile.uid,
        username: profile.username,
        email: profile.email,
        isAdmin: profile.isAdmin,
        createdAt: profile.createdAt,
        authSource: 'supabase',
        session: { rememberMe, expiresAt: '' },
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to sign in right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto flex w-full max-w-[390px] flex-1 flex-col justify-center px-5 pt-4">
      <div className="mb-7 text-center">
        <h1 className="font-display text-[26px] font-bold tracking-[-0.015em] text-white [text-wrap:balance]">
          Login to your account
        </h1>
        <p className="mt-1.5 text-[13.5px] text-zinc-400">
          Enter your username or email to continue
        </p>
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
              <code className="font-mono text-amber-100">SESSION_SECRET</code> in your environment variables to enable sign-in.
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
            htmlFor="login-identifier"
            className="block text-[13px] font-semibold text-zinc-200"
          >
            Username or email{' '}
            <span className="text-red-500" aria-hidden="true">
              *
            </span>
          </label>
          <input
            id="login-identifier"
            name="identifier"
            type="text"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="username or email"
            autoComplete="username"
            disabled={submitting}
            className="h-11 w-full rounded-md border border-zinc-800 bg-[#111113] px-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 transition-colors focus-visible:border-zinc-500 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#e5c16c]/30 disabled:cursor-not-allowed disabled:opacity-60"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="login-password"
            className="block text-[13px] font-semibold text-zinc-200"
          >
            Password{' '}
            <span className="text-red-500" aria-hidden="true">
              *
            </span>
          </label>
          <PasswordInput
            id="login-password"
            name="password"
            value={password}
            onChange={setPassword}
            placeholder="Enter your password"
            autoComplete="current-password"
            disabled={submitting}
          />
        </div>

        <div className="flex items-center justify-between pt-0.5">
          <label
            htmlFor="remember-me"
            className="inline-flex cursor-pointer items-center gap-2 text-[13px] font-medium text-zinc-200 select-none"
          >
            <input
              id="remember-me"
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="rulf-checkbox"
            />
            <span>Remember me</span>
          </label>

          <a
            href="/auth/forgot-password"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/auth/forgot-password');
            }}
            className="text-[13px] text-zinc-400 transition-colors hover:text-zinc-100 hover:underline underline-offset-4 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5c16c]"
          >
            Forgot password
          </a>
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
            {submitting ? 'Signing in...' : 'Login'}
          </button>
        </div>

        <p className="pt-1 text-center text-[13px] text-zinc-300">
          Don&apos;t have an account?{' '}
          <a
            href="/auth/register"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/auth/register');
            }}
            className="font-semibold text-white underline underline-offset-4 transition-colors hover:text-[#e5c16c] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5c16c]"
          >
            Sign up
          </a>
        </p>
      </form>
    </main>
  );
}

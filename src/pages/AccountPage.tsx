import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  LogOut,
  Shield,
  Trash2,
} from 'lucide-react';
import type { AuthUser } from '../lib/api';
import {
  cancelAccountDeletionRequest,
  changeFirebasePassword,
  getCurrentAuthEmailState,
  linkGoogleAccountForAdmin,
  loadAccountSecurityState,
  refreshAdminVerificationState,
  sendAdminVerificationEmail,
  signOutFirebase,
  submitAccountDeletionRequest,
  updateTwoFactorPreference,
} from '../lib/firebase';
import {
  MIN_PASSWORD_LENGTH,
  validateConfirmPassword,
  validateEmail,
  validatePassword,
} from '../lib/validation';
import { PasswordInput } from '../components/PasswordInput';

interface AccountPageProps {
  user: AuthUser;
  onUserUpdated: (user: AuthUser) => void;
  onSignedOut: () => void;
  embedded?: boolean;
}

export function AccountPage({
  user,
  onUserUpdated,
  onSignedOut,
  embedded = false,
}: AccountPageProps) {
  // Change Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordFeedback, setPasswordFeedback] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const [passwordSaving, setPasswordSaving] = useState(false);

  // Security / 2FA & Deletion Request state from Firestore
  const [securityLoading, setSecurityLoading] = useState(true);
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const [twoFactorEmail, setTwoFactorEmail] = useState(user.email ?? '');
  const [showTwoFactorEmailForm, setShowTwoFactorEmailForm] = useState(false);
  const [twoFactorSaving, setTwoFactorSaving] = useState(false);
  const [twoFactorFeedback, setTwoFactorFeedback] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  const [deletionStatus, setDeletionStatus] = useState<
    'none' | 'pending' | 'approved' | 'rejected'
  >('none');
  const [deletionRequestedAt, setDeletionRequestedAt] = useState<string | null>(
    null
  );
  const [showDeleteForm, setShowDeleteForm] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const [authEmailState, setAuthEmailState] = useState(() =>
    getCurrentAuthEmailState()
  );
  const [adminVerifyBusy, setAdminVerifyBusy] = useState(false);
  const [adminVerifyMessage, setAdminVerifyMessage] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  const fetchSecurityState = useCallback(async () => {
    setSecurityLoading(true);
    try {
      const state = await loadAccountSecurityState(user.id);
      setTwoFactorEnabled(state.twoFactorEnabled);
      if (state.email) {
        setTwoFactorEmail(state.email);
      }
      setDeletionStatus(state.deletionRequestStatus);
      setDeletionRequestedAt(state.deletionRequestedAt);
    } catch {
      // Keep default state on transient failure
    } finally {
      setSecurityLoading(false);
    }
  }, [user.id]);

  useEffect(() => {
    void fetchSecurityState();
  }, [fetchSecurityState]);

  const handleResetPasswordForm = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPasswordFeedback(null);
  };

  const handleChangePassword = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPasswordFeedback(null);

    if (!currentPassword) {
      setPasswordFeedback({
        kind: 'error',
        text: 'Enter your current password.',
      });
      return;
    }

    const pCheck = validatePassword(newPassword);
    if (!pCheck.valid) {
      setPasswordFeedback({ kind: 'error', text: pCheck.message });
      return;
    }

    const cCheck = validateConfirmPassword(newPassword, confirmPassword);
    if (!cCheck.valid) {
      setPasswordFeedback({ kind: 'error', text: cCheck.message });
      return;
    }

    setPasswordSaving(true);
    try {
      const message = await changeFirebasePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordFeedback({ kind: 'success', text: message });
    } catch (err) {
      setPasswordFeedback({
        kind: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Could not update your password.',
      });
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleToggle2FA = async () => {
    setTwoFactorFeedback(null);

    if (twoFactorEnabled) {
      setTwoFactorSaving(true);
      try {
        const result = await updateTwoFactorPreference(user.id, false);
        setTwoFactorEnabled(result.twoFactorEnabled);
        setTwoFactorFeedback({
          kind: 'success',
          text: 'Two-factor authentication disabled.',
        });
      } catch (err) {
        setTwoFactorFeedback({
          kind: 'error',
          text:
            err instanceof Error
              ? err.message
              : 'Unable to update two-factor authentication.',
        });
      } finally {
        setTwoFactorSaving(false);
      }
      return;
    }

    const currentEmail = twoFactorEmail.trim();
    if (!currentEmail) {
      setShowTwoFactorEmailForm(true);
      return;
    }

    const emailCheck = validateEmail(currentEmail);
    if (!emailCheck.valid) {
      setShowTwoFactorEmailForm(true);
      setTwoFactorFeedback({ kind: 'error', text: emailCheck.message });
      return;
    }

    setTwoFactorSaving(true);
    try {
      const result = await updateTwoFactorPreference(user.id, true, currentEmail);
      setTwoFactorEnabled(result.twoFactorEnabled);
      if (result.email) {
        setTwoFactorEmail(result.email);
        onUserUpdated({
          ...user,
          email: result.email,
        });
      }
      setShowTwoFactorEmailForm(false);
      setTwoFactorFeedback({
        kind: 'success',
        text: 'Two-factor authentication enabled.',
      });
    } catch (err) {
      setTwoFactorFeedback({
        kind: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to enable two-factor authentication.',
      });
    } finally {
      setTwoFactorSaving(false);
    }
  };

  const handleSubmit2FAWithEmail = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setTwoFactorFeedback(null);

    const check = validateEmail(twoFactorEmail);
    if (!check.valid) {
      setTwoFactorFeedback({ kind: 'error', text: check.message });
      return;
    }

    setTwoFactorSaving(true);
    try {
      const result = await updateTwoFactorPreference(
        user.id,
        true,
        twoFactorEmail
      );
      setTwoFactorEnabled(result.twoFactorEnabled);
      if (result.email) {
        setTwoFactorEmail(result.email);
        onUserUpdated({
          ...user,
          email: result.email,
        });
      }
      setShowTwoFactorEmailForm(false);
      setTwoFactorFeedback({
        kind: 'success',
        text: 'Email saved and two-factor authentication enabled.',
      });
    } catch (err) {
      setTwoFactorFeedback({
        kind: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to enable two-factor authentication.',
      });
    } finally {
      setTwoFactorSaving(false);
    }
  };

  const handleRequestDeletion = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setDeleteError(null);

    if (!deletePassword) {
      setDeleteError('Enter your password to confirm your deletion request.');
      return;
    }

    setDeleteSubmitting(true);
    try {
      await submitAccountDeletionRequest(
        user.id,
        user.username,
        deletePassword
      );
      setDeletePassword('');
      setShowDeleteForm(false);
      setDeletionStatus('pending');
      setDeletionRequestedAt(new Date().toISOString());
    } catch (err) {
      setDeleteError(
        err instanceof Error
          ? err.message
          : 'Unable to submit account deletion request.'
      );
    } finally {
      setDeleteSubmitting(false);
    }
  };

  const handleCancelDeletionRequest = async () => {
    setDeleteError(null);
    setDeleteSubmitting(true);
    try {
      await cancelAccountDeletionRequest(user.id);
      setDeletionStatus('none');
      setDeletionRequestedAt(null);
    } catch (err) {
      setDeleteError(
        err instanceof Error
          ? err.message
          : 'Unable to cancel deletion request.'
      );
    } finally {
      setDeleteSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOutFirebase();
      onSignedOut();
    } finally {
      setSigningOut(false);
    }
  };

  const handleSendAdminVerification = async () => {
    setAdminVerifyMessage(null);
    setAdminVerifyBusy(true);
    try {
      await sendAdminVerificationEmail();
      setAdminVerifyMessage({
        kind: 'success',
        text: 'Verification link sent. Open the link in your inbox, then click Refresh Status.',
      });
    } catch (err) {
      setAdminVerifyMessage({
        kind: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to send verification email.',
      });
    } finally {
      setAdminVerifyBusy(false);
    }
  };

  const handleRefreshAdminStatus = async () => {
    setAdminVerifyMessage(null);
    setAdminVerifyBusy(true);
    try {
      const isNowAdmin = await refreshAdminVerificationState();
      setAuthEmailState(getCurrentAuthEmailState());
      setAdminVerifyMessage(
        isNowAdmin
          ? {
              kind: 'success',
              text: 'Email verified. Admin Panel access is now unlocked in the sidebar.',
            }
          : {
              kind: 'error',
              text: 'Email is not verified yet. Confirm the verification link or verify with Google.',
            }
      );
    } catch (err) {
      setAdminVerifyMessage({
        kind: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to refresh verification status.',
      });
    } finally {
      setAdminVerifyBusy(false);
    }
  };

  const handleVerifyAdminWithGoogle = async () => {
    setAdminVerifyMessage(null);
    setAdminVerifyBusy(true);
    try {
      const isNowAdmin = await linkGoogleAccountForAdmin();
      setAuthEmailState(getCurrentAuthEmailState());
      setAdminVerifyMessage({
        kind: isNowAdmin ? 'success' : 'error',
        text: isNowAdmin
          ? 'Google account verified. Admin Panel access is now unlocked.'
          : 'Google linked, please ensure you chose your authorized admin Google account.',
      });
    } catch (err) {
      setAdminVerifyMessage({
        kind: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to verify with Google right now.',
      });
    } finally {
      setAdminVerifyBusy(false);
    }
  };

  const innerContent = (
    <div className="space-y-4">
      {!embedded && (
        <div className="mb-6 flex items-start justify-between gap-4 border-b border-zinc-800/80 pb-5">
          <div>
            <h1 className="font-display text-[24px] font-bold tracking-tight text-white">
              Account Management
            </h1>
            <p className="mt-1 text-xs text-zinc-400">
              Password, security, and account controls in one place
            </p>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-zinc-800 bg-[#111113] px-3 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-600 hover:text-white whitespace-nowrap disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{signingOut ? 'Signing out...' : 'Sign out'}</span>
          </button>
        </div>
      )}

      {authEmailState.isUnverifiedBootstrapAdmin &&
        user.username.toLowerCase() !== 'itsmvsic' &&
        user.username.toLowerCase() !== 'ashhtentv' && (
        <section
          aria-label="Admin email verification"
          className="rounded-xl border border-amber-300/90 bg-amber-50/70 p-5 dark:border-amber-500/40 dark:bg-amber-950/25"
        >
          <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
            <Shield className="h-4 w-4 shrink-0" aria-hidden="true" />
            <h2 className="font-display text-[15px] font-semibold">
              Verify Email to Unlock Admin Access
            </h2>
          </div>
          <p className="mt-1 text-[13px] text-amber-800/90 dark:text-amber-200/80">
            You are signed in as {authEmailState.authEmail}, but your email is
            not verified yet. Verify via Google or email link to activate Admin
            Panel access.
          </p>

          {adminVerifyMessage && (
            <p
              role={adminVerifyMessage.kind === 'error' ? 'alert' : 'status'}
              className={`mt-3 text-[12.5px] font-medium ${
                adminVerifyMessage.kind === 'error'
                  ? 'text-red-700 dark:text-red-300'
                  : 'text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {adminVerifyMessage.text}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={adminVerifyBusy}
              onClick={() => void handleVerifyAdminWithGoogle()}
              className="inline-flex h-9 cursor-pointer items-center justify-center rounded-lg bg-zinc-950 px-3.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
            >
              Verify with Google
            </button>
            <button
              type="button"
              disabled={adminVerifyBusy}
              onClick={() => void handleSendAdminVerification()}
              className="inline-flex h-9 cursor-pointer items-center justify-center rounded-lg border border-amber-400/70 bg-white px-3.5 text-[12.5px] font-medium text-amber-900 transition-colors hover:bg-amber-100/70 disabled:opacity-50 dark:border-amber-500/40 dark:bg-[#141417] dark:text-amber-200 dark:hover:bg-[#1c1c21]"
            >
              Send Verification Email
            </button>
            <button
              type="button"
              disabled={adminVerifyBusy}
              onClick={() => void handleRefreshAdminStatus()}
              className="inline-flex h-9 cursor-pointer items-center justify-center rounded-lg border border-zinc-300 bg-white px-3.5 text-[12.5px] font-medium text-zinc-800 transition-colors hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-[#141417] dark:text-zinc-200 dark:hover:bg-[#1f1f24]"
            >
              Refresh Status
            </button>
          </div>
        </section>
      )}

      {/* Card 1: Change Password */}
      <section
        aria-label="Change Password"
        className="rounded-xl border border-zinc-200/80 bg-white p-5 sm:p-6 dark:border-zinc-800/80 dark:bg-[#111114]"
      >
        <div className="flex items-center gap-2">
          <KeyRound
            className="h-4 w-4 shrink-0 text-zinc-700 dark:text-zinc-300"
            aria-hidden="true"
          />
          <h2 className="font-display text-[15px] font-semibold text-zinc-950 dark:text-white">
            Change Password
          </h2>
        </div>
        <p className="mt-1 text-[13px] text-zinc-500 dark:text-zinc-400">
          Update your password to keep your account secure.
        </p>

        <form
          onSubmit={handleChangePassword}
          className="mt-5 space-y-4"
          noValidate
        >
          {passwordFeedback && (
            <div
              role={passwordFeedback.kind === 'error' ? 'alert' : 'status'}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-[12.5px] ${
                passwordFeedback.kind === 'error'
                  ? 'border-red-300 bg-red-50 text-red-800 dark:border-red-500/40 dark:bg-red-950/35 dark:text-red-200'
                  : 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/35 dark:text-emerald-100'
              }`}
            >
              {passwordFeedback.kind === 'error' ? (
                <AlertCircle
                  className="h-3.5 w-3.5 shrink-0 text-red-500 dark:text-red-400"
                  aria-hidden="true"
                />
              ) : (
                <CheckCircle2
                  className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
              )}
              <span>{passwordFeedback.text}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="current-password"
              className="mb-1.5 block text-[12.5px] font-medium text-zinc-800 dark:text-zinc-200"
            >
              Current Password{' '}
              <span className="text-red-500" aria-hidden="true">
                *
              </span>
            </label>
            <PasswordInput
              id="current-password"
              name="currentPassword"
              value={currentPassword}
              onChange={setCurrentPassword}
              placeholder="Enter current password"
              autoComplete="current-password"
              disabled={passwordSaving}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="new-password"
                className="mb-1.5 block text-[12.5px] font-medium text-zinc-800 dark:text-zinc-200"
              >
                New Password{' '}
                <span className="text-red-500" aria-hidden="true">
                  *
                </span>
              </label>
              <PasswordInput
                id="new-password"
                name="newPassword"
                value={newPassword}
                onChange={setNewPassword}
                placeholder={`Min. ${MIN_PASSWORD_LENGTH} characters`}
                autoComplete="new-password"
                disabled={passwordSaving}
              />
            </div>

            <div>
              <label
                htmlFor="confirm-new-password"
                className="mb-1.5 block text-[12.5px] font-medium text-zinc-800 dark:text-zinc-200"
              >
                Confirm New Password{' '}
                <span className="text-red-500" aria-hidden="true">
                  *
                </span>
              </label>
              <PasswordInput
                id="confirm-new-password"
                name="confirmNewPassword"
                value={confirmPassword}
                onChange={setConfirmPassword}
                placeholder="Confirm new password"
                autoComplete="new-password"
                disabled={passwordSaving}
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleResetPasswordForm}
              disabled={passwordSaving}
              className="inline-flex h-9 cursor-pointer items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 px-4 text-[13px] font-semibold text-zinc-900 transition-colors hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-800 dark:bg-[#18181c] dark:text-zinc-100 dark:hover:bg-[#222228]"
            >
              Reset
            </button>
            <button
              type="submit"
              disabled={passwordSaving}
              className="inline-flex h-9 cursor-pointer items-center justify-center rounded-lg bg-zinc-900 px-4 text-[13px] font-semibold text-white transition-colors hover:bg-zinc-800 disabled:opacity-50 whitespace-nowrap dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
            >
              {passwordSaving ? 'Updating...' : 'Update Password'}
            </button>
          </div>
        </form>
      </section>

      {/* Card 2: Two-factor authentication */}
      <section
        aria-label="Two-factor authentication"
        className="rounded-xl border border-zinc-200/80 bg-white p-5 sm:p-6 dark:border-zinc-800/80 dark:bg-[#111114]"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Shield
                className="h-4 w-4 shrink-0 text-zinc-700 dark:text-zinc-300"
                aria-hidden="true"
              />
              <h2 className="font-display text-[15px] font-semibold text-zinc-950 dark:text-white">
                Two-factor authentication
              </h2>
            </div>
            <p className="mt-1 text-[13px] text-zinc-500 dark:text-zinc-400">
              Require a code from your email when signing in.
            </p>
          </div>

          <span
            className={`inline-flex shrink-0 items-center rounded-md border px-2 py-0.5 text-[11.5px] font-semibold ${
              twoFactorEnabled
                ? 'border-emerald-500/40 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-950/30 dark:text-emerald-300'
                : 'border-zinc-200 bg-zinc-100 text-zinc-600 dark:border-zinc-800 dark:bg-[#18181c] dark:text-zinc-400'
            }`}
          >
            {securityLoading ? '...' : twoFactorEnabled ? 'Enabled' : 'Disabled'}
          </span>
        </div>

        {twoFactorFeedback && (
          <div
            role={twoFactorFeedback.kind === 'error' ? 'alert' : 'status'}
            className={`mt-4 flex items-center gap-2 rounded-lg border px-3 py-2 text-[12.5px] ${
              twoFactorFeedback.kind === 'error'
                ? 'border-red-300 bg-red-50 text-red-800 dark:border-red-500/40 dark:bg-red-950/35 dark:text-red-200'
                : 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/35 dark:text-emerald-100'
            }`}
          >
            {twoFactorFeedback.kind === 'error' ? (
              <AlertCircle
                className="h-3.5 w-3.5 shrink-0 text-red-500 dark:text-red-400"
                aria-hidden="true"
              />
            ) : (
              <CheckCircle2
                className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
            )}
            <span>{twoFactorFeedback.text}</span>
          </div>
        )}

        {twoFactorEmail && !showTwoFactorEmailForm && (
          <p className="mt-3 text-[12.5px] text-zinc-500 dark:text-zinc-400">
            Email address:{' '}
            <span className="font-medium text-zinc-900 dark:text-zinc-200">
              {twoFactorEmail}
            </span>{' '}
            <button
              type="button"
              onClick={() => setShowTwoFactorEmailForm(true)}
              className="ml-1.5 cursor-pointer text-[12px] font-medium text-zinc-700 underline underline-offset-2 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
            >
              Change
            </button>
          </p>
        )}

        {showTwoFactorEmailForm ? (
          <form
            onSubmit={handleSubmit2FAWithEmail}
            className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center"
            noValidate
          >
            <label htmlFor="two-factor-email" className="sr-only">
              Email address for two-factor authentication
            </label>
            <input
              id="two-factor-email"
              type="email"
              value={twoFactorEmail}
              onChange={(e) => setTwoFactorEmail(e.target.value)}
              placeholder="name@example.com"
              autoComplete="email"
              disabled={twoFactorSaving}
              className="h-9 flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-zinc-600"
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={twoFactorSaving}
                className="inline-flex h-9 cursor-pointer items-center justify-center rounded-lg bg-zinc-900 px-3.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-zinc-800 disabled:opacity-50 whitespace-nowrap dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white"
              >
                {twoFactorSaving ? 'Saving...' : 'Save & Enable 2FA'}
              </button>
              <button
                type="button"
                onClick={() => setShowTwoFactorEmailForm(false)}
                className="inline-flex h-9 cursor-pointer items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[12.5px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-[#18181c] dark:text-zinc-300 dark:hover:bg-[#222228]"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-4">
            <button
              type="button"
              onClick={() => void handleToggle2FA()}
              disabled={securityLoading || twoFactorSaving}
              className={`inline-flex h-9 cursor-pointer items-center justify-center rounded-lg px-4 text-[13px] font-semibold transition-colors disabled:opacity-50 whitespace-nowrap ${
                twoFactorEnabled
                  ? 'border border-zinc-200 bg-zinc-50 text-zinc-900 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-[#18181c] dark:text-zinc-100 dark:hover:bg-[#222228]'
                  : 'bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white'
              }`}
            >
              {twoFactorSaving
                ? 'Saving...'
                : twoFactorEnabled
                  ? 'Disable 2FA'
                  : 'Enable 2FA'}
            </button>
          </div>
        )}
      </section>

      {/* Card 3: Delete account */}
      <section
        aria-label="Delete account"
        className="rounded-xl border border-red-300/80 bg-white p-5 sm:p-6 dark:border-red-900/55 dark:bg-[#111114]"
      >
        <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
          <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <h2 className="font-display text-[15px] font-semibold">
            Delete account
          </h2>
        </div>
        <p className="mt-1 text-[13px] text-zinc-500 dark:text-zinc-400">
          Request permanent deletion. An admin reviews the request before your account is deactivated.
        </p>

        {deletionStatus === 'pending' ? (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200/70 pt-4 dark:border-zinc-800/70">
            <div className="text-[12.5px] text-amber-700 dark:text-amber-300">
              Deletion request submitted
              {deletionRequestedAt
                ? ` on ${new Date(deletionRequestedAt).toLocaleDateString('en-US')}`
                : ''}{' '}
              and pending admin review.
            </div>
            <button
              type="button"
              onClick={() => void handleCancelDeletionRequest()}
              disabled={deleteSubmitting}
              className="inline-flex h-9 cursor-pointer items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 text-[12.5px] font-semibold text-zinc-900 transition-colors hover:bg-zinc-100 disabled:opacity-50 whitespace-nowrap dark:border-zinc-800 dark:bg-[#18181c] dark:text-zinc-100 dark:hover:bg-[#222228]"
            >
              {deleteSubmitting ? 'Cancelling...' : 'Cancel request'}
            </button>
          </div>
        ) : !showDeleteForm ? (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200/70 pt-4 dark:border-zinc-800/70">
            <p className="text-[12.5px] text-zinc-500 dark:text-zinc-400">
              This cannot be undone once an admin approves it.
            </p>
            <button
              type="button"
              onClick={() => {
                setDeleteError(null);
                setShowDeleteForm(true);
              }}
              className="inline-flex h-9 cursor-pointer items-center justify-center rounded-lg bg-red-600 px-4 text-[13px] font-semibold text-white transition-colors hover:bg-red-500 whitespace-nowrap"
            >
              Request account deletion
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleRequestDeletion}
            className="mt-4 space-y-3 rounded-lg border border-red-200 bg-red-50/70 p-4 dark:border-red-900/60 dark:bg-red-950/20"
            noValidate
          >
            {deleteError && (
              <p
                role="alert"
                className="text-[12.5px] font-medium text-red-700 dark:text-red-300"
              >
                {deleteError}
              </p>
            )}
            <div className="space-y-1.5">
              <label
                htmlFor="delete-password"
                className="block text-[12.5px] font-medium text-red-700 dark:text-red-200"
              >
                Confirm your password to request deletion for {user.username}
              </label>
              <PasswordInput
                id="delete-password"
                name="deletePassword"
                value={deletePassword}
                onChange={setDeletePassword}
                placeholder="Enter your password"
                autoComplete="current-password"
                disabled={deleteSubmitting}
              />
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="submit"
                disabled={deleteSubmitting}
                className="inline-flex h-9 cursor-pointer items-center justify-center rounded-lg bg-red-600 px-4 text-[12.5px] font-semibold text-white transition-colors hover:bg-red-500 whitespace-nowrap disabled:opacity-50"
              >
                {deleteSubmitting ? 'Submitting...' : 'Confirm deletion request'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowDeleteForm(false);
                  setDeletePassword('');
                  setDeleteError(null);
                }}
                className="inline-flex h-9 cursor-pointer items-center justify-center rounded-lg border border-zinc-200 bg-white px-3.5 text-[12.5px] font-medium text-zinc-800 hover:bg-zinc-50 whitespace-nowrap dark:border-zinc-700 dark:bg-[#141417] dark:text-zinc-200 dark:hover:bg-[#1f1f24]"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );

  if (embedded) {
    return <div>{innerContent}</div>;
  }

  return (
    <main className="mx-auto w-full max-w-[580px] flex-1 px-5 pt-2 pb-12">
      {innerContent}
    </main>
  );
}

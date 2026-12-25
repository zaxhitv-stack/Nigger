import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  DollarSign,
  Gift,
  TrendingUp,
  Users,
} from 'lucide-react';
import { formatCurrency } from '../../lib/dashboardNav';
import { loadReferralDashboardData } from '../../lib/firebase';
import {
  buildReferralUrl,
  deriveReferralCode,
  type ReferralSummary,
} from '../../lib/referral';
import type { RoutePath } from '../../lib/validation';

interface ReferralPageProps {
  userId: string;
  onNavigateLegal: (path: Extract<RoutePath, '/auth/terms' | '/auth/tos'>) => void;
}

const EMPTY_SUMMARY: ReferralSummary = {
  totalReferrals: 0,
  paidReferrals: 0,
  pendingReferrals: 0,
  totalRewards: 0,
  totalDeposits: 0,
};

export function ReferralPage({ userId, onNavigateLegal }: ReferralPageProps) {
  const [referralCode, setReferralCode] = useState(() =>
    deriveReferralCode(userId)
  );
  const [summary, setSummary] = useState<ReferralSummary>(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [copiedField, setCopiedField] = useState<'url' | 'code' | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    loadReferralDashboardData(userId)
      .then((data) => {
        if (!active) return;
        setReferralCode(data.referralCode);
        setSummary(data.summary);
      })
      .catch(() => {
        if (!active) return;
        setSummary(EMPTY_SUMMARY);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [userId]);

  const referralUrl = buildReferralUrl(window.location.origin, referralCode);

  const handleCopy = async (value: string, field: 'url' | 'code') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
      }, 2000);
    } catch {
      setCopiedField(null);
    }
  };

  return (
    <div className="mx-auto w-full px-4 py-6 sm:px-6 lg:px-7">
      {/* Page Title */}
      <div>
        <h1 className="font-display text-[26px] font-bold tracking-tight text-zinc-950 dark:text-white">
          Referral Program
        </h1>
        <p className="mt-1 text-[13.5px] text-zinc-500 dark:text-zinc-400">
          Invite friends and earn rewards
        </p>
      </div>

      {/* Program Summary Card */}
      <section
        aria-label="Referral program overview"
        className="mt-6 rounded-xl border border-zinc-200/80 bg-white p-5 sm:p-6 dark:border-zinc-800/80 dark:bg-[#111114]"
      >
        <div className="flex items-center gap-2">
          <Gift
            className="h-4 w-4 shrink-0 text-zinc-700 dark:text-zinc-300"
            aria-hidden="true"
          />
          <h2 className="font-display text-[15px] font-semibold text-zinc-950 dark:text-white">
            Referral Program
          </h2>
        </div>
        <p className="mt-1.5 text-[13px] leading-relaxed text-zinc-500 dark:text-zinc-400">
          Invite friends to join and earn 5% of their deposits. When someone you refer deposits $100 or more, you&apos;ll automatically receive 5% of their deposit amount added to your account balance.
        </p>
      </section>

      {/* Referral Link & Code Card */}
      <section
        aria-label="Your referral link"
        className="mt-4 rounded-xl border border-zinc-200/80 bg-white p-5 sm:p-6 dark:border-zinc-800/80 dark:bg-[#111114]"
      >
        <div>
          <h2 className="font-display text-[15px] font-semibold text-zinc-950 dark:text-white">
            Your Referral Link
          </h2>
          <p className="mt-1 text-[13px] text-zinc-500 dark:text-zinc-400">
            Share this link with your friends. When they register and make a deposit of $100 or more, you&apos;ll earn 5% of their deposit.
          </p>
        </div>

        <div className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="referral-url-input"
              className="block text-[13px] font-medium text-zinc-900 dark:text-zinc-200"
            >
              Referral URL
            </label>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                id="referral-url-input"
                type="text"
                readOnly
                value={referralUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="h-10 min-w-0 flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] text-zinc-900 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-100 dark:focus:border-zinc-600"
              />
              <button
                type="button"
                onClick={() => void handleCopy(referralUrl, 'url')}
                aria-label="Copy referral URL"
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5c16c] dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-300 dark:hover:bg-[#1d1d22] dark:hover:text-white"
              >
                {copiedField === 'url' ? (
                  <Check className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                ) : (
                  <Copy className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="referral-code-input"
              className="block text-[13px] font-medium text-zinc-900 dark:text-zinc-200"
            >
              Referral Code
            </label>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                id="referral-code-input"
                type="text"
                readOnly
                value={referralCode}
                onFocus={(e) => e.currentTarget.select()}
                className="h-10 min-w-0 flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono text-[13px] font-medium tracking-wide text-zinc-900 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-100 dark:focus:border-zinc-600"
              />
              <button
                type="button"
                onClick={() => void handleCopy(referralCode, 'code')}
                aria-label="Copy referral code"
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5c16c] dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-300 dark:hover:bg-[#1d1d22] dark:hover:text-white"
              >
                {copiedField === 'code' ? (
                  <Check className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                ) : (
                  <Copy className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section
        aria-label="Referral metrics"
        className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4"
      >
        <div className="flex items-start justify-between gap-3 rounded-xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800/80 dark:bg-[#111114]">
          <div className="min-w-0">
            <p className="text-[12.5px] font-medium text-zinc-700 dark:text-zinc-300">
              Total Referrals
            </p>
            <p className="mt-3 font-display text-[24px] font-bold tracking-tight tabular-nums leading-none text-zinc-950 dark:text-white">
              {loading ? '—' : summary.totalReferrals}
            </p>
            <p className="mt-1.5 text-[12px] tabular-nums text-zinc-500 dark:text-zinc-400">
              {summary.paidReferrals} paid, {summary.pendingReferrals} pending
            </p>
          </div>
          <Users
            className="h-4 w-4 shrink-0 text-zinc-500 dark:text-zinc-400"
            aria-hidden="true"
          />
        </div>

        <div className="flex items-start justify-between gap-3 rounded-xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800/80 dark:bg-[#111114]">
          <div className="min-w-0">
            <p className="text-[12.5px] font-medium text-zinc-700 dark:text-zinc-300">
              Total Rewards
            </p>
            <p className="mt-3 font-display text-[24px] font-bold tracking-tight tabular-nums leading-none text-zinc-950 dark:text-white">
              {loading ? '—' : formatCurrency(summary.totalRewards)}
            </p>
            <p className="mt-1.5 text-[12px] text-zinc-500 dark:text-zinc-400">
              Lifetime earnings
            </p>
          </div>
          <DollarSign
            className="h-4 w-4 shrink-0 text-zinc-500 dark:text-zinc-400"
            aria-hidden="true"
          />
        </div>

        <div className="flex items-start justify-between gap-3 rounded-xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800/80 dark:bg-[#111114]">
          <div className="min-w-0">
            <p className="text-[12.5px] font-medium text-zinc-700 dark:text-zinc-300">
              Total Deposits
            </p>
            <p className="mt-3 font-display text-[24px] font-bold tracking-tight tabular-nums leading-none text-zinc-950 dark:text-white">
              {loading ? '—' : formatCurrency(summary.totalDeposits)}
            </p>
            <p className="mt-1.5 text-[12px] text-zinc-500 dark:text-zinc-400">
              From referred users
            </p>
          </div>
          <TrendingUp
            className="h-4 w-4 shrink-0 text-zinc-500 dark:text-zinc-400"
            aria-hidden="true"
          />
        </div>

        <div className="flex items-start justify-between gap-3 rounded-xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800/80 dark:bg-[#111114]">
          <div className="min-w-0">
            <p className="text-[12.5px] font-medium text-zinc-700 dark:text-zinc-300">
              Paid Referrals
            </p>
            <p className="mt-3 font-display text-[24px] font-bold tracking-tight tabular-nums leading-none text-zinc-950 dark:text-white">
              {loading ? '—' : summary.paidReferrals}
            </p>
            <p className="mt-1.5 text-[12px] text-zinc-500 dark:text-zinc-400">
              With qualifying deposits
            </p>
          </div>
          <CheckCircle2
            className="h-4 w-4 shrink-0 text-zinc-500 dark:text-zinc-400"
            aria-hidden="true"
          />
        </div>
      </section>

      {/* How It Works Card */}
      <section
        aria-label="How the referral program works"
        className="mt-4 rounded-xl border border-zinc-200/80 bg-white p-5 sm:p-6 dark:border-zinc-800/80 dark:bg-[#111114]"
      >
        <h2 className="font-display text-[15px] font-semibold text-zinc-950 dark:text-white">
          How It Works
        </h2>

        <ol className="mt-5 space-y-4">
          <li className="flex items-start gap-3">
            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-zinc-200/80 text-[12px] font-semibold text-zinc-800 dark:bg-[#232329] dark:text-zinc-200">
              1
            </span>
            <div>
              <p className="text-[13.5px] font-semibold text-zinc-950 dark:text-white">
                Share Your Referral Link
              </p>
              <p className="mt-0.5 text-[13px] text-zinc-500 dark:text-zinc-400">
                Copy and share your unique referral link with friends, family, or on social media.
              </p>
            </div>
          </li>

          <li className="flex items-start gap-3">
            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-zinc-200/80 text-[12px] font-semibold text-zinc-800 dark:bg-[#232329] dark:text-zinc-200">
              2
            </span>
            <div>
              <p className="text-[13.5px] font-semibold text-zinc-950 dark:text-white">
                They Register &amp; Deposit
              </p>
              <p className="mt-0.5 text-[13px] text-zinc-500 dark:text-zinc-400">
                When someone uses your link to register and makes a deposit of $100 or more, they become your referral.
              </p>
            </div>
          </li>

          <li className="flex items-start gap-3">
            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-zinc-200/80 text-[12px] font-semibold text-zinc-800 dark:bg-[#232329] dark:text-zinc-200">
              3
            </span>
            <div>
              <p className="text-[13.5px] font-semibold text-zinc-950 dark:text-white">
                You Earn Rewards
              </p>
              <p className="mt-0.5 text-[13px] text-zinc-500 dark:text-zinc-400">
                Once their deposit is confirmed, you automatically receive 5% of their deposit amount added to your account balance.
              </p>
            </div>
          </li>
        </ol>

        <div className="mt-6 rounded-lg border border-zinc-200/80 bg-zinc-50/80 p-4 dark:border-zinc-800/80 dark:bg-[#16161b]">
          <p className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100">
            Important Notes:
          </p>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[12.5px] text-zinc-600 dark:text-zinc-400">
            <li>Minimum deposit amount to qualify for referral rewards is $100</li>
            <li>Rewards are automatically added to your balance when deposits are confirmed</li>
            <li>You earn 5% of each qualifying deposit made by your referrals</li>
            <li>Rewards are paid in real-time as deposits are processed</li>
          </ul>
        </div>
      </section>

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

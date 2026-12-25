export const REFERRAL_CODE_PATTERN = /^[A-Z0-9]{6,16}$/;
export const REFERRAL_REWARD_RATE = 0.05;
export const REFERRAL_MIN_QUALIFYING_DEPOSIT = 100;

export type ReferralStatus = 'pending' | 'paid';

export interface ReferralRecord {
  id: string;
  referrerId: string;
  referredId: string;
  referralCode: string;
  status: ReferralStatus;
  depositTotal: number;
  rewardTotal: number;
  createdAt: string;
}

export interface ReferralSummary {
  totalReferrals: number;
  paidReferrals: number;
  pendingReferrals: number;
  totalRewards: number;
  totalDeposits: number;
}

export function normalizeReferralCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function isValidReferralCodeFormat(raw: string): boolean {
  return REFERRAL_CODE_PATTERN.test(normalizeReferralCode(raw));
}

export function deriveReferralCode(uid: string): string {
  const input = uid.trim() || 'rulf';
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const hex = (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
  return hex.slice(0, 8);
}

export function buildReferralUrl(origin: string, referralCode: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const code = normalizeReferralCode(referralCode);
  return `${cleanOrigin}/auth/register?ref=${encodeURIComponent(code)}`;
}

export function extractReferralCodeFromSearch(search: string): string | null {
  if (!search) return null;
  const params = new URLSearchParams(search);
  const raw = params.get('ref');
  if (!raw) return null;
  const normalized = normalizeReferralCode(raw);
  return REFERRAL_CODE_PATTERN.test(normalized) ? normalized : null;
}

export function summarizeReferrals(records: ReferralRecord[]): ReferralSummary {
  let paidReferrals = 0;
  let pendingReferrals = 0;
  let totalRewards = 0;
  let totalDeposits = 0;

  for (const record of records) {
    if (record.status === 'paid') {
      paidReferrals += 1;
    } else {
      pendingReferrals += 1;
    }
    if (Number.isFinite(record.rewardTotal) && record.rewardTotal > 0) {
      totalRewards += record.rewardTotal;
    }
    if (Number.isFinite(record.depositTotal) && record.depositTotal > 0) {
      totalDeposits += record.depositTotal;
    }
  }

  return {
    totalReferrals: records.length,
    paidReferrals,
    pendingReferrals,
    totalRewards,
    totalDeposits,
  };
}

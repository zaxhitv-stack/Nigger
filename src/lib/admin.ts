import { formatCurrency } from './dashboardNav';
import { maskLeaderboardIdentity } from './leaderboard';

export const ADMIN_BOOTSTRAP_EMAIL = 'itsmvsic@gmail.com';
export const ADMIN_BOOTSTRAP_EMAILS = [
  'itsmvsic@gmail.com',
  'vexitaltvbusiness@gmail.com',
  'itsmvsic@users.rulf.fo',
  'ashhtentv@gmail.com',
  'ashhtentv@users.rulf.fo',
] as const;

export const ADMIN_BOOTSTRAP_USERNAMES = ['itsmvsic', 'ashhtentv'] as const;

export function isBootstrapAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return (ADMIN_BOOTSTRAP_EMAILS as readonly string[]).includes(
    email.trim().toLowerCase()
  );
}

export function isBootstrapAdminUsername(username?: string | null): boolean {
  if (!username) return false;
  return (ADMIN_BOOTSTRAP_USERNAMES as readonly string[]).includes(
    username.trim().toLowerCase()
  );
}
export const MAX_BULK_REDEEM_CODES = 100;
export const MAX_BULK_CARDS = 250;

export type AdminTabId =
  | 'overview'
  | 'inventory'
  | 'logs'
  | 'orders'
  | 'deposits'
  | 'users'
  | 'tickets'
  | 'partner-apps'
  | 'redeem-codes'
  | 'announcements'
  | 'leaderboard'
  | 'deletions'
  | 'settings';

export interface AdminUserRecord {
  uid: string;
  username: string;
  email: string | null;
  balance: number;
  isVip: boolean;
  isAdmin: boolean;
  orderCount: number;
  totalSpent: number;
  createdAt: string;
}

export interface AdminDepositRecord {
  id: string;
  ownerId: string;
  userDisplay: string;
  amount: number;
  weekStart: string;
  source: 'admin_deposit' | 'crypto_deposit';
  status: 'confirmed';
  createdAt: string;
}

export interface AdminRedeemCodeRecord {
  code: string;
  amount: number;
  createdAt: string;
  redeemedBy: string | null;
  redeemedAt: string | null;
}

export interface AdminDeletionRequestRecord {
  userId: string;
  ownerId: string;
  username: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  updatedAt: string;
}

export interface AdminLeaderboardRecord {
  id: string;
  weekStart: string;
  userDisplay: string;
  weeklyDeposits: number;
  isVip: boolean;
  updatedAt: string;
}

export interface AdminAnnouncementRecord {
  id: string;
  message: string;
  link: string;
  bannerColor: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type DiscountCodeType = 'percent' | 'fixed';

export interface AdminDiscountCodeRecord {
  code: string;
  type: DiscountCodeType;
  value: number;
  minOrder: number;
  maxUses: number;
  usedCount: number;
  expiresAt: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type PaymentMethodKey =
  | 'wallet'
  | 'cashapp'
  | 'venmo'
  | 'zelle'
  | 'chime'
  | 'paypal'
  | 'crypto'
  | 'telegramStars';

export interface PaymentMethodSetting {
  enabled: boolean;
  handle: string;
  minDeposit: number;
  feePercent: number;
}

export interface FeatureVisibilitySettings {
  ranks: boolean;
  logsShop: boolean;
  cards: boolean;
  cardChecker: boolean;
  becomeReseller: boolean;
  redeemCode: boolean;
  supportTickets: boolean;
}

export interface AdminSiteSettings {
  paymentMethods: Record<PaymentMethodKey, PaymentMethodSetting>;
  featureVisibility: FeatureVisibilitySettings;
  updatedAt: string;
}

export const DEFAULT_SITE_SETTINGS: AdminSiteSettings = {
  paymentMethods: {
    wallet: { enabled: true, handle: '', minDeposit: 0, feePercent: 0 },
    cashapp: { enabled: false, handle: '', minDeposit: 10, feePercent: 0 },
    venmo: { enabled: false, handle: '', minDeposit: 10, feePercent: 0 },
    zelle: { enabled: false, handle: '', minDeposit: 20, feePercent: 0 },
    chime: { enabled: false, handle: '', minDeposit: 15, feePercent: 0 },
    paypal: { enabled: false, handle: '', minDeposit: 15, feePercent: 0 },
    crypto: { enabled: true, handle: '', minDeposit: 15, feePercent: 0 },
    telegramStars: { enabled: false, handle: '', minDeposit: 5, feePercent: 0 },
  },
  featureVisibility: {
    ranks: true,
    logsShop: true,
    cards: true,
    cardChecker: true,
    becomeReseller: true,
    redeemCode: true,
    supportTickets: true,
  },
  updatedAt: '',
};

export function validateAnnouncementInput(input: {
  message: string;
  link: string;
  bannerColor: string;
}):
  | { valid: true; message: string; link: string; bannerColor: string }
  | { valid: false; error: string } {
  const message = input.message.trim();
  const link = input.link.trim();
  const bannerColor = input.bannerColor.trim();
  if (!message) {
    return { valid: false, error: 'Announcement message is required.' };
  }
  if (message.length > 300) {
    return { valid: false, error: 'Message must be 300 characters or fewer.' };
  }
  if (link.length > 300) {
    return { valid: false, error: 'Link must be 300 characters or fewer.' };
  }
  if (
    link &&
    !/^(https?:\/\/|\/)/i.test(link)
  ) {
    return {
      valid: false,
      error: 'Link must start with https://, http://, or /.',
    };
  }
  if (!/^#[0-9a-fA-F]{6}$/.test(bannerColor)) {
    return {
      valid: false,
      error: 'Banner color must be a valid 6-digit hex code (e.g. #be123c).',
    };
  }
  return { valid: true, message, link, bannerColor: bannerColor.toLowerCase() };
}

export function validateDiscountCodeInput(input: {
  code: string;
  type: DiscountCodeType;
  value: string;
  minOrder: string;
  maxUses: string;
  expiresAt: string;
}):
  | {
      valid: true;
      code: string;
      type: DiscountCodeType;
      value: number;
      minOrder: number;
      maxUses: number;
      expiresAt: string;
    }
  | { valid: false; error: string } {
  const code = input.code.trim().toUpperCase();
  if (!/^[A-Z0-9-]{4,32}$/.test(code)) {
    return {
      valid: false,
      error: 'Code must be 4-32 characters using A-Z, 0-9, or hyphens.',
    };
  }
  const value = Number.parseFloat(input.value);
  if (!Number.isFinite(value) || value <= 0) {
    return { valid: false, error: 'Discount value must be greater than 0.' };
  }
  if (input.type === 'percent' && value > 100) {
    return { valid: false, error: 'Percentage discount cannot exceed 100%.' };
  }
  if (input.type === 'fixed' && value > 10000) {
    return { valid: false, error: 'Fixed discount cannot exceed $10,000.' };
  }
  const minOrder = Number.parseFloat(input.minOrder || '0');
  if (!Number.isFinite(minOrder) || minOrder < 0 || minOrder > 100000) {
    return { valid: false, error: 'Minimum order must be $0 or higher.' };
  }
  const maxUses = Number.parseInt(input.maxUses || '1', 10);
  if (!Number.isFinite(maxUses) || maxUses < 1 || maxUses > 100000) {
    return { valid: false, error: 'Max uses must be between 1 and 100,000.' };
  }
  const expiresAt = input.expiresAt.trim();
  if (expiresAt.length > 40) {
    return { valid: false, error: 'Expiry date is invalid.' };
  }
  return {
    valid: true,
    code,
    type: input.type,
    value: Number(value.toFixed(2)),
    minOrder: Number(minOrder.toFixed(2)),
    maxUses,
    expiresAt,
  };
}

export function formatAdminDate(iso: string): string {
  if (!iso) return '—';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts) || Number.isNaN(ts)) return '—';
  return new Date(ts).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function generatePromoCode(length = 12, prefix = ''): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const cleanPrefix = prefix
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 12);
  const randomLen = Math.max(6, Math.min(24, length));
  const bytes = new Uint32Array(randomLen);
  globalThis.crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < randomLen; i += 1) {
    suffix += chars[bytes[i] % chars.length];
  }
  const combined = cleanPrefix ? `${cleanPrefix}${suffix}` : suffix;
  return combined.slice(0, 32);
}

export function generateBulkPromoCodes(options: {
  count: number;
  prefix?: string;
  randomLength?: number;
}): string[] {
  const targetCount = Math.max(
    1,
    Math.min(MAX_BULK_REDEEM_CODES, Math.floor(options.count))
  );
  const seen = new Set<string>();
  const results: string[] = [];
  let attempts = 0;
  while (results.length < targetCount && attempts < targetCount * 10) {
    attempts += 1;
    const code = generatePromoCode(options.randomLength ?? 10, options.prefix ?? '');
    if (!seen.has(code)) {
      seen.add(code);
      results.push(code);
    }
  }
  return results;
}

export function parseBulkPromoCodesInput(rawText: string): string[] {
  const tokens = rawText
    .split(/[\r\n,\s]+/)
    .map((item) => item.trim().toUpperCase())
    .filter(Boolean);
  return Array.from(new Set(tokens));
}

export function validateBulkRedeemCodeCreateInput(input: {
  codes: string[];
  amount: string;
}):
  | { valid: true; normalizedCodes: string[]; parsedAmount: number }
  | { valid: false; message: string } {
  const uniqueCodes = Array.from(
    new Set(input.codes.map((c) => c.trim().toUpperCase()).filter(Boolean))
  );
  if (uniqueCodes.length === 0) {
    return { valid: false, message: 'Provide at least one code to generate.' };
  }
  if (uniqueCodes.length > MAX_BULK_REDEEM_CODES) {
    return {
      valid: false,
      message: `Bulk generation is limited to ${MAX_BULK_REDEEM_CODES} codes per batch.`,
    };
  }
  for (const code of uniqueCodes) {
    if (!/^[A-Z0-9-]{4,32}$/.test(code)) {
      return {
        valid: false,
        message: `Invalid code "${code}". Codes must be 4-32 characters (A-Z, 0-9, or hyphens).`,
      };
    }
  }
  const parsedAmount = Number.parseFloat(input.amount);
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > 50000) {
    return {
      valid: false,
      message: 'Amount must be a positive USD value.',
    };
  }
  return {
    valid: true,
    normalizedCodes: uniqueCodes,
    parsedAmount: Number(parsedAmount.toFixed(2)),
  };
}

export function formatMaskedLeaderboardDisplay(input: {
  email?: string | null;
  username?: string | null;
}): string {
  const maskedEmail = maskLeaderboardIdentity(input.email);
  if (maskedEmail !== '***') {
    return maskedEmail;
  }
  const cleanUser = (input.username ?? '').trim();
  if (cleanUser.length >= 2) {
    return `${cleanUser.slice(0, Math.min(3, cleanUser.length))}***`;
  }
  return '***';
}

export function aggregateDepositsForLeaderboard(
  deposits: AdminDepositRecord[],
  weekStart: string,
  vipByUid: ReadonlyMap<string, boolean>
): Array<{
  entryId: string;
  ownerId: string;
  weekStart: string;
  userDisplay: string;
  weeklyDeposits: number;
  isVip: boolean;
}> {
  const grouped = new Map<
    string,
    { ownerId: string; userDisplay: string; weeklyDeposits: number }
  >();

  for (const dep of deposits) {
    if (dep.status !== 'confirmed' || dep.weekStart !== weekStart) continue;
    if (!Number.isFinite(dep.amount) || dep.amount <= 0) continue;
    const prev = grouped.get(dep.ownerId);
    if (prev) {
      prev.weeklyDeposits = Number((prev.weeklyDeposits + dep.amount).toFixed(2));
      if (dep.userDisplay && dep.userDisplay !== '***') {
        prev.userDisplay = dep.userDisplay;
      }
    } else {
      grouped.set(dep.ownerId, {
        ownerId: dep.ownerId,
        userDisplay: dep.userDisplay || '***',
        weeklyDeposits: Number(dep.amount.toFixed(2)),
      });
    }
  }

  return Array.from(grouped.values()).map((item) => ({
    entryId: `${weekStart}_${item.ownerId}`,
    ownerId: item.ownerId,
    weekStart,
    userDisplay: item.userDisplay,
    weeklyDeposits: item.weeklyDeposits,
    isVip: vipByUid.get(item.ownerId) ?? false,
  }));
}

export function validateNewCardListingInput(input: {
  last4: string;
  bin: string;
  brand: string;
  type: string;
  level: string;
  issuer: string;
  country: string;
  city: string;
  baseName: string;
  pricePerCard: string;
}): { valid: true; parsedPrice: number } | { valid: false; message: string } {
  const last4 = input.last4.trim();
  const bin = input.bin.trim();
  const baseName = input.baseName.trim();
  const parsedPrice = Number.parseFloat(input.pricePerCard);

  if (!/^\d{4}$/.test(last4)) {
    return { valid: false, message: 'Last 4 digits must be exactly 4 numbers.' };
  }
  if (!/^\d{6,8}$/.test(bin)) {
    return { valid: false, message: 'BIN must be 6 to 8 digits.' };
  }
  if (!input.brand.trim() || !input.type.trim() || !input.level.trim()) {
    return { valid: false, message: 'Brand, type, and level are required.' };
  }
  if (!input.issuer.trim()) {
    return { valid: false, message: 'Issuer is required.' };
  }
  if (!input.country.trim() || !input.city.trim()) {
    return { valid: false, message: 'Country and city are required.' };
  }
  if (!baseName) {
    return { valid: false, message: 'Base name is required.' };
  }
  if (!Number.isFinite(parsedPrice) || parsedPrice <= 0 || parsedPrice > 10000) {
    return {
      valid: false,
      message: 'Price per card must be a positive USD amount.',
    };
  }
  return { valid: true, parsedPrice };
}

export function validateCardBaseName(
  rawName: string
): { valid: true; normalizedName: string } | { valid: false; message: string } {
  const normalizedName = rawName.trim();
  if (!normalizedName) {
    return { valid: false, message: 'Base name is required.' };
  }
  if (normalizedName.length > 160) {
    return {
      valid: false,
      message: 'Base name must be 160 characters or fewer.',
    };
  }
  return { valid: true, normalizedName };
}

export function validateRedeemCodeCreateInput(input: {
  code: string;
  amount: string;
}):
  | { valid: true; normalizedCode: string; parsedAmount: number }
  | { valid: false; message: string } {
  const normalizedCode = input.code.trim().toUpperCase();
  const parsedAmount = Number.parseFloat(input.amount);

  if (!/^[A-Z0-9-]{4,32}$/.test(normalizedCode)) {
    return {
      valid: false,
      message:
        'Code must be 4-32 characters using A-Z, 0-9, or hyphens.',
    };
  }
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > 50000) {
    return {
      valid: false,
      message: 'Amount must be a positive USD value.',
    };
  }
  return { valid: true, normalizedCode, parsedAmount };
}

export function formatAdminMetricCurrency(amount: number): string {
  return formatCurrency(amount);
}

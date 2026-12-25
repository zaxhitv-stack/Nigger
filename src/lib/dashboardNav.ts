export type DashboardGroupId =
  | 'main'
  | 'wallet'
  | 'orders'
  | 'support'
  | 'partner'
  | 'account'
  | 'admin';

export type DashboardSectionId =
  | 'home'
  | 'buy-cards'
  | 'buy-logs'
  | 'deposit'
  | 'my-deposits'
  | 'referral'
  | 'redeem-code'
  | 'leaderboard'
  | 'orders'
  | 'my-tickets'
  | 'create-ticket'
  | 'apply-partner'
  | 'account-settings'
  | 'admin'
  | 'community';

export interface DashboardSectionMeta {
  id: DashboardSectionId;
  label: string;
  subtitle: string;
  group?: DashboardGroupId;
  description: string;
  emptyTitle: string;
  emptyDescription: string;
  primaryActionLabel?: string;
  primaryActionTarget?: DashboardSectionId;
}

export const DASHBOARD_GROUPS: { id: DashboardGroupId; label: string }[] = [
  { id: 'main', label: 'MAIN' },
  { id: 'wallet', label: 'WALLET' },
  { id: 'orders', label: 'ORDERS' },
  { id: 'support', label: 'SUPPORT' },
  { id: 'partner', label: 'PARTNER' },
  { id: 'account', label: 'ACCOUNT' },
  { id: 'admin', label: 'ADMIN' },
];

export const DASHBOARD_SECTIONS: DashboardSectionMeta[] = [
  {
    id: 'home',
    label: 'Home',
    subtitle: 'Dashboard',
    group: 'main',
    description: 'Overview of your rulf.pro balance, orders, deposits, and support activity.',
    emptyTitle: 'No recent activity yet',
    emptyDescription: 'Orders, deposits, and account updates will appear here once you get started.',
    primaryActionLabel: 'Buy Cards',
    primaryActionTarget: 'buy-cards',
  },
  {
    id: 'buy-cards',
    label: 'Buy Cards',
    subtitle: 'Buy Cards',
    group: 'main',
    description: 'Purchase credit cards from available bases',
    emptyTitle: 'Catalog is not populated yet',
    emptyDescription: 'Connect your storefront inventory to list items, pricing, and availability here.',
    primaryActionLabel: 'Back to Dashboard',
    primaryActionTarget: 'home',
  },
  {
    id: 'buy-logs',
    label: 'Buy Logs',
    subtitle: 'Buy Logs',
    group: 'main',
    description: 'Browse verified log listings and storefront bundles available on rulf.pro.',
    emptyTitle: 'Catalog is not populated yet',
    emptyDescription: 'Connect your storefront inventory to list logs, pricing, and availability here.',
    primaryActionLabel: 'View Orders',
    primaryActionTarget: 'orders',
  },
  {
    id: 'deposit',
    label: 'Deposit',
    subtitle: 'Deposit Funds',
    group: 'wallet',
    description: 'Add funds to your rulf.pro account balance using configured payment methods.',
    emptyTitle: 'Payments are not connected yet',
    emptyDescription: 'No deposit processors are active in this shell yet. Your current balance is $0.00.',
    primaryActionLabel: 'View My Deposits',
    primaryActionTarget: 'my-deposits',
  },
  {
    id: 'my-deposits',
    label: 'My Deposits',
    subtitle: 'Deposit History',
    group: 'wallet',
    description: 'Track completed, pending, and archived balance top-ups.',
    emptyTitle: 'No deposits recorded',
    emptyDescription: 'Every confirmed deposit and invoice reference will show up in this table.',
    primaryActionLabel: 'Go to Deposit',
    primaryActionTarget: 'deposit',
  },
  {
    id: 'referral',
    label: 'Referral',
    subtitle: 'Referral Program',
    group: 'wallet',
    description: 'Invite friends and earn rewards',
    emptyTitle: 'Referral tracking ready',
    emptyDescription: 'Invite links and commission summaries will appear here once referrals are enabled.',
    primaryActionLabel: 'Back to Dashboard',
    primaryActionTarget: 'home',
  },
  {
    id: 'redeem-code',
    label: 'Redeem Code',
    subtitle: 'Redeem Code',
    group: 'wallet',
    description: 'Redeem a one-time code to credit your balance',
    emptyTitle: 'Voucher redemption is ready',
    emptyDescription: 'Connect a server-side code issuer to validate and credit gift codes.',
    primaryActionLabel: 'Back to Dashboard',
    primaryActionTarget: 'home',
  },
  {
    id: 'leaderboard',
    label: 'Leaderboard',
    subtitle: 'Leaderboard',
    group: 'wallet',
    description: 'Deposit rankings · Monday 00:00 UTC → next Monday (UTC)',
    emptyTitle: 'No rankings posted yet',
    emptyDescription: 'Rankings appear here once verified member activity is recorded.',
    primaryActionLabel: 'Back to Dashboard',
    primaryActionTarget: 'home',
  },
  {
    id: 'orders',
    label: 'Orders',
    subtitle: 'My Orders',
    group: 'orders',
    description: 'View your purchase history',
    emptyTitle: 'No orders yet',
    emptyDescription: 'When you place an order on rulf.pro, its receipt and status will appear here.',
    primaryActionLabel: 'Buy Cards',
    primaryActionTarget: 'buy-cards',
  },
  {
    id: 'my-tickets',
    label: 'My Tickets',
    subtitle: 'Support / Tickets',
    group: 'support',
    description: 'View and track all your support tickets',
    emptyTitle: 'No support tickets yet',
    emptyDescription: 'Need help with your account or an order? Open a new ticket to reach support.',
    primaryActionLabel: 'Create Ticket',
    primaryActionTarget: 'create-ticket',
  },
  {
    id: 'create-ticket',
    label: 'Create Ticket',
    subtitle: 'Support / New Ticket',
    group: 'support',
    description: 'Create a new support ticket',
    emptyTitle: 'Ticket submission ready',
    emptyDescription: 'Support intake form can be connected directly to your ticketing backend or Firestore.',
    primaryActionLabel: 'View My Tickets',
    primaryActionTarget: 'my-tickets',
  },
  {
    id: 'apply-partner',
    label: 'Apply Seller / Reseller',
    subtitle: 'Seller & Reseller',
    group: 'partner',
    description:
      'Apply below. An admin must approve before you can stock cards or use the reseller API. You can apply for both roles separately.',
    emptyTitle: 'No applications yet.',
    emptyDescription:
      'Submit a seller or reseller application above to track its review status here.',
    primaryActionLabel: 'Back to Dashboard',
    primaryActionTarget: 'home',
  },
  {
    id: 'account-settings',
    label: 'Account Settings',
    subtitle: 'Account Management',
    group: 'account',
    description: 'Manage your recovery email, password, and account deletion settings.',
    emptyTitle: '',
    emptyDescription: '',
  },
  {
    id: 'admin',
    label: 'Admin Panel',
    subtitle: 'Admin Panel',
    group: 'admin',
    description:
      'Manage redeem codes, partner applications, tickets, card inventory, orders, leaderboard, and deletion requests.',
    emptyTitle: 'Admin Access Required',
    emptyDescription: 'Sign in with an authorized administrator account to access operations.',
  },
  {
    id: 'community',
    label: 'Join Telegram',
    subtitle: 'Telegram',
    description: 'Connect with the rulf.pro Telegram channel for updates and announcements.',
    emptyTitle: 'Telegram link not configured',
    emptyDescription: 'Add your official Telegram invite link to connect members directly.',
    primaryActionLabel: 'Back to Dashboard',
    primaryActionTarget: 'home',
  },
];

const SECTION_MAP = new Map<DashboardSectionId, DashboardSectionMeta>(
  DASHBOARD_SECTIONS.map((s) => [s.id, s])
);

export function getDashboardSectionById(
  id: DashboardSectionId
): DashboardSectionMeta {
  return SECTION_MAP.get(id) ?? DASHBOARD_SECTIONS[0];
}

export function getDashboardSectionsByGroup(
  group: DashboardGroupId
): DashboardSectionMeta[] {
  return DASHBOARD_SECTIONS.filter((section) => section.group === group);
}

export function resolveDashboardSectionFromPath(
  pathname: string
): DashboardSectionId {
  const cleaned = pathname.replace(/\/+$/, '') || '/';
  if (cleaned === '/account') {
    return 'account-settings';
  }
  if (cleaned === '/dashboard' || cleaned === '/') {
    return 'home';
  }
  if (cleaned.startsWith('/dashboard/')) {
    const slug = cleaned.slice('/dashboard/'.length) as DashboardSectionId;
    if (SECTION_MAP.has(slug)) {
      return slug;
    }
  }
  return 'home';
}

export function dashboardPathForSection(id: DashboardSectionId): string {
  if (id === 'home') return '/dashboard';
  if (id === 'account-settings') return '/account';
  return `/dashboard/${id}`;
}

export function getInitials(username: string): string {
  const cleaned = username.trim().replace(/[^a-zA-Z0-9]/g, '');
  if (!cleaned) return 'RU';
  return cleaned.slice(0, 2).toUpperCase();
}

export function formatCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

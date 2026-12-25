import {
  ChevronRight,
  CreditCard,
  Gift,
  Layers,
  LayoutGrid,
  Megaphone,
  MessageSquare,
  Receipt,
  Settings,
  ShieldCheck,
  Trash2,
  Trophy,
  Users,
  Wallet,
} from 'lucide-react';
import type { AdminTabId } from '../../lib/admin';

interface AdminSidebarProps {
  activeTab: AdminTabId;
  onSelect: (tab: AdminTabId) => void;
  counts: {
    orders: number;
    pendingOrders: number;
    pendingLogOrders: number;
    deposits: number;
    users: number;
    openTickets: number;
    pendingApps: number;
    activeCodes: number;
    availableCards: number;
    pendingDeletions: number;
  };
}

interface NavItem {
  id: AdminTabId;
  label: string;
  icon: typeof LayoutGrid;
  badge?: number;
}

export function AdminSidebar({ activeTab, onSelect, counts }: AdminSidebarProps) {
  const navItems: NavItem[] = [
    { id: 'overview', label: 'Dashboard', icon: LayoutGrid },
    { id: 'inventory', label: 'Cards', icon: CreditCard },
    {
      id: 'logs',
      label: 'Logs',
      icon: Layers,
      badge: counts.pendingLogOrders > 0 ? counts.pendingLogOrders : undefined,
    },
    {
      id: 'orders',
      label: 'Orders',
      icon: Receipt,
      badge: counts.pendingOrders > 0 ? counts.pendingOrders : undefined,
    },
    { id: 'deposits', label: 'Deposits', icon: Wallet },
    { id: 'users', label: 'Users', icon: Users },
    {
      id: 'tickets',
      label: 'Support',
      icon: MessageSquare,
      badge: counts.openTickets > 0 ? counts.openTickets : undefined,
    },
    {
      id: 'partner-apps',
      label: 'Sellers',
      icon: ShieldCheck,
      badge: counts.pendingApps > 0 ? counts.pendingApps : undefined,
    },
    { id: 'redeem-codes', label: 'Codes', icon: Gift },
    { id: 'announcements', label: 'Announcements', icon: Megaphone },
    { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
    {
      id: 'deletions',
      label: 'Deletions',
      icon: Trash2,
      badge: counts.pendingDeletions > 0 ? counts.pendingDeletions : undefined,
    },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <aside
      aria-label="Admin sections"
      className="w-full shrink-0 border-b border-zinc-200/80 pb-3 lg:w-[216px] lg:border-r lg:border-b-0 lg:pr-4 lg:pb-0 dark:border-zinc-800/80"
    >
      <div className="mb-3 flex items-center justify-between px-2 lg:mb-4">
        <span className="font-display text-[17px] font-bold tracking-tight text-zinc-950 dark:text-white">
          Admin
        </span>
        <span className="text-[11px] font-medium text-zinc-400 tabular-nums lg:hidden dark:text-zinc-500">
          {counts.availableCards} cards · {counts.users} users
        </span>
      </div>

      <nav className="rulf-scrollbar flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-x-visible lg:pb-0">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={`group flex h-9 shrink-0 cursor-pointer items-center justify-between gap-2.5 rounded-lg border px-3 text-[13px] font-medium transition-colors whitespace-nowrap lg:w-full ${
                active
                  ? 'border-rose-300/80 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/12 dark:text-rose-300'
                  : 'border-transparent text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-[#17171c] dark:hover:text-zinc-100'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-zinc-400 group-hover:text-zinc-700 dark:text-zinc-500 dark:group-hover:text-zinc-300'
                  }`}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </span>

              <span className="flex items-center gap-1.5">
                {typeof item.badge === 'number' && (
                  <span
                    className={`text-[11px] font-semibold tabular-nums ${
                      active
                        ? 'text-rose-700 dark:text-rose-300'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
                {active && (
                  <ChevronRight
                    className="hidden h-3.5 w-3.5 text-rose-600 lg:block dark:text-rose-400"
                    aria-hidden="true"
                  />
                )}
              </span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
}

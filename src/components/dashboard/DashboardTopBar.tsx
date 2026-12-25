import { useEffect, useRef, useState } from 'react';
import {
  KeyRound,
  LogOut,
  Mail,
  Moon,
  PanelLeft,
  Plus,
  Sun,
} from 'lucide-react';
import type { AuthUser } from '../../lib/api';
import {
  formatCurrency,
  getInitials,
  type DashboardSectionId,
} from '../../lib/dashboardNav';

interface DashboardTopBarProps {
  user: AuthUser;
  balance: number;
  subtitle: string;
  theme: 'dark' | 'light';
  signingOut: boolean;
  onToggleSidebar: () => void;
  onToggleTheme: () => void;
  onSelectSection: (section: DashboardSectionId) => void;
  onSignOut: () => void;
}

export function DashboardTopBar({
  user,
  balance,
  subtitle,
  theme,
  signingOut,
  onToggleSidebar,
  onToggleTheme,
  onSelectSection,
  onSignOut,
}: DashboardTopBarProps) {
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [accountMenuOpen]);

  const initials = getInitials(user.username);
  const balanceText = formatCurrency(balance);

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-zinc-200/80 bg-white/95 px-4 backdrop-blur-sm dark:border-zinc-800/80 dark:bg-[#0d0d10]/95 sm:px-6">
      {/* Left: Sidebar toggle + brand/page context */}
      <div className="flex min-w-0 items-center gap-3.5">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label="Toggle sidebar"
          className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5c16c] dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:bg-[#1c1c20] dark:hover:text-white"
        >
          <PanelLeft className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="min-w-0">
          <p className="truncate font-display text-[14px] font-bold leading-tight text-zinc-950 dark:text-white">
            rulf.pro
          </p>
          <p className="truncate text-[12px] leading-tight text-zinc-500 dark:text-zinc-400">
            {subtitle}
          </p>
        </div>
      </div>

      {/* Right: Balance chip + theme toggle + avatar menu */}
      <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
        <button
          type="button"
          onClick={() => onSelectSection('deposit')}
          className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-[13px] font-semibold tabular-nums text-zinc-900 transition-colors hover:border-zinc-300 hover:bg-zinc-100 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5c16c] dark:border-zinc-800 dark:bg-[#141417] dark:text-white dark:hover:border-zinc-700 dark:hover:bg-[#1c1c20]"
        >
          <span>{balanceText}</span>
          <Plus className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5c16c] dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:bg-[#1c1c20] dark:hover:text-white"
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setAccountMenuOpen((prev) => !prev)}
            aria-expanded={accountMenuOpen}
            aria-haspopup="menu"
            aria-label="Open account menu"
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-zinc-900 font-display text-[12px] font-bold tracking-tight text-white transition-colors hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5c16c] dark:bg-zinc-200 dark:text-zinc-950 dark:hover:bg-white"
          >
            {initials}
          </button>

          {/* Account dropdown popover (matches screenshot 4) */}
          {accountMenuOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-2.5 w-60 overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xl shadow-black/15 dark:border-zinc-800 dark:bg-[#141417] dark:shadow-black/55"
            >
              <div className="px-3.5 py-3">
                <p className="font-display text-[14px] font-bold text-zinc-950 dark:text-white">
                  Account
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-[12px] text-zinc-500 dark:text-zinc-400">
                  <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{user.email || user.username}</span>
                </p>
              </div>

              <div className="border-t border-zinc-200 p-1.5 dark:border-zinc-800">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    onSelectSection('account-settings');
                  }}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg bg-zinc-100 px-3 py-2 text-left text-[13px] font-semibold text-zinc-950 transition-colors hover:bg-zinc-200 dark:bg-[#222226] dark:text-white dark:hover:bg-[#2a2a30]"
                >
                  <KeyRound className="h-4 w-4 shrink-0 text-zinc-600 dark:text-zinc-300" aria-hidden="true" />
                  <span>Account Management</span>
                </button>
              </div>

              <div className="border-t border-zinc-200 p-1.5 dark:border-zinc-800">
                <button
                  type="button"
                  role="menuitem"
                  disabled={signingOut}
                  onClick={() => {
                    setAccountMenuOpen(false);
                    onSignOut();
                  }}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-red-600 transition-colors hover:bg-red-50 disabled:opacity-60 dark:text-red-400 dark:hover:bg-red-950/35"
                >
                  <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{signingOut ? 'Logging out...' : 'Log out'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

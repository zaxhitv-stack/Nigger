import { useEffect, useRef, useState } from 'react';
import {
  LogOut,
  MoreVertical,
  Send,
  ShoppingCart,
  Wallet,
  X,
} from 'lucide-react';
import type { AuthUser } from '../../lib/api';
import {
  DASHBOARD_GROUPS,
  formatCurrency,
  getDashboardSectionsByGroup,
  type DashboardSectionId,
} from '../../lib/dashboardNav';
import { DashboardLogoMark } from './DashboardLogoMark';
import { DASHBOARD_SECTION_ICONS } from './dashboardIcons';

interface DashboardSidebarProps {
  user: AuthUser;
  balance: number;
  isAdmin: boolean;
  activeSection: DashboardSectionId;
  collapsed: boolean;
  mobileOpen: boolean;
  signingOut: boolean;
  onSelectSection: (section: DashboardSectionId) => void;
  onCloseMobile: () => void;
  onSignOut: () => void;
}

export function DashboardSidebar({
  user,
  balance,
  isAdmin,
  activeSection,
  collapsed,
  mobileOpen,
  signingOut,
  onSelectSection,
  onCloseMobile,
  onSignOut,
}: DashboardSidebarProps) {
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!userMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setUserMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [userMenuOpen]);

  const handleNavClick = (section: DashboardSectionId) => {
    onSelectSection(section);
    onCloseMobile();
    setUserMenuOpen(false);
  };

  const formattedBalance = formatCurrency(balance);
  const secondaryIdentity = user.email || 'No recovery email';

  const renderSidebarBody = (isIconOnly: boolean, isMobileDrawer: boolean) => (
    <div className="flex h-full flex-col bg-white text-zinc-900 dark:bg-[#0d0d10] dark:text-zinc-100">
      {/* Top brand + balance card */}
      <div
        className={`shrink-0 px-3 pt-3 ${
          isIconOnly ? 'flex flex-col items-center' : ''
        }`}
      >
        <div
          className={`flex items-center ${
            isIconOnly
              ? 'justify-center p-1'
              : 'justify-between gap-2 rounded-xl border border-zinc-200/80 bg-zinc-50 px-2.5 py-2 dark:border-zinc-800/80 dark:bg-[#141417]'
          }`}
        >
          <button
            type="button"
            onClick={() => handleNavClick('home')}
            title="rulf.pro Dashboard"
            className={`flex min-w-0 cursor-pointer items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5c16c] ${
              isIconOnly ? 'justify-center' : 'flex-1'
            }`}
          >
            <DashboardLogoMark size="md" />
            {!isIconOnly && (
              <div className="min-w-0">
                <p className="truncate font-display text-[14px] font-bold leading-tight text-zinc-950 dark:text-white">
                  rulf.pro
                </p>
                <p className="mt-0.5 truncate text-[12px] font-medium tabular-nums text-zinc-500 dark:text-zinc-400">
                  Balance {formattedBalance}
                </p>
              </div>
            )}
          </button>

          {isMobileDrawer && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Quick actions pair: Shop + Deposit */}
        {!isIconOnly ? (
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleNavClick('buy-cards')}
              className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-[12.5px] font-semibold text-zinc-800 transition-colors hover:bg-zinc-100 hover:text-zinc-950 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5c16c] dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-100 dark:hover:border-zinc-700 dark:hover:bg-[#1c1c20]"
            >
              <ShoppingCart className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Shop</span>
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('deposit')}
              className="inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-[12.5px] font-semibold text-zinc-800 transition-colors hover:bg-zinc-100 hover:text-zinc-950 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5c16c] dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-100 dark:hover:border-zinc-700 dark:hover:bg-[#1c1c20]"
            >
              <Wallet className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Deposit</span>
            </button>
          </div>
        ) : (
          <div className="mt-3 flex flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleNavClick('buy-cards')}
              title="Shop"
              aria-label="Shop"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-200 dark:hover:bg-[#1c1c20]"
            >
              <ShoppingCart className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('deposit')}
              title="Deposit"
              aria-label="Deposit"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-200 dark:hover:bg-[#1c1c20]"
            >
              <Wallet className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Scrollable navigation groups */}
      <nav
        aria-label="Dashboard navigation"
        className="rulf-scrollbar mt-3 flex-1 overflow-y-auto px-3 pb-4"
      >
        <div className="space-y-4">
          {DASHBOARD_GROUPS.filter((group) => group.id !== 'admin' || isAdmin).map(
            (group) => {
              const items = getDashboardSectionsByGroup(group.id);
              return (
              <div key={group.id}>
                {!isIconOnly ? (
                  <p className="mb-1.5 px-2.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-zinc-500">
                    {group.label}
                  </p>
                ) : (
                  <div className="mx-auto my-2 h-px w-6 bg-zinc-200 dark:bg-zinc-800/80" />
                )}

                <ul className="space-y-0.5">
                  {items.map((item) => {
                    const Icon = DASHBOARD_SECTION_ICONS[item.id];
                    const isActive = activeSection === item.id;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => handleNavClick(item.id)}
                          title={isIconOnly ? item.label : undefined}
                          aria-label={isIconOnly ? item.label : undefined}
                          aria-current={isActive ? 'page' : undefined}
                          className={`flex w-full cursor-pointer items-center rounded-lg text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5c16c] ${
                            isIconOnly
                              ? 'h-9 w-9 mx-auto justify-center'
                              : 'gap-2.5 px-2.5 py-2'
                          } ${
                            isActive
                              ? 'bg-zinc-200/85 font-semibold text-zinc-950 dark:bg-[#232327] dark:text-white'
                              : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-[#17171b] dark:hover:text-white'
                          }`}
                        >
                          <Icon
                            className={`h-[16px] w-[16px] shrink-0 ${
                              isActive
                                ? 'text-zinc-950 dark:text-white'
                                : 'text-zinc-500 dark:text-zinc-400'
                            }`}
                            aria-hidden="true"
                          />
                          {!isIconOnly && (
                            <span className="truncate">{item.label}</span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      </nav>

      {/* Pinned footer: Community + User menu */}
      <div
        ref={menuContainerRef}
        className="relative shrink-0 border-t border-zinc-200/80 px-3 pt-2.5 pb-3 dark:border-zinc-800/80"
      >
        <button
          type="button"
          onClick={() => handleNavClick('community')}
          title={isIconOnly ? 'Join Telegram' : undefined}
          aria-label={isIconOnly ? 'Join Telegram' : undefined}
          className={`flex w-full cursor-pointer items-center rounded-lg text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5c16c] ${
            isIconOnly
              ? 'mx-auto h-9 w-9 justify-center'
              : 'gap-2.5 px-2.5 py-2'
          } ${
            activeSection === 'community'
              ? 'bg-zinc-200/85 text-zinc-950 dark:bg-[#232327] dark:text-white'
              : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-[#17171b] dark:hover:text-white'
          }`}
        >
          <Send className="h-[15px] w-[15px] shrink-0 text-zinc-500 dark:text-zinc-400" aria-hidden="true" />
          {!isIconOnly && <span className="truncate">Join Telegram</span>}
        </button>

        <button
          type="button"
          onClick={() => setUserMenuOpen((prev) => !prev)}
          aria-expanded={userMenuOpen}
          aria-haspopup="menu"
          aria-label="Open account options"
          className={`mt-1.5 flex w-full cursor-pointer items-center rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e5c16c] ${
            isIconOnly
              ? 'justify-center p-1 hover:bg-zinc-100 dark:hover:bg-[#17171b]'
              : 'gap-2.5 px-2 py-2 hover:bg-zinc-100 dark:hover:bg-[#18181c]'
          }`}
        >
          <DashboardLogoMark size="sm" />
          {!isIconOnly && (
            <>
              <span className="min-w-0 flex-1 text-left">
                <span className="block truncate text-[13px] font-semibold leading-tight text-zinc-950 dark:text-white">
                  {user.username}
                </span>
                <span className="mt-0.5 block truncate text-[11.5px] text-zinc-500 dark:text-zinc-400">
                  {secondaryIdentity}
                </span>
              </span>
              <MoreVertical
                className="h-4 w-4 shrink-0 text-zinc-400"
                aria-hidden="true"
              />
            </>
          )}
        </button>

        {/* Bottom-left user popover (matches screenshot 2) */}
        {userMenuOpen && (
          <div
            role="menu"
            className={`absolute z-50 w-56 overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xl shadow-black/15 dark:border-zinc-800 dark:bg-[#141417] dark:shadow-black/50 ${
              isMobileDrawer
                ? 'right-3 bottom-[70px] left-3 w-auto'
                : isIconOnly
                  ? 'bottom-2 left-[calc(100%+8px)]'
                  : 'bottom-2 left-[calc(100%+8px)]'
            }`}
          >
            <div className="flex items-center gap-2.5 px-3 py-3">
              <DashboardLogoMark size="sm" />
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold text-zinc-950 dark:text-white">
                  {user.username}
                </p>
                <p className="truncate text-[11.5px] text-zinc-500 dark:text-zinc-400">
                  {secondaryIdentity}
                </p>
              </div>
            </div>
            <div className="border-t border-zinc-200 p-1.5 dark:border-zinc-800">
              <button
                type="button"
                role="menuitem"
                disabled={signingOut}
                onClick={() => {
                  setUserMenuOpen(false);
                  onSignOut();
                }}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg border border-transparent px-2.5 py-2 text-left text-[13px] font-medium text-zinc-800 transition-colors hover:border-zinc-200 hover:bg-zinc-100 disabled:opacity-60 dark:text-zinc-100 dark:hover:border-zinc-700/80 dark:hover:bg-[#1f1f24]"
              >
                <LogOut className="h-4 w-4 shrink-0 text-zinc-500 dark:text-zinc-300" aria-hidden="true" />
                <span>{signingOut ? 'Logging out...' : 'Log out'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside
        className={`relative z-40 hidden shrink-0 border-r border-zinc-200/80 transition-[width] duration-200 ease-out dark:border-zinc-800/80 lg:sticky lg:top-0 lg:block lg:h-screen ${
          collapsed ? 'w-[72px]' : 'w-[252px]'
        }`}
      >
        {renderSidebarBody(collapsed, false)}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-[268px] max-w-[82vw] border-r border-zinc-200 shadow-2xl dark:border-zinc-800">
            {renderSidebarBody(false, true)}
          </aside>
        </div>
      )}
    </>
  );
}

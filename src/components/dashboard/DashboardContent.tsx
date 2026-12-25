import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { AdminAnnouncementRecord } from '../../lib/admin';
import type { AuthUser } from '../../lib/api';
import {
  getDashboardSectionById,
  type DashboardSectionId,
} from '../../lib/dashboardNav';
import type { RoutePath } from '../../lib/validation';
import { AccountPage } from '../../pages/AccountPage';
import { AdminPanelPage } from '../admin/AdminPanelPage';
import { DASHBOARD_SECTION_ICONS } from './dashboardIcons';
import { ApplyPartnerPage } from './ApplyPartnerPage';
import { BuyCardsPage } from './BuyCardsPage';
import { BuyLogsPage } from './BuyLogsPage';
import { CreateTicketPage } from './CreateTicketPage';
import { DashboardHome } from './DashboardHome';
import { DepositPage } from './DepositPage';
import { LeaderboardPage } from './LeaderboardPage';
import { MyDepositsPage } from './MyDepositsPage';
import { OrdersPage } from './OrdersPage';
import { RedeemCodePage } from './RedeemCodePage';
import { ReferralPage } from './ReferralPage';
import { TicketsPage } from './TicketsPage';

interface DashboardContentProps {
  user: AuthUser;
  balance: number;
  isAdmin: boolean;
  theme: 'dark' | 'light';
  activeSection: DashboardSectionId;
  announcements: AdminAnnouncementRecord[];
  announcementsLoading: boolean;
  onSelectSection: (section: DashboardSectionId) => void;
  onNavigateLegal: (path: Extract<RoutePath, '/auth/terms' | '/auth/tos'>) => void;
  onUserUpdated: (user: AuthUser) => void;
  onBalanceCredited: (amount: number) => void;
  onSignedOut: () => void;
}

export function DashboardContent({
  user,
  balance,
  isAdmin,
  theme,
  activeSection,
  announcements,
  announcementsLoading,
  onSelectSection,
  onNavigateLegal,
  onUserUpdated,
  onBalanceCredited,
  onSignedOut,
}: DashboardContentProps) {
  const [pendingTicketId, setPendingTicketId] = useState<string | null>(null);
  const section = getDashboardSectionById(activeSection);
  const Icon = DASHBOARD_SECTION_ICONS[activeSection];

  if (activeSection === 'account-settings') {
    return (
      <div className="mx-auto flex min-h-[calc(100vh-56px)] w-full flex-col justify-between px-4 py-6 sm:px-6 lg:px-7">
        <div className="mx-auto w-full max-w-[560px]">
          <div className="mb-6">
            <h1 className="font-display text-[26px] font-bold tracking-tight text-zinc-950 dark:text-white">
              Account Management
            </h1>
            <p className="mt-1 text-[13.5px] text-zinc-500 dark:text-zinc-400">
              Password, security, and account controls in one place
            </p>
          </div>

          <AccountPage
            user={user}
            onUserUpdated={onUserUpdated}
            onSignedOut={onSignedOut}
            embedded
          />
        </div>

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

  if (activeSection === 'home') {
    return (
      <DashboardHome
        balance={balance}
        theme={theme}
        announcements={announcements}
        announcementsLoading={announcementsLoading}
        onSelectSection={onSelectSection}
        onNavigateLegal={onNavigateLegal}
      />
    );
  }

  if (activeSection === 'buy-cards') {
    return (
      <BuyCardsPage
        balance={balance}
        onSelectSection={onSelectSection}
        onNavigateLegal={onNavigateLegal}
      />
    );
  }

  if (activeSection === 'buy-logs') {
    return (
      <BuyLogsPage
        user={user}
        balance={balance}
        isAdmin={isAdmin}
        onSelectSection={onSelectSection}
        onNavigateLegal={onNavigateLegal}
      />
    );
  }

  if (activeSection === 'deposit') {
    return <DepositPage user={user} onNavigateLegal={onNavigateLegal} />;
  }

  if (activeSection === 'my-deposits') {
    return (
      <MyDepositsPage
        userId={user.id}
        onSelectSection={onSelectSection}
        onNavigateLegal={onNavigateLegal}
      />
    );
  }

  if (activeSection === 'leaderboard') {
    return <LeaderboardPage />;
  }

  if (activeSection === 'redeem-code') {
    return (
      <RedeemCodePage
        onBalanceCredited={onBalanceCredited}
        onNavigateLegal={onNavigateLegal}
      />
    );
  }

  if (activeSection === 'referral') {
    return (
      <ReferralPage userId={user.id} onNavigateLegal={onNavigateLegal} />
    );
  }

  if (activeSection === 'orders') {
    return (
      <OrdersPage
        userId={user.id}
        onSelectSection={onSelectSection}
        onNavigateLegal={onNavigateLegal}
      />
    );
  }

  if (activeSection === 'my-tickets') {
    return (
      <TicketsPage
        userId={user.id}
        initialTicketId={pendingTicketId}
        onClearInitialTicket={() => setPendingTicketId(null)}
        onSelectSection={onSelectSection}
        onNavigateLegal={onNavigateLegal}
      />
    );
  }

  if (activeSection === 'create-ticket') {
    return (
      <CreateTicketPage
        userId={user.id}
        onSelectSection={onSelectSection}
        onTicketCreated={(ticketId) => {
          setPendingTicketId(ticketId);
          onSelectSection('my-tickets');
        }}
        onNavigateLegal={onNavigateLegal}
      />
    );
  }

  if (activeSection === 'apply-partner') {
    return (
      <ApplyPartnerPage userId={user.id} onNavigateLegal={onNavigateLegal} />
    );
  }

  if (activeSection === 'admin') {
    if (isAdmin) {
      return <AdminPanelPage user={user} onNavigateLegal={onNavigateLegal} />;
    }
    return (
      <DashboardHome
        balance={balance}
        theme={theme}
        announcements={announcements}
        announcementsLoading={announcementsLoading}
        onSelectSection={onSelectSection}
        onNavigateLegal={onNavigateLegal}
      />
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-7 sm:px-6 lg:px-8">
      <div className="border-b border-zinc-200/80 pb-5 dark:border-zinc-800/80">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-700 dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-200">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="font-display text-[22px] font-bold tracking-tight text-zinc-950 dark:text-white">
              {section.label}
            </h1>
            <p className="text-[13.5px] text-zinc-500 dark:text-zinc-400">
              {section.description}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-zinc-200/80 bg-white px-6 py-16 text-center dark:border-zinc-800/80 dark:bg-[#111114]">
        <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-zinc-500 dark:border-zinc-800 dark:bg-[#18181c] dark:text-zinc-400">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
        <h2 className="mt-4 font-display text-[16px] font-semibold text-zinc-950 dark:text-white">
          {section.emptyTitle}
        </h2>
        <p className="mt-1.5 max-w-md text-[13.5px] text-zinc-500 dark:text-zinc-400">
          {section.emptyDescription}
        </p>
        {section.primaryActionLabel && section.primaryActionTarget && (
          <button
            type="button"
            onClick={() => onSelectSection(section.primaryActionTarget!)}
            className="mt-5 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-zinc-900 px-4 text-[13px] font-semibold text-white transition-colors hover:bg-zinc-800 whitespace-nowrap dark:bg-zinc-200 dark:text-zinc-950 dark:hover:bg-white"
          >
            <span>{section.primaryActionLabel}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

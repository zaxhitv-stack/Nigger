import { useCallback, useEffect, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import type { AuthUser } from '../../lib/api';
import {
  DEFAULT_SITE_SETTINGS,
  type AdminAnnouncementRecord,
  type AdminDeletionRequestRecord,
  type AdminDepositRecord,
  type AdminDiscountCodeRecord,
  type AdminLeaderboardRecord,
  type AdminRedeemCodeRecord,
  type AdminSiteSettings,
  type AdminTabId,
  type AdminUserRecord,
} from '../../lib/admin';
import {
  adminClearCardInventoryAndBases,
  adminLoadAnnouncements,
  adminLoadCardBasesWithMeta,
  adminLoadDiscountCodes,
  adminLoadSiteSettings,
} from '../../lib/adminFirebase';
import { adminLoadAllDepositRequests } from '../../lib/depositFirebase';
import type { DepositRequestRecord } from '../../lib/deposits';
import type { CardBase, CardListing } from '../../lib/buyCards';
import {
  adminLoadAllCardListings,
  adminLoadAllDeposits,
  adminLoadAllLeaderboardEntries,
  adminLoadAllOrders,
  adminLoadAllPartnerApplications,
  adminLoadAllTickets,
  adminLoadDeletionRequests,
  adminLoadRedeemCodes,
  adminLoadUsersDirectory,
} from '../../lib/firebase';
import type { CardOrder } from '../../lib/orders';
import type { PartnerApplication } from '../../lib/partnerApplications';
import type { SupportTicket } from '../../lib/tickets';
import type { RoutePath } from '../../lib/validation';
import { AdminAnnouncementsTab } from './AdminAnnouncementsTab';
import { AdminCardsTab } from './AdminCardsTab';
import { AdminCodesTab } from './AdminCodesTab';
import { AdminDashboardTab } from './AdminDashboardTab';
import { AdminDepositsTab } from './AdminDepositsTab';
import { AdminLeaderboardTab } from './AdminLeaderboardTab';
import { AdminLogsTab } from './AdminLogsTab';
import {
  DeletionRequestsAdminTab,
  PartnerAppsAdminTab,
  TicketsAdminTab,
} from './AdminOperationsTabs';
import { AdminOrdersTab } from './AdminOrdersTab';
import { AdminSettingsTab } from './AdminSettingsTab';
import { AdminSidebar } from './AdminSidebar';
import { AdminUsersTab } from './AdminUsersTab';
import {
  DEFAULT_LOGS_STORE_CONFIG,
  type LogCategory,
  type LogOrder,
  type LogProduct,
  type LogsStoreConfig,
} from '../../lib/buyLogs';
import {
  adminLoadAllLogOrders,
  adminLoadAllLogProducts,
  adminLoadLogCategories,
  loadLogsStoreConfig,
} from '../../lib/logsFirebase';

interface AdminPanelPageProps {
  user: AuthUser;
  onNavigateLegal: (path: Extract<RoutePath, '/auth/terms' | '/auth/tos'>) => void;
}

const TAB_TITLES: Record<AdminTabId, string> = {
  overview: 'Dashboard',
  inventory: 'Cards',
  logs: 'Logs',
  orders: 'Orders',
  deposits: 'Deposits',
  users: 'Users',
  tickets: 'Support',
  'partner-apps': 'Sellers',
  'redeem-codes': 'Codes',
  announcements: 'Announcements',
  leaderboard: 'Leaderboard',
  deletions: 'Deletions',
  settings: 'Settings',
};

export function AdminPanelPage({ user, onNavigateLegal }: AdminPanelPageProps) {
  const [activeTab, setActiveTab] = useState<AdminTabId>('overview');
  const [loadingData, setLoadingData] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [redeemCodes, setRedeemCodes] = useState<AdminRedeemCodeRecord[]>([]);
  const [discountCodes, setDiscountCodes] = useState<AdminDiscountCodeRecord[]>([]);
  const [partnerApps, setPartnerApps] = useState<PartnerApplication[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [cards, setCards] = useState<CardListing[]>([]);
  const [bases, setBases] = useState<CardBase[]>([]);
  const [orders, setOrders] = useState<CardOrder[]>([]);
  const [leaderboard, setLeaderboard] = useState<AdminLeaderboardRecord[]>([]);
  const [deposits, setDeposits] = useState<AdminDepositRecord[]>([]);
  const [depositRequests, setDepositRequests] = useState<DepositRequestRecord[]>([]);
  const [deletions, setDeletions] = useState<AdminDeletionRequestRecord[]>([]);
  const [announcements, setAnnouncements] = useState<AdminAnnouncementRecord[]>([]);
  const [siteSettings, setSiteSettings] = useState<AdminSiteSettings>(
    DEFAULT_SITE_SETTINGS
  );
  const [logCategories, setLogCategories] = useState<LogCategory[]>([]);
  const [logProducts, setLogProducts] = useState<LogProduct[]>([]);
  const [logOrders, setLogOrders] = useState<LogOrder[]>([]);
  const [logsStoreConfig, setLogsStoreConfig] = useState<LogsStoreConfig>(
    DEFAULT_LOGS_STORE_CONFIG
  );

  const loadAllData = useCallback(async () => {
    setLoadingData(true);
    setLoadError(null);
    try {
      const [
        nextCodes,
        nextApps,
        nextTickets,
        nextCards,
        nextBases,
        nextOrders,
        nextLeaderboard,
        nextDeposits,
        nextDeletions,
        nextAnnouncements,
        nextDiscountCodes,
        nextSettings,
        nextDepositRequests,
        nextLogCategories,
        nextLogProducts,
        nextLogOrders,
        nextLogsConfig,
      ] = await Promise.all([
        adminLoadRedeemCodes(),
        adminLoadAllPartnerApplications(),
        adminLoadAllTickets(),
        adminLoadAllCardListings(),
        adminLoadCardBasesWithMeta(),
        adminLoadAllOrders(),
        adminLoadAllLeaderboardEntries(),
        adminLoadAllDeposits(),
        adminLoadDeletionRequests(),
        adminLoadAnnouncements().catch(() => [] as AdminAnnouncementRecord[]),
        adminLoadDiscountCodes().catch(() => [] as AdminDiscountCodeRecord[]),
        adminLoadSiteSettings().catch(() => DEFAULT_SITE_SETTINGS),
        adminLoadAllDepositRequests().catch(() => [] as DepositRequestRecord[]),
        adminLoadLogCategories().catch(() => [] as LogCategory[]),
        adminLoadAllLogProducts().catch(() => [] as LogProduct[]),
        adminLoadAllLogOrders().catch(() => [] as LogOrder[]),
        loadLogsStoreConfig().catch(() => ({ ...DEFAULT_LOGS_STORE_CONFIG })),
      ]);

      const nextUsers = await adminLoadUsersDirectory(nextOrders);

      setUsers(nextUsers);
      setRedeemCodes(nextCodes);
      setPartnerApps(nextApps);
      setTickets(nextTickets);
      setCards(nextCards);
      setBases(nextBases);
      setOrders(nextOrders);
      setLeaderboard(nextLeaderboard);
      setDeposits(nextDeposits);
      setDepositRequests(nextDepositRequests);
      setDeletions(nextDeletions);
      setAnnouncements(nextAnnouncements);
      setDiscountCodes(nextDiscountCodes);
      setSiteSettings(nextSettings);
      setLogCategories(nextLogCategories);
      setLogProducts(nextLogProducts);
      setLogOrders(nextLogOrders);
      setLogsStoreConfig(nextLogsConfig);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Unable to load one or more admin collections.'
      );
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    void loadAllData();
  }, [loadAllData]);

  const handleClearInventory = async () => {
    await adminClearCardInventoryAndBases(
      cards.map((c) => c.id),
      bases.map((b) => b.id)
    );
    setCards([]);
    setBases([]);
  };

  const counts = {
    orders: orders.length,
    pendingOrders: orders.filter((o) => o.status === 'Pending').length,
    pendingLogOrders: logOrders.filter((o) => o.status === 'Pending').length,
    deposits: deposits.length,
    users: users.length,
    openTickets: tickets.filter((t) => t.status === 'open').length,
    pendingApps: partnerApps.filter((a) => a.status === 'pending').length,
    activeCodes: redeemCodes.filter((c) => !c.redeemedBy).length,
    availableCards: cards.filter((c) => c.status === 'available').length,
    pendingDeletions: deletions.filter((d) => d.status === 'pending').length,
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-56px)] w-full max-w-[1380px] flex-col justify-between px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-1 flex-col gap-6 lg:flex-row lg:items-start">
        <AdminSidebar
          activeTab={activeTab}
          onSelect={setActiveTab}
          counts={counts}
        />

        <div className="min-w-0 flex-1">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h1 className="font-display text-[22px] font-bold tracking-tight text-zinc-950 dark:text-white">
              {TAB_TITLES[activeTab]}
            </h1>
            <button
              type="button"
              disabled={loadingData}
              onClick={() => void loadAllData()}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-[12.5px] font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:opacity-60 whitespace-nowrap dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-200 dark:hover:bg-[#1c1c22]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
          </div>

          {loadError && (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
              {loadError}
            </div>
          )}

          {loadingData && users.length === 0 && orders.length === 0 ? (
            <div className="flex items-center justify-center py-24">
              <Loader2 className="h-6 w-6 animate-spin text-zinc-400" />
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <AdminDashboardTab
                  users={users}
                  orders={orders}
                  cards={cards}
                  bases={bases}
                  tickets={tickets}
                  onNavigate={setActiveTab}
                  onClearInventory={handleClearInventory}
                />
              )}

              {activeTab === 'inventory' && (
                <AdminCardsTab
                  cards={cards}
                  bases={bases}
                  onChange={setCards}
                  onBasesChange={setBases}
                />
              )}

              {activeTab === 'logs' && (
                <AdminLogsTab
                  categories={logCategories}
                  products={logProducts}
                  orders={logOrders}
                  storeConfig={logsStoreConfig}
                  onCategoriesChange={setLogCategories}
                  onProductsChange={setLogProducts}
                  onOrdersChange={setLogOrders}
                  onStoreConfigChange={setLogsStoreConfig}
                />
              )}

              {activeTab === 'orders' && (
                <AdminOrdersTab
                  orders={orders}
                  users={users}
                  onChange={setOrders}
                  onUsersChange={setUsers}
                />
              )}

              {activeTab === 'deposits' && (
                <AdminDepositsTab
                  deposits={deposits}
                  requests={depositRequests}
                  users={users}
                  loading={loadingData}
                  onRefresh={() => void loadAllData()}
                  onRequestsChange={setDepositRequests}
                  onApproved={(deposit, lbEntry) => {
                    setDeposits((prev) => [deposit, ...prev]);
                    setLeaderboard((prev) => [
                      lbEntry,
                      ...prev.filter((row) => row.id !== lbEntry.id),
                    ]);
                  }}
                />
              )}

              {activeTab === 'users' && (
                <AdminUsersTab
                  currentUserId={user.id}
                  users={users}
                  orders={orders}
                  onUsersChange={setUsers}
                  onOrdersChange={setOrders}
                  onDepositSynced={(deposit, lbEntry) => {
                    if (deposit) {
                      setDeposits((prev) => [deposit, ...prev]);
                    }
                    if (lbEntry) {
                      setLeaderboard((prev) => [
                        lbEntry,
                        ...prev.filter((row) => row.id !== lbEntry.id),
                      ]);
                    }
                  }}
                />
              )}

              {activeTab === 'tickets' && (
                <TicketsAdminTab tickets={tickets} onChange={setTickets} />
              )}

              {activeTab === 'partner-apps' && (
                <PartnerAppsAdminTab
                  applications={partnerApps}
                  onChange={setPartnerApps}
                />
              )}

              {activeTab === 'redeem-codes' && (
                <AdminCodesTab
                  codes={redeemCodes}
                  discountCodes={discountCodes}
                  onChange={setRedeemCodes}
                  onDiscountCodesChange={setDiscountCodes}
                />
              )}

              {activeTab === 'announcements' && (
                <AdminAnnouncementsTab
                  announcements={announcements}
                  onChange={setAnnouncements}
                />
              )}

              {activeTab === 'leaderboard' && (
                <AdminLeaderboardTab
                  entries={leaderboard}
                  onChange={setLeaderboard}
                />
              )}

              {activeTab === 'deletions' && (
                <DeletionRequestsAdminTab
                  requests={deletions}
                  onChange={setDeletions}
                />
              )}

              {activeTab === 'settings' && (
                <AdminSettingsTab
                  settings={siteSettings}
                  onChange={setSiteSettings}
                />
              )}
            </>
          )}
        </div>
      </div>

      <footer className="mt-12 border-t border-zinc-200/80 pt-6 pb-4 text-center dark:border-zinc-800/80">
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

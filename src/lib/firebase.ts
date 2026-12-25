import type {
  AdminDeletionRequestRecord,
  AdminDepositRecord,
  AdminLeaderboardRecord,
  AdminRedeemCodeRecord,
  AdminUserRecord,
} from './admin';
import {
  apiFetch,
  getCurrentSessionUser,
  getSessionToken,
  notifyChannel,
  setAuthSession,
  subscribeChannel,
  subscribeToSession,
  type SessionUserCompat,
} from './apiClient';
import type { CardBase, CardListing } from './buyCards';
import type { RawLeaderboardRecord } from './leaderboard';
import type { CardOrder, OrderStatus } from './orders';
import type {
  PartnerApplication,
  PartnerApplicationMessage,
  PartnerRole,
} from './partnerApplications';
import type { ReferralRecord, ReferralSummary } from './referral';
import type {
  SupportTicket,
  SupportTicketMessage,
  TicketIssueType,
  TicketPurchaseType,
} from './tickets';

// Minimal compat object so any component checking `auth.currentUser?.uid` keeps working seamlessly
export const auth = {
  get currentUser(): SessionUserCompat | null {
    return getCurrentSessionUser();
  },
};

export const db = null;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export function handleFirestoreError(
  error: unknown,
  _operationType: OperationType,
  _path: string | null
): never {
  if (error instanceof Error) {
    throw error;
  }
  throw new Error('Request failed. Please try again.');
}

export interface FirebaseProfile {
  uid: string;
  username: string;
  email: string | null;
  isAdmin?: boolean;
  createdAt: string;
  updatedAt: string;
}

export function usernameToAuthEmail(username: string): string {
  return `${username.trim().toLowerCase()}@users.rulf.fo`;
}

export function mapFirebaseAuthError(error: unknown): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return 'Something went wrong. Please try again.';
}

/* -------------------------------------------------------------------------- */
/* Auth & Profile (Supabase PostgreSQL via Express API)                       */
/* -------------------------------------------------------------------------- */

interface AuthResponsePayload {
  token: string;
  user: {
    id: string;
    username: string;
    email: string | null;
    isAdmin?: boolean;
    createdAt: string;
    session: { rememberMe: boolean; expiresAt: string };
  };
}

export async function registerWithFirebaseAuth(payload: {
  username: string;
  password: string;
  confirmPassword: string;
  acceptTerms: boolean;
  referralCode?: string | null;
}): Promise<FirebaseProfile> {
  const res = await apiFetch<AuthResponsePayload>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  setAuthSession(res.token, res.user);
  notifyChannel('wallet');
  notifyChannel('announcements');
  notifyChannel('admin');
  return {
    uid: res.user.id,
    username: res.user.username,
    email: res.user.email,
    isAdmin: res.user.isAdmin,
    createdAt: res.user.createdAt,
    updatedAt: res.user.createdAt,
  };
}

export async function loginWithFirebaseAuth(payload: {
  identifier: string;
  password: string;
  rememberMe: boolean;
}): Promise<FirebaseProfile> {
  const res = await apiFetch<AuthResponsePayload>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  setAuthSession(res.token, res.user);
  notifyChannel('wallet');
  notifyChannel('announcements');
  notifyChannel('admin');
  return {
    uid: res.user.id,
    username: res.user.username,
    email: res.user.email,
    isAdmin: res.user.isAdmin,
    createdAt: res.user.createdAt,
    updatedAt: res.user.createdAt,
  };
}

export async function signInWithGoogleFirebase(): Promise<FirebaseProfile> {
  throw new Error('Google sign-in is disabled. Please use your username and password.');
}

export function getCurrentAuthEmailState(): {
  authEmail: string | null;
  emailVerified: boolean;
  isUnverifiedBootstrapAdmin: boolean;
} {
  const u = getCurrentSessionUser();
  return {
    authEmail: u?.email ?? null,
    emailVerified: true,
    isUnverifiedBootstrapAdmin: false,
  };
}

export async function sendAdminVerificationEmail(): Promise<void> {
  // No email verification required for Supabase Postgres accounts
}

export async function refreshAdminVerificationState(): Promise<boolean> {
  const u = getCurrentSessionUser();
  return Boolean(u?.isAdmin);
}

export async function linkGoogleAccountForAdmin(): Promise<boolean> {
  return Boolean(getCurrentSessionUser()?.isAdmin);
}

export async function sendFirebasePasswordReset(email: string): Promise<string> {
  const res = await apiFetch<{ message: string }>('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
  return res.message;
}

export async function changeFirebasePassword(payload: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<string> {
  const res = await apiFetch<{ message: string }>('/api/auth/password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.message;
}

export async function signOutFirebase(): Promise<void> {
  try {
    if (getSessionToken()) {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    }
  } catch {
    // Clear local session regardless of network outcome
  } finally {
    setAuthSession(null, null);
  }
}

export async function loadFirebaseProfile(
  _uid: string
): Promise<FirebaseProfile | null> {
  if (!getSessionToken()) return null;
  try {
    const res = await apiFetch<{ user: AuthResponsePayload['user'] }>('/api/auth/me');
    setAuthSession(getSessionToken(), res.user);
    return {
      uid: res.user.id,
      username: res.user.username,
      email: res.user.email,
      isAdmin: res.user.isAdmin,
      createdAt: res.user.createdAt,
      updatedAt: res.user.createdAt,
    };
  } catch {
    return null;
  }
}

export async function updateFirebasePrivateEmail(
  _uid: string,
  rawEmail: string
): Promise<FirebaseProfile> {
  return apiFetch<FirebaseProfile>('/api/auth/email', {
    method: 'PUT',
    body: JSON.stringify({ email: rawEmail }),
  });
}

export async function deleteFirebaseAccount(
  _uid: string,
  _username: string,
  password: string
): Promise<void> {
  await apiFetch('/api/auth/account', {
    method: 'DELETE',
    body: JSON.stringify({ password }),
  });
  setAuthSession(null, null);
}

/* -------------------------------------------------------------------------- */
/* Wallet, Leaderboard & Redeem Codes                                         */
/* -------------------------------------------------------------------------- */

export async function loadWeeklyLeaderboard(
  weekStart: string
): Promise<RawLeaderboardRecord[]> {
  if (!getSessionToken()) return [];
  return apiFetch<RawLeaderboardRecord[]>(
    `/api/leaderboard?weekStart=${encodeURIComponent(weekStart)}`
  );
}

export async function redeemPromotionalCode(rawCode: string): Promise<{
  code: string;
  amount: number;
}> {
  const res = await apiFetch<{ code: string; amount: number; nextBalance?: number }>(
    '/api/redeem-codes/claim',
    {
      method: 'POST',
      body: JSON.stringify({ code: rawCode }),
    }
  );
  notifyChannel('wallet');
  return { code: res.code, amount: res.amount };
}

export function subscribeToUserWallet(
  uid: string,
  onWallet: (wallet: { balance: number; isVip: boolean }) => void
): () => void {
  let cancelled = false;

  const fetchWallet = async () => {
    if (cancelled || !getSessionToken()) return;
    try {
      const data = await apiFetch<{ balance: number; isVip: boolean }>('/api/wallet');
      if (!cancelled) onWallet(data);
    } catch {
      // Ignore transient fetch errors
    }
  };

  void fetchWallet();
  const unsubChannel = subscribeChannel('wallet', () => {
    void fetchWallet();
  });
  const onFocus = () => {
    void fetchWallet();
  };
  window.addEventListener('focus', onFocus);

  const unsubSession = subscribeToSession((u) => {
    if (u?.uid === uid) void fetchWallet();
  });

  return () => {
    cancelled = true;
    unsubChannel();
    unsubSession();
    window.removeEventListener('focus', onFocus);
  };
}

export async function ensureAdminRecordForUser(_uid: string): Promise<void> {
  // Handled server-side
}

export function subscribeToUserAdminRole(
  uid: string,
  onChange: (state: { checked: boolean; isAdmin: boolean }) => void
): () => void {
  let cancelled = false;

  const evaluate = async () => {
    if (cancelled) return;
    const u = getCurrentSessionUser();
    if (!u || u.uid !== uid) {
      onChange({ checked: true, isAdmin: false });
      return;
    }
    onChange({ checked: true, isAdmin: Boolean(u.isAdmin) });
  };

  void evaluate();
  const unsubChannel = subscribeChannel('admin', () => {
    void evaluate();
  });
  const unsubSession = subscribeToSession(() => {
    void evaluate();
  });

  return () => {
    cancelled = true;
    unsubChannel();
    unsubSession();
  };
}

/* -------------------------------------------------------------------------- */
/* Referrals                                                                  */
/* -------------------------------------------------------------------------- */

export async function ensureUserReferralCode(uid: string): Promise<string> {
  const data = await loadReferralDashboardData(uid);
  return data.referralCode;
}

export async function recordReferralForNewUser(
  _newUid: string,
  _rawReferralCode: string
): Promise<void> {
  // Handled atomically on server during POST /api/auth/register
}

export async function loadReferralDashboardData(_uid: string): Promise<{
  referralCode: string;
  records: ReferralRecord[];
  summary: ReferralSummary;
}> {
  return apiFetch('/api/referrals');
}

/* -------------------------------------------------------------------------- */
/* Support Tickets                                                            */
/* -------------------------------------------------------------------------- */

export async function loadUserTickets(_uid: string): Promise<SupportTicket[]> {
  return apiFetch<SupportTicket[]>('/api/tickets');
}

export async function loadTicketMessages(
  ticketId: string
): Promise<SupportTicketMessage[]> {
  return apiFetch<SupportTicketMessage[]>(
    `/api/tickets/${encodeURIComponent(ticketId)}/messages`
  );
}

export async function createSupportTicket(payload: {
  uid: string;
  issueType: TicketIssueType;
  relatedPurchase: TicketPurchaseType;
  orderRef: string;
  subject: string;
  message: string;
  proofNames: string[];
}): Promise<SupportTicket> {
  return apiFetch<SupportTicket>('/api/tickets', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function sendTicketReply(payload: {
  uid: string;
  ticket: SupportTicket;
  body: string;
}): Promise<SupportTicket> {
  return apiFetch<SupportTicket>(
    `/api/tickets/${encodeURIComponent(payload.ticket.id)}/messages`,
    {
      method: 'POST',
      body: JSON.stringify({ body: payload.body }),
    }
  );
}

export async function closeSupportTicket(
  _uid: string,
  ticketId: string
): Promise<SupportTicket> {
  return apiFetch<SupportTicket>(
    `/api/tickets/${encodeURIComponent(ticketId)}/close`,
    { method: 'POST' }
  );
}

/* -------------------------------------------------------------------------- */
/* Partner Applications                                                       */
/* -------------------------------------------------------------------------- */

export async function loadUserPartnerApplications(
  _uid: string
): Promise<PartnerApplication[]> {
  return apiFetch<PartnerApplication[]>('/api/partner-applications');
}

export async function submitPartnerApplication(payload: {
  uid: string;
  role: PartnerRole;
  message: string;
}): Promise<PartnerApplication> {
  return apiFetch<PartnerApplication>('/api/partner-applications', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function loadPartnerApplicationMessages(
  applicationId: string
): Promise<PartnerApplicationMessage[]> {
  return apiFetch<PartnerApplicationMessage[]>(
    `/api/partner-applications/${encodeURIComponent(applicationId)}/messages`
  );
}

export async function sendPartnerApplicationMessage(payload: {
  uid: string;
  application: PartnerApplication;
  body: string;
  attachmentNames: string[];
}): Promise<PartnerApplication> {
  return apiFetch<PartnerApplication>(
    `/api/partner-applications/${encodeURIComponent(payload.application.id)}/messages`,
    {
      method: 'POST',
      body: JSON.stringify({
        body: payload.body,
        attachmentNames: payload.attachmentNames,
      }),
    }
  );
}

/* -------------------------------------------------------------------------- */
/* Orders, Refund Checks & Account Security                                   */
/* -------------------------------------------------------------------------- */

export async function loadUserOrders(_uid: string): Promise<CardOrder[]> {
  return apiFetch<CardOrder[]>('/api/orders');
}

export async function loadUserRefundCheckTimestamps(
  _uid: string
): Promise<string[]> {
  return apiFetch<string[]>('/api/refund-checks');
}

export interface AccountSecurityState {
  twoFactorEnabled: boolean;
  email: string | null;
  deletionRequestStatus: 'none' | 'pending' | 'approved' | 'rejected';
  deletionRequestedAt: string | null;
}

export async function loadAccountSecurityState(
  _uid: string
): Promise<AccountSecurityState> {
  return apiFetch<AccountSecurityState>('/api/auth/security');
}

export async function updateTwoFactorPreference(
  _uid: string,
  enabled: boolean,
  rawEmail?: string
): Promise<{ twoFactorEnabled: boolean; email: string | null }> {
  return apiFetch('/api/auth/2fa', {
    method: 'PUT',
    body: JSON.stringify({
      enabled,
      ...(rawEmail !== undefined ? { email: rawEmail } : {}),
    }),
  });
}

export async function submitAccountDeletionRequest(
  _uid: string,
  _username: string,
  password: string
): Promise<void> {
  await apiFetch('/api/auth/deletion-request', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}

export async function cancelAccountDeletionRequest(_uid: string): Promise<void> {
  await apiFetch('/api/auth/deletion-request', { method: 'DELETE' });
}

/* -------------------------------------------------------------------------- */
/* Card Storefront                                                            */
/* -------------------------------------------------------------------------- */

export async function loadCardBases(): Promise<CardBase[]> {
  if (!getSessionToken()) return [];
  return apiFetch<CardBase[]>('/api/card-bases');
}

export async function loadAvailableCardListings(): Promise<CardListing[]> {
  if (!getSessionToken()) return [];
  return apiFetch<CardListing[]>('/api/card-listings');
}

export async function purchaseCardListings(
  _uid: string,
  selectedCardIds: string[]
): Promise<{ orderId: string; totalAmount: number; count: number }> {
  const res = await apiFetch<{
    orderId: string;
    totalAmount: number;
    count: number;
  }>('/api/cards/purchase', {
    method: 'POST',
    body: JSON.stringify({ selectedCardIds }),
  });
  notifyChannel('wallet');
  return res;
}

/* -------------------------------------------------------------------------- */
/* Admin Endpoints                                                            */
/* -------------------------------------------------------------------------- */

export async function checkCurrentUserIsAdmin(_uid: string): Promise<boolean> {
  return Boolean(getCurrentSessionUser()?.isAdmin);
}

export async function adminLoadRedeemCodes(): Promise<AdminRedeemCodeRecord[]> {
  return apiFetch<AdminRedeemCodeRecord[]>('/api/admin/redeem-codes');
}

export async function adminCreateRedeemCode(input: {
  code: string;
  amount: string;
}): Promise<AdminRedeemCodeRecord> {
  return apiFetch<AdminRedeemCodeRecord>('/api/admin/redeem-codes', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function adminDeleteRedeemCode(code: string): Promise<void> {
  await apiFetch(`/api/admin/redeem-codes/${encodeURIComponent(code)}`, {
    method: 'DELETE',
  });
}

export async function adminLoadAllPartnerApplications(): Promise<PartnerApplication[]> {
  return apiFetch<PartnerApplication[]>('/api/admin/partner-applications');
}

export async function adminUpdatePartnerApplicationStatus(
  applicationId: string,
  status: 'approved' | 'rejected'
): Promise<PartnerApplication> {
  return apiFetch<PartnerApplication>(
    `/api/admin/partner-applications/${encodeURIComponent(applicationId)}/status`,
    {
      method: 'POST',
      body: JSON.stringify({ status }),
    }
  );
}

export async function adminSendPartnerChatReply(payload: {
  application: PartnerApplication;
  body: string;
}): Promise<PartnerApplication> {
  return apiFetch<PartnerApplication>(
    `/api/admin/partner-applications/${encodeURIComponent(payload.application.id)}/messages`,
    {
      method: 'POST',
      body: JSON.stringify({ body: payload.body }),
    }
  );
}

export async function adminLoadAllTickets(): Promise<SupportTicket[]> {
  return apiFetch<SupportTicket[]>('/api/admin/tickets');
}

export async function adminUpdateTicketStatus(
  ticketId: string,
  status: 'open' | 'closed'
): Promise<SupportTicket> {
  return apiFetch<SupportTicket>(
    `/api/admin/tickets/${encodeURIComponent(ticketId)}/status`,
    {
      method: 'POST',
      body: JSON.stringify({ status }),
    }
  );
}

export async function adminSendTicketReply(payload: {
  ticket: SupportTicket;
  body: string;
}): Promise<SupportTicket> {
  return apiFetch<SupportTicket>(
    `/api/admin/tickets/${encodeURIComponent(payload.ticket.id)}/messages`,
    {
      method: 'POST',
      body: JSON.stringify({ body: payload.body }),
    }
  );
}

export async function adminLoadCardBases(): Promise<CardBase[]> {
  return apiFetch<CardBase[]>('/api/admin/card-bases');
}

export async function adminCreateCardBase(rawName: string): Promise<CardBase> {
  return apiFetch<CardBase>('/api/admin/card-bases', {
    method: 'POST',
    body: JSON.stringify({ name: rawName }),
  });
}

export async function adminDeleteCardBase(baseId: string): Promise<void> {
  await apiFetch(`/api/admin/card-bases/${encodeURIComponent(baseId)}`, {
    method: 'DELETE',
  });
}

export async function adminLoadAllCardListings(): Promise<CardListing[]> {
  return apiFetch<CardListing[]>('/api/admin/cards');
}

export interface CardListingCreateInput {
  last4: string;
  bin: string;
  brand: string;
  type: string;
  level: string;
  issuer: string;
  country: string;
  city: string;
  state: string;
  zip: string;
  baseName: string;
  pricePerCard: string;
  refundable: boolean;
  hasEmail: boolean;
  hasPhone: boolean;
  hasName: boolean;
  hasFullAddress: boolean;
  hasDob: boolean;
  hasSsn: boolean;
  hasIpAddress: boolean;
  hasUserAgent: boolean;
}

export async function adminCreateCardListing(
  input: CardListingCreateInput
): Promise<CardListing> {
  return apiFetch<CardListing>('/api/admin/cards', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function adminCreateBulkCardListings(
  inputs: CardListingCreateInput[]
): Promise<CardListing[]> {
  return apiFetch<CardListing[]>('/api/admin/cards/bulk', {
    method: 'POST',
    body: JSON.stringify({ inputs }),
  });
}

export async function adminUpdateCardListingStatus(
  cardId: string,
  status: 'available' | 'sold'
): Promise<CardListing> {
  return apiFetch<CardListing>(
    `/api/admin/cards/${encodeURIComponent(cardId)}/status`,
    {
      method: 'POST',
      body: JSON.stringify({ status }),
    }
  );
}

export async function adminDeleteCardListing(cardId: string): Promise<void> {
  await apiFetch(`/api/admin/cards/${encodeURIComponent(cardId)}`, {
    method: 'DELETE',
  });
}

export async function adminLoadAllOrders(): Promise<CardOrder[]> {
  return apiFetch<CardOrder[]>('/api/admin/orders');
}

export async function adminUpdateOrderStatus(
  orderId: string,
  status: OrderStatus
): Promise<void> {
  await apiFetch(`/api/admin/orders/${encodeURIComponent(orderId)}/status`, {
    method: 'POST',
    body: JSON.stringify({ status }),
  });
}

export async function adminLoadAllLeaderboardEntries(): Promise<AdminLeaderboardRecord[]> {
  return apiFetch<AdminLeaderboardRecord[]>('/api/admin/leaderboard');
}

export async function adminUpsertLeaderboardEntry(input: {
  id?: string;
  weekStart: string;
  userDisplay: string;
  weeklyDeposits: string;
  isVip: boolean;
}): Promise<AdminLeaderboardRecord> {
  return apiFetch<AdminLeaderboardRecord>('/api/admin/leaderboard', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function adminDeleteLeaderboardEntry(entryId: string): Promise<void> {
  await apiFetch(`/api/admin/leaderboard/${encodeURIComponent(entryId)}`, {
    method: 'DELETE',
  });
}

export async function adminLoadDeletionRequests(): Promise<AdminDeletionRequestRecord[]> {
  return apiFetch<AdminDeletionRequestRecord[]>('/api/admin/deletion-requests');
}

export async function adminUpdateDeletionRequestStatus(
  userId: string,
  status: 'approved' | 'rejected'
): Promise<void> {
  await apiFetch(`/api/admin/deletion-requests/${encodeURIComponent(userId)}/status`, {
    method: 'POST',
    body: JSON.stringify({ status }),
  });
}

export async function adminCreateBulkRedeemCodes(input: {
  codes: string[];
  amount: string;
}): Promise<{
  created: AdminRedeemCodeRecord[];
  skippedExisting: string[];
}> {
  return apiFetch('/api/admin/redeem-codes/bulk', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function adminLoadUsersDirectory(
  _preloadedOrders?: CardOrder[]
): Promise<AdminUserRecord[]> {
  return apiFetch<AdminUserRecord[]>('/api/admin/users');
}

export async function adminSetUserAdminPrivilege(payload: {
  targetUid: string;
  grantorUid: string;
  grantAdmin: boolean;
}): Promise<void> {
  await apiFetch(
    `/api/admin/users/${encodeURIComponent(payload.targetUid)}/admin`,
    {
      method: 'POST',
      body: JSON.stringify({ grantAdmin: payload.grantAdmin }),
    }
  );
  notifyChannel('admin');
}

export async function adminUpdateUserWallet(payload: {
  targetUser: AdminUserRecord;
  mode: 'deposit' | 'set_balance';
  amount: string;
  isVip: boolean;
}): Promise<{
  nextBalance: number;
  depositRecorded: AdminDepositRecord | null;
  syncedLeaderboardEntry: AdminLeaderboardRecord | null;
}> {
  const res = await apiFetch<{
    nextBalance: number;
    depositRecorded: AdminDepositRecord | null;
    syncedLeaderboardEntry: AdminLeaderboardRecord | null;
  }>(`/api/admin/users/${encodeURIComponent(payload.targetUser.uid)}/wallet`, {
    method: 'POST',
    body: JSON.stringify({
      mode: payload.mode,
      amount: payload.amount,
      isVip: payload.isVip,
    }),
  });
  notifyChannel('wallet');
  return res;
}

export async function adminLoadAllDeposits(): Promise<AdminDepositRecord[]> {
  return apiFetch<AdminDepositRecord[]>('/api/admin/deposits');
}

export async function adminSyncWeeklyLeaderboardFromDeposits(
  weekStart?: string
): Promise<AdminLeaderboardRecord[]> {
  return apiFetch<AdminLeaderboardRecord[]>('/api/admin/leaderboard/sync', {
    method: 'POST',
    body: JSON.stringify({ weekStart }),
  });
}

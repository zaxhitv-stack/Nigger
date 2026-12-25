import {
  DEFAULT_SITE_SETTINGS,
  type AdminDepositRecord,
  type AdminLeaderboardRecord,
  type AdminSiteSettings,
} from './admin';
import { apiFetch, getSessionToken, notifyChannel } from './apiClient';
import type {
  DepositMethod,
  DepositRequestRecord,
  DepositRequestStatus,
} from './deposits';

export async function loadPublicPaymentSettings(): Promise<AdminSiteSettings> {
  try {
    return await apiFetch<AdminSiteSettings>('/api/settings/public');
  } catch {
    return DEFAULT_SITE_SETTINGS;
  }
}

export interface NowPaymentsConfigResponse {
  configured: boolean;
  sandbox: boolean;
  ipnConfigured: boolean;
}

export async function fetchNowPaymentsConfig(): Promise<NowPaymentsConfigResponse> {
  try {
    const data = await apiFetch<Partial<NowPaymentsConfigResponse>>(
      '/api/nowpayments/config'
    );
    return {
      configured: Boolean(data.configured),
      sandbox: Boolean(data.sandbox),
      ipnConfigured: Boolean(data.ipnConfigured),
    };
  } catch {
    return { configured: false, sandbox: false, ipnConfigured: false };
  }
}

export async function fetchNowPaymentsEstimate(
  amount: number,
  payCurrency: string
): Promise<number | null> {
  try {
    const data = await apiFetch<{ estimatedAmount?: unknown }>(
      '/api/nowpayments/estimate',
      {
        method: 'POST',
        body: JSON.stringify({ amount, payCurrency }),
      }
    );
    return typeof data.estimatedAmount === 'number' &&
      Number.isFinite(data.estimatedAmount)
      ? data.estimatedAmount
      : null;
  } catch {
    return null;
  }
}

export interface NowPaymentsCreatedInvoice {
  paymentId: string;
  paymentStatus: string;
  payAddress: string;
  payAmount: number;
  payCurrency: string;
  priceAmount: number;
  orderId: string;
  expirationEstimateDate: string;
}

export async function createNowPaymentsInvoice(payload: {
  amount: number;
  payCurrency: string;
  orderDescription: string;
}): Promise<NowPaymentsCreatedInvoice> {
  if (!getSessionToken()) {
    throw new Error('Please sign in to continue.');
  }
  return apiFetch<NowPaymentsCreatedInvoice>('/api/nowpayments/create-payment', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export interface NowPaymentsStatusResponse {
  paymentId: string;
  paymentStatus: string;
  payAddress: string;
  payAmount: number;
  actuallyPaid: number;
  payCurrency: string;
  priceAmount: number;
  updatedAt: string;
}

export async function checkNowPaymentsStatus(
  paymentId: string,
  options?: { asAdmin?: boolean }
): Promise<NowPaymentsStatusResponse> {
  if (!getSessionToken()) {
    throw new Error('Please sign in to continue.');
  }
  const headers: Record<string, string> = {};
  if (options?.asAdmin) {
    headers['x-admin-check'] = 'true';
  }
  return apiFetch<NowPaymentsStatusResponse>(
    `/api/nowpayments/payment/${encodeURIComponent(paymentId)}`,
    { headers }
  );
}

export async function createDepositRequestDoc(input: {
  ownerId: string;
  username: string;
  method: DepositMethod;
  amount: number;
  noteCode?: string;
  destination?: string;
  coinSymbol?: string;
  networkLabel?: string;
  payCurrency?: string;
  payAmount?: number;
  payAddress?: string;
  paymentId?: string;
  gatewayStatus?: string;
  expiresAt: string;
}): Promise<DepositRequestRecord> {
  return apiFetch<DepositRequestRecord>('/api/deposit-requests', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function loadUserDepositRequests(
  _uid: string
): Promise<DepositRequestRecord[]> {
  return apiFetch<DepositRequestRecord[]>('/api/deposit-requests');
}

export async function loadUserConfirmedDeposits(
  _uid: string
): Promise<AdminDepositRecord[]> {
  return apiFetch<AdminDepositRecord[]>('/api/deposits');
}

export async function adminLoadAllDepositRequests(): Promise<
  DepositRequestRecord[]
> {
  return apiFetch<DepositRequestRecord[]>('/api/admin/deposit-requests');
}

export async function adminUpdateDepositRequestStatus(
  requestId: string,
  status: Exclude<DepositRequestStatus, 'confirmed'>,
  gatewayStatus?: string
): Promise<void> {
  await apiFetch(
    `/api/admin/deposit-requests/${encodeURIComponent(requestId)}/status`,
    {
      method: 'POST',
      body: JSON.stringify({ status, gatewayStatus }),
    }
  );
}

export async function adminApproveDepositRequest(payload: {
  request: DepositRequestRecord;
  email?: string | null;
}): Promise<{
  depositRecord: AdminDepositRecord;
  leaderboardEntry: AdminLeaderboardRecord;
}> {
  const res = await apiFetch<{
    depositRecord: AdminDepositRecord;
    leaderboardEntry: AdminLeaderboardRecord;
  }>(`/api/admin/deposit-requests/${encodeURIComponent(payload.request.id)}/approve`, {
    method: 'POST',
    body: JSON.stringify({ email: payload.email ?? null }),
  });
  notifyChannel('wallet');
  return res;
}

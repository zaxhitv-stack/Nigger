import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  DEFAULT_SITE_SETTINGS,
  formatMaskedLeaderboardDisplay,
  type AdminDepositRecord,
  type AdminLeaderboardRecord,
  type AdminSiteSettings,
  type FeatureVisibilitySettings,
  type PaymentMethodKey,
  type PaymentMethodSetting,
} from './admin';
import type {
  DepositMethod,
  DepositRequestRecord,
  DepositRequestStatus,
} from './deposits';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';
import { getUtcLeaderboardWeekRange } from './leaderboard';

function toIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate?: unknown }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof value === 'string' && value.trim()) {
    return value;
  }
  return new Date().toISOString();
}

function normalizeMethodSetting(
  raw: unknown,
  fallback: PaymentMethodSetting
): PaymentMethodSetting {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const obj = raw as Record<string, unknown>;
  return {
    enabled: typeof obj.enabled === 'boolean' ? obj.enabled : fallback.enabled,
    handle: typeof obj.handle === 'string' ? obj.handle.slice(0, 120) : '',
    minDeposit:
      typeof obj.minDeposit === 'number' && Number.isFinite(obj.minDeposit)
        ? Math.max(0, obj.minDeposit)
        : fallback.minDeposit,
    feePercent:
      typeof obj.feePercent === 'number' && Number.isFinite(obj.feePercent)
        ? Math.max(0, Math.min(100, obj.feePercent))
        : fallback.feePercent,
  };
}

function mapDepositRequestDoc(
  id: string,
  data: Record<string, unknown>
): DepositRequestRecord {
  const method =
    data.method === 'cashapp' ||
    data.method === 'chime' ||
    data.method === 'paypal'
      ? data.method
      : 'crypto';
  const status =
    data.status === 'confirmed' ||
    data.status === 'expired' ||
    data.status === 'rejected'
      ? data.status
      : 'pending';

  return {
    id,
    ownerId: typeof data.ownerId === 'string' ? data.ownerId : '',
    username: typeof data.username === 'string' ? data.username : '',
    method,
    amount:
      typeof data.amount === 'number' && Number.isFinite(data.amount)
        ? data.amount
        : 0,
    status,
    noteCode: typeof data.noteCode === 'string' ? data.noteCode : '',
    destination: typeof data.destination === 'string' ? data.destination : '',
    coinSymbol: typeof data.coinSymbol === 'string' ? data.coinSymbol : '',
    networkLabel:
      typeof data.networkLabel === 'string' ? data.networkLabel : '',
    payCurrency: typeof data.payCurrency === 'string' ? data.payCurrency : '',
    payAmount:
      typeof data.payAmount === 'number' && Number.isFinite(data.payAmount)
        ? data.payAmount
        : 0,
    payAddress: typeof data.payAddress === 'string' ? data.payAddress : '',
    paymentId: typeof data.paymentId === 'string' ? data.paymentId : '',
    gatewayStatus:
      typeof data.gatewayStatus === 'string' ? data.gatewayStatus : '',
    expiresAt: typeof data.expiresAt === 'string' ? data.expiresAt : '',
    createdAt: toIso(data.createdAt),
    updatedAt: toIso(data.updatedAt),
  };
}

export async function loadPublicPaymentSettings(): Promise<AdminSiteSettings> {
  try {
    const snap = await getDoc(doc(db, 'site_settings', 'config'));
    if (!snap.exists()) {
      return DEFAULT_SITE_SETTINGS;
    }
    const data = snap.data();
    const rawPm = (data.paymentMethods ?? {}) as Record<string, unknown>;
    const rawFv = (data.featureVisibility ?? {}) as Record<string, unknown>;

    const paymentMethods = (
      Object.keys(DEFAULT_SITE_SETTINGS.paymentMethods) as PaymentMethodKey[]
    ).reduce(
      (acc, key) => {
        acc[key] = normalizeMethodSetting(
          rawPm[key],
          DEFAULT_SITE_SETTINGS.paymentMethods[key]
        );
        return acc;
      },
      {} as Record<PaymentMethodKey, PaymentMethodSetting>
    );

    const fvKeys = Object.keys(
      DEFAULT_SITE_SETTINGS.featureVisibility
    ) as Array<keyof FeatureVisibilitySettings>;
    const featureVisibility = fvKeys.reduce((acc, key) => {
      acc[key] =
        typeof rawFv[key] === 'boolean'
          ? (rawFv[key] as boolean)
          : DEFAULT_SITE_SETTINGS.featureVisibility[key];
      return acc;
    }, {} as FeatureVisibilitySettings);

    return {
      paymentMethods,
      featureVisibility,
      updatedAt: toIso(data.updatedAt),
    };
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
  const res = await fetch('/api/nowpayments/config');
  if (!res.ok) {
    return { configured: false, sandbox: false, ipnConfigured: false };
  }
  const data = (await res.json()) as Partial<NowPaymentsConfigResponse>;
  return {
    configured: Boolean(data.configured),
    sandbox: Boolean(data.sandbox),
    ipnConfigured: Boolean(data.ipnConfigured),
  };
}

export async function fetchNowPaymentsEstimate(
  amount: number,
  payCurrency: string
): Promise<number | null> {
  try {
    const res = await fetch('/api/nowpayments/estimate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount, payCurrency }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { estimatedAmount?: unknown };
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

async function getIdTokenOrThrow(): Promise<string> {
  const fbUser = auth.currentUser;
  if (!fbUser) {
    throw new Error('Please sign in to continue.');
  }
  return fbUser.getIdToken();
}

export async function createNowPaymentsInvoice(payload: {
  amount: number;
  payCurrency: string;
  orderDescription: string;
}): Promise<NowPaymentsCreatedInvoice> {
  const token = await getIdTokenOrThrow();
  const res = await fetch('/api/nowpayments/create-payment', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => null)) as
    | (NowPaymentsCreatedInvoice & { error?: string })
    | null;
  if (!res.ok || !data || !data.paymentId) {
    throw new Error(
      data?.error || 'Unable to create NOWPayments invoice right now.'
    );
  }
  return data;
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
  const token = await getIdTokenOrThrow();
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };
  if (options?.asAdmin) {
    headers['x-admin-check'] = 'true';
  }
  const res = await fetch(
    `/api/nowpayments/payment/${encodeURIComponent(paymentId)}`,
    { headers }
  );
  const data = (await res.json().catch(() => null)) as
    | (NowPaymentsStatusResponse & { error?: string })
    | null;
  if (!res.ok || !data || !data.paymentId) {
    throw new Error(
      data?.error || 'Unable to check invoice status right now.'
    );
  }
  return data;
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
  const ref = doc(collection(db, 'deposit_requests'));
  const docData = {
    ownerId: input.ownerId,
    username: input.username.slice(0, 40),
    method: input.method,
    amount: Number(input.amount.toFixed(2)),
    status: 'pending' as const,
    noteCode: (input.noteCode ?? '').slice(0, 32),
    destination: (input.destination ?? '').slice(0, 160),
    coinSymbol: (input.coinSymbol ?? '').slice(0, 20),
    networkLabel: (input.networkLabel ?? '').slice(0, 80),
    payCurrency: (input.payCurrency ?? '').slice(0, 32),
    payAmount: Number.isFinite(input.payAmount) ? Number(input.payAmount) : 0,
    payAddress: (input.payAddress ?? '').slice(0, 200),
    paymentId: (input.paymentId ?? '').slice(0, 64),
    gatewayStatus: (input.gatewayStatus ?? '').slice(0, 40),
    expiresAt: input.expiresAt.slice(0, 48),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, docData);
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `deposit_requests/${ref.id}`
    );
  }

  const nowIso = new Date().toISOString();
  return {
    id: ref.id,
    ownerId: docData.ownerId,
    username: docData.username,
    method: docData.method,
    amount: docData.amount,
    status: 'pending',
    noteCode: docData.noteCode,
    destination: docData.destination,
    coinSymbol: docData.coinSymbol,
    networkLabel: docData.networkLabel,
    payCurrency: docData.payCurrency,
    payAmount: docData.payAmount,
    payAddress: docData.payAddress,
    paymentId: docData.paymentId,
    gatewayStatus: docData.gatewayStatus,
    expiresAt: docData.expiresAt,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function loadUserDepositRequests(
  uid: string
): Promise<DepositRequestRecord[]> {
  try {
    const q = query(
      collection(db, 'deposit_requests'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => mapDepositRequestDoc(docSnap.id, docSnap.data()))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'deposit_requests');
  }
}

export async function loadUserConfirmedDeposits(
  uid: string
): Promise<AdminDepositRecord[]> {
  try {
    const q = query(
      collection(db, 'deposits'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          ownerId: typeof data.ownerId === 'string' ? data.ownerId : uid,
          userDisplay:
            typeof data.userDisplay === 'string' ? data.userDisplay : '***',
          amount:
            typeof data.amount === 'number' && Number.isFinite(data.amount)
              ? data.amount
              : 0,
          weekStart:
            typeof data.weekStart === 'string' ? data.weekStart : '',
          source:
            data.source === 'crypto_deposit'
              ? 'crypto_deposit'
              : 'admin_deposit',
          status: 'confirmed' as const,
          createdAt: toIso(data.createdAt),
        } satisfies AdminDepositRecord;
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'deposits');
  }
}

export async function adminLoadAllDepositRequests(): Promise<
  DepositRequestRecord[]
> {
  try {
    const q = query(collection(db, 'deposit_requests'), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => mapDepositRequestDoc(docSnap.id, docSnap.data()))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'deposit_requests');
  }
}

export async function adminUpdateDepositRequestStatus(
  requestId: string,
  status: Exclude<DepositRequestStatus, 'confirmed'>,
  gatewayStatus?: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'deposit_requests', requestId), {
      status,
      ...(gatewayStatus !== undefined
        ? { gatewayStatus: gatewayStatus.slice(0, 40) }
        : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `deposit_requests/${requestId}`
    );
  }
}

export async function adminApproveDepositRequest(payload: {
  request: DepositRequestRecord;
  email?: string | null;
}): Promise<{
  depositRecord: AdminDepositRecord;
  leaderboardEntry: AdminLeaderboardRecord;
}> {
  const req = payload.request;
  const reqRef = doc(db, 'deposit_requests', req.id);
  const walletRef = doc(db, 'wallets', req.ownerId);
  const depositRef = doc(collection(db, 'deposits'));
  const { startDate: weekStart } = getUtcLeaderboardWeekRange();
  const lbEntryId = `${weekStart}_${req.ownerId}`;
  const lbRef = doc(db, 'weekly_leaderboard', lbEntryId);
  const source: AdminDepositRecord['source'] =
    req.method === 'crypto' ? 'crypto_deposit' : 'admin_deposit';
  const maskedDisplay = formatMaskedLeaderboardDisplay({
    email: payload.email ?? null,
    username: req.username,
  });

  let nextWeeklyTotal = req.amount;
  let isVip = false;

  try {
    await runTransaction(db, async (tx) => {
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) {
        throw new Error('Deposit request not found.');
      }
      if (reqSnap.data().status === 'confirmed') {
        throw new Error('This deposit request has already been credited.');
      }

      const walletSnap = await tx.get(walletRef);
      const lbSnap = await tx.get(lbRef);

      const prevBalance =
        walletSnap.exists() && typeof walletSnap.data().balance === 'number'
          ? (walletSnap.data().balance as number)
          : 0;
      isVip = walletSnap.exists() ? Boolean(walletSnap.data().isVip) : false;
      const nextBalance = Number((prevBalance + req.amount).toFixed(2));

      const prevWeekly =
        lbSnap.exists() && typeof lbSnap.data().weeklyDeposits === 'number'
          ? (lbSnap.data().weeklyDeposits as number)
          : 0;
      nextWeeklyTotal = Number((prevWeekly + req.amount).toFixed(2));

      tx.update(reqRef, {
        status: 'confirmed',
        gatewayStatus: req.method === 'crypto' ? 'finished' : 'verified',
        updatedAt: serverTimestamp(),
      });

      if (walletSnap.exists()) {
        tx.update(walletRef, {
          balance: nextBalance,
          isVip,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(walletRef, {
          ownerId: req.ownerId,
          balance: nextBalance,
          isVip: false,
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(depositRef, {
        ownerId: req.ownerId,
        userDisplay: maskedDisplay,
        amount: req.amount,
        weekStart,
        source,
        status: 'confirmed',
        createdAt: serverTimestamp(),
      });

      tx.set(lbRef, {
        weekStart,
        userDisplay: maskedDisplay,
        weeklyDeposits: nextWeeklyTotal,
        isVip,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === 'Deposit request not found.' ||
        error.message === 'This deposit request has already been credited.')
    ) {
      throw error;
    }
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `deposit_requests/${req.id}`
    );
  }

  const nowIso = new Date().toISOString();
  return {
    depositRecord: {
      id: depositRef.id,
      ownerId: req.ownerId,
      userDisplay: maskedDisplay,
      amount: req.amount,
      weekStart,
      source,
      status: 'confirmed',
      createdAt: nowIso,
    },
    leaderboardEntry: {
      id: lbEntryId,
      weekStart,
      userDisplay: maskedDisplay,
      weeklyDeposits: nextWeeklyTotal,
      isVip,
      updatedAt: nowIso,
    },
  };
}

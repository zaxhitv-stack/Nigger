import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_SITE_SETTINGS,
  validateAnnouncementInput,
  validateCardBaseName,
  validateDiscountCodeInput,
  type AdminAnnouncementRecord,
  type AdminDiscountCodeRecord,
  type AdminSiteSettings,
  type FeatureVisibilitySettings,
  type PaymentMethodKey,
  type PaymentMethodSetting,
} from './admin';
import type { CardBase } from './buyCards';
import { db, handleFirestoreError, OperationType } from './firebase';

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
    return ((value as { toDate: () => Date }).toDate()).toISOString();
  }
  if (typeof value === 'string' && value.trim()) {
    return value;
  }
  return new Date().toISOString();
}

export async function adminUpdateCardBase(payload: {
  baseId: string;
  name: string;
  refundable: boolean;
  validRate: number;
}): Promise<Partial<CardBase> & { id: string; name: string }> {
  const check = validateCardBaseName(payload.name);
  if (!check.valid) {
    throw new Error(check.message);
  }
  const rate = Number.isFinite(payload.validRate)
    ? Math.max(0, Math.min(100, Math.round(payload.validRate)))
    : 80;
  const path = `card_bases/${payload.baseId}`;
  try {
    await updateDoc(doc(db, 'card_bases', payload.baseId), {
      name: check.normalizedName,
      refundable: Boolean(payload.refundable),
      validRate: rate,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  return {
    id: payload.baseId,
    name: check.normalizedName,
    refundable: Boolean(payload.refundable),
    validRate: rate,
  };
}

export async function adminLoadCardBasesWithMeta(): Promise<CardBase[]> {
  const pathForList = 'card_bases';
  try {
    const q = query(collection(db, pathForList), limit(150));
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map((docSnap) => {
        const data = docSnap.data();
        const base: CardBase = {
          id: docSnap.id,
          name: typeof data.name === 'string' ? data.name : '',
          refundable:
            typeof data.refundable === 'boolean' ? data.refundable : true,
          validRate:
            typeof data.validRate === 'number' && Number.isFinite(data.validRate)
              ? data.validRate
              : 80,
          createdAt: toIso(data.createdAt),
        };
        return base;
      })
      .filter((item) => item.name.length > 0)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForList);
  }
}

export async function adminRefundOrderToBalance(payload: {
  orderId: string;
  ownerId: string;
  amount: number;
}): Promise<{ nextBalance: number }> {
  const cleanAmount = Number(payload.amount.toFixed(2));
  if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
    throw new Error('Refund amount must be greater than $0.00.');
  }
  const orderRef = doc(db, 'orders', payload.orderId);
  const walletRef = doc(db, 'wallets', payload.ownerId);
  let nextBalance = 0;
  try {
    await runTransaction(db, async (tx) => {
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) {
        throw new Error('Order not found.');
      }
      if (orderSnap.data().status === 'Refunded') {
        throw new Error('Order is already marked as refunded.');
      }
      const walletSnap = await tx.get(walletRef);
      const prevBalance =
        walletSnap.exists() && typeof walletSnap.data().balance === 'number'
          ? (walletSnap.data().balance as number)
          : 0;
      const isVip = walletSnap.exists() ? Boolean(walletSnap.data().isVip) : false;
      nextBalance = Number((prevBalance + cleanAmount).toFixed(2));

      tx.update(orderRef, { status: 'Refunded' });
      if (walletSnap.exists()) {
        tx.update(walletRef, {
          balance: nextBalance,
          isVip,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(walletRef, {
          ownerId: payload.ownerId,
          balance: nextBalance,
          isVip: false,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    if (error instanceof Error && (error.message === 'Order not found.' || error.message === 'Order is already marked as refunded.')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `orders/${payload.orderId}`);
  }
  return { nextBalance };
}

export async function adminLoadAnnouncements(): Promise<AdminAnnouncementRecord[]> {
  const pathForList = 'announcements';
  try {
    const q = query(collection(db, pathForList), limit(100));
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          message: typeof data.message === 'string' ? data.message : '',
          link: typeof data.link === 'string' ? data.link : '',
          bannerColor:
            typeof data.bannerColor === 'string' ? data.bannerColor : '#be123c',
          active: Boolean(data.active),
          createdAt: toIso(data.createdAt),
          updatedAt: toIso(data.updatedAt),
        } satisfies AdminAnnouncementRecord;
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForList);
  }
}

export function subscribeToActiveAnnouncements(
  onUpdate: (items: AdminAnnouncementRecord[]) => void,
  onError?: () => void
): () => void {
  const pathForList = 'announcements';
  const q = query(
    collection(db, pathForList),
    where('active', '==', true),
    limit(25)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((docSnap) => {
          const data = docSnap.data();
          return {
            id: docSnap.id,
            message: typeof data.message === 'string' ? data.message : '',
            link: typeof data.link === 'string' ? data.link : '',
            bannerColor:
              typeof data.bannerColor === 'string' &&
              /^#[0-9a-fA-F]{6}$/.test(data.bannerColor)
                ? data.bannerColor
                : '#be123c',
            active: data.active === true,
            createdAt: toIso(data.createdAt),
            updatedAt: toIso(data.updatedAt),
          } satisfies AdminAnnouncementRecord;
        })
        .filter((item) => item.message.trim().length > 0)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      onUpdate(items);
    },
    (error) => {
      console.warn('Unable to subscribe to announcements:', error.message);
      onUpdate([]);
      onError?.();
    }
  );
}

export async function adminCreateAnnouncement(input: {
  message: string;
  link: string;
  bannerColor: string;
  active: boolean;
}): Promise<AdminAnnouncementRecord> {
  const check = validateAnnouncementInput(input);
  if (!check.valid) {
    throw new Error(check.error);
  }
  const ref = doc(collection(db, 'announcements'));
  try {
    await setDoc(ref, {
      message: check.message,
      link: check.link,
      bannerColor: check.bannerColor,
      active: Boolean(input.active),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `announcements/${ref.id}`);
  }
  const nowIso = new Date().toISOString();
  return {
    id: ref.id,
    message: check.message,
    link: check.link,
    bannerColor: check.bannerColor,
    active: Boolean(input.active),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function adminToggleAnnouncement(
  id: string,
  active: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'announcements', id), {
      active: Boolean(active),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `announcements/${id}`);
  }
}

export async function adminDeleteAnnouncement(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'announcements', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `announcements/${id}`);
  }
}

export async function adminLoadDiscountCodes(): Promise<AdminDiscountCodeRecord[]> {
  const pathForList = 'discount_codes';
  try {
    const q = query(collection(db, pathForList), limit(150));
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map((docSnap) => {
        const data = docSnap.data();
        return {
          code: docSnap.id,
          type: data.type === 'fixed' ? 'fixed' : 'percent',
          value: typeof data.value === 'number' ? data.value : 0,
          minOrder: typeof data.minOrder === 'number' ? data.minOrder : 0,
          maxUses: typeof data.maxUses === 'number' ? data.maxUses : 1,
          usedCount: typeof data.usedCount === 'number' ? data.usedCount : 0,
          expiresAt: typeof data.expiresAt === 'string' ? data.expiresAt : '',
          active: data.active !== false,
          createdAt: toIso(data.createdAt),
          updatedAt: toIso(data.updatedAt),
        } satisfies AdminDiscountCodeRecord;
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForList);
  }
}

export async function adminCreateDiscountCode(input: {
  code: string;
  type: 'percent' | 'fixed';
  value: string;
  minOrder: string;
  maxUses: string;
  expiresAt: string;
}): Promise<AdminDiscountCodeRecord> {
  const check = validateDiscountCodeInput(input);
  if (!check.valid) {
    throw new Error(check.error);
  }
  const ref = doc(db, 'discount_codes', check.code);
  try {
    await setDoc(ref, {
      code: check.code,
      type: check.type,
      value: check.value,
      minOrder: check.minOrder,
      maxUses: check.maxUses,
      usedCount: 0,
      expiresAt: check.expiresAt,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `discount_codes/${check.code}`
    );
  }
  const nowIso = new Date().toISOString();
  return {
    code: check.code,
    type: check.type,
    value: check.value,
    minOrder: check.minOrder,
    maxUses: check.maxUses,
    usedCount: 0,
    expiresAt: check.expiresAt,
    active: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function adminToggleDiscountCode(
  code: string,
  active: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'discount_codes', code), {
      active: Boolean(active),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `discount_codes/${code}`);
  }
}

export async function adminDeleteDiscountCode(code: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'discount_codes', code));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `discount_codes/${code}`);
  }
}

function normalizePaymentMethod(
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

export async function adminLoadSiteSettings(): Promise<AdminSiteSettings> {
  const path = 'site_settings/config';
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
        acc[key] = normalizePaymentMethod(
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
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function adminSaveSiteSettings(
  settings: Omit<AdminSiteSettings, 'updatedAt'>
): Promise<AdminSiteSettings> {
  const path = 'site_settings/config';
  try {
    await setDoc(doc(db, 'site_settings', 'config'), {
      paymentMethods: settings.paymentMethods,
      featureVisibility: settings.featureVisibility,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
  return {
    ...settings,
    updatedAt: new Date().toISOString(),
  };
}

export async function adminClearCardInventoryAndBases(
  cardIds: string[],
  baseIds: string[]
): Promise<void> {
  const allRefs = [
    ...cardIds.map((id) => doc(db, 'card_inventory', id)),
    ...baseIds.map((id) => doc(db, 'card_bases', id)),
  ];
  const chunkSize = 400;
  try {
    for (let i = 0; i < allRefs.length; i += chunkSize) {
      const batch = writeBatch(db);
      for (const ref of allRefs.slice(i, i + chunkSize)) {
        batch.delete(ref);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'card_inventory');
  }
}

export async function adminUpdateCardListingsBinMetadata(
  updates: Array<{
    id: string;
    brand: string;
    type: string;
    level: string;
    issuer: string;
    country: string;
  }>
): Promise<void> {
  if (updates.length === 0) return;
  const chunkSize = 400;
  try {
    for (let i = 0; i < updates.length; i += chunkSize) {
      const batch = writeBatch(db);
      for (const item of updates.slice(i, i + chunkSize)) {
        batch.update(doc(db, 'card_inventory', item.id), {
          brand: item.brand.trim().toUpperCase().slice(0, 40),
          type: item.type.trim().toUpperCase().slice(0, 40),
          level: item.level.trim().toUpperCase().slice(0, 60),
          issuer: item.issuer.trim().slice(0, 160),
          country: item.country.trim().toUpperCase().slice(0, 40),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'card_inventory');
  }
}


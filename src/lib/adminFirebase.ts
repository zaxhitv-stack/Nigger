import type {
  AdminAnnouncementRecord,
  AdminDiscountCodeRecord,
  AdminSiteSettings,
} from './admin';
import { apiFetch, notifyChannel, subscribeChannel } from './apiClient';
import type { CardBase } from './buyCards';

export async function adminUpdateCardBase(payload: {
  baseId: string;
  name: string;
  refundable: boolean;
  validRate: number;
}): Promise<Partial<CardBase> & { id: string; name: string }> {
  return apiFetch(`/api/admin/card-bases/${encodeURIComponent(payload.baseId)}`, {
    method: 'PUT',
    body: JSON.stringify({
      name: payload.name,
      refundable: payload.refundable,
      validRate: payload.validRate,
    }),
  });
}

export async function adminLoadCardBasesWithMeta(): Promise<CardBase[]> {
  return apiFetch<CardBase[]>('/api/admin/card-bases');
}

export async function adminRefundOrderToBalance(payload: {
  orderId: string;
  ownerId: string;
  amount: number;
}): Promise<{ nextBalance: number }> {
  const res = await apiFetch<{ nextBalance: number }>(
    `/api/admin/orders/${encodeURIComponent(payload.orderId)}/refund`,
    {
      method: 'POST',
      body: JSON.stringify({ amount: payload.amount }),
    }
  );
  notifyChannel('wallet');
  return res;
}

export async function adminLoadAnnouncements(): Promise<AdminAnnouncementRecord[]> {
  return apiFetch<AdminAnnouncementRecord[]>('/api/admin/announcements');
}

export function subscribeToActiveAnnouncements(
  onUpdate: (items: AdminAnnouncementRecord[]) => void,
  onError?: () => void
): () => void {
  let cancelled = false;

  const fetchActive = async () => {
    try {
      const items = await apiFetch<AdminAnnouncementRecord[]>(
        '/api/announcements/active'
      );
      if (!cancelled) onUpdate(items);
    } catch {
      if (!cancelled) {
        onUpdate([]);
        onError?.();
      }
    }
  };

  void fetchActive();
  const unsub = subscribeChannel('announcements', () => {
    void fetchActive();
  });
  const onFocus = () => {
    void fetchActive();
  };
  window.addEventListener('focus', onFocus);

  return () => {
    cancelled = true;
    unsub();
    window.removeEventListener('focus', onFocus);
  };
}

export async function adminCreateAnnouncement(input: {
  message: string;
  link: string;
  bannerColor: string;
  active: boolean;
}): Promise<AdminAnnouncementRecord> {
  const created = await apiFetch<AdminAnnouncementRecord>(
    '/api/admin/announcements',
    {
      method: 'POST',
      body: JSON.stringify(input),
    }
  );
  notifyChannel('announcements');
  return created;
}

export async function adminToggleAnnouncement(
  id: string,
  active: boolean
): Promise<void> {
  await apiFetch(`/api/admin/announcements/${encodeURIComponent(id)}/toggle`, {
    method: 'POST',
    body: JSON.stringify({ active }),
  });
  notifyChannel('announcements');
}

export async function adminDeleteAnnouncement(id: string): Promise<void> {
  await apiFetch(`/api/admin/announcements/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  notifyChannel('announcements');
}

export async function adminLoadDiscountCodes(): Promise<AdminDiscountCodeRecord[]> {
  return apiFetch<AdminDiscountCodeRecord[]>('/api/admin/discount-codes');
}

export async function adminCreateDiscountCode(input: {
  code: string;
  type: 'percent' | 'fixed';
  value: string;
  minOrder: string;
  maxUses: string;
  expiresAt: string;
}): Promise<AdminDiscountCodeRecord> {
  return apiFetch<AdminDiscountCodeRecord>('/api/admin/discount-codes', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function adminToggleDiscountCode(
  code: string,
  active: boolean
): Promise<void> {
  await apiFetch(`/api/admin/discount-codes/${encodeURIComponent(code)}/toggle`, {
    method: 'POST',
    body: JSON.stringify({ active }),
  });
}

export async function adminDeleteDiscountCode(code: string): Promise<void> {
  await apiFetch(`/api/admin/discount-codes/${encodeURIComponent(code)}`, {
    method: 'DELETE',
  });
}

export async function adminLoadSiteSettings(): Promise<AdminSiteSettings> {
  return apiFetch<AdminSiteSettings>('/api/admin/settings');
}

export async function adminSaveSiteSettings(
  settings: Omit<AdminSiteSettings, 'updatedAt'>
): Promise<AdminSiteSettings> {
  return apiFetch<AdminSiteSettings>('/api/admin/settings', {
    method: 'PUT',
    body: JSON.stringify(settings),
  });
}

export async function adminClearCardInventoryAndBases(
  cardIds: string[],
  baseIds: string[]
): Promise<void> {
  await apiFetch('/api/admin/cards/clear', {
    method: 'POST',
    body: JSON.stringify({ cardIds, baseIds }),
  });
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
  await apiFetch('/api/admin/cards/bin-metadata', {
    method: 'POST',
    body: JSON.stringify({ updates }),
  });
}

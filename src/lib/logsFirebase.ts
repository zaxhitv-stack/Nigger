import { apiFetch, getSessionToken, notifyChannel } from './apiClient';
import {
  DEFAULT_LOGS_STORE_CONFIG,
  type LogCategory,
  type LogOrder,
  type LogOrderStatus,
  type LogProduct,
  type LogProductFormInput,
  type LogsStoreConfig,
} from './buyLogs';

export async function loadLogsStoreConfig(): Promise<LogsStoreConfig> {
  if (!getSessionToken()) return { ...DEFAULT_LOGS_STORE_CONFIG };
  return apiFetch<LogsStoreConfig>('/api/logs/config');
}

export async function loadLogCategories(): Promise<LogCategory[]> {
  if (!getSessionToken()) return [];
  return apiFetch<LogCategory[]>('/api/logs/categories');
}

export async function loadActiveLogProducts(): Promise<LogProduct[]> {
  if (!getSessionToken()) return [];
  return apiFetch<LogProduct[]>('/api/logs/products');
}

export async function loadUserLogOrders(userId: string): Promise<LogOrder[]> {
  if (!getSessionToken() || !userId) return [];
  return apiFetch<LogOrder[]>('/api/logs/orders');
}

export async function purchaseLogProduct(payload: {
  uid: string;
  username: string;
  productId: string;
  quantity: number;
}): Promise<{ order: LogOrder; nextBalance: number; nextStock: number }> {
  const res = await apiFetch<{
    order: LogOrder;
    nextBalance: number;
    nextStock: number;
  }>('/api/logs/purchase', {
    method: 'POST',
    body: JSON.stringify({
      productId: payload.productId,
      quantity: payload.quantity,
    }),
  });
  notifyChannel('wallet');
  return res;
}

export async function adminLoadLogCategories(): Promise<LogCategory[]> {
  return apiFetch<LogCategory[]>('/api/admin/logs/categories');
}

export async function adminCreateLogCategory(input: {
  name: string;
  sortOrder?: string | number;
}): Promise<LogCategory> {
  return apiFetch<LogCategory>('/api/admin/logs/categories', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function adminUpdateLogCategory(input: {
  id: string;
  name: string;
  sortOrder?: string | number;
}): Promise<{
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
  updatedAt: string;
}> {
  return apiFetch(`/api/admin/logs/categories/${encodeURIComponent(input.id)}`, {
    method: 'PUT',
    body: JSON.stringify({ name: input.name, sortOrder: input.sortOrder }),
  });
}

export async function adminDeleteLogCategory(id: string): Promise<void> {
  await apiFetch(`/api/admin/logs/categories/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function adminLoadAllLogProducts(): Promise<LogProduct[]> {
  return apiFetch<LogProduct[]>('/api/admin/logs/products');
}

export async function adminCreateLogProduct(
  input: LogProductFormInput
): Promise<LogProduct> {
  return apiFetch<LogProduct>('/api/admin/logs/products', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function adminUpdateLogProduct(
  id: string,
  input: LogProductFormInput
): Promise<Partial<LogProduct> & { id: string }> {
  return apiFetch(`/api/admin/logs/products/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export async function adminToggleLogProductActive(
  id: string,
  active: boolean
): Promise<void> {
  await apiFetch(`/api/admin/logs/products/${encodeURIComponent(id)}/active`, {
    method: 'POST',
    body: JSON.stringify({ active }),
  });
}

export async function adminToggleLogProductHot(
  id: string,
  isHot: boolean
): Promise<void> {
  await apiFetch(`/api/admin/logs/products/${encodeURIComponent(id)}/hot`, {
    method: 'POST',
    body: JSON.stringify({ isHot }),
  });
}

export async function adminDeleteLogProduct(id: string): Promise<void> {
  await apiFetch(`/api/admin/logs/products/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function adminSeedStarterLogCatalog(
  _existingCategories: LogCategory[]
): Promise<{ categories: LogCategory[]; products: LogProduct[] }> {
  return apiFetch('/api/admin/logs/seed-starter', {
    method: 'POST',
  });
}

export async function adminLoadAllLogOrders(): Promise<LogOrder[]> {
  return apiFetch<LogOrder[]>('/api/admin/logs/orders');
}

export async function adminUpdateLogOrder(payload: {
  orderId: string;
  status: LogOrderStatus;
  deliveryContent: string;
  deliveryNote: string;
}): Promise<{ updatedAt: string; deliveryContent: string; deliveryNote: string }> {
  return apiFetch(`/api/admin/logs/orders/${encodeURIComponent(payload.orderId)}`, {
    method: 'PUT',
    body: JSON.stringify({
      status: payload.status,
      deliveryContent: payload.deliveryContent,
      deliveryNote: payload.deliveryNote,
    }),
  });
}

export async function adminRefundLogOrderToBalance(
  orderId: string
): Promise<{ nextBalance: number; updatedAt: string }> {
  const res = await apiFetch<{ nextBalance: number; updatedAt: string }>(
    `/api/admin/logs/orders/${encodeURIComponent(orderId)}/refund`,
    { method: 'POST' }
  );
  notifyChannel('wallet');
  return res;
}

export async function adminSaveLogsStoreConfig(
  input: Omit<LogsStoreConfig, 'updatedAt'>
): Promise<LogsStoreConfig> {
  return apiFetch<LogsStoreConfig>('/api/admin/logs/config', {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

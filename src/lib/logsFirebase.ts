import {
  collection,
  deleteDoc,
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
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_LOGS_STORE_CONFIG,
  LOG_LIMITS,
  STARTER_LOG_CATEGORIES,
  STARTER_LOG_PRODUCTS,
  slugifyCategoryName,
  validateLogCategoryInput,
  validateLogProductInput,
  validateLogsStoreConfigInput,
  type LogCategory,
  type LogOrder,
  type LogOrderStatus,
  type LogProduct,
  type LogProductFormInput,
  type LogsStoreConfig,
} from './buyLogs';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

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

function mapCategoryDoc(id: string, data: Record<string, unknown>): LogCategory {
  return {
    id,
    name: typeof data.name === 'string' ? data.name : 'Category',
    slug: typeof data.slug === 'string' ? data.slug : id,
    sortOrder:
      typeof data.sortOrder === 'number' && Number.isFinite(data.sortOrder)
        ? data.sortOrder
        : 0,
    createdAt: toIso(data.createdAt),
    updatedAt: toIso(data.updatedAt),
  };
}

function mapProductDoc(id: string, data: Record<string, unknown>): LogProduct {
  return {
    id,
    title: typeof data.title === 'string' ? data.title : 'Untitled Product',
    cardLabel: typeof data.cardLabel === 'string' ? data.cardLabel : 'LOG',
    subtitle: typeof data.subtitle === 'string' ? data.subtitle : '',
    description: typeof data.description === 'string' ? data.description : '',
    categoryId: typeof data.categoryId === 'string' ? data.categoryId : 'general',
    categoryName: typeof data.categoryName === 'string' ? data.categoryName : 'General',
    price:
      typeof data.price === 'number' && Number.isFinite(data.price) ? data.price : 0,
    pricePrefix: data.pricePrefix === 'from' ? 'from' : 'exact',
    stock:
      typeof data.stock === 'number' && Number.isFinite(data.stock)
        ? Math.max(0, Math.floor(data.stock))
        : 0,
    soldCount:
      typeof data.soldCount === 'number' && Number.isFinite(data.soldCount)
        ? Math.max(0, Math.floor(data.soldCount))
        : 0,
    isHot: Boolean(data.isHot),
    layoutStyle: data.layoutStyle === 'tile' ? 'tile' : 'featured',
    accentColor:
      typeof data.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(data.accentColor)
        ? data.accentColor
        : '#2563eb',
    labelColor:
      typeof data.labelColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(data.labelColor)
        ? data.labelColor
        : '#ffffff',
    imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : '',
    badgeText: typeof data.badgeText === 'string' ? data.badgeText : '',
    deliveryNote: typeof data.deliveryNote === 'string' ? data.deliveryNote : '',
    sortOrder:
      typeof data.sortOrder === 'number' && Number.isFinite(data.sortOrder)
        ? data.sortOrder
        : 0,
    active: Boolean(data.active),
    lastOrderId: typeof data.lastOrderId === 'string' ? data.lastOrderId : undefined,
    createdAt: toIso(data.createdAt),
    updatedAt: toIso(data.updatedAt),
  };
}

function mapOrderDoc(id: string, data: Record<string, unknown>): LogOrder {
  const status: LogOrderStatus =
    data.status === 'Completed' || data.status === 'Refunded' ? data.status : 'Pending';
  return {
    id,
    ownerId: typeof data.ownerId === 'string' ? data.ownerId : '',
    ownerUsername: typeof data.ownerUsername === 'string' ? data.ownerUsername : 'user',
    productId: typeof data.productId === 'string' ? data.productId : '',
    productTitle: typeof data.productTitle === 'string' ? data.productTitle : 'Product',
    categoryName: typeof data.categoryName === 'string' ? data.categoryName : 'General',
    quantity:
      typeof data.quantity === 'number' && Number.isFinite(data.quantity)
        ? Math.max(1, Math.floor(data.quantity))
        : 1,
    unitPrice:
      typeof data.unitPrice === 'number' && Number.isFinite(data.unitPrice)
        ? data.unitPrice
        : 0,
    totalAmount:
      typeof data.totalAmount === 'number' && Number.isFinite(data.totalAmount)
        ? data.totalAmount
        : 0,
    status,
    deliveryContent:
      typeof data.deliveryContent === 'string' ? data.deliveryContent : '',
    deliveryNote: typeof data.deliveryNote === 'string' ? data.deliveryNote : '',
    createdAt: toIso(data.createdAt),
    updatedAt: toIso(data.updatedAt),
  };
}

function mapStoreConfig(data: Record<string, unknown> | undefined): LogsStoreConfig {
  if (!data) return { ...DEFAULT_LOGS_STORE_CONFIG };
  return {
    heroTitle:
      typeof data.heroTitle === 'string' && data.heroTitle.trim()
        ? data.heroTitle
        : DEFAULT_LOGS_STORE_CONFIG.heroTitle,
    heroSubtitle:
      typeof data.heroSubtitle === 'string'
        ? data.heroSubtitle
        : DEFAULT_LOGS_STORE_CONFIG.heroSubtitle,
    watermarkPrefix:
      typeof data.watermarkPrefix === 'string'
        ? data.watermarkPrefix
        : DEFAULT_LOGS_STORE_CONFIG.watermarkPrefix,
    watermarkSuffix:
      typeof data.watermarkSuffix === 'string'
        ? data.watermarkSuffix
        : DEFAULT_LOGS_STORE_CONFIG.watermarkSuffix,
    hotSectionTitle:
      typeof data.hotSectionTitle === 'string' && data.hotSectionTitle.trim()
        ? data.hotSectionTitle
        : DEFAULT_LOGS_STORE_CONFIG.hotSectionTitle,
    gridSectionTitle:
      typeof data.gridSectionTitle === 'string' && data.gridSectionTitle.trim()
        ? data.gridSectionTitle
        : DEFAULT_LOGS_STORE_CONFIG.gridSectionTitle,
    telegramUrl: typeof data.telegramUrl === 'string' ? data.telegramUrl : '',
    showFloatingSupport:
      typeof data.showFloatingSupport === 'boolean'
        ? data.showFloatingSupport
        : DEFAULT_LOGS_STORE_CONFIG.showFloatingSupport,
    showBackToTop:
      typeof data.showBackToTop === 'boolean'
        ? data.showBackToTop
        : DEFAULT_LOGS_STORE_CONFIG.showBackToTop,
    updatedAt: data.updatedAt ? toIso(data.updatedAt) : '',
  };
}

function sortCategories(items: LogCategory[]): LogCategory[] {
  return [...items].sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return a.name.localeCompare(b.name);
  });
}

function sortProducts(items: LogProduct[]): LogProduct[] {
  return [...items].sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    if (a.isHot !== b.isHot) return a.isHot ? -1 : 1;
    return Date.parse(b.createdAt) - Date.parse(a.createdAt);
  });
}

function sortOrdersNewest(items: LogOrder[]): LogOrder[] {
  return [...items].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

/* -------------------------------------------------------------------------- */
/* Storefront Loaders                                                         */
/* -------------------------------------------------------------------------- */

export async function loadLogsStoreConfig(): Promise<LogsStoreConfig> {
  if (!auth.currentUser) return { ...DEFAULT_LOGS_STORE_CONFIG };
  const path = 'site_settings/logs_store';
  try {
    const snap = await getDoc(doc(db, 'site_settings', 'logs_store'));
    return snap.exists()
      ? mapStoreConfig(snap.data() as Record<string, unknown>)
      : { ...DEFAULT_LOGS_STORE_CONFIG };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function loadLogCategories(): Promise<LogCategory[]> {
  if (!auth.currentUser) return [];
  const pathForList = 'log_categories';
  try {
    const q = query(collection(db, pathForList), limit(100));
    const snap = await getDocs(q);
    return sortCategories(
      snap.docs.map((d) => mapCategoryDoc(d.id, d.data() as Record<string, unknown>))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForList);
  }
}

export async function loadActiveLogProducts(): Promise<LogProduct[]> {
  if (!auth.currentUser) return [];
  const pathForList = 'log_products';
  try {
    const q = query(
      collection(db, pathForList),
      where('active', '==', true),
      limit(200)
    );
    const snap = await getDocs(q);
    return sortProducts(
      snap.docs.map((d) => mapProductDoc(d.id, d.data() as Record<string, unknown>))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForList);
  }
}

export async function loadUserLogOrders(userId: string): Promise<LogOrder[]> {
  if (!auth.currentUser || !userId) return [];
  const pathForList = 'log_orders';
  try {
    const q = query(
      collection(db, pathForList),
      where('ownerId', '==', userId),
      limit(100)
    );
    const snap = await getDocs(q);
    return sortOrdersNewest(
      snap.docs.map((d) => mapOrderDoc(d.id, d.data() as Record<string, unknown>))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForList);
  }
}

/* -------------------------------------------------------------------------- */
/* Buyer Atomic Purchase Transaction                                          */
/* -------------------------------------------------------------------------- */

const BUSINESS_ERROR_PREFIX = 'LOG_BUSINESS_ERR:';

function businessError(message: string): Error {
  return new Error(`${BUSINESS_ERROR_PREFIX}${message}`);
}

export async function purchaseLogProduct(payload: {
  uid: string;
  username: string;
  productId: string;
  quantity: number;
}): Promise<{ order: LogOrder; nextBalance: number; nextStock: number }> {
  if (!auth.currentUser || auth.currentUser.uid !== payload.uid) {
    throw new Error('Please sign in again to complete this purchase.');
  }

  const quantity = Math.floor(Number(payload.quantity));
  if (
    !Number.isFinite(quantity) ||
    quantity < 1 ||
    quantity > LOG_LIMITS.maxQuantityPerOrder
  ) {
    throw new Error(
      `Quantity must be between 1 and ${LOG_LIMITS.maxQuantityPerOrder}.`
    );
  }

  const cleanUsername = (payload.username.trim() || 'user').slice(0, 40);
  const productRef = doc(db, 'log_products', payload.productId);
  const walletRef = doc(db, 'wallets', payload.uid);
  const orderRef = doc(collection(db, 'log_orders'));

  let createdOrder: LogOrder | null = null;
  let nextBalance = 0;
  let nextStock = 0;

  try {
    await runTransaction(db, async (tx) => {
      const [productSnap, walletSnap] = await Promise.all([
        tx.get(productRef),
        tx.get(walletRef),
      ]);

      if (!productSnap.exists()) {
        throw businessError('This product is no longer available.');
      }

      const productData = productSnap.data() as Record<string, unknown>;
      if (productData.active !== true) {
        throw businessError('This product is currently unavailable.');
      }

      const unitPrice =
        typeof productData.price === 'number' && Number.isFinite(productData.price)
          ? Number(productData.price.toFixed(2))
          : 0;
      if (unitPrice <= 0) {
        throw businessError('Product pricing is invalid. Contact support.');
      }

      const currentStock =
        typeof productData.stock === 'number' && Number.isFinite(productData.stock)
          ? Math.floor(productData.stock)
          : 0;
      const currentSold =
        typeof productData.soldCount === 'number' &&
        Number.isFinite(productData.soldCount)
          ? Math.floor(productData.soldCount)
          : 0;

      if (currentStock < quantity) {
        throw businessError(
          currentStock <= 0
            ? 'This item is currently out of stock.'
            : `Only ${currentStock} left in stock.`
        );
      }

      if (!walletSnap.exists()) {
        throw businessError('Insufficient wallet balance. Please deposit funds first.');
      }

      const walletData = walletSnap.data() as Record<string, unknown>;
      const currentBalance =
        typeof walletData.balance === 'number' && Number.isFinite(walletData.balance)
          ? Number(walletData.balance.toFixed(2))
          : 0;

      const totalAmount = Number((unitPrice * quantity).toFixed(2));
      if (currentBalance + 0.0001 < totalAmount) {
        throw businessError(
          `Insufficient balance. Need $${totalAmount.toFixed(2)}, have $${currentBalance.toFixed(2)}.`
        );
      }

      nextBalance = Math.max(0, Number((currentBalance - totalAmount).toFixed(2)));
      nextStock = currentStock - quantity;
      const nextSold = currentSold + quantity;

      const productTitle =
        typeof productData.title === 'string' && productData.title.trim()
          ? productData.title.slice(0, LOG_LIMITS.productTitleMax)
          : 'Product';
      const categoryName =
        typeof productData.categoryName === 'string' && productData.categoryName.trim()
          ? productData.categoryName.slice(0, LOG_LIMITS.categoryNameMax)
          : 'General';
      const deliveryNote =
        typeof productData.deliveryNote === 'string'
          ? productData.deliveryNote.slice(0, LOG_LIMITS.deliveryNoteMax)
          : '';

      tx.set(orderRef, {
        ownerId: payload.uid,
        ownerUsername: cleanUsername,
        productId: payload.productId,
        productTitle,
        categoryName,
        quantity,
        unitPrice,
        totalAmount,
        status: 'Pending',
        deliveryContent: '',
        deliveryNote,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(productRef, {
        stock: nextStock,
        soldCount: nextSold,
        lastOrderId: orderRef.id,
        updatedAt: serverTimestamp(),
      });

      tx.update(walletRef, {
        balance: nextBalance,
        lastLogOrderId: orderRef.id,
        updatedAt: serverTimestamp(),
      });

      const nowIso = new Date().toISOString();
      createdOrder = {
        id: orderRef.id,
        ownerId: payload.uid,
        ownerUsername: cleanUsername,
        productId: payload.productId,
        productTitle,
        categoryName,
        quantity,
        unitPrice,
        totalAmount,
        status: 'Pending',
        deliveryContent: '',
        deliveryNote,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
    });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith(BUSINESS_ERROR_PREFIX)) {
      throw new Error(error.message.slice(BUSINESS_ERROR_PREFIX.length));
    }
    handleFirestoreError(error, OperationType.WRITE, `log_orders/${orderRef.id}`);
  }

  if (!createdOrder) {
    throw new Error('Order could not be completed. Please try again.');
  }

  return { order: createdOrder, nextBalance, nextStock };
}

/* -------------------------------------------------------------------------- */
/* Admin CRUD & Management                                                    */
/* -------------------------------------------------------------------------- */

export async function adminLoadLogCategories(): Promise<LogCategory[]> {
  return loadLogCategories();
}

export async function adminCreateLogCategory(input: {
  name: string;
  sortOrder?: string | number;
}): Promise<LogCategory> {
  const check = validateLogCategoryInput(input);
  if (!check.valid) throw new Error(check.error);

  const ref = doc(collection(db, 'log_categories'));
  try {
    await setDoc(ref, {
      name: check.name,
      slug: check.slug,
      sortOrder: check.sortOrder,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `log_categories/${ref.id}`);
  }
  const nowIso = new Date().toISOString();
  return {
    id: ref.id,
    name: check.name,
    slug: check.slug,
    sortOrder: check.sortOrder,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function adminUpdateLogCategory(input: {
  id: string;
  name: string;
  sortOrder?: string | number;
}): Promise<{ id: string; name: string; slug: string; sortOrder: number; updatedAt: string }> {
  const check = validateLogCategoryInput(input);
  if (!check.valid) throw new Error(check.error);

  const path = `log_categories/${input.id}`;
  try {
    await updateDoc(doc(db, 'log_categories', input.id), {
      name: check.name,
      slug: check.slug,
      sortOrder: check.sortOrder,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  return {
    id: input.id,
    name: check.name,
    slug: check.slug,
    sortOrder: check.sortOrder,
    updatedAt: new Date().toISOString(),
  };
}

export async function adminDeleteLogCategory(id: string): Promise<void> {
  const path = `log_categories/${id}`;
  try {
    await deleteDoc(doc(db, 'log_categories', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminLoadAllLogProducts(): Promise<LogProduct[]> {
  const pathForList = 'log_products';
  try {
    const q = query(collection(db, pathForList), limit(300));
    const snap = await getDocs(q);
    return sortProducts(
      snap.docs.map((d) => mapProductDoc(d.id, d.data() as Record<string, unknown>))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForList);
  }
}

export async function adminCreateLogProduct(
  input: LogProductFormInput
): Promise<LogProduct> {
  const check = validateLogProductInput(input);
  if (!check.valid) throw new Error(check.error);

  const ref = doc(collection(db, 'log_products'));
  try {
    await setDoc(ref, {
      ...check.data,
      soldCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `log_products/${ref.id}`);
  }
  const nowIso = new Date().toISOString();
  return {
    id: ref.id,
    ...check.data,
    soldCount: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function adminUpdateLogProduct(
  id: string,
  input: LogProductFormInput
): Promise<Partial<LogProduct> & { id: string }> {
  const check = validateLogProductInput(input);
  if (!check.valid) throw new Error(check.error);

  const path = `log_products/${id}`;
  try {
    await updateDoc(doc(db, 'log_products', id), {
      ...check.data,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  return {
    id,
    ...check.data,
    updatedAt: new Date().toISOString(),
  };
}

export async function adminToggleLogProductActive(
  id: string,
  active: boolean
): Promise<void> {
  const path = `log_products/${id}`;
  try {
    await updateDoc(doc(db, 'log_products', id), {
      active: Boolean(active),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminToggleLogProductHot(
  id: string,
  isHot: boolean
): Promise<void> {
  const path = `log_products/${id}`;
  try {
    await updateDoc(doc(db, 'log_products', id), {
      isHot: Boolean(isHot),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminDeleteLogProduct(id: string): Promise<void> {
  const path = `log_products/${id}`;
  try {
    await deleteDoc(doc(db, 'log_products', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminSeedStarterLogCatalog(
  existingCategories: LogCategory[]
): Promise<{ categories: LogCategory[]; products: LogProduct[] }> {
  const nowIso = new Date().toISOString();
  const batch = writeBatch(db);

  const categoryBySlug = new Map<string, LogCategory>();
  for (const cat of existingCategories) {
    categoryBySlug.set(cat.slug, cat);
  }

  const createdCategories: LogCategory[] = [];
  for (const starter of STARTER_LOG_CATEGORIES) {
    const slug = slugifyCategoryName(starter.name);
    if (categoryBySlug.has(slug)) continue;
    const catRef = doc(collection(db, 'log_categories'));
    const nextCat: LogCategory = {
      id: catRef.id,
      name: starter.name,
      slug,
      sortOrder: starter.sortOrder,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    batch.set(catRef, {
      name: nextCat.name,
      slug: nextCat.slug,
      sortOrder: nextCat.sortOrder,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    categoryBySlug.set(slug, nextCat);
    createdCategories.push(nextCat);
  }

  const createdProducts: LogProduct[] = [];
  for (const starterProd of STARTER_LOG_PRODUCTS) {
    const category = categoryBySlug.get(starterProd.categorySlug);
    const prodRef = doc(collection(db, 'log_products'));
    const { categorySlug: _slug, ...rest } = starterProd;
    const categoryId = category ? category.id : 'general';
    const categoryName = category ? category.name : 'General';
    const checked = validateLogProductInput({
      ...rest,
      categoryId,
      categoryName,
    });
    if (!checked.valid) continue;
    const nextProd: LogProduct = {
      id: prodRef.id,
      ...checked.data,
      soldCount: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    batch.set(prodRef, {
      ...checked.data,
      soldCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    createdProducts.push(nextProd);
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'log_products');
  }

  return {
    categories: sortCategories([...existingCategories, ...createdCategories]),
    products: sortProducts(createdProducts),
  };
}

export async function adminLoadAllLogOrders(): Promise<LogOrder[]> {
  const pathForList = 'log_orders';
  try {
    const q = query(collection(db, pathForList), limit(200));
    const snap = await getDocs(q);
    return sortOrdersNewest(
      snap.docs.map((d) => mapOrderDoc(d.id, d.data() as Record<string, unknown>))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathForList);
  }
}

export async function adminUpdateLogOrder(payload: {
  orderId: string;
  status: LogOrderStatus;
  deliveryContent: string;
  deliveryNote: string;
}): Promise<{ updatedAt: string; deliveryContent: string; deliveryNote: string }> {
  const deliveryContent = payload.deliveryContent.slice(
    0,
    LOG_LIMITS.deliveryContentMax
  );
  const deliveryNote = payload.deliveryNote.slice(0, LOG_LIMITS.deliveryNoteMax);
  const path = `log_orders/${payload.orderId}`;
  try {
    await updateDoc(doc(db, 'log_orders', payload.orderId), {
      status: payload.status,
      deliveryContent,
      deliveryNote,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  return {
    updatedAt: new Date().toISOString(),
    deliveryContent,
    deliveryNote,
  };
}

export async function adminRefundLogOrderToBalance(
  orderId: string
): Promise<{ nextBalance: number; updatedAt: string }> {
  const orderRef = doc(db, 'log_orders', orderId);
  let nextBalance = 0;

  try {
    await runTransaction(db, async (tx) => {
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) {
        throw businessError('Log order not found.');
      }
      const orderData = orderSnap.data() as Record<string, unknown>;
      if (orderData.status === 'Refunded') {
        throw businessError('This order has already been refunded.');
      }
      const ownerId = typeof orderData.ownerId === 'string' ? orderData.ownerId : '';
      const totalAmount =
        typeof orderData.totalAmount === 'number' && Number.isFinite(orderData.totalAmount)
          ? Number(orderData.totalAmount.toFixed(2))
          : 0;
      if (!ownerId || totalAmount <= 0) {
        throw businessError('Order refund metadata is invalid.');
      }

      const walletRef = doc(db, 'wallets', ownerId);
      const walletSnap = await tx.get(walletRef);
      const prevBalance =
        walletSnap.exists() && typeof walletSnap.data().balance === 'number'
          ? (walletSnap.data().balance as number)
          : 0;
      const isVip = walletSnap.exists() ? Boolean(walletSnap.data().isVip) : false;
      nextBalance = Number((prevBalance + totalAmount).toFixed(2));

      tx.update(orderRef, {
        status: 'Refunded',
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
          ownerId,
          balance: nextBalance,
          isVip: false,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith(BUSINESS_ERROR_PREFIX)) {
      throw new Error(error.message.slice(BUSINESS_ERROR_PREFIX.length));
    }
    handleFirestoreError(error, OperationType.WRITE, `log_orders/${orderId}`);
  }

  return { nextBalance, updatedAt: new Date().toISOString() };
}

export async function adminSaveLogsStoreConfig(
  input: Omit<LogsStoreConfig, 'updatedAt'>
): Promise<LogsStoreConfig> {
  const check = validateLogsStoreConfigInput(input);
  if (!check.valid) throw new Error(check.error);

  const path = 'site_settings/logs_store';
  try {
    await setDoc(doc(db, 'site_settings', 'logs_store'), {
      ...check.data,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
  return {
    ...check.data,
    updatedAt: new Date().toISOString(),
  };
}

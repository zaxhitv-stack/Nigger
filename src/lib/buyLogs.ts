export type LogPricePrefix = 'exact' | 'from';
export type LogLayoutStyle = 'featured' | 'tile';
export type LogOrderStatus = 'Pending' | 'Completed' | 'Refunded';

export const LOG_LIMITS = {
  categoryNameMax: 60,
  categorySlugMax: 60,
  productTitleMax: 120,
  cardLabelMax: 32,
  subtitleMax: 160,
  descriptionMax: 1000,
  imageUrlMax: 500,
  badgeTextMax: 32,
  deliveryNoteMax: 500,
  deliveryContentMax: 4000,
  heroTitleMax: 40,
  heroSubtitleMax: 140,
  watermarkMax: 24,
  sectionTitleMax: 60,
  telegramUrlMax: 300,
  maxPrice: 100000,
  maxStock: 1000000,
  maxQuantityPerOrder: 100,
  maxSortOrder: 9999,
} as const;

export const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;
export const SLUG_PATTERN = /^[a-z0-9-]+$/;
export const SAFE_URL_PATTERN = /^https?:\/\/.+/i;

export interface LogCategory {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface LogProduct {
  id: string;
  title: string;
  cardLabel: string;
  subtitle: string;
  description: string;
  categoryId: string;
  categoryName: string;
  price: number;
  pricePrefix: LogPricePrefix;
  stock: number;
  soldCount: number;
  isHot: boolean;
  layoutStyle: LogLayoutStyle;
  accentColor: string;
  labelColor: string;
  imageUrl: string;
  badgeText: string;
  deliveryNote: string;
  sortOrder: number;
  active: boolean;
  lastOrderId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LogOrder {
  id: string;
  ownerId: string;
  ownerUsername: string;
  productId: string;
  productTitle: string;
  categoryName: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  status: LogOrderStatus;
  deliveryContent: string;
  deliveryNote: string;
  createdAt: string;
  updatedAt: string;
}

export interface LogsStoreConfig {
  heroTitle: string;
  heroSubtitle: string;
  watermarkPrefix: string;
  watermarkSuffix: string;
  hotSectionTitle: string;
  gridSectionTitle: string;
  telegramUrl: string;
  showFloatingSupport: boolean;
  showBackToTop: boolean;
  updatedAt: string;
}

export const DEFAULT_LOGS_STORE_CONFIG: LogsStoreConfig = {
  heroTitle: 'RULF.PRO',
  heroSubtitle: 'Providing high quality logs since 2022.',
  watermarkPrefix: 'rulf',
  watermarkSuffix: '.pro',
  hotSectionTitle: 'Hot Products',
  gridSectionTitle: 'Browse Catalog',
  telegramUrl: '',
  showFloatingSupport: true,
  showBackToTop: true,
  updatedAt: '',
};

export function slugifyCategoryName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, LOG_LIMITS.categorySlugMax);
}

export function formatLogPrice(price: number): string {
  const safe = Number.isFinite(price) ? Math.max(0, price) : 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function formatLogTileBadge(product: Pick<LogProduct, 'badgeText' | 'price' | 'pricePrefix' | 'stock'>): string {
  if (product.stock <= 0) return 'Sold out';
  const custom = product.badgeText.trim();
  if (custom) return custom;
  const formatted = formatLogPrice(product.price);
  return product.pricePrefix === 'from' ? `From ${formatted}` : formatted;
}

export function filterLogProducts(
  products: LogProduct[],
  filters: { search: string; categoryId: string; onlyActive?: boolean }
): LogProduct[] {
  const query = filters.search.trim().toLowerCase();
  const filtered = products.filter((item) => {
    if (filters.onlyActive !== false && !item.active) return false;
    if (filters.categoryId !== 'all' && item.categoryId !== filters.categoryId) {
      return false;
    }
    if (!query) return true;
    const haystack = [
      item.title,
      item.cardLabel,
      item.subtitle,
      item.description,
      item.categoryName,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  });

  return filtered.sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    if (a.isHot !== b.isHot) return a.isHot ? -1 : 1;
    return Date.parse(b.createdAt) - Date.parse(a.createdAt);
  });
}

export function validateLogCategoryInput(input: {
  name: string;
  sortOrder?: string | number;
}):
  | { valid: true; name: string; slug: string; sortOrder: number }
  | { valid: false; error: string } {
  const name = input.name.trim();
  if (!name) return { valid: false, error: 'Category name is required.' };
  if (name.length > LOG_LIMITS.categoryNameMax) {
    return {
      valid: false,
      error: `Category name must be ${LOG_LIMITS.categoryNameMax} characters or fewer.`,
    };
  }
  const slug = slugifyCategoryName(name);
  if (!slug || !SLUG_PATTERN.test(slug)) {
    return {
      valid: false,
      error: 'Category name must contain letters or numbers.',
    };
  }
  const parsedSort = Number(input.sortOrder ?? 0);
  const sortOrder = Number.isFinite(parsedSort)
    ? Math.max(0, Math.min(LOG_LIMITS.maxSortOrder, Math.round(parsedSort)))
    : 0;
  return { valid: true, name, slug, sortOrder };
}

export interface LogProductFormInput {
  title: string;
  cardLabel: string;
  subtitle: string;
  description: string;
  categoryId: string;
  categoryName: string;
  price: string | number;
  pricePrefix: LogPricePrefix;
  stock: string | number;
  isHot: boolean;
  layoutStyle: LogLayoutStyle;
  accentColor: string;
  labelColor: string;
  imageUrl: string;
  badgeText: string;
  deliveryNote: string;
  sortOrder: string | number;
  active: boolean;
}

export function validateLogProductInput(
  input: LogProductFormInput
):
  | { valid: true; data: Omit<LogProduct, 'id' | 'soldCount' | 'createdAt' | 'updatedAt' | 'lastOrderId'> }
  | { valid: false; error: string } {
  const title = input.title.trim();
  if (!title) return { valid: false, error: 'Product title is required.' };
  if (title.length > LOG_LIMITS.productTitleMax) {
    return {
      valid: false,
      error: `Product title must be ${LOG_LIMITS.productTitleMax} characters or fewer.`,
    };
  }

  const cardLabel = (input.cardLabel.trim() || title).slice(0, LOG_LIMITS.cardLabelMax);
  const subtitle = input.subtitle.trim().slice(0, LOG_LIMITS.subtitleMax);
  const description = input.description.trim().slice(0, LOG_LIMITS.descriptionMax);

  const categoryId = input.categoryId.trim() || 'general';
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(categoryId)) {
    return { valid: false, error: 'Please select a valid category.' };
  }
  const categoryName = (input.categoryName.trim() || 'General').slice(
    0,
    LOG_LIMITS.categoryNameMax
  );

  const rawPrice = Number(input.price);
  if (!Number.isFinite(rawPrice) || rawPrice <= 0 || rawPrice > LOG_LIMITS.maxPrice) {
    return {
      valid: false,
      error: `Price must be between $0.01 and ${formatLogPrice(LOG_LIMITS.maxPrice)}.`,
    };
  }
  const price = Number(rawPrice.toFixed(2));

  const rawStock = Number(input.stock);
  if (
    !Number.isFinite(rawStock) ||
    rawStock < 0 ||
    rawStock > LOG_LIMITS.maxStock
  ) {
    return {
      valid: false,
      error: `Stock must be a whole number between 0 and ${LOG_LIMITS.maxStock.toLocaleString()}.`,
    };
  }
  const stock = Math.floor(rawStock);

  const accentColor = input.accentColor.trim() || '#2563eb';
  if (!HEX_COLOR_PATTERN.test(accentColor)) {
    return {
      valid: false,
      error: 'Accent color must be a valid 6-digit hex color (e.g. #2563eb).',
    };
  }

  const labelColor = input.labelColor.trim() || '#ffffff';
  if (!HEX_COLOR_PATTERN.test(labelColor)) {
    return {
      valid: false,
      error: 'Label color must be a valid 6-digit hex color (e.g. #ffffff).',
    };
  }

  const imageUrl = input.imageUrl.trim();
  if (imageUrl.length > LOG_LIMITS.imageUrlMax) {
    return {
      valid: false,
      error: `Image URL must be ${LOG_LIMITS.imageUrlMax} characters or fewer.`,
    };
  }
  if (imageUrl && !SAFE_URL_PATTERN.test(imageUrl)) {
    return {
      valid: false,
      error: 'Image URL must start with https:// or http://.',
    };
  }

  const badgeText = input.badgeText.trim().slice(0, LOG_LIMITS.badgeTextMax);
  const deliveryNote = input.deliveryNote.trim().slice(0, LOG_LIMITS.deliveryNoteMax);

  const rawSort = Number(input.sortOrder ?? 0);
  const sortOrder = Number.isFinite(rawSort)
    ? Math.max(0, Math.min(LOG_LIMITS.maxSortOrder, Math.round(rawSort)))
    : 0;

  return {
    valid: true,
    data: {
      title,
      cardLabel,
      subtitle,
      description,
      categoryId,
      categoryName,
      price,
      pricePrefix: input.pricePrefix === 'from' ? 'from' : 'exact',
      stock,
      isHot: Boolean(input.isHot),
      layoutStyle: input.layoutStyle === 'tile' ? 'tile' : 'featured',
      accentColor: accentColor.toLowerCase(),
      labelColor: labelColor.toLowerCase(),
      imageUrl,
      badgeText,
      deliveryNote,
      sortOrder,
      active: Boolean(input.active),
    },
  };
}

export function validateLogsStoreConfigInput(
  input: Omit<LogsStoreConfig, 'updatedAt'>
):
  | { valid: true; data: Omit<LogsStoreConfig, 'updatedAt'> }
  | { valid: false; error: string } {
  const heroTitle = input.heroTitle.trim();
  if (!heroTitle || heroTitle.length > LOG_LIMITS.heroTitleMax) {
    return {
      valid: false,
      error: `Header title must be 1-${LOG_LIMITS.heroTitleMax} characters.`,
    };
  }
  const telegramUrl = input.telegramUrl.trim();
  if (telegramUrl && !SAFE_URL_PATTERN.test(telegramUrl)) {
    return {
      valid: false,
      error: 'Telegram URL must start with https:// or http://.',
    };
  }
  return {
    valid: true,
    data: {
      heroTitle,
      heroSubtitle: input.heroSubtitle.trim().slice(0, LOG_LIMITS.heroSubtitleMax),
      watermarkPrefix: input.watermarkPrefix.trim().slice(0, LOG_LIMITS.watermarkMax),
      watermarkSuffix: input.watermarkSuffix.trim().slice(0, LOG_LIMITS.watermarkMax),
      hotSectionTitle:
        input.hotSectionTitle.trim().slice(0, LOG_LIMITS.sectionTitleMax) ||
        'Hot Products',
      gridSectionTitle:
        input.gridSectionTitle.trim().slice(0, LOG_LIMITS.sectionTitleMax) ||
        'Browse Catalog',
      telegramUrl: telegramUrl.slice(0, LOG_LIMITS.telegramUrlMax),
      showFloatingSupport: Boolean(input.showFloatingSupport),
      showBackToTop: Boolean(input.showBackToTop),
    },
  };
}

export const STARTER_LOG_CATEGORIES = [
  { name: 'Featured Bundles', sortOrder: 1 },
  { name: 'Retail & Dining', sortOrder: 2 },
  { name: 'Email & Cloud', sortOrder: 3 },
  { name: 'Gaming & Media', sortOrder: 4 },
] as const;

export const STARTER_LOG_PRODUCTS: Array<
  Omit<LogProductFormInput, 'categoryId' | 'categoryName'> & { categorySlug: string }
> = [
  {
    categorySlug: 'featured-bundles',
    title: 'VIP Channel Bundle [NEW]',
    cardLabel: 'VIP ACCESS',
    subtitle: 'Priority updates and curated catalog drops delivered to your account.',
    description:
      'Includes instant queue placement, priority support ticket routing, and weekly restock alerts managed by rulf.pro admins.',
    price: 25.0,
    pricePrefix: 'exact',
    stock: 25,
    isHot: true,
    layoutStyle: 'featured',
    accentColor: '#2563eb',
    labelColor: '#f8fafc',
    imageUrl: '',
    badgeText: '',
    deliveryNote: 'An admin will deliver your bundle credentials inside My Orders.',
    sortOrder: 1,
    active: true,
  },
  {
    categorySlug: 'featured-bundles',
    title: 'Starter Fresh Pack [INSTANT]',
    cardLabel: 'STARTER',
    subtitle: 'Curated entry pack ideal for testing storefront fulfillment.',
    description:
      'Lightweight starter log package with verified formatting and full order history export support.',
    price: 2.5,
    pricePrefix: 'exact',
    stock: 100,
    isHot: true,
    layoutStyle: 'featured',
    accentColor: '#3b82f6',
    labelColor: '#60a5fa',
    imageUrl: '',
    badgeText: '',
    deliveryNote: 'Fulfillment details appear in your Log Orders table once processed.',
    sortOrder: 2,
    active: true,
  },
  {
    categorySlug: 'retail-dining',
    title: 'Dining Rewards Pack',
    cardLabel: 'Dining',
    subtitle: 'Structured dining loyalty log pack',
    description: 'Editable placeholder tile — customize title, color, image URL, and stock in Admin Panel.',
    price: 0.5,
    pricePrefix: 'from',
    stock: 60,
    isHot: false,
    layoutStyle: 'tile',
    accentColor: '#5d7128',
    labelColor: '#ffffff',
    imageUrl: '',
    badgeText: '',
    deliveryNote: 'Delivered via My Orders after admin fulfillment.',
    sortOrder: 3,
    active: true,
  },
  {
    categorySlug: 'retail-dining',
    title: 'Department Store Pack',
    cardLabel: 'Retail',
    subtitle: 'Department retail rewards catalog entry',
    description: 'Editable placeholder tile — customize title, color, image URL, and stock in Admin Panel.',
    price: 4.0,
    pricePrefix: 'from',
    stock: 30,
    isHot: false,
    layoutStyle: 'tile',
    accentColor: '#dc1e26',
    labelColor: '#ffffff',
    imageUrl: '',
    badgeText: '',
    deliveryNote: 'Delivered via My Orders after admin fulfillment.',
    sortOrder: 4,
    active: true,
  },
  {
    categorySlug: 'email-cloud',
    title: 'Inbox & Mail Logs',
    cardLabel: 'Mail',
    subtitle: 'Standard mailbox digest bundle',
    description: 'Editable placeholder tile — customize title, color, image URL, and stock in Admin Panel.',
    price: 1.25,
    pricePrefix: 'from',
    stock: 80,
    isHot: false,
    layoutStyle: 'tile',
    accentColor: '#8ecae6',
    labelColor: '#0f172a',
    imageUrl: '',
    badgeText: '',
    deliveryNote: 'Delivered via My Orders after admin fulfillment.',
    sortOrder: 5,
    active: true,
  },
  {
    categorySlug: 'gaming-media',
    title: 'Gaming Store Pack',
    cardLabel: 'Gaming',
    subtitle: 'Digital gaming pass and archive logs',
    description: 'Editable placeholder tile — customize title, color, image URL, and stock in Admin Panel.',
    price: 1.0,
    pricePrefix: 'from',
    stock: 50,
    isHot: false,
    layoutStyle: 'tile',
    accentColor: '#1f7a38',
    labelColor: '#ffffff',
    imageUrl: '',
    badgeText: '',
    deliveryNote: 'Delivered via My Orders after admin fulfillment.',
    sortOrder: 6,
    active: true,
  },
];

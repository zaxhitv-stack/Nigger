export type OrderStatus = 'Completed' | 'Pending' | 'Refunded';
export type RefundPolicy = 'Refundable' | 'Non-refundable';

export type OrderColumnId =
  | 'id'
  | 'baseName'
  | 'quantity'
  | 'bins'
  | 'pricePerCard'
  | 'totalAmount'
  | 'status'
  | 'createdAt'
  | 'actions';

export interface OrderColumnDefinition {
  id: OrderColumnId;
  menuLabel: string;
  headerLabel: string;
}

export const ORDER_COLUMNS: OrderColumnDefinition[] = [
  { id: 'id', menuLabel: 'Id', headerLabel: 'Order ID' },
  { id: 'baseName', menuLabel: 'BaseName', headerLabel: 'Base Name' },
  { id: 'quantity', menuLabel: 'Quantity', headerLabel: 'Quantity' },
  { id: 'bins', menuLabel: 'Bins', headerLabel: 'BINs' },
  { id: 'pricePerCard', menuLabel: 'PricePerCard', headerLabel: 'Price/Card' },
  { id: 'totalAmount', menuLabel: 'TotalAmount', headerLabel: 'Total Amount' },
  { id: 'status', menuLabel: 'Status', headerLabel: 'Status' },
  { id: 'createdAt', menuLabel: 'CreatedAt', headerLabel: 'Date' },
  { id: 'actions', menuLabel: 'Actions', headerLabel: 'Actions' },
];

export const DEFAULT_COLUMN_VISIBILITY: Record<OrderColumnId, boolean> = {
  id: true,
  baseName: true,
  quantity: true,
  bins: true,
  pricePerCard: true,
  totalAmount: true,
  status: true,
  createdAt: true,
  actions: true,
};

export interface PurchasedCard {
  cardNumber: string;
  cvv: string;
  expiry: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  bin: string;
  brand: string;
  type: string;
  level: string;
  issuer: string;
  country: string;
  ipAddress: string;
}

export interface CardOrder {
  id: string;
  ownerId: string;
  baseName: string;
  quantity: number;
  bins: string[];
  pricePerCard: number;
  totalAmount: number;
  status: OrderStatus;
  refundPolicy: RefundPolicy;
  cards: PurchasedCard[];
  createdAt: string;
}

export interface RefundCheckSummary {
  leftNow: number;
  usedToday: number;
  dailyLimit: number;
  usedThisMonth: number;
  monthlyLimit: number;
}

export const REFUND_CHECK_DAILY_LIMIT = 4;
export const REFUND_CHECK_MONTHLY_LIMIT = 30;

export function filterAndSortOrders(
  orders: CardOrder[],
  rawSearch: string
): CardOrder[] {
  const query = rawSearch.trim().toLowerCase();
  const filtered = query
    ? orders.filter((order) => {
        if (order.id.toLowerCase().includes(query)) return true;
        if (order.baseName.toLowerCase().includes(query)) return true;
        if (order.status.toLowerCase().includes(query)) return true;
        if (order.bins.some((bin) => bin.toLowerCase().includes(query))) {
          return true;
        }
        return false;
      })
    : [...orders];

  return filtered.sort((a, b) => {
    const diff = Date.parse(b.createdAt) - Date.parse(a.createdAt);
    if (Number.isFinite(diff) && diff !== 0) {
      return diff;
    }
    return b.id.localeCompare(a.id);
  });
}

export function computeRefundCheckSummary(
  checkIsoTimestamps: string[],
  nowMs: number = Date.now()
): RefundCheckSummary {
  const nowDate = new Date(nowMs);
  const utcYear = nowDate.getUTCFullYear();
  const utcMonth = nowDate.getUTCMonth();
  const utcDay = nowDate.getUTCDate();

  let usedToday = 0;
  let usedThisMonth = 0;

  for (const iso of checkIsoTimestamps) {
    const ts = Date.parse(iso);
    if (!Number.isFinite(ts)) continue;
    const d = new Date(ts);
    if (d.getUTCFullYear() === utcYear && d.getUTCMonth() === utcMonth) {
      usedThisMonth += 1;
      if (d.getUTCDate() === utcDay) {
        usedToday += 1;
      }
    }
  }

  const remainingToday = Math.max(0, REFUND_CHECK_DAILY_LIMIT - usedToday);
  const remainingMonth = Math.max(0, REFUND_CHECK_MONTHLY_LIMIT - usedThisMonth);
  const leftNow = Math.min(remainingToday, remainingMonth);

  return {
    leftNow,
    usedToday,
    dailyLimit: REFUND_CHECK_DAILY_LIMIT,
    usedThisMonth,
    monthlyLimit: REFUND_CHECK_MONTHLY_LIMIT,
  };
}

function formatCardLine(card: PurchasedCard): string {
  return [
    card.cardNumber,
    card.expiry,
    card.cvv,
    card.name,
    card.address,
    card.city,
    card.state,
    card.zip,
    card.country,
    card.phone,
    card.email,
    card.ipAddress,
    `${card.brand} ${card.type} ${card.level}`.trim(),
    card.issuer,
  ]
    .filter((part) => part !== '')
    .join(' | ');
}

export function formatOrdersExportText(orders: CardOrder[]): string {
  const lines: string[] = [];
  for (const order of orders) {
    if (order.cards.length === 0) continue;
    lines.push(`# Order ${order.id} (${order.baseName})`);
    for (const card of order.cards) {
      lines.push(formatCardLine(card));
    }
  }
  return lines.join('\n');
}

export function formatSingleOrderExportText(order: CardOrder): string {
  return formatOrdersExportText([order]);
}

export function truncateOrderId(id: string): string {
  if (id.length <= 12) return id;
  return `${id.slice(0, 8)}...`;
}

export type DepositMethod = 'crypto' | 'cashapp' | 'chime' | 'paypal';

export type DepositRequestStatus =
  | 'pending'
  | 'confirmed'
  | 'expired'
  | 'rejected';

export interface CryptoNetworkOption {
  id: string;
  label: string;
  payCurrency: string;
  shortLabel: string;
}

export interface CryptoCoinOption {
  id: string;
  symbol: string;
  name: string;
  badgeColor: string;
  networks: CryptoNetworkOption[];
}

export const CRYPTO_COINS: CryptoCoinOption[] = [
  {
    id: 'btc',
    symbol: 'BTC',
    name: 'Bitcoin (BTC)',
    badgeColor: '#f7931a',
    networks: [
      {
        id: 'btc-main',
        label: 'Bitcoin Network',
        payCurrency: 'btc',
        shortLabel: 'BTC',
      },
    ],
  },
  {
    id: 'ltc',
    symbol: 'LTC',
    name: 'Litecoin (LTC)',
    badgeColor: '#345d9d',
    networks: [
      {
        id: 'ltc-main',
        label: 'Litecoin Network',
        payCurrency: 'ltc',
        shortLabel: 'LTC',
      },
    ],
  },
  {
    id: 'eth',
    symbol: 'ETH',
    name: 'Ethereum (ETH)',
    badgeColor: '#627eea',
    networks: [
      {
        id: 'eth-erc20',
        label: 'Ethereum (ERC20)',
        payCurrency: 'eth',
        shortLabel: 'ETH',
      },
    ],
  },
  {
    id: 'usdt',
    symbol: 'USDT',
    name: 'Tether (USDT)',
    badgeColor: '#26a17b',
    networks: [
      {
        id: 'usdt-trc20',
        label: 'TRON (TRC20)',
        payCurrency: 'usdttrc20',
        shortLabel: 'TRC20',
      },
      {
        id: 'usdt-erc20',
        label: 'Ethereum (ERC20)',
        payCurrency: 'usdterc20',
        shortLabel: 'ERC20',
      },
      {
        id: 'usdt-bep20',
        label: 'BNB Smart Chain (BEP20)',
        payCurrency: 'usdtbsc',
        shortLabel: 'BEP20',
      },
      {
        id: 'usdt-sol',
        label: 'Solana (SPL)',
        payCurrency: 'usdtsol',
        shortLabel: 'SOL',
      },
    ],
  },
  {
    id: 'usdc',
    symbol: 'USDC',
    name: 'USD Coin (USDC)',
    badgeColor: '#2775ca',
    networks: [
      {
        id: 'usdc-erc20',
        label: 'Ethereum (ERC20)',
        payCurrency: 'usdcerc20',
        shortLabel: 'ERC20',
      },
      {
        id: 'usdc-sol',
        label: 'Solana (SPL)',
        payCurrency: 'usdcsol',
        shortLabel: 'SOL',
      },
    ],
  },
  {
    id: 'sol',
    symbol: 'SOL',
    name: 'Solana (SOL)',
    badgeColor: '#9945ff',
    networks: [
      {
        id: 'sol-main',
        label: 'Solana Network',
        payCurrency: 'sol',
        shortLabel: 'SOL',
      },
    ],
  },
  {
    id: 'trx',
    symbol: 'TRX',
    name: 'TRON (TRX)',
    badgeColor: '#ef0027',
    networks: [
      {
        id: 'trx-main',
        label: 'TRON Network',
        payCurrency: 'trx',
        shortLabel: 'TRX',
      },
    ],
  },
  {
    id: 'doge',
    symbol: 'DOGE',
    name: 'Dogecoin (DOGE)',
    badgeColor: '#c2a633',
    networks: [
      {
        id: 'doge-main',
        label: 'Dogecoin Network',
        payCurrency: 'doge',
        shortLabel: 'DOGE',
      },
    ],
  },
  {
    id: 'bch',
    symbol: 'BCH',
    name: 'Bitcoin Cash (BCH)',
    badgeColor: '#0ac18e',
    networks: [
      {
        id: 'bch-main',
        label: 'Bitcoin Cash Network',
        payCurrency: 'bch',
        shortLabel: 'BCH',
      },
    ],
  },
  {
    id: 'ton',
    symbol: 'TON',
    name: 'Toncoin (TON)',
    badgeColor: '#0098ea',
    networks: [
      {
        id: 'ton-main',
        label: 'TON Network',
        payCurrency: 'ton',
        shortLabel: 'TON',
      },
    ],
  },
];

export const ALLOWED_NOWPAYMENTS_CURRENCIES = new Set<string>(
  CRYPTO_COINS.flatMap((coin) => coin.networks.map((n) => n.payCurrency))
);

export const DEPOSIT_PRESET_AMOUNTS = [15, 20, 25, 50, 100] as const;
export const DEFAULT_MIN_DEPOSIT_USD = 15;
export const MAX_DEPOSIT_USD = 10000;
export const MANUAL_REQUEST_TTL_MINUTES = 60;

export const MANUAL_METHOD_LABELS: Record<
  Exclude<DepositMethod, 'crypto'>,
  string
> = {
  cashapp: 'Cash App',
  chime: 'Chime',
  paypal: 'PayPal',
};

export interface DepositRequestRecord {
  id: string;
  ownerId: string;
  username: string;
  method: DepositMethod;
  amount: number;
  status: DepositRequestStatus;
  noteCode: string;
  destination: string;
  coinSymbol: string;
  networkLabel: string;
  payCurrency: string;
  payAmount: number;
  payAddress: string;
  paymentId: string;
  gatewayStatus: string;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
}

export function findCoinById(coinId: string): CryptoCoinOption | undefined {
  return CRYPTO_COINS.find((c) => c.id === coinId);
}

export function findNetworkOption(
  coinId: string,
  networkId: string
): CryptoNetworkOption | undefined {
  return findCoinById(coinId)?.networks.find((n) => n.id === networkId);
}

export function generateDepositNoteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let code = '';
  for (let i = 0; i < bytes.length; i += 1) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return code;
}

export function isRequestExpired(record: DepositRequestRecord, nowMs = Date.now()): boolean {
  if (record.status !== 'pending') return false;
  const expMs = Date.parse(record.expiresAt);
  if (!Number.isFinite(expMs)) return false;
  return expMs <= nowMs;
}

export function effectiveRequestStatus(
  record: DepositRequestRecord,
  nowMs = Date.now()
): DepositRequestStatus {
  if (isRequestExpired(record, nowMs)) return 'expired';
  return record.status;
}

export function formatDepositExpiry(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '—';
  return new Date(ms).toLocaleString('en-US', {
    month: 'numeric',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function minutesRemaining(iso: string, nowMs = Date.now()): number {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 0;
  return Math.max(0, Math.ceil((ms - nowMs) / 60000));
}

export function validateDepositAmount(
  raw: string,
  minDeposit: number,
  maxDeposit = MAX_DEPOSIT_USD
): { valid: true; amount: number } | { valid: false; message: string } {
  const parsed = Number.parseFloat(raw);
  const safeMin = Math.max(1, Number.isFinite(minDeposit) ? minDeposit : DEFAULT_MIN_DEPOSIT_USD);
  if (!Number.isFinite(parsed)) {
    return { valid: false, message: 'Enter a valid deposit amount.' };
  }
  const rounded = Number(parsed.toFixed(2));
  if (rounded < safeMin) {
    return {
      valid: false,
      message: `Minimum deposit is $${safeMin.toFixed(2)}.`,
    };
  }
  if (rounded > maxDeposit) {
    return {
      valid: false,
      message: `Maximum deposit is $${maxDeposit.toLocaleString('en-US')}.`,
    };
  }
  return { valid: true, amount: rounded };
}

export function formatCryptoAmount(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '0';
  return amount.toFixed(8).replace(/\.?0+$/, '');
}

export function mapGatewayStatusLabel(status: string): string {
  switch (status.toLowerCase()) {
    case 'waiting':
      return 'Waiting for payment';
    case 'confirming':
      return 'Confirming on network';
    case 'confirmed':
      return 'Confirmed';
    case 'sending':
      return 'Processing';
    case 'partially_paid':
      return 'Partially paid';
    case 'finished':
      return 'Payment finished';
    case 'failed':
      return 'Failed';
    case 'refunded':
      return 'Refunded';
    case 'expired':
      return 'Expired';
    default:
      return status || 'Pending';
  }
}

export function buildPaymentQrUri(
  coinSymbol: string,
  address: string,
  payAmount: number
): string {
  const cleanAddr = address.trim();
  if (!cleanAddr) return '';
  const sym = coinSymbol.toUpperCase();
  if (sym === 'BTC') return `bitcoin:${cleanAddr}?amount=${formatCryptoAmount(payAmount)}`;
  if (sym === 'LTC') return `litecoin:${cleanAddr}?amount=${formatCryptoAmount(payAmount)}`;
  if (sym === 'DOGE') return `dogecoin:${cleanAddr}?amount=${formatCryptoAmount(payAmount)}`;
  return cleanAddr;
}

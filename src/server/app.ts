import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_PAY_CURRENCIES = new Set([
  'btc',
  'ltc',
  'eth',
  'usdttrc20',
  'usdterc20',
  'usdtbsc',
  'usdtsol',
  'usdcerc20',
  'usdcsol',
  'sol',
  'trx',
  'doge',
  'bch',
  'ton',
]);

const VERIFIED_ADMIN_EMAILS = new Set([
  'itsmvsic@gmail.com',
  'vexitaltvbusiness@gmail.com',
  'itsmvsic@users.rulf.fo',
  'ashhtentv@gmail.com',
  'ashhtentv@users.rulf.fo',
]);

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

function resolveFirebaseProjectId(): string {
  if (process.env.FIREBASE_PROJECT_ID?.trim()) {
    return process.env.FIREBASE_PROJECT_ID.trim();
  }
  if (process.env.VITE_FIREBASE_PROJECT_ID?.trim()) {
    return process.env.VITE_FIREBASE_PROJECT_ID.trim();
  }
  const searchDirs = [
    process.cwd(),
    __dirname,
    path.resolve(__dirname, '..'),
    path.resolve(__dirname, '../..'),
  ];
  for (const dir of searchDirs) {
    try {
      const cfgPath = path.resolve(dir, 'firebase-applet-config.json');
      if (fs.existsSync(cfgPath)) {
        const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
          projectId?: unknown;
        };
        if (typeof raw.projectId === 'string' && raw.projectId.trim()) {
          return raw.projectId.trim();
        }
      }
    } catch {
      // Continue search
    }
  }
  return 'gen-lang-client-0563569274';
}

const firebaseProjectId = resolveFirebaseProjectId();

let cachedCerts: { certs: Record<string, string>; expiresAt: number } = {
  certs: {},
  expiresAt: 0,
};

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < cachedCerts.expiresAt && Object.keys(cachedCerts.certs).length > 0) {
    return cachedCerts.certs;
  }
  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error('Unable to fetch token verification certificates.');
  }
  const data = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const match = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = match ? Math.min(3600, Math.max(60, Number(match[1]))) : 300;
  cachedCerts = { certs: data, expiresAt: now + maxAgeSec * 1000 };
  return data;
}

interface VerifiedAuthUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  isBootstrapAdmin: boolean;
}

function decodeBase64Url(input: string): Buffer {
  const padLen = (4 - (input.length % 4)) % 4;
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);
  return Buffer.from(normalized, 'base64');
}

async function verifyFirebaseBearerToken(req: Request): Promise<VerifiedAuthUser | null> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  if (!token || !firebaseProjectId) return null;

  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const [rawHeader, rawPayload, rawSig] = parts;
    const jwtHeader = JSON.parse(decodeBase64Url(rawHeader).toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    if (jwtHeader.alg !== 'RS256' || typeof jwtHeader.kid !== 'string') {
      return null;
    }

    const certs = await getGooglePublicCerts();
    const cert = certs[jwtHeader.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${rawHeader}.${rawPayload}`);
    verifier.end();
    const sigOk = verifier.verify(cert, decodeBase64Url(rawSig));
    if (!sigOk) return null;

    const payload = JSON.parse(decodeBase64Url(rawPayload).toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
      firebase?: { sign_in_provider?: string };
    };

    const nowSec = Math.floor(Date.now() / 1000);
    if (
      payload.aud !== firebaseProjectId ||
      payload.iss !== `https://securetoken.google.com/${firebaseProjectId}` ||
      typeof payload.sub !== 'string' ||
      !payload.sub ||
      payload.sub.length > 128 ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSec ||
      typeof payload.iat !== 'number' ||
      payload.iat > nowSec + 60 ||
      payload.firebase?.sign_in_provider === 'anonymous'
    ) {
      return null;
    }

    const email = typeof payload.email === 'string' ? payload.email.toLowerCase() : null;
    const emailVerified = payload.email_verified === true;
    const isDirectAdmin =
      email === 'itsmvsic@users.rulf.fo' ||
      email === 'itsmvsic@gmail.com' ||
      email === 'ashhtentv@users.rulf.fo' ||
      email === 'ashhtentv@gmail.com';
    return {
      uid: payload.sub,
      email,
      emailVerified,
      isBootstrapAdmin: Boolean(
        isDirectAdmin ||
        (email && emailVerified && VERIFIED_ADMIN_EMAILS.has(email))
      ),
    };
  } catch {
    return null;
  }
}

function getNowPaymentsBaseUrl(): string {
  return process.env.NOWPAYMENTS_SANDBOX === 'true'
    ? 'https://api-sandbox.nowpayments.io/v1'
    : 'https://api.nowpayments.io/v1';
}

function getNowPaymentsApiKey(): string {
  return (process.env.NOWPAYMENTS_API_KEY || '').trim();
}

function getNowPaymentsIpnSecret(): string {
  return (process.env.NOWPAYMENTS_IPN_SECRET || '').trim();
}

function sortObjectDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortObjectDeep);
  }
  if (value && typeof value === 'object') {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      sorted[key] = sortObjectDeep((value as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return value;
}

const verifiedIpnCache = new Map<
  string,
  { paymentStatus: string; actuallyPaid: number; updatedAt: number }
>();

function pruneIpnCache(): void {
  if (verifiedIpnCache.size <= 500) return;
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  for (const [key, val] of verifiedIpnCache.entries()) {
    if (val.updatedAt < cutoff) {
      verifiedIpnCache.delete(key);
    }
  }
}

function extractNowPaymentsError(payload: unknown, fallback: string): string {
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    if (typeof obj.message === 'string' && obj.message.trim()) {
      return obj.message.trim();
    }
    if (typeof obj.error === 'string' && obj.error.trim()) {
      return obj.error.trim();
    }
  }
  return fallback;
}

interface NormalizedBinInfo {
  bin: string;
  brand: string;
  type: string;
  level: string;
  issuer: string;
  country: string;
  source: 'handyapi' | 'binlist';
}

const binCache = new Map<
  string,
  { data: NormalizedBinInfo | null; expiresAt: number }
>();

function normalizeCountryCode(raw: string): string {
  const upper = raw.trim().toUpperCase();
  if (!upper) return '';
  if (upper === 'US' || upper === 'USA') return 'USA';
  if (upper === 'GB' || upper === 'GBR' || upper === 'UK') return 'UK';
  return upper.slice(0, 40);
}

function normalizeBrandName(raw: string): string {
  const upper = raw.trim().toUpperCase();
  if (!upper) return '';
  if (upper.includes('MASTER')) return 'MASTERCARD';
  if (upper.includes('AMERICAN EXPRESS') || upper === 'AMEX') return 'AMEX';
  if (upper.includes('VISA')) return 'VISA';
  if (upper.includes('DISCOVER')) return 'DISCOVER';
  if (upper.includes('DINERS')) return 'DINERS';
  if (upper.includes('JCB')) return 'JCB';
  if (upper.includes('UNION')) return 'UNIONPAY';
  if (upper.includes('MAESTRO')) return 'MAESTRO';
  if (upper.includes('MIR')) return 'MIR';
  return upper.slice(0, 40);
}

function normalizeCardType(raw: string): string {
  const upper = raw.trim().toUpperCase();
  if (!upper) return '';
  if (upper.includes('DEBIT')) return 'DEBIT';
  if (upper.includes('PREPAID')) return 'PREPAID';
  if (upper.includes('CHARGE')) return 'CHARGE';
  if (upper.includes('CREDIT')) return 'CREDIT';
  return upper.slice(0, 40);
}

function normalizeCardLevel(raw: string, brand: string): string {
  let cleaned = raw.trim().toUpperCase();
  if (!cleaned) return '';
  if (brand && cleaned.startsWith(`${brand} `)) {
    cleaned = cleaned.slice(brand.length).trim();
  }
  cleaned = cleaned.replace(/^\/+/, '').trim();
  if (!cleaned || cleaned === brand) return '';
  return cleaned.slice(0, 60);
}

function pruneBinCache(): void {
  if (binCache.size <= 5000) return;
  const now = Date.now();
  for (const [key, val] of binCache.entries()) {
    if (val.expiresAt <= now) {
      binCache.delete(key);
    }
  }
  if (binCache.size > 5000) {
    const oldest = Array.from(binCache.keys()).slice(0, binCache.size - 4000);
    for (const k of oldest) binCache.delete(k);
  }
}

async function lookupSingleBin(bin: string): Promise<NormalizedBinInfo | null> {
  const cached = binCache.get(bin);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  let result: NormalizedBinInfo | null = null;

  // Primary: data.handyapi.com/bin/{bin}
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`https://data.handyapi.com/bin/${bin}`, {
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (res.ok) {
      const data = (await res.json()) as {
        Status?: string;
        Scheme?: string;
        Type?: string;
        Issuer?: string;
        CardTier?: string;
        Country?: { A2?: string; A3?: string; Name?: string };
      };
      if (data?.Status === 'SUCCESS') {
        const brand = normalizeBrandName(data.Scheme || '');
        const type = normalizeCardType(data.Type || '');
        const level = normalizeCardLevel(data.CardTier || '', brand);
        const issuer = (data.Issuer || '').trim().slice(0, 160);
        const country = normalizeCountryCode(data.Country?.A2 || '');
        if (brand || type || country || issuer) {
          result = { bin, brand, type, level, issuer, country, source: 'handyapi' };
        }
      }
    }
  } catch {
    // Fall through to secondary provider
  }

  // Fallback: lookup.binlist.net/{bin}
  if (!result) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(`https://lookup.binlist.net/${bin}`, {
        headers: { 'Accept-Version': '3' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (res.ok) {
        const data = (await res.json()) as {
          scheme?: string;
          type?: string;
          brand?: string;
          country?: { alpha2?: string };
          bank?: { name?: string };
        };
        const brand = normalizeBrandName(data.scheme || '');
        const type = normalizeCardType(data.type || '');
        const level = normalizeCardLevel(data.brand || '', brand);
        const issuer = (data.bank?.name || '').trim().slice(0, 160);
        const country = normalizeCountryCode(data.country?.alpha2 || '');
        if (brand || type || country || issuer) {
          result = { bin, brand, type, level, issuer, country, source: 'binlist' };
        }
      }
    } catch {
      // Leave null
    }
  }

  pruneBinCache();
  binCache.set(bin, {
    data: result,
    expiresAt: Date.now() + (result ? 24 * 60 * 60 * 1000 : 10 * 60 * 1000),
  });
  return result;
}

const apiRouter = express.Router();

apiRouter.get('/health', (_req, res) => {
  res.json({ ok: true });
});

apiRouter.get('/nowpayments/config', (_req, res) => {
  res.json({
    configured: Boolean(getNowPaymentsApiKey()),
    sandbox: process.env.NOWPAYMENTS_SANDBOX === 'true',
    ipnConfigured: Boolean(getNowPaymentsIpnSecret()),
  });
});

apiRouter.post('/nowpayments/estimate', async (req: Request, res: Response) => {
  const apiKey = getNowPaymentsApiKey();
  if (!apiKey) {
    res.status(503).json({
      configured: false,
      error: 'NOWPayments API key is not configured yet.',
    });
    return;
  }

  const amount = Number(req.body?.amount);
  const payCurrency =
    typeof req.body?.payCurrency === 'string'
      ? req.body.payCurrency.trim().toLowerCase()
      : '';

  if (
    !Number.isFinite(amount) ||
    amount < 1 ||
    amount > 10000 ||
    !ALLOWED_PAY_CURRENCIES.has(payCurrency)
  ) {
    res.status(400).json({ error: 'Enter a valid amount and currency.' });
    return;
  }

  try {
    const url = new URL(`${getNowPaymentsBaseUrl()}/estimate`);
    url.searchParams.set('amount', amount.toFixed(2));
    url.searchParams.set('currency_from', 'usd');
    url.searchParams.set('currency_to', payCurrency);

    const npRes = await fetch(url.toString(), {
      headers: { 'x-api-key': apiKey },
    });
    const data = (await npRes.json().catch(() => null)) as Record<string, unknown> | null;
    if (!npRes.ok || !data) {
      res.status(502).json({
        error: extractNowPaymentsError(data, 'Unable to estimate crypto amount.'),
      });
      return;
    }

    res.json({
      estimatedAmount: Number(data.estimated_amount) || 0,
      currency: payCurrency,
    });
  } catch {
    res.status(502).json({ error: 'Unable to reach NOWPayments right now.' });
  }
});

apiRouter.post('/nowpayments/create-payment', async (req: Request, res: Response) => {
  const caller = await verifyFirebaseBearerToken(req);
  if (!caller) {
    res.status(401).json({ error: 'Please sign in to create a deposit invoice.' });
    return;
  }

  const apiKey = getNowPaymentsApiKey();
  if (!apiKey) {
    res.status(503).json({
      configured: false,
      error:
        'NOWPayments is not configured yet. Add NOWPAYMENTS_API_KEY in Settings → Secrets to enable live crypto invoices.',
    });
    return;
  }

  const amount = Number(req.body?.amount);
  const payCurrency =
    typeof req.body?.payCurrency === 'string'
      ? req.body.payCurrency.trim().toLowerCase()
      : '';
  const rawOrderDesc =
    typeof req.body?.orderDescription === 'string'
      ? req.body.orderDescription.trim().slice(0, 120)
      : 'rulf.pro wallet deposit';

  if (!Number.isFinite(amount) || amount < 1 || amount > 10000) {
    res.status(400).json({ error: 'Deposit amount must be between $1 and $10,000.' });
    return;
  }
  if (!ALLOWED_PAY_CURRENCIES.has(payCurrency)) {
    res.status(400).json({ error: 'Unsupported cryptocurrency or network.' });
    return;
  }

  const orderId = `${caller.uid}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const body: Record<string, unknown> = {
    price_amount: Number(amount.toFixed(2)),
    price_currency: 'usd',
    pay_currency: payCurrency,
    order_id: orderId,
    order_description: rawOrderDesc,
  };

  const appUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (appUrl.startsWith('https://')) {
    body.ipn_callback_url = `${appUrl}/api/nowpayments/ipn`;
  }

  try {
    const npRes = await fetch(`${getNowPaymentsBaseUrl()}/payment`, {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const data = (await npRes.json().catch(() => null)) as Record<string, unknown> | null;
    if (!npRes.ok || !data || !data.payment_id || !data.pay_address) {
      res.status(npRes.status >= 400 && npRes.status < 500 ? npRes.status : 502).json({
        error: extractNowPaymentsError(
          data,
          'NOWPayments could not create a deposit invoice right now.'
        ),
      });
      return;
    }

    const expirationRaw =
      typeof data.expiration_estimate_date === 'string' &&
      data.expiration_estimate_date.trim()
        ? data.expiration_estimate_date
        : new Date(Date.now() + 60 * 60 * 1000).toISOString();

    res.json({
      paymentId: String(data.payment_id),
      paymentStatus: String(data.payment_status || 'waiting'),
      payAddress: String(data.pay_address),
      payAmount: Number(data.pay_amount) || 0,
      payCurrency: String(data.pay_currency || payCurrency),
      priceAmount: Number(data.price_amount) || Number(amount.toFixed(2)),
      priceCurrency: 'usd',
      orderId,
      expirationEstimateDate: expirationRaw,
    });
  } catch {
    res.status(502).json({ error: 'Unable to reach NOWPayments API right now.' });
  }
});

apiRouter.get('/nowpayments/payment/:paymentId', async (req: Request, res: Response) => {
  const caller = await verifyFirebaseBearerToken(req);
  if (!caller) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const paymentId = String(req.params.paymentId || '').trim();
  if (!/^[0-9]{1,32}$/.test(paymentId)) {
    res.status(400).json({ error: 'Invalid payment ID.' });
    return;
  }

  const apiKey = getNowPaymentsApiKey();
  if (!apiKey) {
    res.status(503).json({
      configured: false,
      error: 'NOWPayments API key is not configured.',
    });
    return;
  }

  try {
    const npRes = await fetch(`${getNowPaymentsBaseUrl()}/payment/${paymentId}`, {
      headers: { 'x-api-key': apiKey },
    });
    const data = (await npRes.json().catch(() => null)) as Record<string, unknown> | null;
    if (!npRes.ok || !data) {
      res.status(502).json({
        error: extractNowPaymentsError(data, 'Unable to check payment status.'),
      });
      return;
    }

    const orderId = typeof data.order_id === 'string' ? data.order_id : '';
    const isOwner = orderId.startsWith(`${caller.uid}_`);
    const allowAdminHeader = req.headers['x-admin-check'] === 'true' && caller.isBootstrapAdmin;
    if (!isOwner && !allowAdminHeader) {
      res.status(403).json({ error: 'You do not have access to this invoice.' });
      return;
    }

    const cachedIpn = verifiedIpnCache.get(paymentId);
    const apiStatus = String(data.payment_status || 'waiting');
    const paymentStatus = cachedIpn?.paymentStatus || apiStatus;

    res.json({
      paymentId: String(data.payment_id || paymentId),
      paymentStatus,
      payAddress: String(data.pay_address || ''),
      payAmount: Number(data.pay_amount) || 0,
      actuallyPaid:
        typeof cachedIpn?.actuallyPaid === 'number'
          ? cachedIpn.actuallyPaid
          : Number(data.actually_paid) || 0,
      payCurrency: String(data.pay_currency || ''),
      priceAmount: Number(data.price_amount) || 0,
      updatedAt:
        typeof data.updated_at === 'string' ? data.updated_at : new Date().toISOString(),
    });
  } catch {
    res.status(502).json({ error: 'Unable to reach NOWPayments API right now.' });
  }
});

apiRouter.post('/nowpayments/ipn', (req: Request, res: Response) => {
  const ipnSecret = getNowPaymentsIpnSecret();
  if (!ipnSecret) {
    res.status(503).json({ error: 'IPN secret not configured.' });
    return;
  }

  const sigHeader = req.headers['x-nowpayments-sig'];
  if (typeof sigHeader !== 'string' || !/^[0-9a-fA-F]{128}$/.test(sigHeader.trim())) {
    res.status(401).json({ error: 'Missing or invalid signature.' });
    return;
  }

  const sortedBody = JSON.stringify(sortObjectDeep(req.body ?? {}));
  const computedHex = crypto
    .createHmac('sha512', ipnSecret)
    .update(sortedBody)
    .digest('hex');

  const sigBuf = Buffer.from(sigHeader.trim().toLowerCase(), 'hex');
  const compBuf = Buffer.from(computedHex.toLowerCase(), 'hex');
  if (sigBuf.length !== compBuf.length || !crypto.timingSafeEqual(sigBuf, compBuf)) {
    res.status(401).json({ error: 'Invalid IPN signature.' });
    return;
  }

  const paymentId = req.body?.payment_id != null ? String(req.body.payment_id) : '';
  const paymentStatus =
    typeof req.body?.payment_status === 'string' ? req.body.payment_status : '';
  const actuallyPaid = Number(req.body?.actually_paid) || 0;

  if (/^[0-9]{1,32}$/.test(paymentId) && paymentStatus) {
    pruneIpnCache();
    verifiedIpnCache.set(paymentId, {
      paymentStatus,
      actuallyPaid,
      updatedAt: Date.now(),
    });
  }

  res.status(200).json({ ok: true });
});

apiRouter.post('/bin/lookup', async (req: Request, res: Response) => {
  const caller = await verifyFirebaseBearerToken(req);
  if (!caller) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const rawBins = Array.isArray(req.body?.bins) ? req.body.bins : [];
  const uniqueBins: string[] = [];
  const seen = new Set<string>();
  for (const item of rawBins) {
    const cleaned = typeof item === 'string' ? item.replace(/\D/g, '').slice(0, 8) : '';
    if (/^\d{6,8}$/.test(cleaned) && !seen.has(cleaned)) {
      seen.add(cleaned);
      uniqueBins.push(cleaned);
      if (uniqueBins.length >= 50) break;
    }
  }

  if (uniqueBins.length === 0) {
    res.json({ results: {} });
    return;
  }

  const results: Record<string, NormalizedBinInfo> = {};
  const concurrency = 5;
  for (let i = 0; i < uniqueBins.length; i += concurrency) {
    const batch = uniqueBins.slice(i, i + concurrency);
    const settled = await Promise.all(batch.map((bin) => lookupSingleBin(bin)));
    for (let j = 0; j < batch.length; j += 1) {
      const info = settled[j];
      if (info) {
        results[batch[j]] = info;
      }
    }
  }

  res.json({ results });
});

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '32kb' }));

// Mount router under both `/api` and root `/` so it handles both
// standard path requests and stripped serverless path requests
app.use('/api', apiRouter);
app.use(apiRouter);

export default app;
export { app, apiRouter };

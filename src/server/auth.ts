import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { isDatabaseConfigured, query } from './db';

export const BOOTSTRAP_ADMIN_EMAILS = new Set([
  'itsmvsic@gmail.com',
  'vexitaltvbusiness@gmail.com',
  'itsmvsic@users.rulf.fo',
  'ashhtentv@gmail.com',
  'ashhtentv@users.rulf.fo',
]);

export const BOOTSTRAP_ADMIN_USERNAMES = new Set(['itsmvsic', 'ashhtentv']);

export interface AuthenticatedUser {
  id: string;
  username: string;
  email: string | null;
  isAdmin: boolean;
  twoFactorEnabled: boolean;
  createdAt: string;
  session: {
    rememberMe: boolean;
    expiresAt: string;
  };
}

export interface AuthedRequest extends Request {
  authUser?: AuthenticatedUser;
  authTokenHash?: string;
}

export function isBootstrapAdmin(username: string, email: string | null): boolean {
  if (BOOTSTRAP_ADMIN_USERNAMES.has(username.trim().toLowerCase())) {
    return true;
  }
  if (email && BOOTSTRAP_ADMIN_EMAILS.has(email.trim().toLowerCase())) {
    return true;
  }
  return false;
}

export function generateId(prefix = ''): string {
  const rand = crypto.randomBytes(12).toString('hex');
  return prefix ? `${prefix}_${rand}` : rand;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, salt, hashHex] = parts;
  if (!salt || !hashHex) {
    return false;
  }
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const storedBuf = Buffer.from(hashHex, 'hex');
    if (derived.length !== storedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(derived, storedBuf);
  } catch {
    return false;
  }
}

const EPHEMERAL_SESSION_KEY = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  const envSecret = (process.env.SESSION_SECRET || '').trim();
  return envSecret || EPHEMERAL_SESSION_KEY;
}

export function hashSessionToken(rawToken: string): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(rawToken)
    .digest('hex');
}

export async function createSessionForUser(
  userId: string,
  rememberMe: boolean
): Promise<{ token: string; expiresAt: string }> {
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(rawToken);
  const ttlMs = rememberMe ? 30 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
  const expiresAt = new Date(Date.now() + ttlMs).toISOString();

  await query(
    `INSERT INTO sessions (token_hash, user_id, remember_me, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [tokenHash, userId, Boolean(rememberMe), expiresAt]
  );

  // Best-effort cleanup of expired sessions
  void query(`DELETE FROM sessions WHERE expires_at <= NOW()`).catch(() => undefined);

  return { token: rawToken, expiresAt };
}

export async function revokeSessionByHash(tokenHash: string): Promise<void> {
  await query(`DELETE FROM sessions WHERE token_hash = $1`, [tokenHash]);
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return null;
  }
  const token = header.slice('Bearer '.length).trim();
  return token.length >= 16 && token.length <= 256 ? token : null;
}

export async function authenticateRequest(
  req: Request
): Promise<{ user: AuthenticatedUser; tokenHash: string } | null> {
  if (!isDatabaseConfigured()) {
    return null;
  }
  const rawToken = extractBearerToken(req);
  if (!rawToken) {
    return null;
  }
  const tokenHash = hashSessionToken(rawToken);

  const result = await query<{
    id: string;
    username: string;
    email: string | null;
    is_admin: boolean;
    two_factor_enabled: boolean;
    created_at: Date;
    remember_me: boolean;
    expires_at: Date;
  }>(
    `SELECT u.id, u.username, u.email, u.is_admin, u.two_factor_enabled, u.created_at,
            s.remember_me, s.expires_at
     FROM sessions s
     INNER JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > NOW()
     LIMIT 1`,
    [tokenHash]
  );

  const row = result.rows[0];
  if (!row) {
    return null;
  }

  return {
    tokenHash,
    user: {
      id: row.id,
      username: row.username,
      email: row.email,
      isAdmin: Boolean(row.is_admin) || isBootstrapAdmin(row.username, row.email),
      twoFactorEnabled: Boolean(row.two_factor_enabled),
      createdAt: new Date(row.created_at).toISOString(),
      session: {
        rememberMe: Boolean(row.remember_me),
        expiresAt: new Date(row.expires_at).toISOString(),
      },
    },
  };
}

export async function requireAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const auth = await authenticateRequest(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }
    req.authUser = auth.user;
    req.authTokenHash = auth.tokenHash;
    next();
  } catch (err) {
    console.error('Auth verification error:', err);
    res.status(503).json({ error: 'Unable to verify session right now.' });
  }
}

export async function requireAdmin(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const auth = await authenticateRequest(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!auth.user.isAdmin) {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }
    req.authUser = auth.user;
    req.authTokenHash = auth.tokenHash;
    next();
  } catch (err) {
    console.error('Admin verification error:', err);
    res.status(503).json({ error: 'Unable to verify admin privileges right now.' });
  }
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimitAuth(
  maxRequests: number,
  windowMs: number
): (req: Request, res: Response, next: NextFunction) => void {
  return (req, res, next) => {
    const now = Date.now();
    if (rateBuckets.size > 2000) {
      for (const [k, v] of rateBuckets.entries()) {
        if (v.resetAt <= now) rateBuckets.delete(k);
      }
    }
    const key = `${req.ip || 'unknown'}:${req.path}`;
    const existing = rateBuckets.get(key);
    if (!existing || existing.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (existing.count >= maxRequests) {
      res.status(429).json({
        error: 'Too many requests. Please wait a minute and try again.',
      });
      return;
    }
    existing.count += 1;
    next();
  };
}

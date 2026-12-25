import express, { type Response } from 'express';
import {
  deriveReferralCode,
  isValidReferralCodeFormat,
  normalizeReferralCode,
} from '../lib/referral';
import {
  normalizeEmail,
  normalizeUsername,
  validateConfirmPassword,
  validateEmail,
  validateIdentifier,
  validatePassword,
  validateUsername,
} from '../lib/validation';
import {
  createSessionForUser,
  generateId,
  hashPassword,
  isBootstrapAdmin,
  rateLimitAuth,
  requireAuth,
  revokeSessionByHash,
  verifyPassword,
  type AuthedRequest,
} from './auth';
import { query, requireDbConfigured, withTransaction } from './db';

const authRouter = express.Router();

const toIso = (value: unknown): string => {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string' && value.trim()) return value;
  return new Date().toISOString();
};

function mapAuthUserResponse(
  row: {
    id: string;
    username: string;
    email: string | null;
    is_admin: boolean;
    created_at: unknown;
  },
  session: { rememberMe: boolean; expiresAt: string }
) {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    isAdmin: Boolean(row.is_admin) || isBootstrapAdmin(row.username, row.email),
    createdAt: toIso(row.created_at),
    authSource: 'supabase' as const,
    session,
  };
}

function sendRouteError(res: Response, err: unknown, fallback: string): void {
  const code = (err as { code?: string } | null)?.code;
  if (code === 'DB_NOT_CONFIGURED') {
    res.status(503).json({
      code: 'DB_NOT_CONFIGURED',
      error:
        'Supabase database is not configured yet. Set DATABASE_URL in your environment variables.',
    });
    return;
  }
  console.error(fallback, err);
  res.status(500).json({ error: fallback });
}

authRouter.post(
  '/register',
  requireDbConfigured,
  rateLimitAuth(15, 60_000),
  async (req, res) => {
    const rawUsername = typeof req.body?.username === 'string' ? req.body.username : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const confirmPassword =
      typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';
    const acceptTerms = req.body?.acceptTerms === true;
    const rawReferralCode =
      typeof req.body?.referralCode === 'string' ? req.body.referralCode : '';

    const normalized = normalizeUsername(rawUsername);
    const uCheck = validateUsername(normalized);
    if (!uCheck.valid) {
      res.status(400).json({ error: uCheck.message });
      return;
    }
    const pCheck = validatePassword(password);
    if (!pCheck.valid) {
      res.status(400).json({ error: pCheck.message });
      return;
    }
    const cCheck = validateConfirmPassword(password, confirmPassword);
    if (!cCheck.valid) {
      res.status(400).json({ error: cCheck.message });
      return;
    }
    if (!acceptTerms) {
      res
        .status(400)
        .json({ error: 'You must accept the Terms of Service and Privacy Policy.' });
      return;
    }

    try {
      const existing = await query<{ id: string }>(
        `SELECT id FROM users WHERE LOWER(username) = LOWER($1) LIMIT 1`,
        [normalized]
      );
      if (existing.rows.length > 0) {
        res
          .status(409)
          .json({ error: 'That username is already taken. Try a different one.' });
        return;
      }

      const userId = generateId('usr');
      const passwordHash = hashPassword(password);
      const grantBootstrapAdmin = isBootstrapAdmin(normalized, null);

      const createdRow = await withTransaction(async (client) => {
        const userRes = await client.query<{
          id: string;
          username: string;
          email: string | null;
          is_admin: boolean;
          created_at: Date;
        }>(
          `INSERT INTO users (id, username, email, password_hash, is_admin)
           VALUES ($1, $2, NULL, $3, $4)
           RETURNING id, username, email, is_admin, created_at`,
          [userId, normalized, passwordHash, grantBootstrapAdmin]
        );

        await client.query(
          `INSERT INTO wallets (user_id, balance, is_vip) VALUES ($1, 0, FALSE)`,
          [userId]
        );

        // Assign referral code for the new user
        const baseRef = deriveReferralCode(userId);
        const candidates = [
          baseRef,
          `${baseRef}${userId.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4)}`.slice(0, 16),
        ];
        for (const candidate of candidates) {
          if (!isValidReferralCodeFormat(candidate)) continue;
          const inserted = await client.query(
            `INSERT INTO referral_codes (code, owner_id)
             VALUES ($1, $2)
             ON CONFLICT (code) DO NOTHING
             RETURNING code`,
            [candidate, userId]
          );
          if (inserted.rows.length > 0) break;
        }

        // Attach referral attribution if valid code provided
        if (rawReferralCode.trim()) {
          const cleanRef = normalizeReferralCode(rawReferralCode);
          if (isValidReferralCodeFormat(cleanRef)) {
            const refOwner = await client.query<{ owner_id: string }>(
              `SELECT owner_id FROM referral_codes WHERE code = $1 LIMIT 1`,
              [cleanRef]
            );
            const referrerId = refOwner.rows[0]?.owner_id;
            if (referrerId && referrerId !== userId) {
              await client.query(
                `INSERT INTO referrals (referred_id, referrer_id, referral_code, status, deposit_total, reward_total)
                 VALUES ($1, $2, $3, 'pending', 0, 0)
                 ON CONFLICT (referred_id) DO NOTHING`,
                [userId, referrerId, cleanRef]
              );
            }
          }
        }

        return userRes.rows[0];
      });

      const session = await createSessionForUser(createdRow.id, false);
      res.status(201).json({
        token: session.token,
        user: mapAuthUserResponse(createdRow, {
          rememberMe: false,
          expiresAt: session.expiresAt,
        }),
      });
    } catch (err) {
      const pgCode = (err as { code?: string; cause?: { code?: string } } | null)?.code
        || (err as { cause?: { code?: string } } | null)?.cause?.code;
      if (pgCode === '23505') {
        res
          .status(409)
          .json({ error: 'That username is already taken. Try a different one.' });
        return;
      }
      sendRouteError(res, err, 'Unable to create account right now.');
    }
  }
);

authRouter.post(
  '/login',
  requireDbConfigured,
  rateLimitAuth(20, 60_000),
  async (req, res) => {
    const identifier = typeof req.body?.identifier === 'string' ? req.body.identifier : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const rememberMe = req.body?.rememberMe === true;

    const idCheck = validateIdentifier(identifier);
    if (!idCheck.valid) {
      res.status(400).json({ error: idCheck.message });
      return;
    }
    if (!password) {
      res.status(400).json({ error: 'Enter your password.' });
      return;
    }

    const normalized = identifier.trim().toLowerCase();
    try {
      const result = await query<{
        id: string;
        username: string;
        email: string | null;
        password_hash: string;
        is_admin: boolean;
        created_at: Date;
      }>(
        normalized.includes('@')
          ? `SELECT id, username, email, password_hash, is_admin, created_at
             FROM users
             WHERE LOWER(email) = $1
             LIMIT 1`
          : `SELECT id, username, email, password_hash, is_admin, created_at
             FROM users
             WHERE LOWER(username) = $1
             LIMIT 1`,
        [normalized]
      );

      const userRow = result.rows[0];
      if (!userRow || !verifyPassword(password, userRow.password_hash)) {
        res.status(401).json({ error: 'Invalid username, email, or password.' });
        return;
      }

      const session = await createSessionForUser(userRow.id, rememberMe);
      res.json({
        token: session.token,
        user: mapAuthUserResponse(userRow, {
          rememberMe,
          expiresAt: session.expiresAt,
        }),
      });
    } catch (err) {
      sendRouteError(res, err, 'Unable to sign in right now.');
    }
  }
);

authRouter.post('/logout', requireDbConfigured, requireAuth, async (req: AuthedRequest, res) => {
  try {
    if (req.authTokenHash) {
      await revokeSessionByHash(req.authTokenHash);
    }
    res.json({ ok: true });
  } catch (err) {
    sendRouteError(res, err, 'Unable to sign out right now.');
  }
});

authRouter.get('/me', requireDbConfigured, requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  res.json({
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      isAdmin: user.isAdmin,
      createdAt: user.createdAt,
      authSource: 'supabase' as const,
      session: user.session,
    },
  });
});

authRouter.post(
  '/forgot-password',
  requireDbConfigured,
  rateLimitAuth(10, 60_000),
  (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email : '';
    const check = validateEmail(email);
    if (!check.valid) {
      res.status(400).json({ error: check.message });
      return;
    }
    // Always return non-enumerating message; outbound SMTP is not configured
    res.json({
      message:
        'If an account matches that email, contact support on Telegram with your username to complete a password reset.',
    });
  }
);

authRouter.post('/password', requireDbConfigured, requireAuth, async (req: AuthedRequest, res) => {
  const currentPassword =
    typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  const confirmPassword =
    typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

  if (!currentPassword) {
    res.status(400).json({ error: 'Enter your current password.' });
    return;
  }
  const pCheck = validatePassword(newPassword);
  if (!pCheck.valid) {
    res.status(400).json({ error: pCheck.message });
    return;
  }
  const cCheck = validateConfirmPassword(newPassword, confirmPassword);
  if (!cCheck.valid) {
    res.status(400).json({ error: cCheck.message });
    return;
  }

  try {
    const userRes = await query<{ password_hash: string }>(
      `SELECT password_hash FROM users WHERE id = $1 LIMIT 1`,
      [req.authUser!.id]
    );
    const row = userRes.rows[0];
    if (!row || !verifyPassword(currentPassword, row.password_hash)) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }

    const nextHash = hashPassword(newPassword);
    await query(
      `UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2`,
      [nextHash, req.authUser!.id]
    );
    // Invalidate other sessions for security while keeping the current session
    if (req.authTokenHash) {
      await query(
        `DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2`,
        [req.authUser!.id, req.authTokenHash]
      );
    }

    res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    sendRouteError(res, err, 'Unable to update password right now.');
  }
});

authRouter.get('/security', requireDbConfigured, requireAuth, async (req: AuthedRequest, res) => {
  try {
    const uid = req.authUser!.id;
    const [uRes, dRes] = await Promise.all([
      query<{ email: string | null; two_factor_enabled: boolean }>(
        `SELECT email, two_factor_enabled FROM users WHERE id = $1 LIMIT 1`,
        [uid]
      ),
      query<{ status: string; created_at: Date }>(
        `SELECT status, created_at FROM account_deletion_requests WHERE user_id = $1 LIMIT 1`,
        [uid]
      ),
    ]);

    const uRow = uRes.rows[0];
    const dRow = dRes.rows[0];
    const deletionStatus =
      dRow?.status === 'approved' || dRow?.status === 'rejected'
        ? dRow.status
        : dRow
          ? 'pending'
          : 'none';

    res.json({
      twoFactorEnabled: Boolean(uRow?.two_factor_enabled),
      email: uRow?.email ?? null,
      deletionRequestStatus: deletionStatus,
      deletionRequestedAt: dRow ? toIso(dRow.created_at) : null,
    });
  } catch (err) {
    sendRouteError(res, err, 'Unable to load account security settings.');
  }
});

authRouter.put('/email', requireDbConfigured, requireAuth, async (req: AuthedRequest, res) => {
  const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  let nextEmail: string | null = null;
  if (rawEmail) {
    const check = validateEmail(rawEmail);
    if (!check.valid) {
      res.status(400).json({ error: check.message });
      return;
    }
    nextEmail = normalizeEmail(rawEmail);
  }

  try {
    const result = await query<{
      id: string;
      username: string;
      email: string | null;
      created_at: Date;
      updated_at: Date;
    }>(
      `UPDATE users SET email = $1, updated_at = NOW() WHERE id = $2
       RETURNING id, username, email, created_at, updated_at`,
      [nextEmail, req.authUser!.id]
    );
    const row = result.rows[0];
    res.json({
      uid: row.id,
      username: row.username,
      email: row.email,
      createdAt: toIso(row.created_at),
      updatedAt: toIso(row.updated_at),
    });
  } catch (err) {
    const pgCode = (err as { code?: string; cause?: { code?: string } } | null)?.code
      || (err as { cause?: { code?: string } } | null)?.cause?.code;
    if (pgCode === '23505') {
      res.status(409).json({ error: 'That email address is already linked to another account.' });
      return;
    }
    sendRouteError(res, err, 'Unable to update email address.');
  }
});

authRouter.put('/2fa', requireDbConfigured, requireAuth, async (req: AuthedRequest, res) => {
  const enabled = req.body?.enabled === true;
  const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim() : undefined;

  let nextEmail: string | null | undefined = undefined;
  if (rawEmail !== undefined) {
    if (rawEmail) {
      const check = validateEmail(rawEmail);
      if (!check.valid) {
        res.status(400).json({ error: check.message });
        return;
      }
      nextEmail = normalizeEmail(rawEmail);
    } else if (enabled) {
      res.status(400).json({ error: 'Enter a valid email address to enable email 2FA.' });
      return;
    }
  }

  try {
    const uid = req.authUser!.id;
    const result =
      nextEmail !== undefined
        ? await query<{ two_factor_enabled: boolean; email: string | null }>(
            `UPDATE users SET two_factor_enabled = $1, email = $2, updated_at = NOW()
             WHERE id = $3
             RETURNING two_factor_enabled, email`,
            [enabled, nextEmail, uid]
          )
        : await query<{ two_factor_enabled: boolean; email: string | null }>(
            `UPDATE users SET two_factor_enabled = $1, updated_at = NOW()
             WHERE id = $2
             RETURNING two_factor_enabled, email`,
            [enabled, uid]
          );

    const row = result.rows[0];
    res.json({
      twoFactorEnabled: Boolean(row?.two_factor_enabled),
      email: row?.email ?? null,
    });
  } catch (err) {
    const pgCode = (err as { code?: string; cause?: { code?: string } } | null)?.code
      || (err as { cause?: { code?: string } } | null)?.cause?.code;
    if (pgCode === '23505') {
      res.status(409).json({ error: 'That email address is already linked to another account.' });
      return;
    }
    sendRouteError(res, err, 'Unable to update two-factor authentication.');
  }
});

authRouter.post(
  '/deletion-request',
  requireDbConfigured,
  requireAuth,
  async (req: AuthedRequest, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password) {
      res
        .status(400)
        .json({ error: 'Enter your password to confirm your deletion request.' });
      return;
    }

    try {
      const uid = req.authUser!.id;
      const uRes = await query<{ password_hash: string; username: string }>(
        `SELECT password_hash, username FROM users WHERE id = $1 LIMIT 1`,
        [uid]
      );
      const row = uRes.rows[0];
      if (!row || !verifyPassword(password, row.password_hash)) {
        res.status(400).json({ error: 'Password is incorrect.' });
        return;
      }

      await query(
        `INSERT INTO account_deletion_requests (user_id, username, status, created_at, updated_at)
         VALUES ($1, $2, 'pending', NOW(), NOW())
         ON CONFLICT (user_id) DO UPDATE
           SET status = 'pending', updated_at = NOW()`,
        [uid, row.username]
      );
      res.json({ ok: true });
    } catch (err) {
      sendRouteError(res, err, 'Unable to submit account deletion request.');
    }
  }
);

authRouter.delete(
  '/deletion-request',
  requireDbConfigured,
  requireAuth,
  async (req: AuthedRequest, res) => {
    try {
      await query(`DELETE FROM account_deletion_requests WHERE user_id = $1`, [
        req.authUser!.id,
      ]);
      res.json({ ok: true });
    } catch (err) {
      sendRouteError(res, err, 'Unable to cancel deletion request.');
    }
  }
);

authRouter.delete(
  '/account',
  requireDbConfigured,
  requireAuth,
  async (req: AuthedRequest, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password) {
      res.status(400).json({ error: 'Enter your password to confirm account deletion.' });
      return;
    }

    try {
      const uid = req.authUser!.id;
      const uRes = await query<{ password_hash: string }>(
        `SELECT password_hash FROM users WHERE id = $1 LIMIT 1`,
        [uid]
      );
      const row = uRes.rows[0];
      if (!row || !verifyPassword(password, row.password_hash)) {
        res.status(400).json({ error: 'Password is incorrect.' });
        return;
      }
      await query(`DELETE FROM users WHERE id = $1`, [uid]);
      res.json({ ok: true });
    } catch (err) {
      sendRouteError(res, err, 'Unable to delete account right now.');
    }
  }
);

export { authRouter };

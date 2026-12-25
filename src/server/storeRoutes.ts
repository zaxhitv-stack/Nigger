import express, { type Response } from 'express';
import { DEFAULT_SITE_SETTINGS, type PaymentMethodKey } from '../lib/admin';
import { DEFAULT_LOGS_STORE_CONFIG, LOG_LIMITS } from '../lib/buyLogs';
import {
  getRoleEligibility,
  validateApplicationMessage,
  validatePartnerChatMessage,
} from '../lib/partnerApplications';
import { validateRedeemCode } from '../lib/redeemCode';
import {
  deriveReferralCode,
  isValidReferralCodeFormat,
  summarizeReferrals,
} from '../lib/referral';
import {
  TICKET_RATE_LIMIT_PER_24H,
  validateTicketSubmission,
} from '../lib/tickets';
import { generateId, requireAuth, type AuthedRequest } from './auth';
import { query, requireDbConfigured, withTransaction } from './db';

const storeRouter = express.Router();

const toIso = (value: unknown): string => {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string' && value.trim()) return value;
  return new Date().toISOString();
};

const toNum = (value: unknown, fallback = 0): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function sendErr(res: Response, err: unknown, fallback: string): void {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  if ((err as { code?: string } | null)?.code === 'DB_NOT_CONFIGURED') {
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

/* -------------------------------------------------------------------------- */
/* Public / Authenticated Storefront Settings & Announcements                 */
/* -------------------------------------------------------------------------- */

function mergeSiteSettings(value: unknown, updatedAt?: unknown) {
  const obj = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const rawPm =
    obj.paymentMethods && typeof obj.paymentMethods === 'object'
      ? (obj.paymentMethods as Record<string, unknown>)
      : {};
  const rawFv =
    obj.featureVisibility && typeof obj.featureVisibility === 'object'
      ? (obj.featureVisibility as Record<string, unknown>)
      : {};

  const paymentMethods = (
    Object.keys(DEFAULT_SITE_SETTINGS.paymentMethods) as PaymentMethodKey[]
  ).reduce(
    (acc, key) => {
      const fallback = DEFAULT_SITE_SETTINGS.paymentMethods[key];
      const item =
        rawPm[key] && typeof rawPm[key] === 'object'
          ? (rawPm[key] as Record<string, unknown>)
          : {};
      acc[key] = {
        enabled: typeof item.enabled === 'boolean' ? item.enabled : fallback.enabled,
        handle: typeof item.handle === 'string' ? item.handle.slice(0, 120) : '',
        minDeposit:
          typeof item.minDeposit === 'number' && Number.isFinite(item.minDeposit)
            ? Math.max(0, item.minDeposit)
            : fallback.minDeposit,
        feePercent:
          typeof item.feePercent === 'number' && Number.isFinite(item.feePercent)
            ? Math.max(0, Math.min(100, item.feePercent))
            : fallback.feePercent,
      };
      return acc;
    },
    {} as typeof DEFAULT_SITE_SETTINGS.paymentMethods
  );

  const fvKeys = Object.keys(
    DEFAULT_SITE_SETTINGS.featureVisibility
  ) as Array<keyof typeof DEFAULT_SITE_SETTINGS.featureVisibility>;
  const featureVisibility = fvKeys.reduce((acc, key) => {
    acc[key] =
      typeof rawFv[key] === 'boolean'
        ? (rawFv[key] as boolean)
        : DEFAULT_SITE_SETTINGS.featureVisibility[key];
    return acc;
  }, {} as typeof DEFAULT_SITE_SETTINGS.featureVisibility);

  return {
    paymentMethods,
    featureVisibility,
    updatedAt: toIso(updatedAt),
  };
}

storeRouter.get('/settings/public', requireDbConfigured, async (_req, res) => {
  try {
    const result = await query<{ value: unknown; updated_at: Date }>(
      `SELECT value, updated_at FROM site_settings WHERE key = 'config' LIMIT 1`
    );
    const row = result.rows[0];
    if (!row) {
      res.json(DEFAULT_SITE_SETTINGS);
      return;
    }
    res.json(mergeSiteSettings(row.value, row.updated_at));
  } catch (err) {
    sendErr(res, err, 'Unable to load payment settings.');
  }
});

storeRouter.get('/announcements/active', requireDbConfigured, async (_req, res) => {
  try {
    const result = await query(
      `SELECT id, message, link, banner_color, active, created_at, updated_at
       FROM announcements
       WHERE active = TRUE
       ORDER BY created_at DESC
       LIMIT 25`
    );
    res.json(
      result.rows.map((r) => ({
        id: r.id,
        message: String(r.message ?? ''),
        link: String(r.link ?? ''),
        bannerColor: /^#[0-9a-fA-F]{6}$/.test(String(r.banner_color ?? ''))
          ? String(r.banner_color)
          : '#be123c',
        active: Boolean(r.active),
        createdAt: toIso(r.created_at),
        updatedAt: toIso(r.updated_at),
      }))
    );
  } catch (err) {
    sendErr(res, err, 'Unable to load announcements.');
  }
});

/* -------------------------------------------------------------------------- */
/* Wallet, Leaderboard & Redeem Codes                                         */
/* -------------------------------------------------------------------------- */

storeRouter.get('/wallet', requireDbConfigured, requireAuth, async (req: AuthedRequest, res) => {
  try {
    const uid = req.authUser!.id;
    const result = await query<{ balance: string; is_vip: boolean }>(
      `SELECT balance, is_vip FROM wallets WHERE user_id = $1 LIMIT 1`,
      [uid]
    );
    if (!result.rows[0]) {
      await query(
        `INSERT INTO wallets (user_id, balance, is_vip) VALUES ($1, 0, FALSE)
         ON CONFLICT (user_id) DO NOTHING`,
        [uid]
      );
      res.json({ balance: 0, isVip: false });
      return;
    }
    res.json({
      balance: toNum(result.rows[0].balance, 0),
      isVip: Boolean(result.rows[0].is_vip),
    });
  } catch (err) {
    sendErr(res, err, 'Unable to load wallet balance.');
  }
});

storeRouter.get('/leaderboard', requireDbConfigured, requireAuth, async (req, res) => {
  const weekStart = typeof req.query.weekStart === 'string' ? req.query.weekStart.trim() : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) {
    res.json([]);
    return;
  }
  try {
    const result = await query(
      `SELECT user_display, weekly_deposits, is_vip
       FROM weekly_leaderboard
       WHERE week_start = $1
       ORDER BY weekly_deposits DESC
       LIMIT 50`,
      [weekStart]
    );
    res.json(
      result.rows.map((r) => ({
        userDisplay: String(r.user_display || '***'),
        weeklyDeposits: toNum(r.weekly_deposits, 0),
        isVip: Boolean(r.is_vip),
      }))
    );
  } catch (err) {
    sendErr(res, err, 'Unable to load leaderboard.');
  }
});

storeRouter.post(
  '/redeem-codes/claim',
  requireDbConfigured,
  requireAuth,
  async (req: AuthedRequest, res) => {
    const rawCode = typeof req.body?.code === 'string' ? req.body.code : '';
    const check = validateRedeemCode(rawCode);
    if (!check.valid) {
      res.status(400).json({ error: check.message });
      return;
    }

    try {
      const uid = req.authUser!.id;
      const outcome = await withTransaction(async (client) => {
        const codeRes = await client.query<{
          code: string;
          amount: string;
          redeemed_by: string | null;
        }>(
          `SELECT code, amount, redeemed_by FROM redeem_codes WHERE code = $1 FOR UPDATE`,
          [check.normalized]
        );
        const codeRow = codeRes.rows[0];
        if (!codeRow) {
          throw new HttpError(404, 'Invalid or expired redeem code.');
        }
        if (codeRow.redeemed_by) {
          throw new HttpError(409, 'This code has already been redeemed.');
        }
        const credit = toNum(codeRow.amount, 0);
        if (credit <= 0) {
          throw new HttpError(400, 'Invalid or expired redeem code.');
        }

        await client.query(
          `UPDATE redeem_codes SET redeemed_by = $1, redeemed_at = NOW() WHERE code = $2`,
          [uid, check.normalized]
        );

        const walletRes = await client.query<{ balance: string }>(
          `INSERT INTO wallets (user_id, balance, is_vip, last_redeem_code, updated_at)
           VALUES ($1, $2, FALSE, $3, NOW())
           ON CONFLICT (user_id) DO UPDATE
             SET balance = ROUND((wallets.balance + $2)::numeric, 2),
                 last_redeem_code = $3,
                 updated_at = NOW()
           RETURNING balance`,
          [uid, credit, check.normalized]
        );

        return {
          code: check.normalized,
          amount: credit,
          nextBalance: toNum(walletRes.rows[0]?.balance, credit),
        };
      });
      res.json(outcome);
    } catch (err) {
      sendErr(res, err, 'Unable to redeem code right now.');
    }
  }
);

/* -------------------------------------------------------------------------- */
/* Referrals                                                                  */
/* -------------------------------------------------------------------------- */

storeRouter.get('/referrals', requireDbConfigured, requireAuth, async (req: AuthedRequest, res) => {
  try {
    const uid = req.authUser!.id;
    let codeRes = await query<{ code: string }>(
      `SELECT code FROM referral_codes WHERE owner_id = $1 LIMIT 1`,
      [uid]
    );
    let referralCode = codeRes.rows[0]?.code ?? '';
    if (!referralCode) {
      const baseCode = deriveReferralCode(uid);
      const candidates = [
        baseCode,
        `${baseCode}${uid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4)}`.slice(0, 16),
      ];
      for (const candidate of candidates) {
        if (!isValidReferralCodeFormat(candidate)) continue;
        const ins = await query<{ code: string }>(
          `INSERT INTO referral_codes (code, owner_id)
           VALUES ($1, $2)
           ON CONFLICT (code) DO NOTHING
           RETURNING code`,
          [candidate, uid]
        );
        if (ins.rows[0]) {
          referralCode = ins.rows[0].code;
          break;
        }
      }
      if (!referralCode) {
        codeRes = await query<{ code: string }>(
          `SELECT code FROM referral_codes WHERE owner_id = $1 LIMIT 1`,
          [uid]
        );
        referralCode = codeRes.rows[0]?.code || baseCode;
      }
    }

    const refsRes = await query(
      `SELECT referred_id, referrer_id, referral_code, status, deposit_total, reward_total, created_at
       FROM referrals
       WHERE referrer_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [uid]
    );
    const records = refsRes.rows.map((r) => ({
      id: String(r.referred_id),
      referrerId: String(r.referrer_id),
      referredId: String(r.referred_id),
      referralCode: String(r.referral_code || referralCode),
      status: r.status === 'paid' ? ('paid' as const) : ('pending' as const),
      depositTotal: toNum(r.deposit_total, 0),
      rewardTotal: toNum(r.reward_total, 0),
      createdAt: toIso(r.created_at),
    }));

    res.json({
      referralCode,
      records,
      summary: summarizeReferrals(records),
    });
  } catch (err) {
    sendErr(res, err, 'Unable to load referral data.');
  }
});

/* -------------------------------------------------------------------------- */
/* Tickets                                                                    */
/* -------------------------------------------------------------------------- */

function mapTicketRow(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    ownerId: String(r.owner_id),
    subject: String(r.subject ?? ''),
    issueType: String(r.issue_type || 'Other'),
    relatedPurchase: String(r.related_purchase || 'None'),
    orderRef: String(r.order_ref ?? ''),
    status: r.status === 'closed' ? ('closed' as const) : ('open' as const),
    messageCount: toNum(r.message_count, 1),
    proofNames: Array.isArray(r.proof_names)
      ? r.proof_names.filter((x): x is string => typeof x === 'string')
      : [],
    createdAt: toIso(r.created_at),
    updatedAt: toIso(r.updated_at),
    closedAt: r.closed_at ? toIso(r.closed_at) : null,
  };
}

storeRouter.get('/tickets', requireDbConfigured, requireAuth, async (req: AuthedRequest, res) => {
  try {
    const result = await query(
      `SELECT * FROM tickets WHERE owner_id = $1 ORDER BY updated_at DESC LIMIT 50`,
      [req.authUser!.id]
    );
    res.json(result.rows.map((r) => mapTicketRow(r)));
  } catch (err) {
    sendErr(res, err, 'Unable to load support tickets.');
  }
});

storeRouter.post('/tickets', requireDbConfigured, requireAuth, async (req: AuthedRequest, res) => {
  const subject = typeof req.body?.subject === 'string' ? req.body.subject : '';
  const message = typeof req.body?.message === 'string' ? req.body.message : '';
  const issueType = typeof req.body?.issueType === 'string' ? req.body.issueType.slice(0, 60) : 'Other';
  const relatedPurchase =
    typeof req.body?.relatedPurchase === 'string' ? req.body.relatedPurchase.slice(0, 40) : 'None';
  const orderRef =
    relatedPurchase === 'None' || typeof req.body?.orderRef !== 'string'
      ? ''
      : req.body.orderRef.trim().slice(0, 160);
  const proofNames = Array.isArray(req.body?.proofNames)
    ? req.body.proofNames
        .slice(0, 3)
        .filter((x: unknown): x is string => typeof x === 'string')
        .map((x: string) => x.trim().slice(0, 120))
        .filter(Boolean)
    : [];

  const check = validateTicketSubmission({ subject, message });
  if (!check.valid) {
    res.status(400).json({ error: check.message });
    return;
  }

  try {
    const uid = req.authUser!.id;
    const recentRes = await query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM tickets
       WHERE owner_id = $1 AND created_at > NOW() - INTERVAL '24 hours'`,
      [uid]
    );
    if (toNum(recentRes.rows[0]?.cnt, 0) >= TICKET_RATE_LIMIT_PER_24H) {
      res
        .status(429)
        .json({ error: 'You have reached the limit of 5 support tickets in 24 hours.' });
      return;
    }

    const ticketId = generateId('tkt');
    const ticket = await withTransaction(async (client) => {
      const ins = await client.query(
        `INSERT INTO tickets (id, owner_id, subject, issue_type, related_purchase, order_ref, status, message_count, proof_names)
         VALUES ($1, $2, $3, $4, $5, $6, 'open', 2, $7::jsonb)
         RETURNING *`,
        [ticketId, uid, subject.trim(), issueType, relatedPurchase, orderRef, JSON.stringify(proofNames)]
      );
      await client.query(
        `INSERT INTO ticket_messages (id, ticket_id, owner_id, sender_role, body)
         VALUES ($1, $2, $3, 'user', $4)`,
        [generateId('msg'), ticketId, uid, message.trim()]
      );
      await client.query(
        `INSERT INTO ticket_messages (id, ticket_id, owner_id, sender_role, body)
         VALUES ($1, $2, $3, 'system', $4)`,
        [
          generateId('msg'),
          ticketId,
          uid,
          'This is an automated reply. You will receive an actual reply within 12 hours or so.',
        ]
      );
      return ins.rows[0];
    });
    res.status(201).json(mapTicketRow(ticket));
  } catch (err) {
    sendErr(res, err, 'Unable to create support ticket.');
  }
});

storeRouter.get(
  '/tickets/:id/messages',
  requireDbConfigured,
  requireAuth,
  async (req: AuthedRequest, res) => {
    const ticketId = String(req.params.id || '');
    try {
      const ownerRes = await query<{ owner_id: string }>(
        `SELECT owner_id FROM tickets WHERE id = $1 LIMIT 1`,
        [ticketId]
      );
      const tRow = ownerRes.rows[0];
      if (!tRow) {
        res.status(404).json({ error: 'Ticket not found.' });
        return;
      }
      if (tRow.owner_id !== req.authUser!.id && !req.authUser!.isAdmin) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }

      const msgRes = await query(
        `SELECT id, owner_id, sender_role, body, created_at
         FROM ticket_messages
         WHERE ticket_id = $1
         ORDER BY created_at ASC, id ASC
         LIMIT 100`,
        [ticketId]
      );
      res.json(
        msgRes.rows.map((m) => ({
          id: String(m.id),
          ownerId: String(m.owner_id),
          senderRole:
            m.sender_role === 'admin' || m.sender_role === 'system'
              ? m.sender_role
              : 'user',
          body: String(m.body ?? ''),
          createdAt: toIso(m.created_at),
        }))
      );
    } catch (err) {
      sendErr(res, err, 'Unable to load ticket messages.');
    }
  }
);

storeRouter.post(
  '/tickets/:id/messages',
  requireDbConfigured,
  requireAuth,
  async (req: AuthedRequest, res) => {
    const ticketId = String(req.params.id || '');
    const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    if (!body) {
      res.status(400).json({ error: 'Enter a message before sending.' });
      return;
    }
    if (body.length > 2000) {
      res.status(400).json({ error: 'Message must be at most 2000 characters.' });
      return;
    }

    try {
      const uid = req.authUser!.id;
      const updated = await withTransaction(async (client) => {
        const tRes = await client.query(
          `SELECT * FROM tickets WHERE id = $1 FOR UPDATE`,
          [ticketId]
        );
        const tRow = tRes.rows[0];
        if (!tRow) throw new HttpError(404, 'Ticket not found.');
        if (tRow.owner_id !== uid && !req.authUser!.isAdmin) {
          throw new HttpError(403, 'Access denied.');
        }
        if (tRow.status !== 'open') {
          throw new HttpError(400, 'This ticket is closed.');
        }

        await client.query(
          `INSERT INTO ticket_messages (id, ticket_id, owner_id, sender_role, body)
           VALUES ($1, $2, $3, 'user', $4)`,
          [generateId('msg'), ticketId, uid, body]
        );
        const uRes = await client.query(
          `UPDATE tickets SET message_count = message_count + 1, updated_at = NOW()
           WHERE id = $1 RETURNING *`,
          [ticketId]
        );
        return uRes.rows[0];
      });
      res.json(mapTicketRow(updated));
    } catch (err) {
      sendErr(res, err, 'Unable to send ticket reply.');
    }
  }
);

storeRouter.post(
  '/tickets/:id/close',
  requireDbConfigured,
  requireAuth,
  async (req: AuthedRequest, res) => {
    const ticketId = String(req.params.id || '');
    try {
      const tRes = await query<{ owner_id: string }>(
        `SELECT owner_id FROM tickets WHERE id = $1 LIMIT 1`,
        [ticketId]
      );
      if (!tRes.rows[0]) {
        res.status(404).json({ error: 'Ticket not found.' });
        return;
      }
      if (tRes.rows[0].owner_id !== req.authUser!.id && !req.authUser!.isAdmin) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }
      const updated = await query(
        `UPDATE tickets SET status = 'closed', closed_at = NOW(), updated_at = NOW()
         WHERE id = $1 RETURNING *`,
        [ticketId]
      );
      res.json(mapTicketRow(updated.rows[0]));
    } catch (err) {
      sendErr(res, err, 'Unable to close ticket.');
    }
  }
);

/* -------------------------------------------------------------------------- */
/* Partner Applications                                                       */
/* -------------------------------------------------------------------------- */

function mapPartnerAppRow(r: Record<string, unknown>) {
  const status: 'pending' | 'approved' | 'rejected' =
    r.status === 'approved' || r.status === 'rejected' ? r.status : 'pending';
  return {
    id: String(r.id),
    ownerId: String(r.owner_id),
    role: r.role === 'reseller' ? ('reseller' as const) : ('seller' as const),
    status,
    message: String(r.message ?? ''),
    messageCount: toNum(r.message_count, 0),
    createdAt: toIso(r.created_at),
    updatedAt: toIso(r.updated_at),
  };
}

storeRouter.get(
  '/partner-applications',
  requireDbConfigured,
  requireAuth,
  async (req: AuthedRequest, res) => {
    try {
      const result = await query(
        `SELECT * FROM partner_applications WHERE owner_id = $1 ORDER BY updated_at DESC LIMIT 50`,
        [req.authUser!.id]
      );
      res.json(result.rows.map((r) => mapPartnerAppRow(r)));
    } catch (err) {
      sendErr(res, err, 'Unable to load partner applications.');
    }
  }
);

storeRouter.post(
  '/partner-applications',
  requireDbConfigured,
  requireAuth,
  async (req: AuthedRequest, res) => {
    const role = req.body?.role === 'reseller' ? 'reseller' : 'seller';
    const message = typeof req.body?.message === 'string' ? req.body.message : '';
    const msgCheck = validateApplicationMessage(message);
    if (!msgCheck.valid) {
      res.status(400).json({ error: msgCheck.message });
      return;
    }

    try {
      const uid = req.authUser!.id;
      const existingRes = await query(
        `SELECT * FROM partner_applications WHERE owner_id = $1 ORDER BY updated_at DESC LIMIT 50`,
        [uid]
      );
      const existing = existingRes.rows.map((r) => mapPartnerAppRow(r));
      const eligibility = getRoleEligibility(existing, role);
      if (!eligibility.allowed) {
        res.status(409).json({
          error:
            eligibility.blockedReason ??
            `You already have an active ${role} application.`,
        });
        return;
      }

      const ins = await query(
        `INSERT INTO partner_applications (id, owner_id, role, status, message, message_count)
         VALUES ($1, $2, $3, 'pending', $4, 0)
         RETURNING *`,
        [generateId('app'), uid, role, msgCheck.normalized]
      );
      res.status(201).json(mapPartnerAppRow(ins.rows[0]));
    } catch (err) {
      sendErr(res, err, 'Unable to submit partner application.');
    }
  }
);

storeRouter.get(
  '/partner-applications/:id/messages',
  requireDbConfigured,
  requireAuth,
  async (req: AuthedRequest, res) => {
    const appId = String(req.params.id || '');
    try {
      const appRes = await query<{ owner_id: string }>(
        `SELECT owner_id FROM partner_applications WHERE id = $1 LIMIT 1`,
        [appId]
      );
      const appRow = appRes.rows[0];
      if (!appRow) {
        res.status(404).json({ error: 'Application not found.' });
        return;
      }
      if (appRow.owner_id !== req.authUser!.id && !req.authUser!.isAdmin) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }
      const msgRes = await query(
        `SELECT id, owner_id, sender_role, body, attachment_names, created_at
         FROM partner_application_messages
         WHERE application_id = $1
         ORDER BY created_at ASC, id ASC
         LIMIT 100`,
        [appId]
      );
      res.json(
        msgRes.rows.map((m) => ({
          id: String(m.id),
          ownerId: String(m.owner_id),
          senderRole: m.sender_role === 'admin' ? ('admin' as const) : ('user' as const),
          body: String(m.body ?? ''),
          attachmentNames: Array.isArray(m.attachment_names)
            ? m.attachment_names.filter((x): x is string => typeof x === 'string')
            : [],
          createdAt: toIso(m.created_at),
        }))
      );
    } catch (err) {
      sendErr(res, err, 'Unable to load application messages.');
    }
  }
);

storeRouter.post(
  '/partner-applications/:id/messages',
  requireDbConfigured,
  requireAuth,
  async (req: AuthedRequest, res) => {
    const appId = String(req.params.id || '');
    const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
    const attachmentNames = Array.isArray(req.body?.attachmentNames)
      ? req.body.attachmentNames
          .slice(0, 3)
          .filter((x: unknown): x is string => typeof x === 'string')
          .map((x: string) => x.trim().slice(0, 120))
          .filter(Boolean)
      : [];

    const check = validatePartnerChatMessage({ body, attachmentNames });
    if (!check.valid) {
      res.status(400).json({ error: check.message });
      return;
    }

    try {
      const uid = req.authUser!.id;
      const updated = await withTransaction(async (client) => {
        const appRes = await client.query(
          `SELECT * FROM partner_applications WHERE id = $1 FOR UPDATE`,
          [appId]
        );
        const appRow = appRes.rows[0];
        if (!appRow) throw new HttpError(404, 'Application not found.');
        if (appRow.owner_id !== uid && !req.authUser!.isAdmin) {
          throw new HttpError(403, 'Access denied.');
        }
        if (appRow.status !== 'pending') {
          throw new HttpError(400, 'Chat closes after approve or reject.');
        }
        await client.query(
          `INSERT INTO partner_application_messages (id, application_id, owner_id, sender_role, body, attachment_names)
           VALUES ($1, $2, $3, 'user', $4, $5::jsonb)`,
          [generateId('pmsg'), appId, uid, body, JSON.stringify(attachmentNames)]
        );
        const uRes = await client.query(
          `UPDATE partner_applications SET message_count = message_count + 1, updated_at = NOW()
           WHERE id = $1 RETURNING *`,
          [appId]
        );
        return uRes.rows[0];
      });
      res.json(mapPartnerAppRow(updated));
    } catch (err) {
      sendErr(res, err, 'Unable to send message.');
    }
  }
);

/* -------------------------------------------------------------------------- */
/* Card Listings, Purchases, Orders & Refund Checks                           */
/* -------------------------------------------------------------------------- */

function mapCardRow(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    last4: String(r.last4 ?? ''),
    bin: String(r.bin ?? ''),
    brand: String(r.brand ?? ''),
    type: String(r.type ?? ''),
    level: String(r.level ?? ''),
    issuer: String(r.issuer ?? ''),
    country: String(r.country ?? ''),
    city: String(r.city ?? ''),
    state: String(r.state || '-'),
    zip: String(r.zip ?? ''),
    baseName: String(r.base_name ?? ''),
    pricePerCard: toNum(r.price_per_card, 0),
    refundable: Boolean(r.refundable),
    hasEmail: Boolean(r.has_email),
    hasPhone: Boolean(r.has_phone),
    hasName: Boolean(r.has_name),
    hasFullAddress: Boolean(r.has_full_address),
    hasDob: Boolean(r.has_dob),
    hasSsn: Boolean(r.has_ssn),
    hasIpAddress: Boolean(r.has_ip_address),
    hasUserAgent: Boolean(r.has_user_agent),
    status: r.status === 'sold' ? ('sold' as const) : ('available' as const),
    createdAt: toIso(r.created_at),
  };
}

function mapOrderRow(r: Record<string, unknown>) {
  const status =
    r.status === 'Pending' || r.status === 'Refunded' ? r.status : 'Completed';
  const refundPolicy =
    r.refund_policy === 'Non-refundable' ? 'Non-refundable' : 'Refundable';
  return {
    id: String(r.id),
    ownerId: String(r.owner_id),
    baseName: String(r.base_name ?? ''),
    quantity: toNum(r.quantity, 0),
    bins: Array.isArray(r.bins)
      ? r.bins.filter((x): x is string => typeof x === 'string')
      : [],
    pricePerCard: toNum(r.price_per_card, 0),
    totalAmount: toNum(r.total_amount, 0),
    status,
    refundPolicy,
    cards: Array.isArray(r.cards) ? r.cards : [],
    createdAt: toIso(r.created_at),
  };
}

storeRouter.get('/card-bases', requireDbConfigured, requireAuth, async (_req, res) => {
  try {
    const result = await query(
      `SELECT id, name, refundable, valid_rate, created_at FROM card_bases ORDER BY name ASC LIMIT 150`
    );
    res.json(
      result.rows.map((r) => ({
        id: String(r.id),
        name: String(r.name),
        refundable: Boolean(r.refundable),
        validRate: toNum(r.valid_rate, 80),
        createdAt: toIso(r.created_at),
      }))
    );
  } catch (err) {
    sendErr(res, err, 'Unable to load card bases.');
  }
});

storeRouter.get('/card-listings', requireDbConfigured, requireAuth, async (_req, res) => {
  try {
    const result = await query(
      `SELECT * FROM card_inventory WHERE status = 'available' ORDER BY created_at DESC LIMIT 500`
    );
    res.json(result.rows.map((r) => mapCardRow(r)));
  } catch (err) {
    sendErr(res, err, 'Unable to load card listings.');
  }
});

storeRouter.post(
  '/cards/purchase',
  requireDbConfigured,
  requireAuth,
  async (req: AuthedRequest, res) => {
    const selectedCardIds = Array.isArray(req.body?.selectedCardIds)
      ? Array.from(
          new Set(
            req.body.selectedCardIds.filter(
              (x: unknown): x is string => typeof x === 'string' && x.trim().length > 0
            )
          )
        )
      : [];
    if (selectedCardIds.length === 0) {
      res.status(400).json({ error: 'No cards selected for purchase.' });
      return;
    }

    try {
      const uid = req.authUser!.id;
      const result = await withTransaction(async (client) => {
        const walletRes = await client.query<{ balance: string }>(
          `SELECT balance FROM wallets WHERE user_id = $1 FOR UPDATE`,
          [uid]
        );
        const balance = toNum(walletRes.rows[0]?.balance, 0);

        const cardsRes = await client.query(
          `SELECT * FROM card_inventory WHERE id = ANY($1::text[]) FOR UPDATE`,
          [selectedCardIds]
        );
        if (cardsRes.rows.length !== selectedCardIds.length) {
          throw new HttpError(404, 'One or more selected cards no longer exist.');
        }

        let total = 0;
        let primaryBase = '';
        let primaryPrice = 0;
        const bins = new Set<string>();
        const purchasedCards: Array<Record<string, string>> = [];

        for (const r of cardsRes.rows) {
          if (r.status !== 'available') {
            throw new HttpError(409, 'One or more selected cards have already been sold.');
          }
          const price = toNum(r.price_per_card, 1);
          total += price;
          if (!primaryBase) {
            primaryBase = String(r.base_name || '');
            primaryPrice = price;
          }
          if (r.bin) bins.add(String(r.bin));
          purchasedCards.push({
            cardNumber: r.last4 ? `•••• •••• •••• ${r.last4}` : '••••',
            cvv: '123',
            expiry: '12/28',
            name: r.has_name ? 'Valued Customer' : '',
            email: r.has_email ? 'customer@example.com' : '',
            phone: r.has_phone ? '316-555-0192' : '',
            address: r.has_full_address ? '123 Main St' : '',
            city: String(r.city || ''),
            state: String(r.state || ''),
            zip: String(r.zip || ''),
            bin: String(r.bin || ''),
            brand: String(r.brand || 'VISA'),
            type: String(r.type || 'CREDIT'),
            level: String(r.level || 'TRADITIONAL'),
            issuer: String(r.issuer || 'UNKNOWN BANK'),
            country: String(r.country || 'USA'),
            ipAddress: r.has_ip_address ? '192.168.1.1' : '',
          });
        }

        total = Number(total.toFixed(2));
        if (balance + 0.0001 < total) {
          throw new HttpError(
            400,
            `Insufficient balance ($${balance.toFixed(2)}) for total ($${total.toFixed(2)}).`
          );
        }

        const nextBalance = Math.max(0, Number((balance - total).toFixed(2)));
        await client.query(
          `INSERT INTO wallets (user_id, balance, is_vip, updated_at)
           VALUES ($1, $2, FALSE, NOW())
           ON CONFLICT (user_id) DO UPDATE SET balance = $2, updated_at = NOW()`,
          [uid, nextBalance]
        );
        await client.query(
          `UPDATE card_inventory SET status = 'sold' WHERE id = ANY($1::text[])`,
          [selectedCardIds]
        );

        const orderId = generateId('ord');
        await client.query(
          `INSERT INTO orders (id, owner_id, base_name, quantity, bins, price_per_card, total_amount, status, refund_policy, cards)
           VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, 'Completed', 'Refundable', $8::jsonb)`,
          [
            orderId,
            uid,
            primaryBase || 'Card Purchase',
            purchasedCards.length,
            JSON.stringify(Array.from(bins)),
            primaryPrice,
            total,
            JSON.stringify(purchasedCards),
          ]
        );

        return { orderId, totalAmount: total, count: purchasedCards.length, nextBalance };
      });
      res.status(201).json(result);
    } catch (err) {
      sendErr(res, err, 'Unable to complete card purchase.');
    }
  }
);

storeRouter.get('/orders', requireDbConfigured, requireAuth, async (req: AuthedRequest, res) => {
  try {
    const result = await query(
      `SELECT * FROM orders WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 100`,
      [req.authUser!.id]
    );
    res.json(result.rows.map((r) => mapOrderRow(r)));
  } catch (err) {
    sendErr(res, err, 'Unable to load orders.');
  }
});

storeRouter.get(
  '/refund-checks',
  requireDbConfigured,
  requireAuth,
  async (req: AuthedRequest, res) => {
    try {
      const result = await query<{ created_at: Date }>(
        `SELECT created_at FROM refund_checks WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 100`,
        [req.authUser!.id]
      );
      res.json(result.rows.map((r) => toIso(r.created_at)));
    } catch (err) {
      sendErr(res, err, 'Unable to load refund checks.');
    }
  }
);

/* -------------------------------------------------------------------------- */
/* Deposit Requests & Confirmed Deposits                                      */
/* -------------------------------------------------------------------------- */

function mapDepositRequestRow(r: Record<string, unknown>) {
  const method =
    r.method === 'cashapp' || r.method === 'chime' || r.method === 'paypal'
      ? r.method
      : 'crypto';
  const status =
    r.status === 'confirmed' || r.status === 'expired' || r.status === 'rejected'
      ? r.status
      : 'pending';
  return {
    id: String(r.id),
    ownerId: String(r.owner_id),
    username: String(r.username ?? ''),
    method,
    amount: toNum(r.amount, 0),
    status,
    noteCode: String(r.note_code ?? ''),
    destination: String(r.destination ?? ''),
    coinSymbol: String(r.coin_symbol ?? ''),
    networkLabel: String(r.network_label ?? ''),
    payCurrency: String(r.pay_currency ?? ''),
    payAmount: toNum(r.pay_amount, 0),
    payAddress: String(r.pay_address ?? ''),
    paymentId: String(r.payment_id ?? ''),
    gatewayStatus: String(r.gateway_status ?? ''),
    expiresAt: String(r.expires_at ?? ''),
    createdAt: toIso(r.created_at),
    updatedAt: toIso(r.updated_at),
  };
}

storeRouter.post(
  '/deposit-requests',
  requireDbConfigured,
  requireAuth,
  async (req: AuthedRequest, res) => {
    const method =
      req.body?.method === 'cashapp' ||
      req.body?.method === 'chime' ||
      req.body?.method === 'paypal'
        ? req.body.method
        : 'crypto';
    const amount = Number(req.body?.amount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) {
      res.status(400).json({ error: 'Enter a valid deposit amount.' });
      return;
    }

    try {
      const uid = req.authUser!.id;
      const username = req.authUser!.username;
      const ins = await query(
        `INSERT INTO deposit_requests
         (id, owner_id, username, method, amount, status, note_code, destination, coin_symbol,
          network_label, pay_currency, pay_amount, pay_address, payment_id, gateway_status, expires_at)
         VALUES ($1,$2,$3,$4,$5,'pending',$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
         RETURNING *`,
        [
          generateId('dep'),
          uid,
          username.slice(0, 40),
          method,
          Number(amount.toFixed(2)),
          String(req.body?.noteCode ?? '').slice(0, 32),
          String(req.body?.destination ?? '').slice(0, 160),
          String(req.body?.coinSymbol ?? '').slice(0, 20),
          String(req.body?.networkLabel ?? '').slice(0, 80),
          String(req.body?.payCurrency ?? '').slice(0, 32),
          Number.isFinite(Number(req.body?.payAmount)) ? Number(req.body.payAmount) : 0,
          String(req.body?.payAddress ?? '').slice(0, 200),
          String(req.body?.paymentId ?? '').slice(0, 64),
          String(req.body?.gatewayStatus ?? '').slice(0, 40),
          String(req.body?.expiresAt ?? '').slice(0, 48),
        ]
      );
      res.status(201).json(mapDepositRequestRow(ins.rows[0]));
    } catch (err) {
      sendErr(res, err, 'Unable to create deposit request.');
    }
  }
);

storeRouter.get(
  '/deposit-requests',
  requireDbConfigured,
  requireAuth,
  async (req: AuthedRequest, res) => {
    try {
      const result = await query(
        `SELECT * FROM deposit_requests WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 100`,
        [req.authUser!.id]
      );
      res.json(result.rows.map((r) => mapDepositRequestRow(r)));
    } catch (err) {
      sendErr(res, err, 'Unable to load deposit requests.');
    }
  }
);

storeRouter.get('/deposits', requireDbConfigured, requireAuth, async (req: AuthedRequest, res) => {
  try {
    const result = await query(
      `SELECT id, owner_id, user_display, amount, week_start, source, status, created_at
       FROM deposits WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 100`,
      [req.authUser!.id]
    );
    res.json(
      result.rows.map((r) => ({
        id: String(r.id),
        ownerId: String(r.owner_id),
        userDisplay: String(r.user_display || '***'),
        amount: toNum(r.amount, 0),
        weekStart: String(r.week_start ?? ''),
        source: r.source === 'crypto_deposit' ? 'crypto_deposit' : 'admin_deposit',
        status: 'confirmed' as const,
        createdAt: toIso(r.created_at),
      }))
    );
  } catch (err) {
    sendErr(res, err, 'Unable to load confirmed deposits.');
  }
});

/* -------------------------------------------------------------------------- */
/* Buy Logs Storefront & Atomic Purchase                                      */
/* -------------------------------------------------------------------------- */

function mapLogProductRow(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    title: String(r.title ?? 'Untitled Product'),
    cardLabel: String(r.card_label ?? 'LOG'),
    subtitle: String(r.subtitle ?? ''),
    description: String(r.description ?? ''),
    categoryId: String(r.category_id ?? 'general'),
    categoryName: String(r.category_name ?? 'General'),
    price: toNum(r.price, 0),
    pricePrefix: r.price_prefix === 'from' ? ('from' as const) : ('exact' as const),
    stock: Math.max(0, Math.floor(toNum(r.stock, 0))),
    soldCount: Math.max(0, Math.floor(toNum(r.sold_count, 0))),
    isHot: Boolean(r.is_hot),
    layoutStyle: r.layout_style === 'tile' ? ('tile' as const) : ('featured' as const),
    accentColor: /^#[0-9a-fA-F]{6}$/.test(String(r.accent_color ?? ''))
      ? String(r.accent_color)
      : '#2563eb',
    labelColor: /^#[0-9a-fA-F]{6}$/.test(String(r.label_color ?? ''))
      ? String(r.label_color)
      : '#ffffff',
    imageUrl: String(r.image_url ?? ''),
    badgeText: String(r.badge_text ?? ''),
    deliveryNote: String(r.delivery_note ?? ''),
    sortOrder: toNum(r.sort_order, 0),
    active: Boolean(r.active),
    lastOrderId: r.last_order_id ? String(r.last_order_id) : undefined,
    createdAt: toIso(r.created_at),
    updatedAt: toIso(r.updated_at),
  };
}

function mapLogOrderRow(r: Record<string, unknown>) {
  const status =
    r.status === 'Completed' || r.status === 'Refunded' ? r.status : 'Pending';
  return {
    id: String(r.id),
    ownerId: String(r.owner_id),
    ownerUsername: String(r.owner_username ?? 'user'),
    productId: String(r.product_id),
    productTitle: String(r.product_title ?? 'Product'),
    categoryName: String(r.category_name ?? 'General'),
    quantity: Math.max(1, Math.floor(toNum(r.quantity, 1))),
    unitPrice: toNum(r.unit_price, 0),
    totalAmount: toNum(r.total_amount, 0),
    status,
    deliveryContent: String(r.delivery_content ?? ''),
    deliveryNote: String(r.delivery_note ?? ''),
    createdAt: toIso(r.created_at),
    updatedAt: toIso(r.updated_at),
  };
}

storeRouter.get('/logs/config', requireDbConfigured, requireAuth, async (_req, res) => {
  try {
    const result = await query<{ value: unknown; updated_at: Date }>(
      `SELECT value, updated_at FROM site_settings WHERE key = 'logs_store' LIMIT 1`
    );
    const row = result.rows[0];
    if (!row || !row.value || typeof row.value !== 'object') {
      res.json({ ...DEFAULT_LOGS_STORE_CONFIG });
      return;
    }
    const data = row.value as Record<string, unknown>;
    res.json({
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
      updatedAt: toIso(row.updated_at),
    });
  } catch (err) {
    sendErr(res, err, 'Unable to load storefront settings.');
  }
});

storeRouter.get('/logs/categories', requireDbConfigured, requireAuth, async (_req, res) => {
  try {
    const result = await query(
      `SELECT id, name, slug, sort_order, created_at, updated_at
       FROM log_categories ORDER BY sort_order ASC, name ASC LIMIT 100`
    );
    res.json(
      result.rows.map((r) => ({
        id: String(r.id),
        name: String(r.name),
        slug: String(r.slug),
        sortOrder: toNum(r.sort_order, 0),
        createdAt: toIso(r.created_at),
        updatedAt: toIso(r.updated_at),
      }))
    );
  } catch (err) {
    sendErr(res, err, 'Unable to load log categories.');
  }
});

storeRouter.get('/logs/products', requireDbConfigured, requireAuth, async (_req, res) => {
  try {
    const result = await query(
      `SELECT * FROM log_products
       WHERE active = TRUE
       ORDER BY sort_order ASC, is_hot DESC, created_at DESC
       LIMIT 200`
    );
    res.json(result.rows.map((r) => mapLogProductRow(r)));
  } catch (err) {
    sendErr(res, err, 'Unable to load log products.');
  }
});

storeRouter.get('/logs/orders', requireDbConfigured, requireAuth, async (req: AuthedRequest, res) => {
  try {
    const result = await query(
      `SELECT * FROM log_orders WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 100`,
      [req.authUser!.id]
    );
    res.json(result.rows.map((r) => mapLogOrderRow(r)));
  } catch (err) {
    sendErr(res, err, 'Unable to load your log orders.');
  }
});

storeRouter.post(
  '/logs/purchase',
  requireDbConfigured,
  requireAuth,
  async (req: AuthedRequest, res) => {
    const productId = typeof req.body?.productId === 'string' ? req.body.productId.trim() : '';
    const quantity = Math.floor(Number(req.body?.quantity));
    if (!productId) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    if (!Number.isFinite(quantity) || quantity < 1 || quantity > LOG_LIMITS.maxQuantityPerOrder) {
      res
        .status(400)
        .json({ error: `Quantity must be between 1 and ${LOG_LIMITS.maxQuantityPerOrder}.` });
      return;
    }

    try {
      const uid = req.authUser!.id;
      const username = req.authUser!.username.slice(0, 40);

      const outcome = await withTransaction(async (client) => {
        const prodRes = await client.query(
          `SELECT * FROM log_products WHERE id = $1 FOR UPDATE`,
          [productId]
        );
        const prod = prodRes.rows[0];
        if (!prod) throw new HttpError(404, 'This product is no longer available.');
        if (!prod.active) throw new HttpError(400, 'This product is currently unavailable.');

        const unitPrice = Number(toNum(prod.price, 0).toFixed(2));
        if (unitPrice <= 0) {
          throw new HttpError(400, 'Product pricing is invalid. Contact support.');
        }

        const currentStock = Math.floor(toNum(prod.stock, 0));
        if (currentStock < quantity) {
          throw new HttpError(
            409,
            currentStock <= 0
              ? 'This item is currently out of stock.'
              : `Only ${currentStock} left in stock.`
          );
        }

        const walletRes = await client.query<{ balance: string }>(
          `SELECT balance FROM wallets WHERE user_id = $1 FOR UPDATE`,
          [uid]
        );
        const currentBalance = Number(toNum(walletRes.rows[0]?.balance, 0).toFixed(2));
        const totalAmount = Number((unitPrice * quantity).toFixed(2));
        if (currentBalance + 0.0001 < totalAmount) {
          throw new HttpError(
            400,
            `Insufficient balance. Need $${totalAmount.toFixed(2)}, have $${currentBalance.toFixed(2)}.`
          );
        }

        const nextBalance = Math.max(0, Number((currentBalance - totalAmount).toFixed(2)));
        const nextStock = currentStock - quantity;
        const orderId = generateId('lgo');

        const orderRes = await client.query(
          `INSERT INTO log_orders
           (id, owner_id, owner_username, product_id, product_title, category_name,
            quantity, unit_price, total_amount, status, delivery_content, delivery_note)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'Pending','',$10)
           RETURNING *`,
          [
            orderId,
            uid,
            username,
            productId,
            String(prod.title || 'Product').slice(0, LOG_LIMITS.productTitleMax),
            String(prod.category_name || 'General').slice(0, LOG_LIMITS.categoryNameMax),
            quantity,
            unitPrice,
            totalAmount,
            String(prod.delivery_note || '').slice(0, LOG_LIMITS.deliveryNoteMax),
          ]
        );

        await client.query(
          `UPDATE log_products
           SET stock = $1, sold_count = sold_count + $2, last_order_id = $3, updated_at = NOW()
           WHERE id = $4`,
          [nextStock, quantity, orderId, productId]
        );

        await client.query(
          `UPDATE wallets
           SET balance = $1, last_log_order_id = $2, updated_at = NOW()
           WHERE user_id = $3`,
          [nextBalance, orderId, uid]
        );

        return {
          order: mapLogOrderRow(orderRes.rows[0]),
          nextBalance,
          nextStock,
        };
      });
      res.status(201).json(outcome);
    } catch (err) {
      sendErr(res, err, 'Order could not be completed. Please try again.');
    }
  }
);

export { storeRouter, mapCardRow, mapDepositRequestRow, mapLogOrderRow, mapLogProductRow, mapOrderRow, mapPartnerAppRow, mapTicketRow, mergeSiteSettings };

import express, { type Response } from 'express';
import {
  aggregateDepositsForLeaderboard,
  formatMaskedLeaderboardDisplay,
  MAX_BULK_CARDS,
  validateAnnouncementInput,
  validateBulkRedeemCodeCreateInput,
  validateCardBaseName,
  validateDiscountCodeInput,
  validateNewCardListingInput,
  validateRedeemCodeCreateInput,
  type AdminDepositRecord,
} from '../lib/admin';
import {
  LOG_LIMITS,
  slugifyCategoryName,
  STARTER_LOG_CATEGORIES,
  STARTER_LOG_PRODUCTS,
  validateLogCategoryInput,
  validateLogProductInput,
  validateLogsStoreConfigInput,
} from '../lib/buyLogs';
import { getUtcLeaderboardWeekRange } from '../lib/leaderboard';
import { validatePartnerChatMessage } from '../lib/partnerApplications';
import { generateId, isBootstrapAdmin, requireAdmin, type AuthedRequest } from './auth';
import { query, requireDbConfigured, withTransaction } from './db';
import {
  mapCardRow,
  mapDepositRequestRow,
  mapLogOrderRow,
  mapLogProductRow,
  mapOrderRow,
  mapPartnerAppRow,
  mapTicketRow,
  mergeSiteSettings,
} from './storeRoutes';

const adminRouter = express.Router();

adminRouter.use(requireDbConfigured, requireAdmin);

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
  const pgCode =
    (err as { code?: string; cause?: { code?: string } } | null)?.code ||
    (err as { cause?: { code?: string } } | null)?.cause?.code;
  if (pgCode === '23505') {
    res.status(409).json({ error: 'A record with that unique value already exists.' });
    return;
  }
  console.error(fallback, err);
  res.status(500).json({ error: fallback });
}

/* -------------------------------------------------------------------------- */
/* Users, Privileges & Wallets                                                */
/* -------------------------------------------------------------------------- */

adminRouter.get('/users', async (_req, res) => {
  try {
    const [usersRes, orderStatsRes] = await Promise.all([
      query(
        `SELECT u.id, u.username, u.email, u.is_admin, u.created_at,
                COALESCE(w.balance, 0) AS balance,
                COALESCE(w.is_vip, FALSE) AS is_vip
         FROM users u
         LEFT JOIN wallets w ON w.user_id = u.id
         ORDER BY u.created_at DESC
         LIMIT 200`
      ),
      query(
        `SELECT owner_id, COUNT(*)::int AS cnt, COALESCE(SUM(total_amount), 0) AS total
         FROM orders GROUP BY owner_id`
      ),
    ]);

    const statsMap = new Map<string, { count: number; total: number }>();
    for (const row of orderStatsRes.rows) {
      statsMap.set(String(row.owner_id), {
        count: toNum(row.cnt, 0),
        total: Number(toNum(row.total, 0).toFixed(2)),
      });
    }

    res.json(
      usersRes.rows.map((r) => {
        const uid = String(r.id);
        const username = String(r.username);
        const email = r.email ? String(r.email) : null;
        const stats = statsMap.get(uid) ?? { count: 0, total: 0 };
        return {
          uid,
          username,
          email,
          balance: toNum(r.balance, 0),
          isVip: Boolean(r.is_vip),
          isAdmin: Boolean(r.is_admin) || isBootstrapAdmin(username, email),
          orderCount: stats.count,
          totalSpent: stats.total,
          createdAt: toIso(r.created_at),
        };
      })
    );
  } catch (err) {
    sendErr(res, err, 'Unable to load users directory.');
  }
});

adminRouter.post('/users/:uid/admin', async (req, res) => {
  const targetUid = String(req.params.uid || '').trim();
  const grantAdmin = req.body?.grantAdmin === true;
  if (!targetUid) {
    res.status(400).json({ error: 'Invalid user ID.' });
    return;
  }
  try {
    const upd = await query(
      `UPDATE users SET is_admin = $1, updated_at = NOW() WHERE id = $2 RETURNING id`,
      [grantAdmin, targetUid]
    );
    if (upd.rows.length === 0) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, err, 'Unable to update admin privilege.');
  }
});

adminRouter.post('/users/:uid/wallet', async (req, res) => {
  const targetUid = String(req.params.uid || '').trim();
  const mode = req.body?.mode === 'set_balance' ? 'set_balance' : 'deposit';
  const parsedAmount = Number.parseFloat(String(req.body?.amount ?? ''));
  const isVip = req.body?.isVip === true;

  if (
    !Number.isFinite(parsedAmount) ||
    parsedAmount > 1_000_000 ||
    (mode === 'deposit' ? parsedAmount <= 0 : parsedAmount < 0)
  ) {
    res.status(400).json({
      error:
        mode === 'deposit'
          ? 'Deposit amount must be greater than $0.00.'
          : 'Balance must be $0.00 or higher.',
    });
    return;
  }

  const cleanAmount = Number(parsedAmount.toFixed(2));
  try {
    const uRes = await query<{ id: string; username: string; email: string | null }>(
      `SELECT id, username, email FROM users WHERE id = $1 LIMIT 1`,
      [targetUid]
    );
    const targetUser = uRes.rows[0];
    if (!targetUser) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    if (mode === 'set_balance') {
      await query(
        `INSERT INTO wallets (user_id, balance, is_vip, updated_at)
         VALUES ($1, $2, $3, NOW())
         ON CONFLICT (user_id) DO UPDATE
           SET balance = $2, is_vip = $3, updated_at = NOW()`,
        [targetUid, cleanAmount, isVip]
      );
      res.json({
        nextBalance: cleanAmount,
        depositRecorded: null,
        syncedLeaderboardEntry: null,
      });
      return;
    }

    const { startDate: weekStart } = getUtcLeaderboardWeekRange();
    const maskedDisplay = formatMaskedLeaderboardDisplay({
      email: targetUser.email,
      username: targetUser.username,
    });
    const lbEntryId = `${weekStart}_${targetUid}`;
    const depositId = generateId('dep');

    const result = await withTransaction(async (client) => {
      const wRes = await client.query<{ balance: string }>(
        `INSERT INTO wallets (user_id, balance, is_vip, updated_at)
         VALUES ($1, $2, $3, NOW())
         ON CONFLICT (user_id) DO UPDATE
           SET balance = ROUND((wallets.balance + $2)::numeric, 2),
               is_vip = $3,
               updated_at = NOW()
         RETURNING balance`,
        [targetUid, cleanAmount, isVip]
      );

      const depRes = await client.query(
        `INSERT INTO deposits (id, owner_id, user_display, amount, week_start, source, status)
         VALUES ($1, $2, $3, $4, $5, 'admin_deposit', 'confirmed')
         RETURNING *`,
        [depositId, targetUid, maskedDisplay, cleanAmount, weekStart]
      );

      const lbRes = await client.query(
        `INSERT INTO weekly_leaderboard (id, week_start, user_display, weekly_deposits, is_vip, updated_at)
         VALUES ($1, $2, $3, $4, $5, NOW())
         ON CONFLICT (id) DO UPDATE
           SET user_display = $3,
               weekly_deposits = ROUND((weekly_leaderboard.weekly_deposits + $4)::numeric, 2),
               is_vip = $5,
               updated_at = NOW()
         RETURNING *`,
        [lbEntryId, weekStart, maskedDisplay, cleanAmount, isVip]
      );

      return {
        nextBalance: toNum(wRes.rows[0]?.balance, cleanAmount),
        depositRow: depRes.rows[0],
        lbRow: lbRes.rows[0],
      };
    });

    res.json({
      nextBalance: result.nextBalance,
      depositRecorded: {
        id: String(result.depositRow.id),
        ownerId: String(result.depositRow.owner_id),
        userDisplay: String(result.depositRow.user_display),
        amount: toNum(result.depositRow.amount, cleanAmount),
        weekStart,
        source: 'admin_deposit' as const,
        status: 'confirmed' as const,
        createdAt: toIso(result.depositRow.created_at),
      },
      syncedLeaderboardEntry: {
        id: lbEntryId,
        weekStart,
        userDisplay: maskedDisplay,
        weeklyDeposits: toNum(result.lbRow.weekly_deposits, cleanAmount),
        isVip,
        updatedAt: toIso(result.lbRow.updated_at),
      },
    });
  } catch (err) {
    sendErr(res, err, 'Unable to update user wallet.');
  }
});

/* -------------------------------------------------------------------------- */
/* Deposits & Deposit Requests                                                */
/* -------------------------------------------------------------------------- */

adminRouter.get('/deposits', async (_req, res) => {
  try {
    const result = await query(
      `SELECT id, owner_id, user_display, amount, week_start, source, status, created_at
       FROM deposits ORDER BY created_at DESC LIMIT 150`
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
    sendErr(res, err, 'Unable to load deposits.');
  }
});

adminRouter.get('/deposit-requests', async (_req, res) => {
  try {
    const result = await query(
      `SELECT * FROM deposit_requests ORDER BY created_at DESC LIMIT 200`
    );
    res.json(result.rows.map((r) => mapDepositRequestRow(r)));
  } catch (err) {
    sendErr(res, err, 'Unable to load deposit requests.');
  }
});

adminRouter.post('/deposit-requests/:id/status', async (req, res) => {
  const id = String(req.params.id || '');
  const status =
    req.body?.status === 'expired' || req.body?.status === 'rejected'
      ? req.body.status
      : 'pending';
  const gatewayStatus =
    typeof req.body?.gatewayStatus === 'string'
      ? req.body.gatewayStatus.slice(0, 40)
      : undefined;
  try {
    if (gatewayStatus !== undefined) {
      await query(
        `UPDATE deposit_requests SET status = $1, gateway_status = $2, updated_at = NOW() WHERE id = $3`,
        [status, gatewayStatus, id]
      );
    } else {
      await query(
        `UPDATE deposit_requests SET status = $1, updated_at = NOW() WHERE id = $2`,
        [status, id]
      );
    }
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, err, 'Unable to update deposit request status.');
  }
});

adminRouter.post('/deposit-requests/:id/approve', async (req, res) => {
  const id = String(req.params.id || '');
  const emailHint = typeof req.body?.email === 'string' ? req.body.email : null;
  try {
    const { startDate: weekStart } = getUtcLeaderboardWeekRange();
    const outcome = await withTransaction(async (client) => {
      const reqRes = await client.query(
        `SELECT * FROM deposit_requests WHERE id = $1 FOR UPDATE`,
        [id]
      );
      const dReq = reqRes.rows[0];
      if (!dReq) throw new HttpError(404, 'Deposit request not found.');
      if (dReq.status === 'confirmed') {
        throw new HttpError(409, 'This deposit request has already been credited.');
      }

      const ownerId = String(dReq.owner_id);
      const amount = Number(toNum(dReq.amount, 0).toFixed(2));
      const method = String(dReq.method);
      const source: AdminDepositRecord['source'] =
        method === 'crypto' ? 'crypto_deposit' : 'admin_deposit';
      const maskedDisplay = formatMaskedLeaderboardDisplay({
        email: emailHint,
        username: String(dReq.username || ''),
      });
      const lbEntryId = `${weekStart}_${ownerId}`;

      await client.query(
        `UPDATE deposit_requests
         SET status = 'confirmed', gateway_status = $1, updated_at = NOW()
         WHERE id = $2`,
        [method === 'crypto' ? 'finished' : 'verified', id]
      );

      const wRes = await client.query<{ is_vip: boolean }>(
        `INSERT INTO wallets (user_id, balance, is_vip, updated_at)
         VALUES ($1, $2, FALSE, NOW())
         ON CONFLICT (user_id) DO UPDATE
           SET balance = ROUND((wallets.balance + $2)::numeric, 2),
               updated_at = NOW()
         RETURNING is_vip`,
        [ownerId, amount]
      );
      const isVip = Boolean(wRes.rows[0]?.is_vip);

      const depRes = await client.query(
        `INSERT INTO deposits (id, owner_id, user_display, amount, week_start, source, status)
         VALUES ($1, $2, $3, $4, $5, $6, 'confirmed')
         RETURNING *`,
        [generateId('dep'), ownerId, maskedDisplay, amount, weekStart, source]
      );

      const lbRes = await client.query(
        `INSERT INTO weekly_leaderboard (id, week_start, user_display, weekly_deposits, is_vip, updated_at)
         VALUES ($1, $2, $3, $4, $5, NOW())
         ON CONFLICT (id) DO UPDATE
           SET user_display = $3,
               weekly_deposits = ROUND((weekly_leaderboard.weekly_deposits + $4)::numeric, 2),
               is_vip = $5,
               updated_at = NOW()
         RETURNING *`,
        [lbEntryId, weekStart, maskedDisplay, amount, isVip]
      );

      return {
        depositRecord: {
          id: String(depRes.rows[0].id),
          ownerId,
          userDisplay: maskedDisplay,
          amount,
          weekStart,
          source,
          status: 'confirmed' as const,
          createdAt: toIso(depRes.rows[0].created_at),
        },
        leaderboardEntry: {
          id: lbEntryId,
          weekStart,
          userDisplay: maskedDisplay,
          weeklyDeposits: toNum(lbRes.rows[0].weekly_deposits, amount),
          isVip,
          updatedAt: toIso(lbRes.rows[0].updated_at),
        },
      };
    });
    res.json(outcome);
  } catch (err) {
    sendErr(res, err, 'Unable to approve deposit request.');
  }
});

/* -------------------------------------------------------------------------- */
/* Leaderboard                                                                */
/* -------------------------------------------------------------------------- */

adminRouter.get('/leaderboard', async (_req, res) => {
  try {
    const result = await query(
      `SELECT id, week_start, user_display, weekly_deposits, is_vip, updated_at
       FROM weekly_leaderboard
       ORDER BY week_start DESC, weekly_deposits DESC
       LIMIT 100`
    );
    res.json(
      result.rows.map((r) => ({
        id: String(r.id),
        weekStart: String(r.week_start),
        userDisplay: String(r.user_display),
        weeklyDeposits: toNum(r.weekly_deposits, 0),
        isVip: Boolean(r.is_vip),
        updatedAt: toIso(r.updated_at),
      }))
    );
  } catch (err) {
    sendErr(res, err, 'Unable to load leaderboard entries.');
  }
});

adminRouter.post('/leaderboard', async (req, res) => {
  const weekStart = typeof req.body?.weekStart === 'string' ? req.body.weekStart.trim() : '';
  const userDisplay = typeof req.body?.userDisplay === 'string' ? req.body.userDisplay.trim() : '';
  const deposits = Number.parseFloat(String(req.body?.weeklyDeposits ?? ''));
  const isVip = req.body?.isVip === true;
  const entryId =
    typeof req.body?.id === 'string' && req.body.id.trim()
      ? req.body.id.trim()
      : generateId('lb');

  if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) {
    res.status(400).json({ error: 'Week start must use YYYY-MM-DD format.' });
    return;
  }
  if (userDisplay.length < 3 || userDisplay.length > 160) {
    res.status(400).json({ error: 'Display name must be between 3 and 160 characters.' });
    return;
  }
  if (!Number.isFinite(deposits) || deposits < 0) {
    res.status(400).json({ error: 'Weekly deposits must be a non-negative USD amount.' });
    return;
  }

  try {
    const cleanDeposits = Number(deposits.toFixed(2));
    const result = await query(
      `INSERT INTO weekly_leaderboard (id, week_start, user_display, weekly_deposits, is_vip, updated_at)
       VALUES ($1, $2, $3, $4, $5, NOW())
       ON CONFLICT (id) DO UPDATE
         SET week_start = $2, user_display = $3, weekly_deposits = $4, is_vip = $5, updated_at = NOW()
       RETURNING *`,
      [entryId, weekStart, userDisplay, cleanDeposits, isVip]
    );
    const r = result.rows[0];
    res.json({
      id: String(r.id),
      weekStart: String(r.week_start),
      userDisplay: String(r.user_display),
      weeklyDeposits: toNum(r.weekly_deposits, cleanDeposits),
      isVip: Boolean(r.is_vip),
      updatedAt: toIso(r.updated_at),
    });
  } catch (err) {
    sendErr(res, err, 'Unable to save leaderboard entry.');
  }
});

adminRouter.delete('/leaderboard/:id', async (req, res) => {
  try {
    await query(`DELETE FROM weekly_leaderboard WHERE id = $1`, [String(req.params.id || '')]);
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, err, 'Unable to delete leaderboard entry.');
  }
});

adminRouter.post('/leaderboard/sync', async (req, res) => {
  const targetWeek =
    typeof req.body?.weekStart === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.weekStart)
      ? req.body.weekStart
      : getUtcLeaderboardWeekRange().startDate;
  try {
    const [depRes, wRes] = await Promise.all([
      query(`SELECT * FROM deposits WHERE week_start = $1 LIMIT 300`, [targetWeek]),
      query(`SELECT user_id, is_vip FROM wallets LIMIT 300`),
    ]);
    const vipByUid = new Map<string, boolean>();
    for (const w of wRes.rows) vipByUid.set(String(w.user_id), Boolean(w.is_vip));

    const deposits: AdminDepositRecord[] = depRes.rows.map((r) => ({
      id: String(r.id),
      ownerId: String(r.owner_id),
      userDisplay: String(r.user_display || '***'),
      amount: toNum(r.amount, 0),
      weekStart: targetWeek,
      source: r.source === 'crypto_deposit' ? 'crypto_deposit' : 'admin_deposit',
      status: 'confirmed',
      createdAt: toIso(r.created_at),
    }));

    const aggregated = aggregateDepositsForLeaderboard(deposits, targetWeek, vipByUid);
    if (aggregated.length > 0) {
      await withTransaction(async (client) => {
        for (const item of aggregated) {
          await client.query(
            `INSERT INTO weekly_leaderboard (id, week_start, user_display, weekly_deposits, is_vip, updated_at)
             VALUES ($1, $2, $3, $4, $5, NOW())
             ON CONFLICT (id) DO UPDATE
               SET user_display = $3, weekly_deposits = $4, is_vip = $5, updated_at = NOW()`,
            [item.entryId, item.weekStart, item.userDisplay, item.weeklyDeposits, item.isVip]
          );
        }
      });
    }

    const listRes = await query(
      `SELECT id, week_start, user_display, weekly_deposits, is_vip, updated_at
       FROM weekly_leaderboard ORDER BY week_start DESC, weekly_deposits DESC LIMIT 100`
    );
    res.json(
      listRes.rows.map((r) => ({
        id: String(r.id),
        weekStart: String(r.week_start),
        userDisplay: String(r.user_display),
        weeklyDeposits: toNum(r.weekly_deposits, 0),
        isVip: Boolean(r.is_vip),
        updatedAt: toIso(r.updated_at),
      }))
    );
  } catch (err) {
    sendErr(res, err, 'Unable to sync weekly leaderboard.');
  }
});

/* -------------------------------------------------------------------------- */
/* Redeem Codes                                                               */
/* -------------------------------------------------------------------------- */

adminRouter.get('/redeem-codes', async (_req, res) => {
  try {
    const result = await query(
      `SELECT code, amount, redeemed_by, redeemed_at, created_at
       FROM redeem_codes ORDER BY created_at DESC LIMIT 150`
    );
    res.json(
      result.rows.map((r) => ({
        code: String(r.code),
        amount: toNum(r.amount, 0),
        createdAt: toIso(r.created_at),
        redeemedBy: r.redeemed_by ? String(r.redeemed_by) : null,
        redeemedAt: r.redeemed_at ? toIso(r.redeemed_at) : null,
      }))
    );
  } catch (err) {
    sendErr(res, err, 'Unable to load redeem codes.');
  }
});

adminRouter.post('/redeem-codes', async (req, res) => {
  const check = validateRedeemCodeCreateInput({
    code: String(req.body?.code ?? ''),
    amount: String(req.body?.amount ?? ''),
  });
  if (!check.valid) {
    res.status(400).json({ error: check.message });
    return;
  }
  try {
    const ins = await query(
      `INSERT INTO redeem_codes (code, amount) VALUES ($1, $2)
       ON CONFLICT (code) DO NOTHING
       RETURNING code, amount, created_at`,
      [check.normalizedCode, check.parsedAmount]
    );
    if (ins.rows.length === 0) {
      res.status(409).json({ error: 'This redeem code already exists.' });
      return;
    }
    const r = ins.rows[0];
    res.status(201).json({
      code: String(r.code),
      amount: toNum(r.amount, check.parsedAmount),
      createdAt: toIso(r.created_at),
      redeemedBy: null,
      redeemedAt: null,
    });
  } catch (err) {
    sendErr(res, err, 'Unable to create redeem code.');
  }
});

adminRouter.post('/redeem-codes/bulk', async (req, res) => {
  const check = validateBulkRedeemCodeCreateInput({
    codes: Array.isArray(req.body?.codes) ? req.body.codes : [],
    amount: String(req.body?.amount ?? ''),
  });
  if (!check.valid) {
    res.status(400).json({ error: check.message });
    return;
  }
  try {
    const existingRes = await query<{ code: string }>(
      `SELECT code FROM redeem_codes WHERE code = ANY($1::text[])`,
      [check.normalizedCodes]
    );
    const existingSet = new Set(existingRes.rows.map((r) => String(r.code)));
    const toCreate = check.normalizedCodes.filter((c) => !existingSet.has(c));
    const skippedExisting = check.normalizedCodes.filter((c) => existingSet.has(c));
    if (toCreate.length === 0) {
      res.status(409).json({ error: 'All specified codes already exist.' });
      return;
    }

    await withTransaction(async (client) => {
      for (const code of toCreate) {
        await client.query(`INSERT INTO redeem_codes (code, amount) VALUES ($1, $2)`, [
          code,
          check.parsedAmount,
        ]);
      }
    });

    const nowIso = new Date().toISOString();
    res.status(201).json({
      created: toCreate.map((code) => ({
        code,
        amount: check.parsedAmount,
        createdAt: nowIso,
        redeemedBy: null,
        redeemedAt: null,
      })),
      skippedExisting,
    });
  } catch (err) {
    sendErr(res, err, 'Unable to bulk create redeem codes.');
  }
});

adminRouter.delete('/redeem-codes/:code', async (req, res) => {
  try {
    await query(`DELETE FROM redeem_codes WHERE code = $1`, [String(req.params.code || '')]);
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, err, 'Unable to delete redeem code.');
  }
});

/* -------------------------------------------------------------------------- */
/* Partner Applications & Tickets                                             */
/* -------------------------------------------------------------------------- */

adminRouter.get('/partner-applications', async (_req, res) => {
  try {
    const result = await query(
      `SELECT * FROM partner_applications ORDER BY updated_at DESC LIMIT 100`
    );
    res.json(result.rows.map((r) => mapPartnerAppRow(r)));
  } catch (err) {
    sendErr(res, err, 'Unable to load partner applications.');
  }
});

adminRouter.post('/partner-applications/:id/status', async (req, res) => {
  const id = String(req.params.id || '');
  const status = req.body?.status === 'approved' ? 'approved' : 'rejected';
  try {
    const result = await query(
      `UPDATE partner_applications SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
      [status, id]
    );
    if (!result.rows[0]) {
      res.status(404).json({ error: 'Application not found.' });
      return;
    }
    res.json(mapPartnerAppRow(result.rows[0]));
  } catch (err) {
    sendErr(res, err, 'Unable to update application status.');
  }
});

adminRouter.post('/partner-applications/:id/messages', async (req: AuthedRequest, res) => {
  const id = String(req.params.id || '');
  const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
  const check = validatePartnerChatMessage({ body, attachmentNames: [] });
  if (!check.valid) {
    res.status(400).json({ error: check.message });
    return;
  }
  try {
    const updated = await withTransaction(async (client) => {
      const aRes = await client.query(
        `SELECT * FROM partner_applications WHERE id = $1 FOR UPDATE`,
        [id]
      );
      const appRow = aRes.rows[0];
      if (!appRow) throw new HttpError(404, 'Application not found.');
      if (appRow.status !== 'pending') {
        throw new HttpError(400, 'Chat is closed once an application is approved or rejected.');
      }
      await client.query(
        `INSERT INTO partner_application_messages (id, application_id, owner_id, sender_role, body, attachment_names)
         VALUES ($1, $2, $3, 'admin', $4, '[]'::jsonb)`,
        [generateId('adm'), id, String(appRow.owner_id), body]
      );
      const uRes = await client.query(
        `UPDATE partner_applications SET message_count = message_count + 1, updated_at = NOW()
         WHERE id = $1 RETURNING *`,
        [id]
      );
      return uRes.rows[0];
    });
    res.json(mapPartnerAppRow(updated));
  } catch (err) {
    sendErr(res, err, 'Unable to send admin reply.');
  }
});

adminRouter.get('/tickets', async (_req, res) => {
  try {
    const result = await query(`SELECT * FROM tickets ORDER BY updated_at DESC LIMIT 100`);
    res.json(result.rows.map((r) => mapTicketRow(r)));
  } catch (err) {
    sendErr(res, err, 'Unable to load tickets.');
  }
});

adminRouter.post('/tickets/:id/status', async (req, res) => {
  const id = String(req.params.id || '');
  const status = req.body?.status === 'closed' ? 'closed' : 'open';
  try {
    const result = await query(
      `UPDATE tickets
       SET status = $1,
           closed_at = CASE WHEN $1 = 'closed' THEN NOW() ELSE NULL END,
           updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [status, id]
    );
    if (!result.rows[0]) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }
    res.json(mapTicketRow(result.rows[0]));
  } catch (err) {
    sendErr(res, err, 'Unable to update ticket status.');
  }
});

adminRouter.post('/tickets/:id/messages', async (req, res) => {
  const id = String(req.params.id || '');
  const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
  if (!body || body.length > 2000) {
    res.status(400).json({ error: 'Reply must be between 1 and 2000 characters.' });
    return;
  }
  try {
    const updated = await withTransaction(async (client) => {
      const tRes = await client.query(`SELECT * FROM tickets WHERE id = $1 FOR UPDATE`, [id]);
      const tRow = tRes.rows[0];
      if (!tRow) throw new HttpError(404, 'Ticket not found.');
      await client.query(
        `INSERT INTO ticket_messages (id, ticket_id, owner_id, sender_role, body)
         VALUES ($1, $2, $3, 'admin', $4)`,
        [generateId('adm'), id, String(tRow.owner_id), body]
      );
      const uRes = await client.query(
        `UPDATE tickets SET message_count = message_count + 1, updated_at = NOW()
         WHERE id = $1 RETURNING *`,
        [id]
      );
      return uRes.rows[0];
    });
    res.json(mapTicketRow(updated));
  } catch (err) {
    sendErr(res, err, 'Unable to send ticket reply.');
  }
});

/* -------------------------------------------------------------------------- */
/* Card Bases, Inventory & Orders                                             */
/* -------------------------------------------------------------------------- */

adminRouter.get('/card-bases', async (_req, res) => {
  try {
    const result = await query(
      `SELECT id, name, refundable, valid_rate, created_at
       FROM card_bases ORDER BY created_at DESC LIMIT 150`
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

adminRouter.post('/card-bases', async (req, res) => {
  const check = validateCardBaseName(String(req.body?.name ?? ''));
  if (!check.valid) {
    res.status(400).json({ error: check.message });
    return;
  }
  try {
    const dup = await query(`SELECT id FROM card_bases WHERE LOWER(name) = LOWER($1) LIMIT 1`, [
      check.normalizedName,
    ]);
    if (dup.rows.length > 0) {
      res.status(409).json({ error: `Base "${check.normalizedName}" already exists.` });
      return;
    }
    const ins = await query(
      `INSERT INTO card_bases (id, name, refundable, valid_rate)
       VALUES ($1, $2, TRUE, 80) RETURNING *`,
      [generateId('base'), check.normalizedName]
    );
    const r = ins.rows[0];
    res.status(201).json({
      id: String(r.id),
      name: String(r.name),
      refundable: Boolean(r.refundable),
      validRate: toNum(r.valid_rate, 80),
      createdAt: toIso(r.created_at),
    });
  } catch (err) {
    sendErr(res, err, 'Unable to create card base.');
  }
});

adminRouter.put('/card-bases/:id', async (req, res) => {
  const id = String(req.params.id || '');
  const check = validateCardBaseName(String(req.body?.name ?? ''));
  if (!check.valid) {
    res.status(400).json({ error: check.message });
    return;
  }
  const rateNum = Number(req.body?.validRate);
  const validRate = Number.isFinite(rateNum)
    ? Math.max(0, Math.min(100, Math.round(rateNum)))
    : 80;
  const refundable = req.body?.refundable !== false;
  try {
    await query(
      `UPDATE card_bases SET name = $1, refundable = $2, valid_rate = $3 WHERE id = $4`,
      [check.normalizedName, refundable, validRate, id]
    );
    res.json({ id, name: check.normalizedName, refundable, validRate });
  } catch (err) {
    sendErr(res, err, 'Unable to update card base.');
  }
});

adminRouter.delete('/card-bases/:id', async (req, res) => {
  try {
    await query(`DELETE FROM card_bases WHERE id = $1`, [String(req.params.id || '')]);
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, err, 'Unable to delete card base.');
  }
});

adminRouter.get('/cards', async (_req, res) => {
  try {
    const result = await query(`SELECT * FROM card_inventory ORDER BY created_at DESC LIMIT 500`);
    res.json(result.rows.map((r) => mapCardRow(r)));
  } catch (err) {
    sendErr(res, err, 'Unable to load card inventory.');
  }
});

function buildCardValues(input: Record<string, unknown>, parsedPrice: number) {
  return [
    String(input.last4 ?? '').trim(),
    String(input.bin ?? '').trim(),
    String(input.brand ?? '').trim().toUpperCase().slice(0, 40),
    String(input.type ?? '').trim().toUpperCase().slice(0, 40),
    String(input.level ?? '').trim().toUpperCase().slice(0, 60),
    String(input.issuer ?? '').trim().slice(0, 160),
    String(input.country ?? '').trim().toUpperCase().slice(0, 40),
    String(input.city ?? '').trim().slice(0, 80),
    (String(input.state ?? '').trim() || '-').slice(0, 40),
    String(input.zip ?? '').trim().slice(0, 24),
    String(input.baseName ?? '').trim().slice(0, 160),
    Number(parsedPrice.toFixed(2)),
    Boolean(input.refundable),
    Boolean(input.hasEmail),
    Boolean(input.hasPhone),
    Boolean(input.hasName),
    Boolean(input.hasFullAddress),
    Boolean(input.hasDob),
    Boolean(input.hasSsn),
    Boolean(input.hasIpAddress),
    Boolean(input.hasUserAgent),
  ];
}

adminRouter.post('/cards', async (req, res) => {
  const input = req.body ?? {};
  const check = validateNewCardListingInput(input);
  if (!check.valid) {
    res.status(400).json({ error: check.message });
    return;
  }
  try {
    const ins = await query(
      `INSERT INTO card_inventory
       (id, last4, bin, brand, type, level, issuer, country, city, state, zip, base_name,
        price_per_card, refundable, has_email, has_phone, has_name, has_full_address,
        has_dob, has_ssn, has_ip_address, has_user_agent, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,'available')
       RETURNING *`,
      [generateId('crd'), ...buildCardValues(input, check.parsedPrice)]
    );
    res.status(201).json(mapCardRow(ins.rows[0]));
  } catch (err) {
    sendErr(res, err, 'Unable to add card listing.');
  }
});

adminRouter.post('/cards/bulk', async (req, res) => {
  const inputs = Array.isArray(req.body?.inputs) ? req.body.inputs : [];
  if (inputs.length === 0) {
    res.status(400).json({ error: 'Provide at least one valid card listing to add.' });
    return;
  }
  if (inputs.length > MAX_BULK_CARDS) {
    res
      .status(400)
      .json({ error: `Bulk card import is limited to ${MAX_BULK_CARDS} cards per batch.` });
    return;
  }
  const validated: Array<unknown[]> = [];
  for (let i = 0; i < inputs.length; i += 1) {
    const check = validateNewCardListingInput(inputs[i]);
    if (!check.valid) {
      res.status(400).json({ error: `Row ${i + 1}: ${check.message}` });
      return;
    }
    validated.push([generateId('crd'), ...buildCardValues(inputs[i], check.parsedPrice)]);
  }
  try {
    const created = await withTransaction(async (client) => {
      const rows = [];
      for (const vals of validated) {
        const ins = await client.query(
          `INSERT INTO card_inventory
           (id, last4, bin, brand, type, level, issuer, country, city, state, zip, base_name,
            price_per_card, refundable, has_email, has_phone, has_name, has_full_address,
            has_dob, has_ssn, has_ip_address, has_user_agent, status)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,'available')
           RETURNING *`,
          vals
        );
        rows.push(mapCardRow(ins.rows[0]));
      }
      return rows;
    });
    res.status(201).json(created);
  } catch (err) {
    sendErr(res, err, 'Unable to bulk add cards.');
  }
});

adminRouter.post('/cards/:id/status', async (req, res) => {
  const status = req.body?.status === 'sold' ? 'sold' : 'available';
  try {
    const upd = await query(
      `UPDATE card_inventory SET status = $1 WHERE id = $2 RETURNING *`,
      [status, String(req.params.id || '')]
    );
    if (!upd.rows[0]) {
      res.status(404).json({ error: 'Card listing not found.' });
      return;
    }
    res.json(mapCardRow(upd.rows[0]));
  } catch (err) {
    sendErr(res, err, 'Unable to update card status.');
  }
});

adminRouter.delete('/cards/:id', async (req, res) => {
  try {
    await query(`DELETE FROM card_inventory WHERE id = $1`, [String(req.params.id || '')]);
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, err, 'Unable to delete card listing.');
  }
});

adminRouter.post('/cards/clear', async (req, res) => {
  const cardIds = Array.isArray(req.body?.cardIds) ? req.body.cardIds : [];
  const baseIds = Array.isArray(req.body?.baseIds) ? req.body.baseIds : [];
  try {
    await withTransaction(async (client) => {
      if (cardIds.length > 0) {
        await client.query(`DELETE FROM card_inventory WHERE id = ANY($1::text[])`, [cardIds]);
      }
      if (baseIds.length > 0) {
        await client.query(`DELETE FROM card_bases WHERE id = ANY($1::text[])`, [baseIds]);
      }
    });
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, err, 'Unable to clear card inventory.');
  }
});

adminRouter.post('/cards/bin-metadata', async (req, res) => {
  const updates = Array.isArray(req.body?.updates) ? req.body.updates : [];
  if (updates.length === 0) {
    res.json({ ok: true });
    return;
  }
  try {
    await withTransaction(async (client) => {
      for (const item of updates) {
        await client.query(
          `UPDATE card_inventory
           SET brand = $1, type = $2, level = $3, issuer = $4, country = $5
           WHERE id = $6`,
          [
            String(item.brand ?? '').trim().toUpperCase().slice(0, 40),
            String(item.type ?? '').trim().toUpperCase().slice(0, 40),
            String(item.level ?? '').trim().toUpperCase().slice(0, 60),
            String(item.issuer ?? '').trim().slice(0, 160),
            String(item.country ?? '').trim().toUpperCase().slice(0, 40),
            String(item.id ?? ''),
          ]
        );
      }
    });
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, err, 'Unable to update card BIN metadata.');
  }
});

adminRouter.get('/orders', async (_req, res) => {
  try {
    const result = await query(`SELECT * FROM orders ORDER BY created_at DESC LIMIT 150`);
    res.json(result.rows.map((r) => mapOrderRow(r)));
  } catch (err) {
    sendErr(res, err, 'Unable to load orders.');
  }
});

adminRouter.post('/orders/:id/status', async (req, res) => {
  const status =
    req.body?.status === 'Pending' || req.body?.status === 'Refunded'
      ? req.body.status
      : 'Completed';
  try {
    await query(`UPDATE orders SET status = $1 WHERE id = $2`, [
      status,
      String(req.params.id || ''),
    ]);
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, err, 'Unable to update order status.');
  }
});

adminRouter.post('/orders/:id/refund', async (req, res) => {
  const orderId = String(req.params.id || '');
  const cleanAmount = Number(Number(req.body?.amount).toFixed(2));
  if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
    res.status(400).json({ error: 'Refund amount must be greater than $0.00.' });
    return;
  }
  try {
    const nextBalance = await withTransaction(async (client) => {
      const oRes = await client.query(`SELECT * FROM orders WHERE id = $1 FOR UPDATE`, [orderId]);
      const order = oRes.rows[0];
      if (!order) throw new HttpError(404, 'Order not found.');
      if (order.status === 'Refunded') {
        throw new HttpError(409, 'Order is already marked as refunded.');
      }
      await client.query(`UPDATE orders SET status = 'Refunded' WHERE id = $1`, [orderId]);
      const wRes = await client.query<{ balance: string }>(
        `INSERT INTO wallets (user_id, balance, is_vip, updated_at)
         VALUES ($1, $2, FALSE, NOW())
         ON CONFLICT (user_id) DO UPDATE
           SET balance = ROUND((wallets.balance + $2)::numeric, 2),
               updated_at = NOW()
         RETURNING balance`,
        [String(order.owner_id), cleanAmount]
      );
      return toNum(wRes.rows[0]?.balance, cleanAmount);
    });
    res.json({ nextBalance });
  } catch (err) {
    sendErr(res, err, 'Unable to refund order.');
  }
});

/* -------------------------------------------------------------------------- */
/* Account Deletion Requests                                                  */
/* -------------------------------------------------------------------------- */

adminRouter.get('/deletion-requests', async (_req, res) => {
  try {
    const result = await query(
      `SELECT user_id, username, status, created_at, updated_at
       FROM account_deletion_requests ORDER BY created_at DESC LIMIT 100`
    );
    res.json(
      result.rows.map((r) => ({
        userId: String(r.user_id),
        ownerId: String(r.user_id),
        username: String(r.username),
        status:
          r.status === 'approved' || r.status === 'rejected'
            ? r.status
            : 'pending',
        createdAt: toIso(r.created_at),
        updatedAt: toIso(r.updated_at),
      }))
    );
  } catch (err) {
    sendErr(res, err, 'Unable to load deletion requests.');
  }
});

adminRouter.post('/deletion-requests/:uid/status', async (req, res) => {
  const status = req.body?.status === 'approved' ? 'approved' : 'rejected';
  try {
    await query(
      `UPDATE account_deletion_requests SET status = $1, updated_at = NOW() WHERE user_id = $2`,
      [status, String(req.params.uid || '')]
    );
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, err, 'Unable to update deletion request.');
  }
});

/* -------------------------------------------------------------------------- */
/* Announcements, Discount Codes & Site Settings                              */
/* -------------------------------------------------------------------------- */

adminRouter.get('/announcements', async (_req, res) => {
  try {
    const result = await query(
      `SELECT * FROM announcements ORDER BY created_at DESC LIMIT 100`
    );
    res.json(
      result.rows.map((r) => ({
        id: String(r.id),
        message: String(r.message ?? ''),
        link: String(r.link ?? ''),
        bannerColor: String(r.banner_color || '#be123c'),
        active: Boolean(r.active),
        createdAt: toIso(r.created_at),
        updatedAt: toIso(r.updated_at),
      }))
    );
  } catch (err) {
    sendErr(res, err, 'Unable to load announcements.');
  }
});

adminRouter.post('/announcements', async (req, res) => {
  const check = validateAnnouncementInput({
    message: String(req.body?.message ?? ''),
    link: String(req.body?.link ?? ''),
    bannerColor: String(req.body?.bannerColor ?? '#be123c'),
  });
  if (!check.valid) {
    res.status(400).json({ error: check.error });
    return;
  }
  try {
    const ins = await query(
      `INSERT INTO announcements (id, message, link, banner_color, active)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [
        generateId('ann'),
        check.message,
        check.link,
        check.bannerColor,
        req.body?.active !== false,
      ]
    );
    const r = ins.rows[0];
    res.status(201).json({
      id: String(r.id),
      message: String(r.message),
      link: String(r.link),
      bannerColor: String(r.banner_color),
      active: Boolean(r.active),
      createdAt: toIso(r.created_at),
      updatedAt: toIso(r.updated_at),
    });
  } catch (err) {
    sendErr(res, err, 'Unable to create announcement.');
  }
});

adminRouter.post('/announcements/:id/toggle', async (req, res) => {
  try {
    await query(
      `UPDATE announcements SET active = $1, updated_at = NOW() WHERE id = $2`,
      [req.body?.active === true, String(req.params.id || '')]
    );
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, err, 'Unable to toggle announcement.');
  }
});

adminRouter.delete('/announcements/:id', async (req, res) => {
  try {
    await query(`DELETE FROM announcements WHERE id = $1`, [String(req.params.id || '')]);
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, err, 'Unable to delete announcement.');
  }
});

adminRouter.get('/discount-codes', async (_req, res) => {
  try {
    const result = await query(
      `SELECT * FROM discount_codes ORDER BY created_at DESC LIMIT 150`
    );
    res.json(
      result.rows.map((r) => ({
        code: String(r.code),
        type: r.type === 'fixed' ? ('fixed' as const) : ('percent' as const),
        value: toNum(r.value, 0),
        minOrder: toNum(r.min_order, 0),
        maxUses: toNum(r.max_uses, 1),
        usedCount: toNum(r.used_count, 0),
        expiresAt: String(r.expires_at ?? ''),
        active: r.active !== false,
        createdAt: toIso(r.created_at),
        updatedAt: toIso(r.updated_at),
      }))
    );
  } catch (err) {
    sendErr(res, err, 'Unable to load discount codes.');
  }
});

adminRouter.post('/discount-codes', async (req, res) => {
  const check = validateDiscountCodeInput({
    code: String(req.body?.code ?? ''),
    type: req.body?.type === 'fixed' ? 'fixed' : 'percent',
    value: String(req.body?.value ?? ''),
    minOrder: String(req.body?.minOrder ?? ''),
    maxUses: String(req.body?.maxUses ?? ''),
    expiresAt: String(req.body?.expiresAt ?? ''),
  });
  if (!check.valid) {
    res.status(400).json({ error: check.error });
    return;
  }
  try {
    const ins = await query(
      `INSERT INTO discount_codes (code, type, value, min_order, max_uses, used_count, expires_at, active)
       VALUES ($1, $2, $3, $4, $5, 0, $6, TRUE)
       ON CONFLICT (code) DO UPDATE
         SET type = $2, value = $3, min_order = $4, max_uses = $5, expires_at = $6, active = TRUE, updated_at = NOW()
       RETURNING *`,
      [check.code, check.type, check.value, check.minOrder, check.maxUses, check.expiresAt]
    );
    const r = ins.rows[0];
    res.status(201).json({
      code: String(r.code),
      type: r.type === 'fixed' ? 'fixed' : 'percent',
      value: toNum(r.value, check.value),
      minOrder: toNum(r.min_order, check.minOrder),
      maxUses: toNum(r.max_uses, check.maxUses),
      usedCount: toNum(r.used_count, 0),
      expiresAt: String(r.expires_at ?? ''),
      active: Boolean(r.active),
      createdAt: toIso(r.created_at),
      updatedAt: toIso(r.updated_at),
    });
  } catch (err) {
    sendErr(res, err, 'Unable to save discount code.');
  }
});

adminRouter.post('/discount-codes/:code/toggle', async (req, res) => {
  try {
    await query(
      `UPDATE discount_codes SET active = $1, updated_at = NOW() WHERE code = $2`,
      [req.body?.active === true, String(req.params.code || '')]
    );
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, err, 'Unable to toggle discount code.');
  }
});

adminRouter.delete('/discount-codes/:code', async (req, res) => {
  try {
    await query(`DELETE FROM discount_codes WHERE code = $1`, [String(req.params.code || '')]);
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, err, 'Unable to delete discount code.');
  }
});

adminRouter.get('/settings', async (_req, res) => {
  try {
    const result = await query<{ value: unknown; updated_at: Date }>(
      `SELECT value, updated_at FROM site_settings WHERE key = 'config' LIMIT 1`
    );
    const row = result.rows[0];
    res.json(mergeSiteSettings(row?.value, row?.updated_at));
  } catch (err) {
    sendErr(res, err, 'Unable to load site settings.');
  }
});

adminRouter.put('/settings', async (req, res) => {
  try {
    const payload = {
      paymentMethods: req.body?.paymentMethods ?? {},
      featureVisibility: req.body?.featureVisibility ?? {},
    };
    const result = await query<{ value: unknown; updated_at: Date }>(
      `INSERT INTO site_settings (key, value, updated_at)
       VALUES ('config', $1::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = $1::jsonb, updated_at = NOW()
       RETURNING value, updated_at`,
      [JSON.stringify(payload)]
    );
    res.json(mergeSiteSettings(result.rows[0]?.value, result.rows[0]?.updated_at));
  } catch (err) {
    sendErr(res, err, 'Unable to save site settings.');
  }
});

/* -------------------------------------------------------------------------- */
/* Buy Logs Admin CRUD & Starter Seed                                         */
/* -------------------------------------------------------------------------- */

adminRouter.get('/logs/categories', async (_req, res) => {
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

adminRouter.post('/logs/categories', async (req, res) => {
  const check = validateLogCategoryInput({
    name: String(req.body?.name ?? ''),
    sortOrder: req.body?.sortOrder ?? 0,
  });
  if (!check.valid) {
    res.status(400).json({ error: check.error });
    return;
  }
  try {
    const ins = await query(
      `INSERT INTO log_categories (id, name, slug, sort_order)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [generateId('cat'), check.name, check.slug, check.sortOrder]
    );
    const r = ins.rows[0];
    res.status(201).json({
      id: String(r.id),
      name: String(r.name),
      slug: String(r.slug),
      sortOrder: toNum(r.sort_order, 0),
      createdAt: toIso(r.created_at),
      updatedAt: toIso(r.updated_at),
    });
  } catch (err) {
    sendErr(res, err, 'Unable to create log category.');
  }
});

adminRouter.put('/logs/categories/:id', async (req, res) => {
  const id = String(req.params.id || '');
  const check = validateLogCategoryInput({
    name: String(req.body?.name ?? ''),
    sortOrder: req.body?.sortOrder ?? 0,
  });
  if (!check.valid) {
    res.status(400).json({ error: check.error });
    return;
  }
  try {
    const upd = await query(
      `UPDATE log_categories SET name = $1, slug = $2, sort_order = $3, updated_at = NOW()
       WHERE id = $4 RETURNING *`,
      [check.name, check.slug, check.sortOrder, id]
    );
    const r = upd.rows[0];
    res.json({
      id,
      name: check.name,
      slug: check.slug,
      sortOrder: check.sortOrder,
      updatedAt: r ? toIso(r.updated_at) : new Date().toISOString(),
    });
  } catch (err) {
    sendErr(res, err, 'Unable to update log category.');
  }
});

adminRouter.delete('/logs/categories/:id', async (req, res) => {
  try {
    await query(`DELETE FROM log_categories WHERE id = $1`, [String(req.params.id || '')]);
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, err, 'Unable to delete log category.');
  }
});

adminRouter.get('/logs/products', async (_req, res) => {
  try {
    const result = await query(
      `SELECT * FROM log_products
       ORDER BY sort_order ASC, is_hot DESC, created_at DESC LIMIT 300`
    );
    res.json(result.rows.map((r) => mapLogProductRow(r)));
  } catch (err) {
    sendErr(res, err, 'Unable to load log products.');
  }
});

adminRouter.post('/logs/products', async (req, res) => {
  const check = validateLogProductInput(req.body);
  if (!check.valid) {
    res.status(400).json({ error: check.error });
    return;
  }
  const d = check.data;
  try {
    const ins = await query(
      `INSERT INTO log_products
       (id, title, card_label, subtitle, description, category_id, category_name,
        price, price_prefix, stock, sold_count, is_hot, layout_style, accent_color,
        label_color, image_url, badge_text, delivery_note, sort_order, active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,0,$11,$12,$13,$14,$15,$16,$17,$18,$19)
       RETURNING *`,
      [
        generateId('lpr'),
        d.title,
        d.cardLabel,
        d.subtitle,
        d.description,
        d.categoryId,
        d.categoryName,
        d.price,
        d.pricePrefix,
        d.stock,
        d.isHot,
        d.layoutStyle,
        d.accentColor,
        d.labelColor,
        d.imageUrl,
        d.badgeText,
        d.deliveryNote,
        d.sortOrder,
        d.active,
      ]
    );
    res.status(201).json(mapLogProductRow(ins.rows[0]));
  } catch (err) {
    sendErr(res, err, 'Unable to create log product.');
  }
});

adminRouter.put('/logs/products/:id', async (req, res) => {
  const id = String(req.params.id || '');
  const check = validateLogProductInput(req.body);
  if (!check.valid) {
    res.status(400).json({ error: check.error });
    return;
  }
  const d = check.data;
  try {
    const upd = await query(
      `UPDATE log_products
       SET title=$1, card_label=$2, subtitle=$3, description=$4, category_id=$5, category_name=$6,
           price=$7, price_prefix=$8, stock=$9, is_hot=$10, layout_style=$11, accent_color=$12,
           label_color=$13, image_url=$14, badge_text=$15, delivery_note=$16, sort_order=$17,
           active=$18, updated_at=NOW()
       WHERE id=$19 RETURNING *`,
      [
        d.title,
        d.cardLabel,
        d.subtitle,
        d.description,
        d.categoryId,
        d.categoryName,
        d.price,
        d.pricePrefix,
        d.stock,
        d.isHot,
        d.layoutStyle,
        d.accentColor,
        d.labelColor,
        d.imageUrl,
        d.badgeText,
        d.deliveryNote,
        d.sortOrder,
        d.active,
        id,
      ]
    );
    if (!upd.rows[0]) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    res.json(mapLogProductRow(upd.rows[0]));
  } catch (err) {
    sendErr(res, err, 'Unable to update log product.');
  }
});

adminRouter.post('/logs/products/:id/active', async (req, res) => {
  try {
    await query(`UPDATE log_products SET active = $1, updated_at = NOW() WHERE id = $2`, [
      req.body?.active === true,
      String(req.params.id || ''),
    ]);
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, err, 'Unable to update product visibility.');
  }
});

adminRouter.post('/logs/products/:id/hot', async (req, res) => {
  try {
    await query(`UPDATE log_products SET is_hot = $1, updated_at = NOW() WHERE id = $2`, [
      req.body?.isHot === true,
      String(req.params.id || ''),
    ]);
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, err, 'Unable to update featured status.');
  }
});

adminRouter.delete('/logs/products/:id', async (req, res) => {
  try {
    await query(`DELETE FROM log_products WHERE id = $1`, [String(req.params.id || '')]);
    res.json({ ok: true });
  } catch (err) {
    sendErr(res, err, 'Unable to delete log product.');
  }
});

adminRouter.post('/logs/seed-starter', async (_req, res) => {
  try {
    const result = await withTransaction(async (client) => {
      const existingCatsRes = await client.query(
        `SELECT id, name, slug, sort_order, created_at, updated_at FROM log_categories`
      );
      const categoryBySlug = new Map<
        string,
        { id: string; name: string; slug: string; sortOrder: number; createdAt: string; updatedAt: string }
      >();
      const allCategories = existingCatsRes.rows.map((r) => {
        const c = {
          id: String(r.id),
          name: String(r.name),
          slug: String(r.slug),
          sortOrder: toNum(r.sort_order, 0),
          createdAt: toIso(r.created_at),
          updatedAt: toIso(r.updated_at),
        };
        categoryBySlug.set(c.slug, c);
        return c;
      });

      for (const starter of STARTER_LOG_CATEGORIES) {
        const slug = slugifyCategoryName(starter.name);
        if (categoryBySlug.has(slug)) continue;
        const ins = await client.query(
          `INSERT INTO log_categories (id, name, slug, sort_order)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (slug) DO NOTHING
           RETURNING *`,
          [generateId('cat'), starter.name, slug, starter.sortOrder]
        );
        if (ins.rows[0]) {
          const r = ins.rows[0];
          const nextCat = {
            id: String(r.id),
            name: String(r.name),
            slug: String(r.slug),
            sortOrder: toNum(r.sort_order, 0),
            createdAt: toIso(r.created_at),
            updatedAt: toIso(r.updated_at),
          };
          categoryBySlug.set(slug, nextCat);
          allCategories.push(nextCat);
        }
      }

      const createdProducts = [];
      for (const starterProd of STARTER_LOG_PRODUCTS) {
        const cat = categoryBySlug.get(starterProd.categorySlug);
        const { categorySlug: _slug, ...rest } = starterProd;
        const checked = validateLogProductInput({
          ...rest,
          categoryId: cat ? cat.id : 'general',
          categoryName: cat ? cat.name : 'General',
        });
        if (!checked.valid) continue;
        const d = checked.data;
        const ins = await client.query(
          `INSERT INTO log_products
           (id, title, card_label, subtitle, description, category_id, category_name,
            price, price_prefix, stock, sold_count, is_hot, layout_style, accent_color,
            label_color, image_url, badge_text, delivery_note, sort_order, active)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,0,$11,$12,$13,$14,$15,$16,$17,$18,$19)
           RETURNING *`,
          [
            generateId('lpr'),
            d.title,
            d.cardLabel,
            d.subtitle,
            d.description,
            d.categoryId,
            d.categoryName,
            d.price,
            d.pricePrefix,
            d.stock,
            d.isHot,
            d.layoutStyle,
            d.accentColor,
            d.labelColor,
            d.imageUrl,
            d.badgeText,
            d.deliveryNote,
            d.sortOrder,
            d.active,
          ]
        );
        createdProducts.push(mapLogProductRow(ins.rows[0]));
      }

      return {
        categories: allCategories.sort(
          (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)
        ),
        products: createdProducts,
      };
    });

    res.status(201).json(result);
  } catch (err) {
    sendErr(res, err, 'Unable to load starter catalog.');
  }
});

adminRouter.get('/logs/orders', async (_req, res) => {
  try {
    const result = await query(
      `SELECT * FROM log_orders ORDER BY created_at DESC LIMIT 200`
    );
    res.json(result.rows.map((r) => mapLogOrderRow(r)));
  } catch (err) {
    sendErr(res, err, 'Unable to load log orders.');
  }
});

adminRouter.put('/logs/orders/:id', async (req, res) => {
  const id = String(req.params.id || '');
  const status =
    req.body?.status === 'Completed' || req.body?.status === 'Refunded'
      ? req.body.status
      : 'Pending';
  const deliveryContent = String(req.body?.deliveryContent ?? '').slice(
    0,
    LOG_LIMITS.deliveryContentMax
  );
  const deliveryNote = String(req.body?.deliveryNote ?? '').slice(
    0,
    LOG_LIMITS.deliveryNoteMax
  );
  try {
    const upd = await query(
      `UPDATE log_orders
       SET status = $1, delivery_content = $2, delivery_note = $3, updated_at = NOW()
       WHERE id = $4 RETURNING updated_at`,
      [status, deliveryContent, deliveryNote, id]
    );
    res.json({
      updatedAt: upd.rows[0] ? toIso(upd.rows[0].updated_at) : new Date().toISOString(),
      deliveryContent,
      deliveryNote,
    });
  } catch (err) {
    sendErr(res, err, 'Unable to update log order.');
  }
});

adminRouter.post('/logs/orders/:id/refund', async (req, res) => {
  const orderId = String(req.params.id || '');
  try {
    const outcome = await withTransaction(async (client) => {
      const oRes = await client.query(
        `SELECT * FROM log_orders WHERE id = $1 FOR UPDATE`,
        [orderId]
      );
      const order = oRes.rows[0];
      if (!order) throw new HttpError(404, 'Log order not found.');
      if (order.status === 'Refunded') {
        throw new HttpError(409, 'This order has already been refunded.');
      }
      const totalAmount = Number(toNum(order.total_amount, 0).toFixed(2));
      if (totalAmount <= 0) {
        throw new HttpError(400, 'Order refund metadata is invalid.');
      }
      const upd = await client.query(
        `UPDATE log_orders SET status = 'Refunded', updated_at = NOW()
         WHERE id = $1 RETURNING updated_at`,
        [orderId]
      );
      const wRes = await client.query<{ balance: string }>(
        `INSERT INTO wallets (user_id, balance, is_vip, updated_at)
         VALUES ($1, $2, FALSE, NOW())
         ON CONFLICT (user_id) DO UPDATE
           SET balance = ROUND((wallets.balance + $2)::numeric, 2),
               updated_at = NOW()
         RETURNING balance`,
        [String(order.owner_id), totalAmount]
      );
      return {
        nextBalance: toNum(wRes.rows[0]?.balance, totalAmount),
        updatedAt: toIso(upd.rows[0]?.updated_at),
      };
    });
    res.json(outcome);
  } catch (err) {
    sendErr(res, err, 'Unable to refund log order.');
  }
});

adminRouter.put('/logs/config', async (req, res) => {
  const check = validateLogsStoreConfigInput(req.body);
  if (!check.valid) {
    res.status(400).json({ error: check.error });
    return;
  }
  try {
    const result = await query<{ updated_at: Date }>(
      `INSERT INTO site_settings (key, value, updated_at)
       VALUES ('logs_store', $1::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = $1::jsonb, updated_at = NOW()
       RETURNING updated_at`,
      [JSON.stringify(check.data)]
    );
    res.json({
      ...check.data,
      updatedAt: toIso(result.rows[0]?.updated_at),
    });
  } catch (err) {
    sendErr(res, err, 'Unable to save storefront settings.');
  }
});

export { adminRouter };

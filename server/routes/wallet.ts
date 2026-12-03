import crypto from 'crypto';
import { Router } from 'express';
import { db } from '../db';
import {
  AuthedRequest,
  createNotification,
  generateId,
  maskPayoutDetails,
  recordAuditLog,
  requireAuth,
  requireRole,
  roundCurrency,
  sanitizeText,
} from '../security';

const router = Router();

router.get('/wallet', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const wallet = db.prepare('SELECT * FROM wallets WHERE user_id = ?').get(user.id);
  const settings = db
    .prepare(
      'SELECT commission_rate, min_withdrawal, registration_fee, referral_reward, real_payment_gateway_enabled, demo_wallet_enabled FROM platform_settings WHERE id = 1'
    )
    .get();
  const transactions = db
    .prepare('SELECT * FROM transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
    .all(user.id);
  const paymentRecords = db
    .prepare('SELECT * FROM payment_records WHERE user_id = ? ORDER BY created_at DESC LIMIT 25')
    .all(user.id);

  res.json({ wallet, settings, transactions, paymentRecords });
});

// Client Demo Wallet top-up (Simulated credits only when enabled)
router.post('/wallet/demo-topup', requireAuth, requireRole('client'), (req: AuthedRequest, res) => {
  const client = req.user!;
  const amount = roundCurrency(Number(req.body?.amount));

  if (!Number.isFinite(amount) || amount < 100 || amount > 50000) {
    res.status(400).json({ error: 'Demo top-up amount must be between ₹100 and ₹50,000.' });
    return;
  }

  try {
    const wallet = db.transaction(() => {
      const settings = db
        .prepare('SELECT demo_wallet_enabled FROM platform_settings WHERE id = 1')
        .get() as { demo_wallet_enabled: number };

      if (!settings.demo_wallet_enabled) {
        throw new Error('DEMO_DISABLED');
      }

      const now = new Date().toISOString();
      db.prepare(
        `UPDATE wallets
         SET available_balance = ROUND(available_balance + ?, 2),
             total_added_funds = ROUND(total_added_funds + ?, 2),
             updated_at = ?
         WHERE user_id = ?`
      ).run(amount, amount, now, client.id);

      const txId = generateId('TXN');
      db.prepare(
        `INSERT INTO transactions (id, user_id, wallet_scope, type, amount, direction, reference_id, description, is_demo, status, created_at)
         VALUES (?, ?, 'client', 'demo_topup', ?, 'credit', ?, ?, 1, 'Completed', ?)`
      ).run(txId, client.id, amount, txId, 'Demo Wallet Top-up (Simulated Funds — Not Real Money)', now);

      db.prepare(
        `INSERT INTO payment_records (id, user_id, provider, amount, commission_amount, net_amount, status, webhook_verified, is_demo, created_at)
         VALUES (?, ?, 'demo_wallet', ?, 0, ?, 'Settled', 1, 1, ?)`
      ).run(generateId('PAY'), client.id, amount, amount, now);

      return db.prepare('SELECT * FROM wallets WHERE user_id = ?').get(client.id);
    })();

    res.json({ wallet, message: `₹${amount.toLocaleString('en-IN')} simulated Demo Wallet funds added.` });
  } catch (err) {
    if (err instanceof Error && err.message === 'DEMO_DISABLED') {
      res.status(403).json({ error: 'Demo Wallet mode is currently disabled by the platform Owner.' });
      return;
    }
    res.status(500).json({ error: 'Unable to add demo wallet funds.' });
  }
});

// Future-ready Real Payment Gateway architecture (Razorpay / UPI / Bank Transfer)
router.post('/payments/initiate', requireAuth, requireRole('client'), (req: AuthedRequest, res) => {
  const settings = db
    .prepare('SELECT real_payment_gateway_enabled FROM platform_settings WHERE id = 1')
    .get() as { real_payment_gateway_enabled: number };

  const hasGatewayCreds = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
  if (!settings.real_payment_gateway_enabled || !hasGatewayCreds) {
    res.status(503).json({
      code: 'PAYMENT_GATEWAY_DISABLED',
      error:
        'Real payment gateways are disabled. Enable Real Payment Gateway in Owner Settings and configure RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and RAZORPAY_WEBHOOK_SECRET on the server to process live payments.',
    });
    return;
  }

  const amount = roundCurrency(Number(req.body?.amount));
  const provider = sanitizeText(req.body?.provider, 32) || 'razorpay';
  if (!Number.isFinite(amount) || amount < 100) {
    res.status(400).json({ error: 'Minimum payment initiation amount is ₹100.' });
    return;
  }
  if (!['razorpay', 'upi', 'bank_transfer'].includes(provider)) {
    res.status(400).json({ error: 'Unsupported payment provider.' });
    return;
  }

  const paymentId = generateId('PAY');
  const orderId = `order_${crypto.randomBytes(8).toString('hex')}`;
  db.prepare(
    `INSERT INTO payment_records (id, user_id, provider, amount, commission_amount, net_amount, status, external_order_id, webhook_verified, is_demo, created_at)
     VALUES (?, ?, ?, ?, 0, ?, 'Initiated', ?, 0, 0, ?)`
  ).run(paymentId, req.user!.id, provider, amount, amount, orderId, new Date().toISOString());

  res.status(201).json({
    paymentId,
    orderId,
    amount,
    currency: 'INR',
    keyId: process.env.RAZORPAY_KEY_ID,
  });
});

router.post('/payments/verify', requireAuth, requireRole('client'), (req: AuthedRequest, res) => {
  const secret = process.env.RAZORPAY_KEY_SECRET;
  const settings = db
    .prepare('SELECT real_payment_gateway_enabled FROM platform_settings WHERE id = 1')
    .get() as { real_payment_gateway_enabled: number };

  if (!settings.real_payment_gateway_enabled || !secret) {
    res.status(503).json({ error: 'Real payment gateway verification is disabled or unconfigured.' });
    return;
  }

  const orderId = sanitizeText(req.body?.razorpay_order_id, 100);
  const paymentId = sanitizeText(req.body?.razorpay_payment_id, 100);
  const signature = sanitizeText(req.body?.razorpay_signature, 200);

  if (!orderId || !paymentId || !signature) {
    res.status(400).json({ error: 'Missing payment verification parameters.' });
    return;
  }

  const expected = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    res.status(400).json({ error: 'Invalid payment signature.' });
    return;
  }

  res.json({ verified: true, message: 'Signature verified. Awaiting final settlement.' });
});

router.post('/payments/webhook', (req, res) => {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!webhookSecret) {
    res.status(503).json({ error: 'Webhook secret not configured.' });
    return;
  }

  const signature = sanitizeText(req.headers['x-razorpay-signature'], 200);
  const payload = JSON.stringify(req.body || {});
  const expected = crypto.createHmac('sha256', webhookSecret).update(payload).digest('hex');

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    res.status(401).json({ error: 'Invalid webhook signature.' });
    return;
  }

  res.json({ received: true });
});

// Withdrawals
router.get('/withdrawals', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  if (user.role === 'owner' || user.role === 'admin') {
    const withdrawals = db
      .prepare(
        `SELECT w.*, u.full_name AS worker_name, u.email AS worker_email
         FROM withdrawals w
         JOIN users u ON u.id = w.worker_id
         ORDER BY w.created_at DESC
         LIMIT 100`
      )
      .all();
    res.json({ withdrawals });
    return;
  }

  const withdrawals = db
    .prepare(
      `SELECT id, worker_id, amount, payout_method, payout_details_masked, status, payment_reference, admin_note, created_at, updated_at
       FROM withdrawals
       WHERE worker_id = ?
       ORDER BY created_at DESC`
    )
    .all(user.id);
  res.json({ withdrawals });
});

router.post('/withdrawals', requireAuth, requireRole('worker'), (req: AuthedRequest, res) => {
  const worker = req.user!;
  const amount = roundCurrency(Number(req.body?.amount));
  const payoutMethod = req.body?.payoutMethod === 'Bank Transfer' ? 'Bank Transfer' : req.body?.payoutMethod === 'UPI' ? 'UPI' : '';

  if (!payoutMethod) {
    res.status(400).json({ error: 'Select a valid payout method (UPI or Bank Transfer).' });
    return;
  }

  const detailsObj: Record<string, string> =
    payoutMethod === 'UPI'
      ? {
          upiId: sanitizeText(req.body?.upiId, 100),
          accountHolder: sanitizeText(req.body?.accountHolder, 100),
        }
      : {
          accountHolder: sanitizeText(req.body?.accountHolder, 100),
          bankName: sanitizeText(req.body?.bankName, 80),
          accountNumber: sanitizeText(req.body?.accountNumber, 32),
          ifscCode: sanitizeText(req.body?.ifscCode, 20).toUpperCase(),
        };

  if (payoutMethod === 'UPI' && (!detailsObj.upiId || !detailsObj.upiId.includes('@'))) {
    res.status(400).json({ error: 'Enter a valid UPI ID (e.g. name@upi).' });
    return;
  }
  if (
    payoutMethod === 'Bank Transfer' &&
    (!detailsObj.accountHolder || !detailsObj.bankName || detailsObj.accountNumber.length < 6 || !detailsObj.ifscCode)
  ) {
    res.status(400).json({ error: 'Enter complete bank account holder, bank name, account number, and IFSC code.' });
    return;
  }

  try {
    const withdrawal = db.transaction(() => {
      const settings = db
        .prepare('SELECT min_withdrawal FROM platform_settings WHERE id = 1')
        .get() as { min_withdrawal: number };

      if (!Number.isFinite(amount) || amount < settings.min_withdrawal) {
        throw new Error(`MIN_WITHDRAWAL:${settings.min_withdrawal}`);
      }

      const wallet = db
        .prepare('SELECT available_balance FROM wallets WHERE user_id = ?')
        .get(worker.id) as { available_balance: number };

      if (!wallet || wallet.available_balance < amount) {
        throw new Error('INSUFFICIENT_BALANCE');
      }

      const now = new Date().toISOString();
      const wid = generateId('WDR');
      const masked = maskPayoutDetails(payoutMethod, detailsObj);

      db.prepare(
        `UPDATE wallets
         SET available_balance = ROUND(available_balance - ?, 2),
             pending_balance = ROUND(pending_balance + ?, 2),
             updated_at = ?
         WHERE user_id = ?`
      ).run(amount, amount, now, worker.id);

      db.prepare(
        `INSERT INTO withdrawals (
          id, worker_id, amount, payout_method, payout_details_masked, payout_details_json, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'Pending', ?, ?)`
      ).run(wid, worker.id, amount, payoutMethod, masked, JSON.stringify(detailsObj), now, now);

      db.prepare(
        `INSERT INTO transactions (id, user_id, wallet_scope, type, amount, direction, reference_id, description, is_demo, status, created_at)
         VALUES (?, ?, 'worker', 'withdrawal_hold', ?, 'reserve', ?, ?, 0, 'Pending', ?)`
      ).run(generateId('TXN'), worker.id, amount, wid, `Withdrawal request ${wid} via ${payoutMethod} (${masked})`, now);

      createNotification({
        userId: worker.id,
        type: 'withdrawal',
        title: 'Withdrawal Requested',
        message: `Your withdrawal request of ₹${amount.toLocaleString('en-IN')} (${wid}) is Pending review.`,
      });

      return db
        .prepare(
          'SELECT id, worker_id, amount, payout_method, payout_details_masked, status, payment_reference, admin_note, created_at, updated_at FROM withdrawals WHERE id = ?'
        )
        .get(wid);
    })();

    res.status(201).json({ withdrawal });
  } catch (err) {
    if (err instanceof Error) {
      if (err.message.startsWith('MIN_WITHDRAWAL:')) {
        const minAmt = err.message.split(':')[1];
        return void res.status(400).json({ error: `Minimum withdrawal amount is ₹${minAmt}.` });
      }
      if (err.message === 'INSUFFICIENT_BALANCE') {
        return void res.status(400).json({ error: 'Insufficient available balance for this withdrawal.' });
      }
    }
    res.status(500).json({ error: 'Unable to submit withdrawal request.' });
  }
});

// Owner/Admin manages withdrawal status & payout reference
router.patch('/withdrawals/:id', requireAuth, requireRole('owner', 'admin'), (req: AuthedRequest, res) => {
  const actor = req.user!;
  const wid = sanitizeText(req.params.id, 64);
  const nextStatus = sanitizeText(req.body?.status, 32);
  const paymentReference = sanitizeText(req.body?.paymentReference, 120);
  const adminNote = sanitizeText(req.body?.adminNote, 400);

  const validStatuses = ['Pending', 'Under Review', 'Approved', 'Processing', 'Paid', 'Rejected'];
  if (!validStatuses.includes(nextStatus)) {
    res.status(400).json({ error: 'Invalid withdrawal status.' });
    return;
  }

  try {
    const updated = db.transaction(() => {
      const w = db.prepare('SELECT * FROM withdrawals WHERE id = ?').get(wid) as
        | { id: string; worker_id: string; amount: number; status: string; payout_details_masked: string }
        | undefined;
      if (!w) throw new Error('NOT_FOUND');
      if (w.status === 'Paid' || w.status === 'Rejected') throw new Error('TERMINAL_STATE');

      const now = new Date().toISOString();

      if (nextStatus === 'Paid') {
        if (!paymentReference) throw new Error('REFERENCE_REQUIRED');
        db.prepare(
          `UPDATE wallets
           SET pending_balance = ROUND(MAX(0, pending_balance - ?), 2),
               withdrawn_amount = ROUND(withdrawn_amount + ?, 2),
               updated_at = ?
           WHERE user_id = ?`
        ).run(w.amount, w.amount, now, w.worker_id);

        db.prepare(
          `INSERT INTO transactions (id, user_id, wallet_scope, type, amount, direction, reference_id, description, is_demo, status, created_at)
           VALUES (?, ?, 'worker', 'withdrawal_paid', ?, 'debit', ?, ?, 0, 'Completed', ?)`
        ).run(
          generateId('TXN'),
          w.worker_id,
          w.amount,
          w.id,
          `Withdrawal paid (${w.payout_details_masked}) — Ref: ${paymentReference}`,
          now
        );
      } else if (nextStatus === 'Rejected') {
        db.prepare(
          `UPDATE wallets
           SET pending_balance = ROUND(MAX(0, pending_balance - ?), 2),
               available_balance = ROUND(available_balance + ?, 2),
               updated_at = ?
           WHERE user_id = ?`
        ).run(w.amount, w.amount, now, w.worker_id);

        db.prepare(
          `INSERT INTO transactions (id, user_id, wallet_scope, type, amount, direction, reference_id, description, is_demo, status, created_at)
           VALUES (?, ?, 'worker', 'withdrawal_refund', ?, 'credit', ?, ?, 0, 'Completed', ?)`
        ).run(
          generateId('TXN'),
          w.worker_id,
          w.amount,
          w.id,
          `Withdrawal ${w.id} rejected and refunded to available balance`,
          now
        );
      }

      db.prepare(
        `UPDATE withdrawals
         SET status = ?, payment_reference = COALESCE(NULLIF(?, ''), payment_reference),
             admin_note = COALESCE(NULLIF(?, ''), admin_note), updated_at = ?
         WHERE id = ?`
      ).run(nextStatus, paymentReference, adminNote, now, wid);

      createNotification({
        userId: w.worker_id,
        type: 'withdrawal_update',
        title: `Withdrawal ${nextStatus}`,
        message: `Your withdrawal ${w.id} (₹${w.amount.toLocaleString('en-IN')}) is now ${nextStatus}${
          paymentReference ? ` (Ref: ${paymentReference})` : ''
        }.`,
      });

      recordAuditLog({
        actorId: actor.id,
        actorRole: actor.role,
        action: `WITHDRAWAL_${nextStatus.toUpperCase().replace(/\s+/g, '_')}`,
        targetType: 'withdrawal',
        targetId: wid,
        details: { amount: w.amount, paymentReference, adminNote },
        ipAddress: req.ip,
      });

      return db.prepare('SELECT * FROM withdrawals WHERE id = ?').get(wid);
    })();

    res.json({ withdrawal: updated });
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === 'NOT_FOUND') return void res.status(404).json({ error: 'Withdrawal not found.' });
      if (err.message === 'TERMINAL_STATE')
        return void res.status(400).json({ error: 'Completed or rejected withdrawals cannot be modified.' });
      if (err.message === 'REFERENCE_REQUIRED')
        return void res.status(400).json({ error: 'A payment reference ID is required to mark a withdrawal as Paid.' });
    }
    res.status(500).json({ error: 'Unable to update withdrawal.' });
  }
});

export default router;

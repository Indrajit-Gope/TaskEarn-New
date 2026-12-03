import { Router } from 'express';
import { db } from '../db';
import {
  AuthedRequest,
  createNotification,
  generateId,
  recordAuditLog,
  requireAuth,
  requireRole,
  roundCurrency,
  sanitizeText,
} from '../security';

const router = Router();

router.use(requireAuth, requireRole('owner', 'admin'));

router.get('/overview', (_req, res) => {
  const totalUsers = (db.prepare('SELECT COUNT(*) AS c FROM users').get() as { c: number }).c;
  const totalWorkers = (db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'worker'").get() as { c: number }).c;
  const totalClients = (db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'client'").get() as { c: number }).c;
  const totalTasks = (db.prepare('SELECT COUNT(*) AS c FROM tasks').get() as { c: number }).c;
  const activeTasks = (db.prepare("SELECT COUNT(*) AS c FROM tasks WHERE status IN ('Active', 'Published')").get() as { c: number }).c;
  const completedTasks = (db.prepare("SELECT COUNT(*) AS c FROM tasks WHERE status = 'Completed'").get() as { c: number }).c;
  const totalTransactions = (db.prepare('SELECT COUNT(*) AS c FROM transactions').get() as { c: number }).c;

  const platformWallet = db.prepare('SELECT * FROM platform_wallet WHERE id = 1').get() as {
    total_commission: number;
    total_platform_revenue: number;
    pending_commission: number;
    settled_commission: number;
    total_refunds: number;
  };

  const totalWithdrawals = (
    db.prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM withdrawals WHERE status = 'Paid'").get() as { total: number }
  ).total;
  const pendingWithdrawals = (
    db.prepare("SELECT COUNT(*) AS c FROM withdrawals WHERE status IN ('Pending', 'Under Review', 'Approved', 'Processing')").get() as {
      c: number;
    }
  ).c;
  const pendingWithdrawalsAmount = (
    db.prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM withdrawals WHERE status IN ('Pending', 'Under Review', 'Approved', 'Processing')").get() as {
      total: number;
    }
  ).total;

  const revenueSeries = db
    .prepare(
      `SELECT substr(created_at, 1, 10) AS day,
              ROUND(SUM(CASE WHEN type = 'commission' THEN amount ELSE 0 END), 2) AS commission,
              ROUND(SUM(CASE WHEN type = 'task_earning' THEN amount ELSE 0 END), 2) AS worker_payouts
       FROM transactions
       GROUP BY substr(created_at, 1, 10)
       ORDER BY day ASC
       LIMIT 30`
    )
    .all();

  res.json({
    stats: {
      totalUsers,
      totalWorkers,
      totalClients,
      totalTasks,
      activeTasks,
      completedTasks,
      totalTransactions,
      platformCommission: platformWallet.total_commission,
      totalWithdrawals,
      pendingWithdrawals,
      pendingWithdrawalsAmount,
      platformRevenue: platformWallet.total_platform_revenue,
    },
    platformWallet,
    revenueSeries,
  });
});

// User & Admin management
router.get('/users', (_req, res) => {
  const users = db
    .prepare(
      `SELECT u.id, u.email, u.phone, u.full_name, u.role, u.status,
              u.email_verified, u.phone_verified, u.rating_avg, u.completed_tasks_count,
              u.created_at, COALESCE(w.available_balance, 0) AS available_balance,
              COALESCE(w.total_earnings, 0) AS total_earnings,
              COALESCE(w.total_spending, 0) AS total_spending
       FROM users u
       LEFT JOIN wallets w ON w.user_id = u.id
       ORDER BY u.created_at DESC`
    )
    .all();
  res.json({ users });
});

router.patch('/users/:id', (req: AuthedRequest, res) => {
  const actor = req.user!;
  const targetId = sanitizeText(req.params.id, 64);

  const target = db.prepare('SELECT id, role, status, email_verified, phone_verified FROM users WHERE id = ?').get(targetId) as
    | { id: string; role: string; status: string; email_verified: number; phone_verified: number }
    | undefined;

  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  // Strict Owner protection: nobody can suspend, demote, or alter the Owner account
  if (target.role === 'owner' && actor.id !== target.id) {
    res.status(403).json({ error: 'Owner account privileges cannot be modified by other users or admins.' });
    return;
  }

  // Only Owner can promote/demote Admin roles or modify existing Admins
  if (req.body?.role !== undefined) {
    if (actor.role !== 'owner') {
      res.status(403).json({ error: 'Only the Owner can manage Admin roles.' });
      return;
    }
    const nextRole = sanitizeText(req.body.role, 20);
    if (!['worker', 'client', 'admin'].includes(nextRole) || target.role === 'owner') {
      res.status(400).json({ error: 'Invalid role assignment.' });
      return;
    }
    db.prepare('UPDATE users SET role = ?, updated_at = ? WHERE id = ?').run(
      nextRole,
      new Date().toISOString(),
      targetId
    );
    db.prepare('UPDATE wallets SET role_scope = ? WHERE user_id = ?').run(nextRole, targetId);
  }

  if (req.body?.status !== undefined) {
    const nextStatus = req.body.status === 'suspended' ? 'suspended' : 'active';
    if (target.role === 'owner') {
      res.status(403).json({ error: 'The Owner account cannot be suspended.' });
      return;
    }
    if (target.role === 'admin' && actor.role !== 'owner') {
      res.status(403).json({ error: 'Only the Owner can suspend or reactivate Admin accounts.' });
      return;
    }
    db.prepare('UPDATE users SET status = ?, updated_at = ? WHERE id = ?').run(
      nextStatus,
      new Date().toISOString(),
      targetId
    );
  }

  if (req.body?.emailVerified !== undefined) {
    db.prepare('UPDATE users SET email_verified = ?, updated_at = ? WHERE id = ?').run(
      req.body.emailVerified ? 1 : 0,
      new Date().toISOString(),
      targetId
    );
  }

  if (req.body?.phoneVerified !== undefined) {
    db.prepare('UPDATE users SET phone_verified = ?, updated_at = ? WHERE id = ?').run(
      req.body.phoneVerified ? 1 : 0,
      new Date().toISOString(),
      targetId
    );
  }

  recordAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'USER_UPDATED',
    targetType: 'user',
    targetId,
    details: req.body || {},
    ipAddress: req.ip,
  });

  createNotification({
    userId: targetId,
    type: 'account_update',
    title: 'Account Status Updated',
    message: 'An administrator updated your verification or account permissions.',
  });

  const updated = db
    .prepare(
      'SELECT id, email, phone, full_name, role, status, email_verified, phone_verified, created_at FROM users WHERE id = ?'
    )
    .get(targetId);
  res.json({ user: updated });
});

// All tasks moderation
router.get('/tasks', (_req, res) => {
  const tasks = db
    .prepare(
      `SELECT t.*, u.full_name AS client_name, u.email AS client_email
       FROM tasks t JOIN users u ON u.id = t.client_id
       ORDER BY t.created_at DESC`
    )
    .all();
  res.json({ tasks });
});

router.patch('/tasks/:id/moderate', (req: AuthedRequest, res) => {
  const actor = req.user!;
  const taskId = sanitizeText(req.params.id, 64);
  const status = sanitizeText(req.body?.status, 32);
  const allowed = ['Active', 'Paused', 'Rejected', 'Cancelled'];
  if (!allowed.includes(status)) {
    res.status(400).json({ error: 'Invalid moderation status.' });
    return;
  }

  try {
    const task = db.transaction(() => {
      const existing = db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId) as
        | { id: string; client_id: string; title: string; reserved_budget: number; status: string }
        | undefined;
      if (!existing) throw new Error('NOT_FOUND');

      const now = new Date().toISOString();
      if ((status === 'Rejected' || status === 'Cancelled') && existing.reserved_budget > 0) {
        const refund = roundCurrency(existing.reserved_budget);
        db.prepare(
          `UPDATE wallets
           SET available_balance = ROUND(available_balance + ?, 2),
               reserved_budget = ROUND(MAX(0, reserved_budget - ?), 2),
               updated_at = ?
           WHERE user_id = ?`
        ).run(refund, refund, now, existing.client_id);

        db.prepare(
          `INSERT INTO transactions (id, user_id, wallet_scope, type, amount, direction, reference_id, description, is_demo, status, created_at)
           VALUES (?, ?, 'client', 'refund', ?, 'credit', ?, ?, 0, 'Completed', ?)`
        ).run(generateId('TXN'), existing.client_id, refund, existing.id, `Task "${existing.title}" ${status} — budget refunded`, now);

        db.prepare('UPDATE tasks SET status = ?, reserved_budget = 0, updated_at = ? WHERE id = ?').run(
          status,
          now,
          taskId
        );
      } else {
        db.prepare('UPDATE tasks SET status = ?, updated_at = ? WHERE id = ?').run(status, now, taskId);
      }

      createNotification({
        userId: existing.client_id,
        type: 'task_moderation',
        title: `Task ${status}`,
        message: `Your task "${existing.title}" status was updated to ${status} by moderation.`,
      });

      recordAuditLog({
        actorId: actor.id,
        actorRole: actor.role,
        action: `TASK_MODERATED_${status.toUpperCase()}`,
        targetType: 'task',
        targetId: taskId,
        ipAddress: req.ip,
      });

      return db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId);
    })();

    res.json({ task });
  } catch (err) {
    if (err instanceof Error && err.message === 'NOT_FOUND') {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    res.status(500).json({ error: 'Unable to moderate task.' });
  }
});

// Platform Settings (Owner-only for financial & gateway switches)
router.get('/settings', (_req, res) => {
  const settings = db.prepare('SELECT * FROM platform_settings WHERE id = 1').get();
  res.json({ settings });
});

router.patch('/settings', requireRole('owner'), (req: AuthedRequest, res) => {
  const actor = req.user!;
  const current = db.prepare('SELECT * FROM platform_settings WHERE id = 1').get() as {
    commission_rate: number;
    min_withdrawal: number;
    registration_fee: number;
    referral_reward: number;
    real_payment_gateway_enabled: number;
    demo_wallet_enabled: number;
    require_task_approval: number;
    site_tagline: string;
    announcement_banner: string;
  };

  const commissionRate =
    req.body?.commissionRate !== undefined ? roundCurrency(Number(req.body.commissionRate)) : current.commission_rate;
  const minWithdrawal =
    req.body?.minWithdrawal !== undefined ? roundCurrency(Number(req.body.minWithdrawal)) : current.min_withdrawal;
  const referralReward =
    req.body?.referralReward !== undefined ? roundCurrency(Number(req.body.referralReward)) : current.referral_reward;
  const realGateway =
    req.body?.realPaymentGatewayEnabled !== undefined
      ? req.body.realPaymentGatewayEnabled
        ? 1
        : 0
      : current.real_payment_gateway_enabled;
  const demoWallet =
    req.body?.demoWalletEnabled !== undefined ? (req.body.demoWalletEnabled ? 1 : 0) : current.demo_wallet_enabled;
  const requireApproval =
    req.body?.requireTaskApproval !== undefined
      ? req.body.requireTaskApproval
        ? 1
        : 0
      : current.require_task_approval;
  const siteTagline =
    req.body?.siteTagline !== undefined ? sanitizeText(req.body.siteTagline, 120) : current.site_tagline;
  const announcementBanner =
    req.body?.announcementBanner !== undefined
      ? sanitizeText(req.body.announcementBanner, 300)
      : current.announcement_banner;

  if (!Number.isFinite(commissionRate) || commissionRate < 0 || commissionRate > 50) {
    res.status(400).json({ error: 'Commission rate must be between 0% and 50%.' });
    return;
  }
  if (!Number.isFinite(minWithdrawal) || minWithdrawal < 0) {
    res.status(400).json({ error: 'Minimum withdrawal cannot be negative.' });
    return;
  }

  db.prepare(
    `UPDATE platform_settings
     SET commission_rate = ?, min_withdrawal = ?, referral_reward = ?,
         real_payment_gateway_enabled = ?, demo_wallet_enabled = ?, require_task_approval = ?,
         site_tagline = ?, announcement_banner = ?, updated_at = ?
     WHERE id = 1`
  ).run(
    commissionRate,
    minWithdrawal,
    referralReward,
    realGateway,
    demoWallet,
    requireApproval,
    siteTagline,
    announcementBanner,
    new Date().toISOString()
  );

  recordAuditLog({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'PLATFORM_SETTINGS_UPDATED',
    targetType: 'platform_settings',
    targetId: '1',
    details: { commissionRate, minWithdrawal, referralReward, realGateway, demoWallet, requireApproval },
    ipAddress: req.ip,
  });

  res.json({ settings: db.prepare('SELECT * FROM platform_settings WHERE id = 1').get() });
});

// Categories CMS
router.get('/categories', (_req, res) => {
  res.json({ categories: db.prepare('SELECT * FROM categories ORDER BY sort_order ASC').all() });
});

router.post('/categories', (req: AuthedRequest, res) => {
  const name = sanitizeText(req.body?.name, 60);
  const description = sanitizeText(req.body?.description, 200);
  if (!name || !description) {
    res.status(400).json({ error: 'Category name and description are required.' });
    return;
  }
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const id = generateId('CAT');
  const maxOrder = (db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM categories').get() as { m: number }).m;
  db.prepare(
    'INSERT INTO categories (id, name, slug, description, is_active, sort_order) VALUES (?, ?, ?, ?, 1, ?)'
  ).run(id, name, slug, description, maxOrder + 1);

  recordAuditLog({
    actorId: req.user!.id,
    actorRole: req.user!.role,
    action: 'CATEGORY_CREATED',
    targetType: 'category',
    targetId: id,
    details: { name },
    ipAddress: req.ip,
  });

  res.status(201).json({ category: db.prepare('SELECT * FROM categories WHERE id = ?').get(id) });
});

router.patch('/categories/:id', (req: AuthedRequest, res) => {
  const id = sanitizeText(req.params.id, 64);
  const isActive = req.body?.isActive !== undefined ? (req.body.isActive ? 1 : 0) : undefined;
  const description = req.body?.description !== undefined ? sanitizeText(req.body.description, 200) : undefined;
  if (isActive !== undefined) {
    db.prepare('UPDATE categories SET is_active = ? WHERE id = ?').run(isActive, id);
  }
  if (description !== undefined) {
    db.prepare('UPDATE categories SET description = ? WHERE id = ?').run(description, id);
  }
  res.json({ category: db.prepare('SELECT * FROM categories WHERE id = ?').get(id) });
});

// Announcements CMS
router.get('/announcements', (_req, res) => {
  res.json({ announcements: db.prepare('SELECT * FROM announcements ORDER BY created_at DESC').all() });
});

router.post('/announcements', (req: AuthedRequest, res) => {
  const title = sanitizeText(req.body?.title, 120);
  const content = sanitizeText(req.body?.content, 1000);
  const audience = ['all', 'worker', 'client'].includes(req.body?.audience) ? req.body.audience : 'all';
  if (!title || !content) {
    res.status(400).json({ error: 'Announcement title and content are required.' });
    return;
  }
  const id = generateId('ANN');
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO announcements (id, title, content, audience, is_active, created_by, created_at) VALUES (?, ?, ?, ?, 1, ?, ?)'
  ).run(id, title, content, audience, req.user!.id, now);

  res.status(201).json({ announcement: db.prepare('SELECT * FROM announcements WHERE id = ?').get(id) });
});

router.patch('/announcements/:id', (req, res) => {
  const id = sanitizeText(req.params.id, 64);
  const isActive = req.body?.isActive ? 1 : 0;
  db.prepare('UPDATE announcements SET is_active = ? WHERE id = ?').run(isActive, id);
  res.json({ announcement: db.prepare('SELECT * FROM announcements WHERE id = ?').get(id) });
});

// FAQs CMS
router.get('/faqs', (_req, res) => {
  res.json({ faqs: db.prepare('SELECT * FROM faqs ORDER BY sort_order ASC').all() });
});

router.post('/faqs', (req, res) => {
  const question = sanitizeText(req.body?.question, 240);
  const answer = sanitizeText(req.body?.answer, 1500);
  if (!question || !answer) {
    res.status(400).json({ error: 'Question and answer are required.' });
    return;
  }
  const id = generateId('FAQ');
  const maxOrder = (db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM faqs').get() as { m: number }).m;
  db.prepare('INSERT INTO faqs (id, question, answer, sort_order, is_active) VALUES (?, ?, ?, ?, 1)').run(
    id,
    question,
    answer,
    maxOrder + 1
  );
  res.status(201).json({ faq: db.prepare('SELECT * FROM faqs WHERE id = ?').get(id) });
});

router.delete('/faqs/:id', (req, res) => {
  const id = sanitizeText(req.params.id, 64);
  db.prepare('DELETE FROM faqs WHERE id = ?').run(id);
  res.json({ ok: true });
});

// Audit Logs & Financial Reports
router.get('/logs', (_req, res) => {
  const logs = db
    .prepare(
      `SELECT l.*, u.full_name AS actor_name, u.email AS actor_email
       FROM admin_logs l
       LEFT JOIN users u ON u.id = l.actor_id
       ORDER BY l.created_at DESC
       LIMIT 150`
    )
    .all();
  res.json({ logs });
});

router.get('/reports', (req, res) => {
  const transactions = db
    .prepare('SELECT * FROM transactions ORDER BY created_at DESC LIMIT 200')
    .all() as Array<{
    id: string;
    user_id: string;
    wallet_scope: string;
    type: string;
    amount: number;
    direction: string;
    reference_id: string;
    description: string;
    is_demo: number;
    status: string;
    created_at: string;
  }>;

  const paymentRecords = db.prepare('SELECT * FROM payment_records ORDER BY created_at DESC LIMIT 200').all();
  const contactMessages = db.prepare('SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT 50').all();

  if (req.query.format === 'csv') {
    const header = 'ID,UserID,Scope,Type,Amount,Direction,ReferenceID,IsDemo,Status,CreatedAt\n';
    const rows = transactions
      .map(
        (t) =>
          `"${t.id}","${t.user_id}","${t.wallet_scope}","${t.type}",${t.amount},"${t.direction}","${t.reference_id}",${t.is_demo},"${t.status}","${t.created_at}"`
      )
      .join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="taskearn-ledger-report.csv"');
    res.send(header + rows);
    return;
  }

  res.json({ transactions, paymentRecords, contactMessages });
});

export default router;

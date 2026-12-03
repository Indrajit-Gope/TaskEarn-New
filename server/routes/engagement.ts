import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import { db } from '../db';
import {
  AuthedRequest,
  createNotification,
  createRateLimiter,
  generateId,
  recordAuditLog,
  requireAuth,
  sanitizeText,
} from '../security';

const router = Router();
const uploadLimiter = createRateLimiter(30, 60_000);

const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const ALLOWED_MIME_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
  'text/plain': 'txt',
};

// Secure base64 file upload endpoint with MIME & size validation
router.post('/uploads', requireAuth, uploadLimiter, (req: AuthedRequest, res) => {
  const fileName = sanitizeText(req.body?.fileName, 120) || 'attachment';
  const mimeType = sanitizeText(req.body?.mimeType, 80).toLowerCase();
  const dataBase64 = typeof req.body?.dataBase64 === 'string' ? req.body.dataBase64 : '';

  const ext = ALLOWED_MIME_EXT[mimeType];
  if (!ext) {
    res.status(400).json({ error: 'Unsupported file type. Allowed: PNG, JPG, WEBP, PDF, TXT.' });
    return;
  }

  const cleaned = dataBase64.replace(/^data:[^;]+;base64,/, '');
  const buffer = Buffer.from(cleaned, 'base64');
  if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
    res.status(400).json({ error: 'File must be between 1 byte and 5 MB.' });
    return;
  }

  const safeStoredName = `${Date.now()}_${crypto.randomBytes(8).toString('hex')}.${ext}`;
  const resolved = path.resolve(UPLOADS_DIR, safeStoredName);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    res.status(400).json({ error: 'Invalid upload path.' });
    return;
  }

  fs.writeFileSync(resolved, buffer);
  res.status(201).json({
    url: `/api/uploads/${safeStoredName}`,
    originalName: fileName,
    mimeType,
    size: buffer.length,
  });
});

router.get('/uploads/:filename', (req, res) => {
  const filename = sanitizeText(req.params.filename, 120);
  if (!/^[a-zA-Z0-9_.\-]+$/.test(filename)) {
    res.status(400).json({ error: 'Invalid filename.' });
    return;
  }
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(resolved);
});

// Notifications
router.get('/notifications', requireAuth, (req: AuthedRequest, res) => {
  const notifications = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
    .all(req.user!.id);
  const unreadCount = (
    db.prepare('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND is_read = 0').get(req.user!.id) as {
      c: number;
    }
  ).c;
  res.json({ notifications, unreadCount });
});

router.patch('/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
  const id = sanitizeText(req.params.id, 64);
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(id, req.user!.id);
  res.json({ ok: true });
});

router.post('/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
  res.json({ ok: true });
});

// Referrals
router.get('/referrals', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const settings = db.prepare('SELECT referral_reward FROM platform_settings WHERE id = 1').get() as {
    referral_reward: number;
  };
  const referrals = db
    .prepare(
      `SELECT r.*, u.full_name AS referred_name, u.role AS referred_role, u.created_at AS joined_at
       FROM referrals r
       JOIN users u ON u.id = r.referred_user_id
       WHERE r.referrer_id = ?
       ORDER BY r.created_at DESC`
    )
    .all(user.id);

  const completed = referrals.filter((r: unknown) => (r as { status: string }).status === 'Completed');
  const totalEarned = completed.reduce(
    (sum: number, r: unknown) => sum + Number((r as { reward_amount: number }).reward_amount || 0),
    0
  );

  res.json({
    referralCode: user.referral_code,
    referralReward: settings.referral_reward,
    stats: {
      totalReferrals: referrals.length,
      successfulReferrals: completed.length,
      totalEarned,
    },
    referrals,
  });
});

// Reviews (strictly verified against approved task submissions)
router.get('/reviews', (req, res) => {
  const userId = sanitizeText(req.query.userId, 64);
  if (userId) {
    const reviews = db
      .prepare(
        `SELECT r.*, t.title AS task_title, reviewer.full_name AS reviewer_name
         FROM reviews r
         JOIN tasks t ON t.id = r.task_id
         JOIN users reviewer ON reviewer.id = r.reviewer_id
         WHERE r.reviewee_id = ?
         ORDER BY r.created_at DESC`
      )
      .all(userId);
    res.json({ reviews });
    return;
  }
  const reviews = db
    .prepare(
      `SELECT r.*, t.title AS task_title, reviewer.full_name AS reviewer_name, reviewee.full_name AS reviewee_name
       FROM reviews r
       JOIN tasks t ON t.id = r.task_id
       JOIN users reviewer ON reviewer.id = r.reviewer_id
       JOIN users reviewee ON reviewee.id = r.reviewee_id
       ORDER BY r.created_at DESC LIMIT 30`
    )
    .all();
  res.json({ reviews });
});

router.post('/reviews', requireAuth, (req: AuthedRequest, res) => {
  const reviewer = req.user!;
  const taskId = sanitizeText(req.body?.taskId, 64);
  const revieweeId = sanitizeText(req.body?.revieweeId, 64);
  const rating = Math.floor(Number(req.body?.rating));
  const comment = sanitizeText(req.body?.comment, 800);

  if (!taskId || !revieweeId || !Number.isFinite(rating) || rating < 1 || rating > 5 || !comment) {
    res.status(400).json({ error: 'Provide task, recipient, rating (1-5), and written review.' });
    return;
  }
  if (reviewer.id === revieweeId) {
    res.status(400).json({ error: 'You cannot review yourself.' });
    return;
  }

  // Verify completed approved work connecting reviewer and reviewee
  const eligibleSub = db
    .prepare(
      `SELECT s.id
       FROM submissions s
       JOIN tasks t ON t.id = s.task_id
       WHERE s.task_id = ?
         AND s.status = 'Approved'
         AND ((t.client_id = ? AND s.worker_id = ?) OR (s.worker_id = ? AND t.client_id = ?))
       LIMIT 1`
    )
    .get(taskId, reviewer.id, revieweeId, reviewer.id, revieweeId) as { id: string } | undefined;

  if (!eligibleSub) {
    res.status(403).json({ error: 'Reviews can only be posted for completed and approved task transactions.' });
    return;
  }

  try {
    const review = db.transaction(() => {
      const existing = db
        .prepare('SELECT id FROM reviews WHERE task_id = ? AND reviewer_id = ? AND reviewee_id = ?')
        .get(taskId, reviewer.id, revieweeId);
      if (existing) throw new Error('DUPLICATE_REVIEW');

      const reviewId = generateId('REV');
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO reviews (id, task_id, reviewer_id, reviewee_id, reviewer_role, rating, comment, verified_transaction_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(reviewId, taskId, reviewer.id, revieweeId, reviewer.role, rating, comment, eligibleSub.id, now);

      const agg = db
        .prepare('SELECT AVG(rating) AS avg_r, COUNT(*) AS cnt FROM reviews WHERE reviewee_id = ?')
        .get(revieweeId) as { avg_r: number; cnt: number };

      db.prepare('UPDATE users SET rating_avg = ?, rating_count = ?, updated_at = ? WHERE id = ?').run(
        Math.round((agg.avg_r || 0) * 100) / 100,
        agg.cnt,
        now,
        revieweeId
      );

      return db.prepare('SELECT * FROM reviews WHERE id = ?').get(reviewId);
    })();

    res.status(201).json({ review });
  } catch (err) {
    if (err instanceof Error && err.message === 'DUPLICATE_REVIEW') {
      res.status(409).json({ error: 'You have already reviewed this user for this task.' });
      return;
    }
    res.status(500).json({ error: 'Unable to publish review.' });
  }
});

// Support Tickets
router.get('/support/tickets', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  if (user.role === 'owner' || user.role === 'admin') {
    const tickets = db
      .prepare(
        `SELECT st.*, u.full_name AS user_name, u.email AS user_email, u.role AS user_role
         FROM support_tickets st
         JOIN users u ON u.id = st.user_id
         ORDER BY st.updated_at DESC`
      )
      .all();
    res.json({ tickets });
    return;
  }

  const tickets = db
    .prepare('SELECT * FROM support_tickets WHERE user_id = ? ORDER BY updated_at DESC')
    .all(user.id);
  res.json({ tickets });
});

router.post('/support/tickets', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const subject = sanitizeText(req.body?.subject, 160);
  const category = sanitizeText(req.body?.category, 60) || 'General';
  const description = sanitizeText(req.body?.description, 3000);
  const attachments = Array.isArray(req.body?.attachments)
    ? req.body.attachments.slice(0, 4).map((a: unknown) => sanitizeText(a, 400)).filter(Boolean)
    : [];

  if (!subject || !description) {
    res.status(400).json({ error: 'Subject and description are required.' });
    return;
  }

  const id = generateId('TKT');
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO support_tickets (id, user_id, subject, category, description, attachments_json, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'Open', ?, ?)`
  ).run(id, user.id, subject, category, description, JSON.stringify(attachments), now, now);

  const ticket = db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(id);
  res.status(201).json({ ticket });
});

router.get('/support/tickets/:id', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const id = sanitizeText(req.params.id, 64);
  const ticket = db
    .prepare(
      `SELECT st.*, u.full_name AS user_name, u.role AS user_role
       FROM support_tickets st JOIN users u ON u.id = st.user_id WHERE st.id = ?`
    )
    .get(id) as { id: string; user_id: string } | undefined;

  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found.' });
    return;
  }
  if (ticket.user_id !== user.id && user.role !== 'owner' && user.role !== 'admin') {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }

  const replies = db
    .prepare(
      `SELECT r.*, u.full_name AS sender_name
       FROM ticket_replies r JOIN users u ON u.id = r.sender_id
       WHERE r.ticket_id = ? ORDER BY r.created_at ASC`
    )
    .all(id);

  res.json({ ticket, replies });
});

router.post('/support/tickets/:id/replies', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const id = sanitizeText(req.params.id, 64);
  const message = sanitizeText(req.body?.message, 2000);
  if (!message) {
    res.status(400).json({ error: 'Reply message cannot be empty.' });
    return;
  }

  const ticket = db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(id) as
    | { id: string; user_id: string; subject: string }
    | undefined;
  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found.' });
    return;
  }
  const isStaff = user.role === 'owner' || user.role === 'admin';
  if (ticket.user_id !== user.id && !isStaff) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }

  const now = new Date().toISOString();
  const replyId = generateId('RPL');
  db.prepare(
    `INSERT INTO ticket_replies (id, ticket_id, sender_id, sender_role, message, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(replyId, id, user.id, user.role, message, now);

  if (isStaff) {
    db.prepare("UPDATE support_tickets SET status = CASE WHEN status = 'Open' THEN 'In Progress' ELSE status END, updated_at = ? WHERE id = ?").run(
      now,
      id
    );
    createNotification({
      userId: ticket.user_id,
      type: 'support_reply',
      title: 'Support Ticket Update',
      message: `Staff replied to ticket "${ticket.subject}".`,
    });
  } else {
    db.prepare('UPDATE support_tickets SET updated_at = ? WHERE id = ?').run(now, id);
  }

  const reply = db
    .prepare('SELECT r.*, u.full_name AS sender_name FROM ticket_replies r JOIN users u ON u.id = r.sender_id WHERE r.id = ?')
    .get(replyId);
  res.status(201).json({ reply });
});

router.patch('/support/tickets/:id/status', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const id = sanitizeText(req.params.id, 64);
  const status = sanitizeText(req.body?.status, 32);
  if (!['Open', 'In Progress', 'Resolved', 'Closed'].includes(status)) {
    res.status(400).json({ error: 'Invalid ticket status.' });
    return;
  }

  const ticket = db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(id) as { id: string; user_id: string } | undefined;
  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found.' });
    return;
  }
  const isStaff = user.role === 'owner' || user.role === 'admin';
  if (!isStaff && !(ticket.user_id === user.id && status === 'Closed')) {
    res.status(403).json({ error: 'Unauthorized status change.' });
    return;
  }

  db.prepare('UPDATE support_tickets SET status = ?, updated_at = ? WHERE id = ?').run(
    status,
    new Date().toISOString(),
    id
  );
  if (isStaff) {
    recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'SUPPORT_TICKET_STATUS',
      targetType: 'support_ticket',
      targetId: id,
      details: { status },
      ipAddress: req.ip,
    });
  }
  res.json({ ticket: db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(id) });
});

export default router;

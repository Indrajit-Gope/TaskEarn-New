import { Router } from 'express';
import { db } from '../db';
import { createRateLimiter, generateId, isValidEmail, sanitizeText } from '../security';

const router = Router();
const contactLimiter = createRateLimiter(10, 60_000);

router.get('/stats', (_req, res) => {
  const totalUsers = (db.prepare("SELECT COUNT(*) AS c FROM users WHERE status = 'active'").get() as { c: number }).c;
  const totalWorkers = (db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'worker' AND status = 'active'").get() as { c: number }).c;
  const totalClients = (db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'client' AND status = 'active'").get() as { c: number }).c;
  const activeTasks = (db.prepare("SELECT COUNT(*) AS c FROM tasks WHERE status IN ('Active', 'Published')").get() as { c: number }).c;
  const completedTasks = (db.prepare("SELECT COUNT(*) AS c FROM tasks WHERE status = 'Completed'").get() as { c: number }).c;
  const totalPaidOut = (
    db.prepare("SELECT COALESCE(SUM(total_earnings), 0) AS total FROM wallets WHERE role_scope = 'worker'").get() as {
      total: number;
    }
  ).total;
  const settings = db.prepare('SELECT commission_rate, min_withdrawal, registration_fee, demo_wallet_enabled, real_payment_gateway_enabled, site_tagline, announcement_banner FROM platform_settings WHERE id = 1').get();

  res.json({
    stats: {
      totalUsers,
      totalWorkers,
      totalClients,
      activeTasks,
      completedTasks,
      totalPaidOut,
    },
    settings,
  });
});

router.get('/categories', (_req, res) => {
  const categories = db
    .prepare(
      `SELECT c.*,
              (SELECT COUNT(*) FROM tasks t WHERE t.category = c.name AND t.status IN ('Active', 'Published')) AS active_task_count
       FROM categories c
       WHERE c.is_active = 1
       ORDER BY c.sort_order ASC`
    )
    .all();
  res.json({ categories });
});

router.get('/faqs', (_req, res) => {
  const faqs = db
    .prepare('SELECT id, question, answer, sort_order FROM faqs WHERE is_active = 1 ORDER BY sort_order ASC')
    .all();
  res.json({ faqs });
});

router.get('/announcements', (_req, res) => {
  const announcements = db
    .prepare('SELECT id, title, content, audience, created_at FROM announcements WHERE is_active = 1 ORDER BY created_at DESC LIMIT 10')
    .all();
  res.json({ announcements });
});

router.get('/leaderboard', (_req, res) => {
  const topWorkers = db
    .prepare(
      `SELECT u.id, u.full_name, u.avatar_url, u.bio, u.rating_avg, u.rating_count,
              u.completed_tasks_count, COALESCE(w.total_earnings, 0) AS verified_earnings
       FROM users u
       LEFT JOIN wallets w ON w.user_id = u.id
       WHERE u.role = 'worker' AND u.status = 'active'
       ORDER BY u.completed_tasks_count DESC, verified_earnings DESC, u.rating_avg DESC
       LIMIT 20`
    )
    .all();

  const recentReviews = db
    .prepare(
      `SELECT r.id, r.task_id, r.rating, r.comment, r.created_at,
              t.title AS task_title,
              reviewer.full_name AS reviewer_name,
              reviewee.full_name AS reviewee_name,
              r.reviewer_role
       FROM reviews r
       JOIN tasks t ON t.id = r.task_id
       JOIN users reviewer ON reviewer.id = r.reviewer_id
       JOIN users reviewee ON reviewee.id = r.reviewee_id
       ORDER BY r.created_at DESC
       LIMIT 15`
    )
    .all();

  res.json({ topWorkers, recentReviews });
});

router.post('/contact', contactLimiter, (req, res) => {
  const name = sanitizeText(req.body?.name, 100);
  const email = sanitizeText(req.body?.email, 160).toLowerCase();
  const subject = sanitizeText(req.body?.subject, 160);
  const message = sanitizeText(req.body?.message, 2000);

  if (!name || !isValidEmail(email) || !subject || !message) {
    res.status(400).json({ error: 'Please provide a valid name, email, subject, and message.' });
    return;
  }

  const id = generateId('MSG');
  db.prepare(
    'INSERT INTO contact_messages (id, name, email, subject, message, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(id, name, email, subject, message, new Date().toISOString());

  res.status(201).json({ id, message: 'Your inquiry has been received by the TaskEarn team.' });
});

export default router;

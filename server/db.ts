import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'taskearn.db');
export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      phone TEXT DEFAULT '',
      full_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('worker', 'client', 'admin', 'owner')),
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
      email_verified INTEGER NOT NULL DEFAULT 0,
      phone_verified INTEGER NOT NULL DEFAULT 0,
      avatar_url TEXT DEFAULT '',
      bio TEXT DEFAULT '',
      skills_json TEXT DEFAULT '[]',
      referral_code TEXT NOT NULL UNIQUE,
      referred_by TEXT DEFAULT '',
      rating_avg REAL NOT NULL DEFAULT 0,
      rating_count INTEGER NOT NULL DEFAULT 0,
      completed_tasks_count INTEGER NOT NULL DEFAULT 0,
      language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'bn')),
      theme TEXT NOT NULL DEFAULT 'light' CHECK (theme IN ('light', 'dark')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS owner_bootstrap (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      owner_user_id TEXT NOT NULL,
      passcode_hash TEXT NOT NULL,
      claimed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS wallets (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      role_scope TEXT NOT NULL CHECK (role_scope IN ('worker', 'client', 'admin', 'owner')),
      available_balance REAL NOT NULL DEFAULT 0 CHECK (available_balance >= 0),
      pending_balance REAL NOT NULL DEFAULT 0 CHECK (pending_balance >= 0),
      reserved_budget REAL NOT NULL DEFAULT 0 CHECK (reserved_budget >= 0),
      total_earnings REAL NOT NULL DEFAULT 0 CHECK (total_earnings >= 0),
      total_added_funds REAL NOT NULL DEFAULT 0 CHECK (total_added_funds >= 0),
      total_spending REAL NOT NULL DEFAULT 0 CHECK (total_spending >= 0),
      withdrawn_amount REAL NOT NULL DEFAULT 0 CHECK (withdrawn_amount >= 0),
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS platform_wallet (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      total_commission REAL NOT NULL DEFAULT 0 CHECK (total_commission >= 0),
      total_platform_revenue REAL NOT NULL DEFAULT 0 CHECK (total_platform_revenue >= 0),
      pending_commission REAL NOT NULL DEFAULT 0 CHECK (pending_commission >= 0),
      settled_commission REAL NOT NULL DEFAULT 0 CHECK (settled_commission >= 0),
      total_refunds REAL NOT NULL DEFAULT 0 CHECK (total_refunds >= 0),
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES users(id),
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      instructions TEXT NOT NULL,
      required_proof TEXT NOT NULL,
      payment_per_worker REAL NOT NULL CHECK (payment_per_worker > 0),
      total_slots INTEGER NOT NULL CHECK (total_slots >= 1),
      remaining_slots INTEGER NOT NULL CHECK (remaining_slots >= 0),
      reserved_budget REAL NOT NULL DEFAULT 0 CHECK (reserved_budget >= 0),
      deadline TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN (
        'Draft', 'Pending Approval', 'Published', 'Active', 'Paused', 'Completed', 'Rejected', 'Cancelled'
      )),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS applications (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
      worker_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      cover_note TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Accepted', 'Rejected')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(task_id, worker_id)
    );

    CREATE TABLE IF NOT EXISTS submissions (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
      application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      worker_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      proof_text TEXT NOT NULL,
      attachment_urls_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'Submitted' CHECK (status IN ('Submitted', 'Approved', 'Rejected')),
      reviewer_note TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      reviewed_at TEXT DEFAULT '',
      UNIQUE(task_id, worker_id)
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      wallet_scope TEXT NOT NULL,
      type TEXT NOT NULL,
      amount REAL NOT NULL CHECK (amount >= 0),
      direction TEXT NOT NULL CHECK (direction IN ('credit', 'debit', 'reserve')),
      reference_id TEXT DEFAULT '',
      description TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Completed',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS withdrawals (
      id TEXT PRIMARY KEY,
      worker_id TEXT NOT NULL REFERENCES users(id),
      amount REAL NOT NULL CHECK (amount > 0),
      payout_method TEXT NOT NULL CHECK (payout_method IN ('UPI', 'Bank Transfer')),
      payout_details_masked TEXT NOT NULL,
      payout_details_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN (
        'Pending', 'Under Review', 'Approved', 'Processing', 'Paid', 'Rejected'
      )),
      payment_reference TEXT DEFAULT '',
      admin_note TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payment_records (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      provider TEXT NOT NULL CHECK (provider IN ('demo_wallet', 'razorpay', 'upi', 'bank_transfer')),
      amount REAL NOT NULL CHECK (amount >= 0),
      commission_amount REAL NOT NULL DEFAULT 0 CHECK (commission_amount >= 0),
      net_amount REAL NOT NULL DEFAULT 0 CHECK (net_amount >= 0),
      status TEXT NOT NULL CHECK (status IN ('Initiated', 'Verified', 'Settled', 'Refunded', 'Failed')),
      external_order_id TEXT DEFAULT '',
      external_payment_id TEXT DEFAULT '',
      webhook_verified INTEGER NOT NULL DEFAULT 0,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS referrals (
      id TEXT PRIMARY KEY,
      referrer_id TEXT NOT NULL REFERENCES users(id),
      referred_user_id TEXT NOT NULL UNIQUE REFERENCES users(id),
      referral_code TEXT NOT NULL,
      reward_amount REAL NOT NULL DEFAULT 0 CHECK (reward_amount >= 0),
      status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Completed', 'Rejected')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      link TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS support_tickets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      subject TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'General',
      description TEXT NOT NULL,
      attachments_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'In Progress', 'Resolved', 'Closed')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ticket_replies (
      id TEXT PRIMARY KEY,
      ticket_id TEXT NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
      sender_id TEXT NOT NULL REFERENCES users(id),
      sender_role TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
      reviewer_id TEXT NOT NULL REFERENCES users(id),
      reviewee_id TEXT NOT NULL REFERENCES users(id),
      reviewer_role TEXT NOT NULL,
      rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
      comment TEXT NOT NULL,
      verified_transaction_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(task_id, reviewer_id, reviewee_id)
    );

    CREATE TABLE IF NOT EXISTS announcements (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      audience TEXT NOT NULL DEFAULT 'all' CHECK (audience IN ('all', 'worker', 'client')),
      is_active INTEGER NOT NULL DEFAULT 1,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS faqs (
      id TEXT PRIMARY KEY,
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS platform_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      commission_rate REAL NOT NULL DEFAULT 10 CHECK (commission_rate >= 0 AND commission_rate <= 50),
      min_withdrawal REAL NOT NULL DEFAULT 500 CHECK (min_withdrawal >= 0),
      registration_fee REAL NOT NULL DEFAULT 0 CHECK (registration_fee >= 0),
      referral_reward REAL NOT NULL DEFAULT 50 CHECK (referral_reward >= 0),
      real_payment_gateway_enabled INTEGER NOT NULL DEFAULT 0,
      demo_wallet_enabled INTEGER NOT NULL DEFAULT 1,
      require_task_approval INTEGER NOT NULL DEFAULT 0,
      site_tagline TEXT NOT NULL DEFAULT 'Work • Complete Tasks • Earn Money',
      announcement_banner TEXT DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      details_json TEXT NOT NULL DEFAULT '{}',
      ip_address TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS contact_messages (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_tasks_status_cat ON tasks(status, category);
    CREATE INDEX IF NOT EXISTS idx_tasks_client ON tasks(client_id);
    CREATE INDEX IF NOT EXISTS idx_apps_worker ON applications(worker_id);
    CREATE INDEX IF NOT EXISTS idx_apps_task ON applications(task_id);
    CREATE INDEX IF NOT EXISTS idx_subs_task ON submissions(task_id);
    CREATE INDEX IF NOT EXISTS idx_subs_worker ON submissions(worker_id);
    CREATE INDEX IF NOT EXISTS idx_tx_user ON transactions(user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id, is_read);
  `);

  const now = new Date().toISOString();

  // Seed singleton platform_settings if missing
  const settingsCount = db.prepare('SELECT COUNT(*) AS c FROM platform_settings').get() as { c: number };
  if (settingsCount.c === 0) {
    db.prepare(`
      INSERT INTO platform_settings (
        id, commission_rate, min_withdrawal, registration_fee, referral_reward,
        real_payment_gateway_enabled, demo_wallet_enabled, require_task_approval,
        site_tagline, announcement_banner, updated_at
      ) VALUES (1, 10, 500, 0, 50, 0, 1, 0, 'Work • Complete Tasks • Earn Money', '', ?)
    `).run(now);
  }

  // Seed singleton platform_wallet if missing
  const walletCount = db.prepare('SELECT COUNT(*) AS c FROM platform_wallet').get() as { c: number };
  if (walletCount.c === 0) {
    db.prepare(`
      INSERT INTO platform_wallet (
        id, total_commission, total_platform_revenue, pending_commission,
        settled_commission, total_refunds, updated_at
      ) VALUES (1, 0, 0, 0, 0, 0, ?)
    `).run(now);
  }

  // Seed 11 official marketplace categories
  const catCount = db.prepare('SELECT COUNT(*) AS c FROM categories').get() as { c: number };
  if (catCount.c === 0) {
    const categories = [
      ['CAT-01', 'Social Media', 'social-media', 'Engagement, community moderation, and campaign verification tasks', 1],
      ['CAT-02', 'Data Entry', 'data-entry', 'Structured spreadsheet formatting, cataloging, and record verification', 2],
      ['CAT-03', 'Content Writing', 'content-writing', 'Product descriptions, guides, summaries, and localized copy', 3],
      ['CAT-04', 'Surveys', 'surveys', 'Verified user feedback, product discovery, and market questionnaires', 4],
      ['CAT-05', 'Website Testing', 'website-testing', 'UX walkthroughs, bug reproduction, and cross-device QA reports', 5],
      ['CAT-06', 'Graphic Design', 'graphic-design', 'Social banners, presentation slides, and layout assets', 6],
      ['CAT-07', 'Logo Design', 'logo-design', 'Brand marks, monograms, and scalable vector identity concepts', 7],
      ['CAT-08', 'Video Editing', 'video-editing', 'Short-form cuts, captions, audio cleanup, and product reels', 8],
      ['CAT-09', 'AI Tasks', 'ai-tasks', 'Prompt evaluation, dataset labeling, and output quality audits', 9],
      ['CAT-10', 'Research', 'research', 'Lead sourcing, competitor benchmarking, and public data synthesis', 10],
      ['CAT-11', 'Other Tasks', 'other-tasks', 'Custom micro-projects and specialized operational assistance', 11],
    ] as const;

    const insertCat = db.prepare(
      'INSERT INTO categories (id, name, slug, description, is_active, sort_order) VALUES (?, ?, ?, ?, 1, ?)'
    );
    const tx = db.transaction(() => {
      for (const c of categories) {
        insertCat.run(c[0], c[1], c[2], c[3], c[4]);
      }
    });
    tx();
  }

  // Seed foundational FAQs (content only, no fake user metrics)
  const faqCount = db.prepare('SELECT COUNT(*) AS c FROM faqs').get() as { c: number };
  if (faqCount.c === 0) {
    const faqs = [
      [
        'FAQ-01',
        'How does TaskEarn calculate worker earnings and platform commission?',
        'When a client publishes a task, the reward per worker is reserved from their wallet budget. Once your submitted proof is approved, the platform commission (10% by default, configurable by the Owner) is deducted and the net earning is credited directly to your available worker balance.',
        1,
      ],
      [
        'FAQ-02',
        'Is registration free for workers and clients?',
        'Yes. Account registration on TaskEarn is ₹0 for both workers and clients.',
        2,
      ],
      [
        'FAQ-03',
        'What is the minimum withdrawal threshold and how do payouts work?',
        'The default minimum withdrawal amount is ₹500 via UPI or Bank Transfer. Withdrawal requests move through Pending, Under Review, Approved, Processing, and Paid states with a recorded payment reference.',
        3,
      ],
      [
        'FAQ-04',
        'What is Demo Wallet mode vs Real Payment Gateway mode?',
        'By default, TaskEarn runs with Demo Wallet enabled and real payment gateways disabled so you can safely test client budgets, task reservations, approvals, and commission splits without moving real money. Live Razorpay/UPI integrations require configuring server credentials and Owner activation.',
        4,
      ],
    ] as const;

    const insertFaq = db.prepare(
      'INSERT INTO faqs (id, question, answer, sort_order, is_active) VALUES (?, ?, ?, ?, 1)'
    );
    const tx = db.transaction(() => {
      for (const f of faqs) {
        insertFaq.run(f[0], f[1], f[2], f[3]);
      }
    });
    tx();
  }
}

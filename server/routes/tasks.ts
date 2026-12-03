import { Router } from 'express';
import { db } from '../db';
import {
  AuthedRequest,
  createNotification,
  generateId,
  isSafeHttpUrl,
  optionalAuth,
  recordAuditLog,
  requireAuth,
  requireRole,
  roundCurrency,
  sanitizeText,
} from '../security';

const router = Router();

// Browse tasks with comprehensive search, filter, and sorting
router.get('/tasks', optionalAuth, (req: AuthedRequest, res) => {
  const q = sanitizeText(req.query.q, 120).toLowerCase();
  const category = sanitizeText(req.query.category, 60);
  const status = sanitizeText(req.query.status, 40);
  const clientId = sanitizeText(req.query.clientId, 64);
  const minPay = Number(req.query.minPay);
  const maxPay = Number(req.query.maxPay);
  const deadlineBefore = sanitizeText(req.query.deadlineBefore, 32);
  const sort = sanitizeText(req.query.sort, 24) || 'newest';

  const conditions: string[] = [];
  const params: Array<string | number> = [];

  const user = req.user;
  const isStaff = user && (user.role === 'owner' || user.role === 'admin');

  if (!isStaff) {
    if (user && user.role === 'client' && clientId === user.id) {
      conditions.push('t.client_id = ?');
      params.push(user.id);
    } else {
      conditions.push("t.status IN ('Active', 'Published', 'Completed')");
    }
  }

  if (q) {
    conditions.push('(LOWER(t.title) LIKE ? OR LOWER(t.description) LIKE ? OR LOWER(t.id) LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (category && category !== 'All') {
    conditions.push('t.category = ?');
    params.push(category);
  }
  if (status && status !== 'All') {
    conditions.push('t.status = ?');
    params.push(status);
  }
  if (clientId && !(user && user.role === 'client' && clientId === user.id)) {
    conditions.push('t.client_id = ?');
    params.push(clientId);
  }
  if (!Number.isNaN(minPay) && minPay > 0) {
    conditions.push('t.payment_per_worker >= ?');
    params.push(minPay);
  }
  if (!Number.isNaN(maxPay) && maxPay > 0) {
    conditions.push('t.payment_per_worker <= ?');
    params.push(maxPay);
  }
  if (deadlineBefore) {
    conditions.push('t.deadline <= ?');
    params.push(deadlineBefore);
  }

  let orderBy = 't.created_at DESC';
  if (sort === 'oldest') orderBy = 't.created_at ASC';
  else if (sort === 'highest') orderBy = 't.payment_per_worker DESC';
  else if (sort === 'lowest') orderBy = 't.payment_per_worker ASC';

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const tasks = db
    .prepare(
      `SELECT t.*, u.full_name AS client_name, u.rating_avg AS client_rating,
              (SELECT COUNT(*) FROM applications a WHERE a.task_id = t.id) AS applicant_count
       FROM tasks t
       JOIN users u ON u.id = t.client_id
       ${whereClause}
       ORDER BY ${orderBy}
       LIMIT 100`
    )
    .all(...params);

  res.json({ tasks });
});

router.get('/tasks/:id', optionalAuth, (req: AuthedRequest, res) => {
  const id = sanitizeText(req.params.id, 64);
  const task = db
    .prepare(
      `SELECT t.*, u.full_name AS client_name, u.rating_avg AS client_rating, u.rating_count AS client_rating_count
       FROM tasks t
       JOIN users u ON u.id = t.client_id
       WHERE t.id = ?`
    )
    .get(id) as Record<string, unknown> | undefined;

  if (!task) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }

  const user = req.user;
  const isOwnerOrClient =
    user && (user.role === 'owner' || user.role === 'admin' || user.id === task.client_id);

  if (!isOwnerOrClient && !['Active', 'Published', 'Completed'].includes(String(task.status))) {
    res.status(403).json({ error: 'This task is not publicly available.' });
    return;
  }

  let myApplication = null;
  let mySubmission = null;
  if (user && user.role === 'worker') {
    myApplication = db
      .prepare('SELECT * FROM applications WHERE task_id = ? AND worker_id = ?')
      .get(id, user.id) || null;
    mySubmission = db
      .prepare('SELECT * FROM submissions WHERE task_id = ? AND worker_id = ?')
      .get(id, user.id) || null;
  }

  res.json({ task, myApplication, mySubmission });
});

// Client creates a task (Draft or Publish with atomic budget reservation)
router.post('/tasks', requireAuth, requireRole('client'), (req: AuthedRequest, res) => {
  const client = req.user!;
  const title = sanitizeText(req.body?.title, 160);
  const description = sanitizeText(req.body?.description, 3000);
  const category = sanitizeText(req.body?.category, 60);
  const instructions = sanitizeText(req.body?.instructions, 4000);
  const requiredProof = sanitizeText(req.body?.requiredProof, 1000);
  const paymentPerWorker = roundCurrency(Number(req.body?.paymentPerWorker));
  const totalSlots = Math.floor(Number(req.body?.totalSlots));
  const deadline = sanitizeText(req.body?.deadline, 32);
  const publishNow = Boolean(req.body?.publishNow);

  if (!title || !description || !category || !instructions || !requiredProof || !deadline) {
    res.status(400).json({ error: 'All task fields including instructions, required proof, and deadline are required.' });
    return;
  }
  if (!Number.isFinite(paymentPerWorker) || paymentPerWorker < 5) {
    res.status(400).json({ error: 'Payment per worker must be at least ₹5.' });
    return;
  }
  if (!Number.isFinite(totalSlots) || totalSlots < 1 || totalSlots > 10000) {
    res.status(400).json({ error: 'Total slots must be between 1 and 10,000.' });
    return;
  }

  const catExists = db.prepare('SELECT name FROM categories WHERE name = ? AND is_active = 1').get(category);
  if (!catExists) {
    res.status(400).json({ error: 'Invalid or inactive category selected.' });
    return;
  }

  const totalBudget = roundCurrency(paymentPerWorker * totalSlots);

  try {
    const taskId = db.transaction(() => {
      const now = new Date().toISOString();
      const newTaskId = generateId('TSK');
      let status = 'Draft';
      let reservedBudget = 0;

      if (publishNow) {
        const wallet = db
          .prepare('SELECT available_balance FROM wallets WHERE user_id = ?')
          .get(client.id) as { available_balance: number } | undefined;

        if (!wallet || wallet.available_balance < totalBudget) {
          throw new Error('INSUFFICIENT_BALANCE');
        }

        const settings = db
          .prepare('SELECT require_task_approval FROM platform_settings WHERE id = 1')
          .get() as { require_task_approval: number };

        status = settings.require_task_approval ? 'Pending Approval' : 'Active';
        reservedBudget = totalBudget;

        db.prepare(
          `UPDATE wallets
           SET available_balance = ROUND(available_balance - ?, 2),
               reserved_budget = ROUND(reserved_budget + ?, 2),
               updated_at = ?
           WHERE user_id = ?`
        ).run(totalBudget, totalBudget, now, client.id);

        db.prepare(
          `INSERT INTO transactions (id, user_id, wallet_scope, type, amount, direction, reference_id, description, is_demo, status, created_at)
           VALUES (?, ?, 'client', 'task_reserve', ?, 'reserve', ?, ?, 0, 'Completed', ?)`
        ).run(
          generateId('TXN'),
          client.id,
          totalBudget,
          newTaskId,
          `Budget reserved for task "${title}" (${totalSlots} slots × ₹${paymentPerWorker})`,
          now
        );
      }

      db.prepare(
        `INSERT INTO tasks (
          id, client_id, title, description, category, instructions, required_proof,
          payment_per_worker, total_slots, remaining_slots, reserved_budget, deadline, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        newTaskId,
        client.id,
        title,
        description,
        category,
        instructions,
        requiredProof,
        paymentPerWorker,
        totalSlots,
        totalSlots,
        reservedBudget,
        deadline,
        status,
        now,
        now
      );

      return newTaskId;
    })();

    const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId);
    res.status(201).json({ task });
  } catch (err) {
    if (err instanceof Error && err.message === 'INSUFFICIENT_BALANCE') {
      res.status(400).json({
        error: `Insufficient wallet balance to reserve ₹${totalBudget.toLocaleString('en-IN')}. Add funds in your Client Wallet first.`,
      });
      return;
    }
    res.status(500).json({ error: 'Unable to create task.' });
  }
});

// Client updates, publishes, pauses, resumes, or cancels own task
router.patch('/tasks/:id', requireAuth, requireRole('client'), (req: AuthedRequest, res) => {
  const client = req.user!;
  const taskId = sanitizeText(req.params.id, 64);
  const action = sanitizeText(req.body?.action, 32) || 'edit';

  try {
    const updatedTask = db.transaction(() => {
      const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId) as
        | {
            id: string;
            client_id: string;
            title: string;
            payment_per_worker: number;
            total_slots: number;
            remaining_slots: number;
            reserved_budget: number;
            status: string;
          }
        | undefined;

      if (!task) throw new Error('NOT_FOUND');
      if (task.client_id !== client.id) throw new Error('FORBIDDEN');

      const now = new Date().toISOString();

      if (action === 'publish') {
        if (task.status !== 'Draft') throw new Error('INVALID_STATE');
        const requiredBudget = roundCurrency(task.payment_per_worker * task.remaining_slots);
        const wallet = db
          .prepare('SELECT available_balance FROM wallets WHERE user_id = ?')
          .get(client.id) as { available_balance: number };

        if (wallet.available_balance < requiredBudget) {
          throw new Error('INSUFFICIENT_BALANCE');
        }

        const settings = db
          .prepare('SELECT require_task_approval FROM platform_settings WHERE id = 1')
          .get() as { require_task_approval: number };
        const nextStatus = settings.require_task_approval ? 'Pending Approval' : 'Active';

        db.prepare(
          `UPDATE wallets
           SET available_balance = ROUND(available_balance - ?, 2),
               reserved_budget = ROUND(reserved_budget + ?, 2),
               updated_at = ?
           WHERE user_id = ?`
        ).run(requiredBudget, requiredBudget, now, client.id);

        db.prepare(
          `INSERT INTO transactions (id, user_id, wallet_scope, type, amount, direction, reference_id, description, is_demo, status, created_at)
           VALUES (?, ?, 'client', 'task_reserve', ?, 'reserve', ?, ?, 0, 'Completed', ?)`
        ).run(generateId('TXN'), client.id, requiredBudget, task.id, `Budget reserved on publishing "${task.title}"`, now);

        db.prepare('UPDATE tasks SET status = ?, reserved_budget = ?, updated_at = ? WHERE id = ?').run(
          nextStatus,
          requiredBudget,
          now,
          task.id
        );
      } else if (action === 'pause') {
        if (!['Active', 'Published'].includes(task.status)) throw new Error('INVALID_STATE');
        db.prepare("UPDATE tasks SET status = 'Paused', updated_at = ? WHERE id = ?").run(now, task.id);
      } else if (action === 'resume') {
        if (task.status !== 'Paused') throw new Error('INVALID_STATE');
        db.prepare("UPDATE tasks SET status = 'Active', updated_at = ? WHERE id = ?").run(now, task.id);
      } else if (action === 'cancel') {
        if (['Completed', 'Cancelled'].includes(task.status)) throw new Error('INVALID_STATE');
        const refundAmount = roundCurrency(task.reserved_budget);
        if (refundAmount > 0) {
          db.prepare(
            `UPDATE wallets
             SET available_balance = ROUND(available_balance + ?, 2),
                 reserved_budget = ROUND(MAX(0, reserved_budget - ?), 2),
                 updated_at = ?
             WHERE user_id = ?`
          ).run(refundAmount, refundAmount, now, client.id);

          db.prepare(
            `INSERT INTO transactions (id, user_id, wallet_scope, type, amount, direction, reference_id, description, is_demo, status, created_at)
             VALUES (?, ?, 'client', 'refund', ?, 'credit', ?, ?, 0, 'Completed', ?)`
          ).run(generateId('TXN'), client.id, refundAmount, task.id, `Unused budget refunded on cancelling "${task.title}"`, now);
        }
        db.prepare("UPDATE tasks SET status = 'Cancelled', reserved_budget = 0, updated_at = ? WHERE id = ?").run(
          now,
          task.id
        );
      } else {
        if (!['Draft', 'Paused'].includes(task.status)) throw new Error('EDIT_RESTRICTED');
        const title = sanitizeText(req.body?.title, 160) || task.title;
        const description = sanitizeText(req.body?.description, 3000);
        const instructions = sanitizeText(req.body?.instructions, 4000);
        const requiredProof = sanitizeText(req.body?.requiredProof, 1000);
        const deadline = sanitizeText(req.body?.deadline, 32);

        db.prepare(
          `UPDATE tasks
           SET title = COALESCE(NULLIF(?, ''), title),
               description = COALESCE(NULLIF(?, ''), description),
               instructions = COALESCE(NULLIF(?, ''), instructions),
               required_proof = COALESCE(NULLIF(?, ''), required_proof),
               deadline = COALESCE(NULLIF(?, ''), deadline),
               updated_at = ?
           WHERE id = ?`
        ).run(title, description, instructions, requiredProof, deadline, now, task.id);
      }

      return db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId);
    })();

    res.json({ task: updatedTask });
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === 'NOT_FOUND') return void res.status(404).json({ error: 'Task not found.' });
      if (err.message === 'FORBIDDEN') return void res.status(403).json({ error: 'You can only manage your own tasks.' });
      if (err.message === 'INSUFFICIENT_BALANCE')
        return void res.status(400).json({ error: 'Insufficient Client Wallet balance to publish this task.' });
      if (err.message === 'EDIT_RESTRICTED')
        return void res.status(400).json({ error: 'Pause the task or keep it in Draft before editing details.' });
      if (err.message === 'INVALID_STATE')
        return void res.status(400).json({ error: 'This action is not valid for the current task status.' });
    }
    res.status(500).json({ error: 'Unable to update task.' });
  }
});

// Worker applies for a task (with duplicate application prevention)
router.post('/tasks/:id/apply', requireAuth, requireRole('worker'), (req: AuthedRequest, res) => {
  const worker = req.user!;
  const taskId = sanitizeText(req.params.id, 64);
  const coverNote = sanitizeText(req.body?.coverNote, 600);

  try {
    const application = db.transaction(() => {
      const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId) as
        | { id: string; client_id: string; title: string; remaining_slots: number; status: string }
        | undefined;

      if (!task) throw new Error('NOT_FOUND');
      if (!['Active', 'Published'].includes(task.status) || task.remaining_slots <= 0) {
        throw new Error('NOT_OPEN');
      }

      const existing = db
        .prepare('SELECT id FROM applications WHERE task_id = ? AND worker_id = ?')
        .get(taskId, worker.id);
      if (existing) throw new Error('DUPLICATE');

      const now = new Date().toISOString();
      const appId = generateId('APP');
      db.prepare(
        `INSERT INTO applications (id, task_id, worker_id, cover_note, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'Pending', ?, ?)`
      ).run(appId, taskId, worker.id, coverNote, now, now);

      createNotification({
        userId: task.client_id,
        type: 'application',
        title: 'New Task Application',
        message: `${worker.full_name} applied to "${task.title}".`,
      });

      return db.prepare('SELECT * FROM applications WHERE id = ?').get(appId);
    })();

    res.status(201).json({ application });
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === 'NOT_FOUND') return void res.status(404).json({ error: 'Task not found.' });
      if (err.message === 'NOT_OPEN') return void res.status(400).json({ error: 'Task is no longer accepting applications.' });
      if (err.message === 'DUPLICATE') return void res.status(409).json({ error: 'You have already applied to this task.' });
    }
    res.status(500).json({ error: 'Unable to submit application.' });
  }
});

// Client views applications for their own task
router.get('/tasks/:id/applications', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const taskId = sanitizeText(req.params.id, 64);
  const task = db.prepare('SELECT client_id FROM tasks WHERE id = ?').get(taskId) as { client_id: string } | undefined;
  if (!task) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }
  if (task.client_id !== user.id && user.role !== 'owner' && user.role !== 'admin') {
    res.status(403).json({ error: 'Not authorized to inspect applications for this task.' });
    return;
  }

  const applications = db
    .prepare(
      `SELECT a.*, u.full_name AS worker_name, u.rating_avg AS worker_rating,
              u.completed_tasks_count AS worker_completed_tasks, u.bio AS worker_bio
       FROM applications a
       JOIN users u ON u.id = a.worker_id
       WHERE a.task_id = ?
       ORDER BY a.created_at DESC`
    )
    .all(taskId);
  res.json({ applications });
});

// Client accepts or rejects an application
router.patch('/applications/:id', requireAuth, requireRole('client'), (req: AuthedRequest, res) => {
  const client = req.user!;
  const appId = sanitizeText(req.params.id, 64);
  const decision = req.body?.status === 'Accepted' ? 'Accepted' : req.body?.status === 'Rejected' ? 'Rejected' : '';

  if (!decision) {
    res.status(400).json({ error: 'Decision must be Accepted or Rejected.' });
    return;
  }

  try {
    const updated = db.transaction(() => {
      const app = db
        .prepare(
          `SELECT a.*, t.client_id, t.title, t.remaining_slots
           FROM applications a
           JOIN tasks t ON t.id = a.task_id
           WHERE a.id = ?`
        )
        .get(appId) as
        | { id: string; task_id: string; worker_id: string; status: string; client_id: string; title: string; remaining_slots: number }
        | undefined;

      if (!app) throw new Error('NOT_FOUND');
      if (app.client_id !== client.id) throw new Error('FORBIDDEN');
      if (app.status !== 'Pending') throw new Error('ALREADY_DECIDED');
      if (decision === 'Accepted' && app.remaining_slots <= 0) throw new Error('NO_SLOTS');

      const now = new Date().toISOString();
      db.prepare('UPDATE applications SET status = ?, updated_at = ? WHERE id = ?').run(decision, now, appId);

      createNotification({
        userId: app.worker_id,
        type: decision === 'Accepted' ? 'application_accepted' : 'application_rejected',
        title: `Application ${decision}`,
        message:
          decision === 'Accepted'
            ? `Your application for "${app.title}" was accepted. You can now submit your work.`
            : `Your application for "${app.title}" was not selected.`,
      });

      return db.prepare('SELECT * FROM applications WHERE id = ?').get(appId);
    })();

    res.json({ application: updated });
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === 'NOT_FOUND') return void res.status(404).json({ error: 'Application not found.' });
      if (err.message === 'FORBIDDEN') return void res.status(403).json({ error: 'Unauthorized.' });
      if (err.message === 'ALREADY_DECIDED') return void res.status(400).json({ error: 'Application already processed.' });
      if (err.message === 'NO_SLOTS') return void res.status(400).json({ error: 'No remaining slots left on this task.' });
    }
    res.status(500).json({ error: 'Unable to update application.' });
  }
});

// Worker submits proof (duplicate submission protected)
router.post('/tasks/:id/submit', requireAuth, requireRole('worker'), (req: AuthedRequest, res) => {
  const worker = req.user!;
  const taskId = sanitizeText(req.params.id, 64);
  const proofText = sanitizeText(req.body?.proofText, 4000);
  const rawAttachments = Array.isArray(req.body?.attachments) ? req.body.attachments : [];
  const attachments = rawAttachments
    .slice(0, 6)
    .map((u: unknown) => sanitizeText(u, 400))
    .filter((u: string) => u && isSafeHttpUrl(u));

  if (!proofText) {
    res.status(400).json({ error: 'Please include proof details or deliverables before submitting.' });
    return;
  }

  try {
    const submission = db.transaction(() => {
      const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId) as
        | { id: string; client_id: string; title: string; status: string }
        | undefined;
      if (!task) throw new Error('NOT_FOUND');

      const app = db
        .prepare('SELECT * FROM applications WHERE task_id = ? AND worker_id = ?')
        .get(taskId, worker.id) as { id: string; status: string } | undefined;

      if (!app || app.status !== 'Accepted') {
        throw new Error('NOT_ACCEPTED');
      }

      const existingSub = db
        .prepare('SELECT id FROM submissions WHERE task_id = ? AND worker_id = ?')
        .get(taskId, worker.id);
      if (existingSub) throw new Error('DUPLICATE_SUBMISSION');

      const now = new Date().toISOString();
      const subId = generateId('SUB');
      db.prepare(
        `INSERT INTO submissions (
          id, task_id, application_id, worker_id, proof_text, attachment_urls_json, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'Submitted', ?)`
      ).run(subId, taskId, app.id, worker.id, proofText, JSON.stringify(attachments), now);

      createNotification({
        userId: task.client_id,
        type: 'submission',
        title: 'Work Proof Submitted',
        message: `${worker.full_name} submitted proof for "${task.title}" for your review.`,
      });

      return db.prepare('SELECT * FROM submissions WHERE id = ?').get(subId);
    })();

    res.status(201).json({ submission });
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === 'NOT_FOUND') return void res.status(404).json({ error: 'Task not found.' });
      if (err.message === 'NOT_ACCEPTED')
        return void res.status(403).json({ error: 'Your application must be accepted by the client before submitting proof.' });
      if (err.message === 'DUPLICATE_SUBMISSION')
        return void res.status(409).json({ error: 'You have already submitted proof for this task.' });
    }
    res.status(500).json({ error: 'Unable to submit proof.' });
  }
});

// Client approves or rejects submitted work (atomic financial settlement + commission split)
router.patch('/submissions/:id/review', requireAuth, requireRole('client'), (req: AuthedRequest, res) => {
  const client = req.user!;
  const subId = sanitizeText(req.params.id, 64);
  const decision = req.body?.status === 'Approved' ? 'Approved' : req.body?.status === 'Rejected' ? 'Rejected' : '';
  const reviewerNote = sanitizeText(req.body?.reviewerNote, 600);

  if (!decision) {
    res.status(400).json({ error: 'Review status must be Approved or Rejected.' });
    return;
  }

  try {
    const result = db.transaction(() => {
      const sub = db
        .prepare(
          `SELECT s.*, t.client_id, t.title, t.payment_per_worker, t.remaining_slots, t.reserved_budget
           FROM submissions s
           JOIN tasks t ON t.id = s.task_id
           WHERE s.id = ?`
        )
        .get(subId) as
        | {
            id: string;
            task_id: string;
            worker_id: string;
            status: string;
            client_id: string;
            title: string;
            payment_per_worker: number;
            remaining_slots: number;
            reserved_budget: number;
          }
        | undefined;

      if (!sub) throw new Error('NOT_FOUND');
      if (sub.client_id !== client.id) throw new Error('FORBIDDEN');
      if (sub.status !== 'Submitted') throw new Error('ALREADY_REVIEWED');

      const now = new Date().toISOString();

      if (decision === 'Rejected') {
        db.prepare(
          "UPDATE submissions SET status = 'Rejected', reviewer_note = ?, reviewed_at = ? WHERE id = ?"
        ).run(reviewerNote, now, sub.id);

        createNotification({
          userId: sub.worker_id,
          type: 'work_rejected',
          title: 'Submission Rejected',
          message: `Your submission for "${sub.title}" was rejected${reviewerNote ? `: ${reviewerNote}` : '.'}`,
        });

        return { submissionId: sub.id, status: 'Rejected' };
      }

      // Approved: atomic payout & commission settlement
      if (sub.remaining_slots <= 0 || sub.reserved_budget < sub.payment_per_worker) {
        throw new Error('INSUFFICIENT_RESERVED');
      }

      const settings = db
        .prepare('SELECT commission_rate, referral_reward FROM platform_settings WHERE id = 1')
        .get() as { commission_rate: number; referral_reward: number };

      const gross = roundCurrency(sub.payment_per_worker);
      const commission = roundCurrency((gross * settings.commission_rate) / 100);
      const workerEarning = roundCurrency(gross - commission);

      // Update submission
      db.prepare(
        "UPDATE submissions SET status = 'Approved', reviewer_note = ?, reviewed_at = ? WHERE id = ?"
      ).run(reviewerNote, now, sub.id);

      // Update task remaining slots & status
      const nextSlots = sub.remaining_slots - 1;
      const nextTaskStatus = nextSlots === 0 ? 'Completed' : 'Active';
      db.prepare(
        `UPDATE tasks
         SET remaining_slots = ?,
             reserved_budget = ROUND(MAX(0, reserved_budget - ?), 2),
             status = CASE WHEN ? = 0 THEN 'Completed' ELSE status END,
             updated_at = ?
         WHERE id = ?`
      ).run(nextSlots, gross, nextSlots, now, sub.task_id);

      // Update Client wallet
      db.prepare(
        `UPDATE wallets
         SET reserved_budget = ROUND(MAX(0, reserved_budget - ?), 2),
             total_spending = ROUND(total_spending + ?, 2),
             updated_at = ?
         WHERE user_id = ?`
      ).run(gross, gross, now, client.id);

      // Update Worker wallet & completed tasks count
      db.prepare(
        `UPDATE wallets
         SET available_balance = ROUND(available_balance + ?, 2),
             total_earnings = ROUND(total_earnings + ?, 2),
             updated_at = ?
         WHERE user_id = ?`
      ).run(workerEarning, workerEarning, now, sub.worker_id);

      db.prepare(
        `UPDATE users SET completed_tasks_count = completed_tasks_count + 1, updated_at = ? WHERE id = ?`
      ).run(now, sub.worker_id);

      // Update Platform wallet
      db.prepare(
        `UPDATE platform_wallet
         SET total_commission = ROUND(total_commission + ?, 2),
             total_platform_revenue = ROUND(total_platform_revenue + ?, 2),
             settled_commission = ROUND(settled_commission + ?, 2),
             updated_at = ?
         WHERE id = 1`
      ).run(commission, commission, commission, now);

      // Transaction records
      const workerTxId = generateId('TXN');
      db.prepare(
        `INSERT INTO transactions (id, user_id, wallet_scope, type, amount, direction, reference_id, description, is_demo, status, created_at)
         VALUES (?, ?, 'worker', 'task_earning', ?, 'credit', ?, ?, 0, 'Completed', ?)`
      ).run(
        workerTxId,
        sub.worker_id,
        workerEarning,
        sub.task_id,
        `Net earning for "${sub.title}" (₹${gross} - ${settings.commission_rate}% platform fee ₹${commission})`,
        now
      );

      db.prepare(
        `INSERT INTO transactions (id, user_id, wallet_scope, type, amount, direction, reference_id, description, is_demo, status, created_at)
         VALUES (?, ?, 'client', 'task_release', ?, 'debit', ?, ?, 0, 'Completed', ?)`
      ).run(
        generateId('TXN'),
        client.id,
        gross,
        sub.task_id,
        `Payment released for approved submission ${sub.id} on "${sub.title}"`,
        now
      );

      db.prepare(
        `INSERT INTO transactions (id, user_id, wallet_scope, type, amount, direction, reference_id, description, is_demo, status, created_at)
         VALUES (?, 'PLATFORM', 'platform', 'commission', ?, 'credit', ?, ?, 0, 'Completed', ?)`
      ).run(
        generateId('TXN'),
        commission,
        sub.task_id,
        `Platform commission (${settings.commission_rate}%) from "${sub.title}"`,
        now
      );

      db.prepare(
        `INSERT INTO payment_records (id, user_id, provider, amount, commission_amount, net_amount, status, webhook_verified, is_demo, created_at)
         VALUES (?, ?, 'demo_wallet', ?, ?, ?, 'Settled', 1, 1, ?)`
      ).run(generateId('PAY'), client.id, gross, commission, workerEarning, now);

      createNotification({
        userId: sub.worker_id,
        type: 'work_approved',
        title: 'Work Approved & Credited',
        message: `Your work on "${sub.title}" was approved! ₹${workerEarning.toLocaleString('en-IN')} added to your available balance.`,
      });

      // Check & settle one-time pending referral reward on worker's first approved task
      const pendingRef = db
        .prepare("SELECT * FROM referrals WHERE referred_user_id = ? AND status = 'Pending'")
        .get(sub.worker_id) as { id: string; referrer_id: string; reward_amount: number } | undefined;

      if (pendingRef && pendingRef.reward_amount > 0) {
        const reward = roundCurrency(pendingRef.reward_amount);
        db.prepare("UPDATE referrals SET status = 'Completed' WHERE id = ?").run(pendingRef.id);
        db.prepare(
          `UPDATE wallets
           SET available_balance = ROUND(available_balance + ?, 2),
               total_earnings = ROUND(total_earnings + ?, 2),
               updated_at = ?
           WHERE user_id = ?`
        ).run(reward, reward, now, pendingRef.referrer_id);

        db.prepare(
          `INSERT INTO transactions (id, user_id, wallet_scope, type, amount, direction, reference_id, description, is_demo, status, created_at)
           VALUES (?, ?, 'worker', 'referral_reward', ?, 'credit', ?, ?, 0, 'Completed', ?)`
        ).run(
          generateId('TXN'),
          pendingRef.referrer_id,
          reward,
          pendingRef.id,
          'Referral bonus unlocked upon referred worker first completed task',
          now
        );

        createNotification({
          userId: pendingRef.referrer_id,
          type: 'referral_reward',
          title: 'Referral Reward Credited',
          message: `₹${reward.toLocaleString('en-IN')} referral reward was credited to your wallet.`,
        });
      }

      recordAuditLog({
        actorId: client.id,
        actorRole: 'client',
        action: 'SUBMISSION_APPROVED',
        targetType: 'submission',
        targetId: sub.id,
        details: { taskId: sub.task_id, workerId: sub.worker_id, gross, commission, workerEarning, nextTaskStatus },
      });

      return { submissionId: sub.id, status: 'Approved', workerEarning, commission };
    })();

    res.json(result);
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === 'NOT_FOUND') return void res.status(404).json({ error: 'Submission not found.' });
      if (err.message === 'FORBIDDEN') return void res.status(403).json({ error: 'Unauthorized.' });
      if (err.message === 'ALREADY_REVIEWED') return void res.status(400).json({ error: 'Submission already reviewed.' });
      if (err.message === 'INSUFFICIENT_RESERVED')
        return void res.status(400).json({ error: 'Insufficient reserved slots or budget on this task.' });
    }
    res.status(500).json({ error: 'Unable to process submission review.' });
  }
});

// Worker overview
router.get('/worker/overview', requireAuth, requireRole('worker'), (req: AuthedRequest, res) => {
  const worker = req.user!;
  const wallet = db.prepare('SELECT * FROM wallets WHERE user_id = ?').get(worker.id);
  const applications = db
    .prepare(
      `SELECT a.*, t.title AS task_title, t.category, t.payment_per_worker, t.deadline,
              t.status AS task_status, t.instructions, t.required_proof, t.client_id,
              u.full_name AS client_name,
              s.id AS submission_id, s.status AS submission_status, s.proof_text, s.reviewer_note, s.created_at AS submitted_at
       FROM applications a
       JOIN tasks t ON t.id = a.task_id
       JOIN users u ON u.id = t.client_id
       LEFT JOIN submissions s ON s.task_id = a.task_id AND s.worker_id = a.worker_id
       WHERE a.worker_id = ?
       ORDER BY a.created_at DESC`
    )
    .all(worker.id);

  const availableTasksCount = (
    db.prepare("SELECT COUNT(*) AS c FROM tasks WHERE status IN ('Active', 'Published') AND remaining_slots > 0").get() as {
      c: number;
    }
  ).c;
  const completedCount = (
    db.prepare("SELECT COUNT(*) AS c FROM submissions WHERE worker_id = ? AND status = 'Approved'").get(worker.id) as {
      c: number;
    }
  ).c;
  const pendingCount = (
    db.prepare("SELECT COUNT(*) AS c FROM submissions WHERE worker_id = ? AND status = 'Submitted'").get(worker.id) as {
      c: number;
    }
  ).c;
  const rejectedCount = (
    db.prepare("SELECT COUNT(*) AS c FROM submissions WHERE worker_id = ? AND status = 'Rejected'").get(worker.id) as {
      c: number;
    }
  ).c;

  res.json({
    wallet,
    stats: {
      availableTasksCount,
      completedCount,
      pendingCount,
      rejectedCount,
    },
    applications,
  });
});

// Client overview
router.get('/client/overview', requireAuth, requireRole('client'), (req: AuthedRequest, res) => {
  const client = req.user!;
  const wallet = db.prepare('SELECT * FROM wallets WHERE user_id = ?').get(client.id);
  const tasks = db
    .prepare(
      `SELECT t.*,
              (SELECT COUNT(*) FROM applications a WHERE a.task_id = t.id AND a.status = 'Pending') AS pending_apps,
              (SELECT COUNT(*) FROM submissions s WHERE s.task_id = t.id AND s.status = 'Submitted') AS pending_reviews
       FROM tasks t
       WHERE t.client_id = ?
       ORDER BY t.created_at DESC`
    )
    .all(client.id);

  const applications = db
    .prepare(
      `SELECT a.*, t.title AS task_title, t.payment_per_worker,
              u.full_name AS worker_name, u.rating_avg AS worker_rating, u.completed_tasks_count AS worker_completed_tasks
       FROM applications a
       JOIN tasks t ON t.id = a.task_id
       JOIN users u ON u.id = a.worker_id
       WHERE t.client_id = ?
       ORDER BY a.created_at DESC`
    )
    .all(client.id);

  const submissions = db
    .prepare(
      `SELECT s.*, t.title AS task_title, t.payment_per_worker, t.client_id,
              u.full_name AS worker_name, u.rating_avg AS worker_rating
       FROM submissions s
       JOIN tasks t ON t.id = s.task_id
       JOIN users u ON u.id = s.worker_id
       WHERE t.client_id = ?
       ORDER BY s.created_at DESC`
    )
    .all(client.id);

  res.json({ wallet, tasks, applications, submissions });
});

export default router;

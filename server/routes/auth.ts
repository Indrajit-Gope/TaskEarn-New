import crypto from 'crypto';
import { Router } from 'express';
import { db } from '../db';
import {
  AuthedRequest,
  createNotification,
  createRateLimiter,
  createSessionToken,
  generateId,
  hashSecret,
  isValidEmail,
  isValidPhone,
  loadUserById,
  recordAuditLog,
  requireAuth,
  sanitizeText,
  verifySecret,
} from '../security';

const router = Router();
const authLimiter = createRateLimiter(20, 60_000);

function generateUniqueReferralCode(name: string): string {
  const base = name.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4) || 'TASK';
  return `${base}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

router.get('/bootstrap-status', (_req, res) => {
  const ownerRow = db.prepare("SELECT id FROM users WHERE role = 'owner' LIMIT 1").get() as { id: string } | undefined;
  const bootstrapRow = db.prepare('SELECT id FROM owner_bootstrap WHERE id = 1').get() as { id: number } | undefined;
  const hasEnvPasscode = Boolean(process.env.TASK_EARN_OWNER_PASSCODE && process.env.TASK_EARN_OWNER_PASSCODE.trim());
  res.json({
    ownerClaimed: Boolean(ownerRow || bootstrapRow),
    requiresEnvPasscode: hasEnvPasscode,
  });
});

router.post('/owner-claim', authLimiter, (req, res) => {
  const email = sanitizeText(req.body?.email, 160).toLowerCase();
  const fullName = sanitizeText(req.body?.fullName, 100);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const setupPasscode = typeof req.body?.setupPasscode === 'string' ? req.body.setupPasscode : '';

  if (!isValidEmail(email) || !fullName || password.length < 8) {
    res.status(400).json({ error: 'Provide a valid email, full name, and a password of at least 8 characters.' });
    return;
  }

  const envPasscode = (process.env.TASK_EARN_OWNER_PASSCODE || '').trim();
  if (envPasscode) {
    const a = Buffer.from(setupPasscode);
    const b = Buffer.from(envPasscode);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(403).json({ error: 'Invalid server Owner setup passcode.' });
      return;
    }
  }

  try {
    const result = db.transaction(() => {
      const existingOwner = db.prepare("SELECT id FROM users WHERE role = 'owner' LIMIT 1").get();
      const existingBootstrap = db.prepare('SELECT id FROM owner_bootstrap WHERE id = 1').get();
      if (existingOwner || existingBootstrap) {
        throw new Error('ALREADY_CLAIMED');
      }
      const existingEmail = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      if (existingEmail) {
        throw new Error('EMAIL_IN_USE');
      }

      const now = new Date().toISOString();
      const uid = generateId('OWN');
      const passwordHash = hashSecret(password);
      const referralCode = generateUniqueReferralCode(fullName);

      db.prepare(
        `INSERT INTO users (
          id, email, phone, full_name, password_hash, role, status,
          email_verified, phone_verified, referral_code, created_at, updated_at
        ) VALUES (?, ?, '', ?, ?, 'owner', 'active', 1, 0, ?, ?, ?)`
      ).run(uid, email, fullName, passwordHash, referralCode, now, now);

      db.prepare(
        `INSERT INTO wallets (user_id, role_scope, updated_at) VALUES (?, 'owner', ?)`
      ).run(uid, now);

      db.prepare(
        `INSERT INTO owner_bootstrap (id, owner_user_id, passcode_hash, claimed_at) VALUES (1, ?, ?, ?)`
      ).run(uid, passwordHash, now);

      recordAuditLog({
        actorId: uid,
        actorRole: 'owner',
        action: 'OWNER_ACCOUNT_CLAIMED',
        targetType: 'user',
        targetId: uid,
        ipAddress: req.ip,
      });

      return uid;
    })();

    const user = loadUserById(result);
    const token = createSessionToken(result, 'owner');
    res.status(201).json({ token, user });
  } catch (err) {
    if (err instanceof Error && err.message === 'ALREADY_CLAIMED') {
      res.status(409).json({ error: 'Owner account has already been claimed. Please sign in.' });
      return;
    }
    if (err instanceof Error && err.message === 'EMAIL_IN_USE') {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    res.status(500).json({ error: 'Failed to claim Owner account.' });
  }
});

router.post('/register', authLimiter, (req, res) => {
  const email = sanitizeText(req.body?.email, 160).toLowerCase();
  const phone = sanitizeText(req.body?.phone, 24);
  const fullName = sanitizeText(req.body?.fullName, 100);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const role = sanitizeText(req.body?.role, 20);
  const referralInput = sanitizeText(req.body?.referralCode, 32).toUpperCase();

  if (role === 'owner' || role === 'admin') {
    res.status(403).json({ error: 'Public registration cannot assign admin or owner roles.' });
    return;
  }
  if (role !== 'worker' && role !== 'client') {
    res.status(400).json({ error: 'Account role must be either worker or client.' });
    return;
  }
  if (!isValidEmail(email) || !isValidPhone(phone) || !fullName || password.length < 8) {
    res.status(400).json({ error: 'Enter a valid full name, email, optional phone, and a password of at least 8 characters.' });
    return;
  }

  try {
    const uid = db.transaction(() => {
      const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      if (existing) {
        throw new Error('EMAIL_EXISTS');
      }

      const now = new Date().toISOString();
      const newId = generateId(role === 'worker' ? 'WRK' : 'CLT');
      const passwordHash = hashSecret(password);
      const myReferralCode = generateUniqueReferralCode(fullName);

      let referrer: { id: string } | undefined;
      if (referralInput) {
        referrer = db
          .prepare("SELECT id FROM users WHERE referral_code = ? AND status = 'active'")
          .get(referralInput) as { id: string } | undefined;
      }

      db.prepare(
        `INSERT INTO users (
          id, email, phone, full_name, password_hash, role, status,
          email_verified, phone_verified, referral_code, referred_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'active', 0, 0, ?, ?, ?, ?)`
      ).run(newId, email, phone, fullName, passwordHash, role, myReferralCode, referrer ? referrer.id : '', now, now);

      db.prepare(`INSERT INTO wallets (user_id, role_scope, updated_at) VALUES (?, ?, ?)`).run(
        newId,
        role,
        now
      );

      if (referrer) {
        const settings = db.prepare('SELECT referral_reward FROM platform_settings WHERE id = 1').get() as {
          referral_reward: number;
        };
        db.prepare(
          `INSERT INTO referrals (id, referrer_id, referred_user_id, referral_code, reward_amount, status, created_at)
           VALUES (?, ?, ?, ?, ?, 'Pending', ?)`
        ).run(generateId('REF'), referrer.id, newId, referralInput, settings.referral_reward, now);

        createNotification({
          userId: referrer.id,
          type: 'referral',
          title: 'New Referral Joined',
          message: `${fullName} registered using your referral code. Reward unlocks upon their first completed task.`,
        });
      }

      createNotification({
        userId: newId,
        type: 'welcome',
        title: 'Welcome to TaskEarn',
        message:
          role === 'worker'
            ? 'Your Worker account is active. Browse open tasks and submit verified work to earn.'
            : 'Your Client account is active. Add Demo Wallet funds and publish your first task.',
      });

      return newId;
    })();

    const user = loadUserById(uid);
    const token = createSessionToken(uid, role);
    res.status(201).json({ token, user });
  } catch (err) {
    if (err instanceof Error && err.message === 'EMAIL_EXISTS') {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    res.status(500).json({ error: 'Unable to create account.' });
  }
});

router.post('/login', authLimiter, (req, res) => {
  const email = sanitizeText(req.body?.email, 160).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!isValidEmail(email) || !password) {
    res.status(400).json({ error: 'Please provide your email and password.' });
    return;
  }

  const row = db
    .prepare('SELECT id, password_hash, role, status FROM users WHERE email = ?')
    .get(email) as { id: string; password_hash: string; role: 'worker' | 'client' | 'admin' | 'owner'; status: string } | undefined;

  if (!row || !verifySecret(password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  if (row.status === 'suspended') {
    res.status(403).json({ error: 'Your account has been suspended. Please contact support.' });
    return;
  }

  const user = loadUserById(row.id);
  const token = createSessionToken(row.id, row.role);
  res.json({ token, user });
});

router.post('/mobile-otp/request', authLimiter, (_req, res) => {
  const configured = Boolean(
    process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER
  );
  if (!configured) {
    res.status(503).json({
      code: 'PROVIDER_NOT_CONFIGURED',
      error:
        'Mobile OTP delivery requires Twilio SMS credentials (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER) in server environment variables. Please sign in with Email & Password.',
    });
    return;
  }
  res.status(501).json({ error: 'External SMS dispatch handler requires active Twilio verification.' });
});

router.post('/email-verify/request', requireAuth, (_req, res) => {
  const configured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
  if (!configured) {
    res.status(503).json({
      code: 'PROVIDER_NOT_CONFIGURED',
      error:
        'Automated verification emails require SMTP credentials (SMTP_HOST, SMTP_USER, SMTP_PASS). An Owner/Admin can also manually verify accounts from the Control Center.',
    });
    return;
  }
  res.status(501).json({ error: 'SMTP dispatch requires active mail relay configuration.' });
});

router.post('/forgot-password', authLimiter, (_req, res) => {
  const configured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
  if (!configured) {
    res.status(503).json({
      code: 'PROVIDER_NOT_CONFIGURED',
      error:
        'Password reset emails require SMTP credentials (SMTP_HOST, SMTP_USER, SMTP_PASS) in server environment variables. Logged-in users can update their password anytime in Profile Settings.',
    });
    return;
  }
  res.status(501).json({ error: 'SMTP dispatch requires active mail relay configuration.' });
});

router.get('/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

router.patch('/profile', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const fullName = sanitizeText(req.body?.fullName, 100) || user.full_name;
  const phone = req.body?.phone !== undefined ? sanitizeText(req.body.phone, 24) : user.phone;
  const bio = req.body?.bio !== undefined ? sanitizeText(req.body.bio, 600) : user.bio;
  const language = req.body?.language === 'bn' ? 'bn' : req.body?.language === 'en' ? 'en' : user.language;
  const theme = req.body?.theme === 'dark' ? 'dark' : req.body?.theme === 'light' ? 'light' : user.theme;

  let skillsJson = user.skills_json;
  if (Array.isArray(req.body?.skills)) {
    const cleanSkills = req.body.skills
      .slice(0, 15)
      .map((s: unknown) => sanitizeText(s, 40))
      .filter(Boolean);
    skillsJson = JSON.stringify(cleanSkills);
  }

  if (!isValidPhone(phone)) {
    res.status(400).json({ error: 'Please enter a valid phone number.' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE users SET full_name = ?, phone = ?, bio = ?, skills_json = ?, language = ?, theme = ?, updated_at = ?
     WHERE id = ?`
  ).run(fullName, phone, bio, skillsJson, language, theme, now, user.id);

  res.json({ user: loadUserById(user.id) });
});

router.post('/change-password', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (newPassword.length < 8) {
    res.status(400).json({ error: 'New password must be at least 8 characters long.' });
    return;
  }

  const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(user.id) as { password_hash: string };
  if (!verifySecret(currentPassword, row.password_hash)) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }

  const nextHash = hashSecret(newPassword);
  db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
    nextHash,
    new Date().toISOString(),
    user.id
  );
  res.json({ message: 'Password updated successfully.' });
});

export default router;

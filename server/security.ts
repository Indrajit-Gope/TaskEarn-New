import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from './db';

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return process.env.SESSION_SECRET || EPHEMERAL_FALLBACK_SECRET;
}

export function generateId(prefix: string): string {
  const random = crypto.randomBytes(5).toString('hex').toUpperCase();
  return `${prefix}-${random}`;
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function hashSecret(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifySecret(plain: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(plain, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export interface SessionPayload {
  uid: string;
  role: 'worker' | 'client' | 'admin' | 'owner';
  exp: number;
}

export function createSessionToken(uid: string, role: SessionPayload['role']): string {
  const payload: SessionPayload = {
    uid,
    role,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.uid || !parsed.role || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  phone: string;
  full_name: string;
  role: 'worker' | 'client' | 'admin' | 'owner';
  status: 'active' | 'suspended';
  email_verified: number;
  phone_verified: number;
  avatar_url: string;
  bio: string;
  skills_json: string;
  referral_code: string;
  referred_by: string;
  rating_avg: number;
  rating_count: number;
  completed_tasks_count: number;
  language: 'en' | 'bn';
  theme: 'light' | 'dark';
  created_at: string;
  updated_at: string;
}

export interface AuthedRequest extends Request {
  user?: AuthenticatedUser;
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
}

export function loadUserById(uid: string): AuthenticatedUser | undefined {
  return db
    .prepare(
      `SELECT id, email, phone, full_name, role, status, email_verified, phone_verified,
              avatar_url, bio, skills_json, referral_code, referred_by, rating_avg,
              rating_count, completed_tasks_count, language, theme, created_at, updated_at
       FROM users WHERE id = ?`
    )
    .get(uid) as AuthenticatedUser | undefined;
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = extractBearer(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Invalid or expired session.' });
    return;
  }
  const user = loadUserById(payload.uid);
  if (!user) {
    res.status(401).json({ error: 'Account not found.' });
    return;
  }
  if (user.status === 'suspended') {
    res.status(403).json({ error: 'Your account is suspended. Contact support.' });
    return;
  }
  req.user = user;
  next();
}

export function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction) {
  const token = extractBearer(req);
  if (token) {
    const payload = verifySessionToken(token);
    if (payload) {
      const user = loadUserById(payload.uid);
      if (user && user.status === 'active') {
        req.user = user;
      }
    }
  }
  next();
}

export function requireRole(...roles: Array<'worker' | 'client' | 'admin' | 'owner'>) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Insufficient permissions for this resource.' });
      return;
    }
    next();
  };
}

export function sanitizeText(value: unknown, maxLength = 2000): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\0/g, '').trim().slice(0, maxLength);
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 160;
}

export function isValidPhone(phone: string): boolean {
  if (!phone) return true;
  return /^[+]?[0-9\s\-()]{7,20}$/.test(phone);
}

export function isSafeHttpUrl(url: string): boolean {
  if (!url) return true;
  if (url.startsWith('/api/uploads/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function maskPayoutDetails(method: 'UPI' | 'Bank Transfer', details: Record<string, string>): string {
  if (method === 'UPI') {
    const upi = (details.upiId || '').trim();
    const atIndex = upi.indexOf('@');
    if (atIndex > 2) {
      return `${upi.slice(0, 2)}***${upi.slice(atIndex)}`;
    }
    return upi ? `***${upi.slice(-4)}` : 'UPI';
  }
  const acct = (details.accountNumber || '').replace(/\s+/g, '');
  const last4 = acct.slice(-4) || '****';
  const bank = (details.bankName || 'Bank').slice(0, 24);
  return `${bank} ••••${last4}`;
}

export function recordAuditLog(params: {
  actorId: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
}) {
  db.prepare(
    `INSERT INTO admin_logs (id, actor_id, actor_role, action, target_type, target_id, details_json, ip_address, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    generateId('LOG'),
    params.actorId,
    params.actorRole,
    params.action,
    params.targetType,
    params.targetId,
    JSON.stringify(params.details || {}),
    params.ipAddress || '',
    new Date().toISOString()
  );
}

export function createNotification(params: {
  userId: string;
  type: string;
  title: string;
  message: string;
  link?: string;
}) {
  db.prepare(
    `INSERT INTO notifications (id, user_id, type, title, message, is_read, link, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?, ?)`
  ).run(
    generateId('NTF'),
    params.userId,
    params.type,
    params.title.slice(0, 120),
    params.message.slice(0, 500),
    params.link || '',
    new Date().toISOString()
  );
}

// In-memory sliding-window rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function createRateLimiter(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'unknown'}:${req.baseUrl}${req.path}`;
    const now = Date.now();
    const current = rateBuckets.get(key);
    if (!current || current.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (current.count >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    current.count += 1;
    next();
  };
}

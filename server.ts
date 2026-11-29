import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import path from 'path';
import Database from 'better-sqlite3';
import express, { type NextFunction, type Request, type Response } from 'express';
import { WebSocketServer, WebSocket } from 'ws';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Ephemeral in-memory fallback if SESSION_SECRET is unset (never stored in .env.example)
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const DEFAULT_APP_URL = 'https://ais-dev-naikfg53sia6sorqgnxwjz-702625055292.europe-west3.run.app';
const SESSION_COOKIE_NAME = 'hamzaman_session';

function getAppUrl(req?: Request): string {
  if (req) {
    const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim();
    const rawProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
      .split(',')[0]
      .trim();
    if (rawHost) {
      const hostOnly = rawHost.split(':')[0].toLowerCase();
      if (hostOnly.endsWith('.run.app')) {
        return `https://${rawHost}`.replace(/\/+$/, '');
      }
      if (hostOnly === 'localhost' || hostOnly === '127.0.0.1') {
        const proto = rawProto === 'https' ? 'https' : 'http';
        return `${proto}://${rawHost}`.replace(/\/+$/, '');
      }
    }
  }
  const raw = (process.env.APP_URL || DEFAULT_APP_URL).trim();
  return raw.replace(/\/+$/, '');
}

function getGoogleCallbackUrl(req?: Request): string {
  return `${getAppUrl(req)}/auth/google/callback`;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function setSessionCookie(req: Request, res: Response, token: string) {
  const isHttps = getAppUrl(req).startsWith('https://');
  const maxAge = 7 * 24 * 60 * 60;
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAge}`,
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (isHttps) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response) {
  const isHttps = getAppUrl(req).startsWith('https://');
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (isHttps) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

// --- SQLite Persistent Storage ---
const dataDir = path.resolve(process.cwd(), 'data');
fs.mkdirSync(dataDir, { recursive: true });
const dbPath = path.join(dataDir, 'hamzaman.db');
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    uid TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    display_name TEXT NOT NULL,
    photo_url TEXT NOT NULL DEFAULT '',
    reminder_default_minutes INTEGER NOT NULL DEFAULT 15,
    browser_notifications_enabled INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS workgroups (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    owner_id TEXT NOT NULL,
    work_start_hour INTEGER NOT NULL DEFAULT 8,
    work_end_hour INTEGER NOT NULL DEFAULT 20,
    require_approval INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS workgroup_members (
    group_id TEXT NOT NULL,
    uid TEXT NOT NULL,
    display_name TEXT NOT NULL,
    email TEXT NOT NULL,
    photo_url TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL CHECK(role IN ('admin', 'member')),
    joined_at INTEGER NOT NULL,
    PRIMARY KEY (group_id, uid),
    FOREIGN KEY (group_id) REFERENCES workgroups(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS invitations (
    id TEXT PRIMARY KEY,
    group_id TEXT NOT NULL,
    group_name TEXT NOT NULL,
    invitee_email TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('admin', 'member')),
    sender_uid TEXT NOT NULL,
    sender_name TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('pending', 'accepted', 'declined', 'cancelled')),
    accepted_by_uid TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (group_id) REFERENCES workgroups(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS schedule_items (
    id TEXT PRIMARY KEY,
    group_id TEXT NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('meeting', 'event', 'task')),
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    jalali_date TEXT NOT NULL,
    gregorian_date TEXT NOT NULL,
    start_minutes INTEGER NOT NULL,
    end_minutes INTEGER NOT NULL,
    location TEXT NOT NULL DEFAULT '',
    priority TEXT NOT NULL CHECK(priority IN ('low', 'medium', 'high')),
    status TEXT NOT NULL CHECK(status IN ('pending_approval', 'approved', 'rejected', 'reschedule_requested', 'completed')),
    status_note TEXT NOT NULL DEFAULT '',
    reminder_minutes INTEGER NOT NULL DEFAULT 15,
    created_by_uid TEXT NOT NULL,
    created_by_name TEXT NOT NULL,
    created_by_role TEXT NOT NULL CHECK(created_by_role IN ('admin', 'member')),
    assignee_uid TEXT NOT NULL DEFAULT '',
    assignee_name TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (group_id) REFERENCES workgroups(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    recipient_uid TEXT NOT NULL,
    sender_uid TEXT NOT NULL,
    sender_name TEXT NOT NULL,
    group_id TEXT NOT NULL,
    group_name TEXT NOT NULL,
    item_id TEXT NOT NULL DEFAULT '',
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_members_uid ON workgroup_members(uid);
  CREATE INDEX IF NOT EXISTS idx_invites_email ON invitations(invitee_email);
  CREATE INDEX IF NOT EXISTS idx_invites_sender ON invitations(sender_uid);
  CREATE INDEX IF NOT EXISTS idx_items_group ON schedule_items(group_id);
  CREATE INDEX IF NOT EXISTS idx_notifs_recipient ON notifications(recipient_uid);
`);

// --- Helpers & Security Utilities ---
function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${crypto.randomBytes(5).toString('hex')}`;
}

function clampString(val: unknown, max: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, max);
}

function sanitizePhotoUrl(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim().slice(0, 500);
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') return trimmed;
  } catch {
    return '';
  }
  return '';
}

function isValidEmail(email: string): boolean {
  return email.length >= 3 && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidJalaliDate(d: string): boolean {
  return /^1[34][0-9]{2}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.test(d);
}

function isValidGregorianDate(d: string): boolean {
  return /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(d);
}

interface SessionPayload {
  uid: string;
  email: string;
  exp: number;
}

function signSessionToken(uid: string, email: string): string {
  const payload: SessionPayload = {
    uid,
    email: email.toLowerCase(),
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.uid || !parsed.email || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

// Short-lived OAuth CSRF state store
const oauthStates = new Map<string, number>();

function createOAuthState(): string {
  const now = Date.now();
  for (const [key, expiresAt] of oauthStates.entries()) {
    if (expiresAt < now) oauthStates.delete(key);
  }
  const state = crypto.randomBytes(24).toString('base64url');
  oauthStates.set(state, now + 10 * 60 * 1000);
  return state;
}

function consumeOAuthState(state: string): boolean {
  const expiresAt = oauthStates.get(state);
  if (!expiresAt) return false;
  oauthStates.delete(state);
  return expiresAt >= Date.now();
}

// --- Row Mappers ---
interface DbUserRow {
  uid: string;
  email: string;
  display_name: string;
  photo_url: string;
  reminder_default_minutes: number;
  browser_notifications_enabled: number;
  created_at: number;
  updated_at: number;
}

function mapUser(row: DbUserRow) {
  return {
    uid: row.uid,
    email: row.email,
    displayName: row.display_name,
    photoURL: row.photo_url,
    reminderDefaultMinutes: row.reminder_default_minutes,
    browserNotificationsEnabled: Boolean(row.browser_notifications_enabled),
  };
}

interface DbGroupRow {
  id: string;
  name: string;
  description: string;
  owner_id: string;
  work_start_hour: number;
  work_end_hour: number;
  require_approval: number;
  created_at: number;
  updated_at: number;
}

function mapGroup(row: DbGroupRow) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    ownerId: row.owner_id,
    workStartHour: row.work_start_hour,
    workEndHour: row.work_end_hour,
    requireApproval: Boolean(row.require_approval),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

interface DbMemberRow {
  group_id: string;
  uid: string;
  display_name: string;
  email: string;
  photo_url: string;
  role: 'admin' | 'member';
  joined_at: number;
}

function mapMember(row: DbMemberRow) {
  return {
    groupId: row.group_id,
    uid: row.uid,
    displayName: row.display_name,
    email: row.email,
    photoURL: row.photo_url,
    role: row.role,
    joinedAt: row.joined_at,
  };
}

interface DbInviteRow {
  id: string;
  group_id: string;
  group_name: string;
  invitee_email: string;
  role: 'admin' | 'member';
  sender_uid: string;
  sender_name: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  accepted_by_uid: string;
  created_at: number;
  updated_at: number;
}

function mapInvite(row: DbInviteRow) {
  return {
    id: row.id,
    groupId: row.group_id,
    groupName: row.group_name,
    inviteeEmail: row.invitee_email,
    role: row.role,
    senderUid: row.sender_uid,
    senderName: row.sender_name,
    status: row.status,
    acceptedByUid: row.accepted_by_uid,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

interface DbItemRow {
  id: string;
  group_id: string;
  type: 'meeting' | 'event' | 'task';
  title: string;
  description: string;
  jalali_date: string;
  gregorian_date: string;
  start_minutes: number;
  end_minutes: number;
  location: string;
  priority: 'low' | 'medium' | 'high';
  status: 'pending_approval' | 'approved' | 'rejected' | 'reschedule_requested' | 'completed';
  status_note: string;
  reminder_minutes: number;
  created_by_uid: string;
  created_by_name: string;
  created_by_role: 'admin' | 'member';
  assignee_uid: string;
  assignee_name: string;
  created_at: number;
  updated_at: number;
}

function mapItem(row: DbItemRow) {
  return {
    id: row.id,
    groupId: row.group_id,
    type: row.type,
    title: row.title,
    description: row.description,
    jalaliDate: row.jalali_date,
    gregorianDate: row.gregorian_date,
    startMinutes: row.start_minutes,
    endMinutes: row.end_minutes,
    location: row.location,
    priority: row.priority,
    status: row.status,
    statusNote: row.status_note,
    reminderMinutes: row.reminder_minutes,
    createdByUid: row.created_by_uid,
    createdByName: row.created_by_name,
    createdByRole: row.created_by_role,
    assigneeUid: row.assignee_uid,
    assigneeName: row.assignee_name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

interface DbNotifRow {
  id: string;
  recipient_uid: string;
  sender_uid: string;
  sender_name: string;
  group_id: string;
  group_name: string;
  item_id: string;
  kind: string;
  title: string;
  body: string;
  is_read: number;
  created_at: number;
}

function mapNotif(row: DbNotifRow) {
  return {
    id: row.id,
    recipientUid: row.recipient_uid,
    senderUid: row.sender_uid,
    senderName: row.sender_name,
    groupId: row.group_id,
    groupName: row.group_name,
    itemId: row.item_id,
    kind: row.kind,
    title: row.title,
    body: row.body,
    isRead: Boolean(row.is_read),
    createdAt: row.created_at,
  };
}

// --- Real-Time WebSocket Hub ---
const userSockets = new Map<string, Set<WebSocket>>();
const emailToUidSockets = new Map<string, Set<WebSocket>>();

function registerSocket(uid: string, email: string, ws: WebSocket) {
  if (!userSockets.has(uid)) userSockets.set(uid, new Set());
  userSockets.get(uid)!.add(ws);

  const normEmail = email.toLowerCase();
  if (!emailToUidSockets.has(normEmail)) emailToUidSockets.set(normEmail, new Set());
  emailToUidSockets.get(normEmail)!.add(ws);
}

function unregisterSocket(uid: string, email: string, ws: WebSocket) {
  userSockets.get(uid)?.delete(ws);
  if (userSockets.get(uid)?.size === 0) userSockets.delete(uid);

  const normEmail = email.toLowerCase();
  emailToUidSockets.get(normEmail)?.delete(ws);
  if (emailToUidSockets.get(normEmail)?.size === 0) emailToUidSockets.delete(normEmail);
}

function sendToUser(uid: string, event: Record<string, unknown>) {
  const sockets = userSockets.get(uid);
  if (!sockets) return;
  const serialized = JSON.stringify(event);
  for (const ws of sockets) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(serialized);
    }
  }
}

function sendToEmail(email: string, event: Record<string, unknown>) {
  const sockets = emailToUidSockets.get(email.toLowerCase());
  if (!sockets) return;
  const serialized = JSON.stringify(event);
  for (const ws of sockets) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(serialized);
    }
  }
}

function broadcastToGroup(groupId: string, event: Record<string, unknown>) {
  const rows = db
    .prepare('SELECT uid FROM workgroup_members WHERE group_id = ?')
    .all(groupId) as Array<{ uid: string }>;
  for (const row of rows) {
    sendToUser(row.uid, event);
  }
}

function getOnlineUidsForGroup(groupId: string): string[] {
  const rows = db
    .prepare('SELECT uid FROM workgroup_members WHERE group_id = ?')
    .all(groupId) as Array<{ uid: string }>;
  return rows.filter((r) => (userSockets.get(r.uid)?.size ?? 0) > 0).map((r) => r.uid);
}

function createAndDeliverNotifications(params: {
  recipientUids: string[];
  senderUid: string;
  senderName: string;
  groupId: string;
  groupName: string;
  itemId: string;
  kind: string;
  title: string;
  body: string;
}) {
  const insertStmt = db.prepare(`
    INSERT INTO notifications (
      id, recipient_uid, sender_uid, sender_name, group_id, group_name,
      item_id, kind, title, body, is_read, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
  `);
  const now = Date.now();
  for (const recipientUid of params.recipientUids) {
    if (!recipientUid || recipientUid === params.senderUid) continue;
    const id = generateId('ntf');
    insertStmt.run(
      id,
      recipientUid,
      params.senderUid,
      params.senderName,
      params.groupId,
      params.groupName,
      params.itemId,
      params.kind,
      params.title,
      params.body,
      now
    );
    sendToUser(recipientUid, {
      type: 'notification:created',
      notification: {
        id,
        recipientUid,
        senderUid: params.senderUid,
        senderName: params.senderName,
        groupId: params.groupId,
        groupName: params.groupName,
        itemId: params.itemId,
        kind: params.kind,
        title: params.title,
        body: params.body,
        isRead: false,
        createdAt: now,
      },
    });
  }
}

// --- Express App & Middleware ---
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '100kb' }));

interface AuthedRequest extends Request {
  authUser?: DbUserRow;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    res.status(401).json({ error: 'احراز هویت انجام نشده است.' });
    return;
  }
  const payload = verifySessionToken(match[1]);
  if (!payload) {
    res.status(401).json({ error: 'نشست شما منقضی شده است. لطفاً دوباره وارد شوید.' });
    return;
  }
  const userRow = db
    .prepare('SELECT * FROM users WHERE uid = ?')
    .get(payload.uid) as DbUserRow | undefined;
  if (!userRow) {
    res.status(401).json({ error: 'حساب کاربری یافت نشد.' });
    return;
  }
  req.authUser = userRow;
  next();
}

function getMembership(groupId: string, uid: string): DbMemberRow | undefined {
  return db
    .prepare('SELECT * FROM workgroup_members WHERE group_id = ? AND uid = ?')
    .get(groupId, uid) as DbMemberRow | undefined;
}

function getWorkgroupRow(groupId: string): DbGroupRow | undefined {
  return db
    .prepare('SELECT * FROM workgroups WHERE id = ?')
    .get(groupId) as DbGroupRow | undefined;
}

// --- Auth & Google OAuth 2.0 Routes ---
app.get('/api/auth/config', (req, res) => {
  const googleConfigured = Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
  res.json({
    googleConfigured,
    appUrl: getAppUrl(req),
    callbackUrl: getGoogleCallbackUrl(req),
  });
});

// Restores session on Android APK (TWA) / standalone PWA via HttpOnly cookie
app.get('/api/auth/session', (req, res) => {
  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) {
    res.json({ token: null, user: null });
    return;
  }
  const payload = verifySessionToken(rawToken);
  if (!payload) {
    clearSessionCookie(req, res);
    res.json({ token: null, user: null });
    return;
  }
  const userRow = db
    .prepare('SELECT * FROM users WHERE uid = ?')
    .get(payload.uid) as DbUserRow | undefined;
  if (!userRow) {
    clearSessionCookie(req, res);
    res.json({ token: null, user: null });
    return;
  }
  res.json({ token: rawToken, user: mapUser(userRow) });
});

app.post('/api/auth/logout', (req, res) => {
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

app.get('/api/auth/google/url', (req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const callbackUrl = getGoogleCallbackUrl(req);
  if (!clientId || !clientSecret) {
    res.status(503).json({
      error:
        'تنظیمات Google OAuth (GOOGLE_CLIENT_ID و GOOGLE_CLIENT_SECRET) هنوز در متغیرهای محیطی ثبت نشده است.',
      callbackUrl,
    });
    return;
  }

  const state = createOAuthState();
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: callbackUrl,
    response_type: 'code',
    scope: 'openid email profile',
    access_type: 'online',
    prompt: 'select_account',
    state,
  });

  res.json({
    url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    callbackUrl,
  });
});

function renderPopupCallbackHtml(payload: Record<string, unknown>, message: string): string {
  // Escape '<' to prevent script tag breakout / XSS
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="fa" dir="rtl">
  <head>
    <meta charset="UTF-8" />
    <title>اتصال حساب گوگل — هم‌زمان</title>
    <style>
      body { font-family: system-ui, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; background: #F8FAFC; color: #0F172A; }
      .box { background: #fff; border: 1px solid #E2E8F0; border-radius: 16px; padding: 24px 28px; text-align: center; max-width: 360px; }
    </style>
  </head>
  <body>
    <div class="box">
      <p>${message.replace(/</g, '&lt;')}</p>
    </div>
    <script>
      (function () {
        var payload = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(payload, '*');
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
  </body>
</html>`;
}

async function handleGoogleCallback(req: Request, res: Response) {
  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  const oauthError = typeof req.query.error === 'string' ? req.query.error : '';

  if (oauthError) {
    res
      .status(200)
      .type('html')
      .send(
        renderPopupCallbackHtml(
          { type: 'GOOGLE_AUTH_ERROR', error: 'ورود با حساب گوگل توسط کاربر لغو شد.' },
          'ورود لغو شد. در حال بستن پنجره...'
        )
      );
    return;
  }

  if (!code || !state || !consumeOAuthState(state)) {
    res
      .status(400)
      .type('html')
      .send(
        renderPopupCallbackHtml(
          { type: 'GOOGLE_AUTH_ERROR', error: 'درخواست ورود نامعتبر یا منقضی شده است.' },
          'درخواست نامعتبر است.'
        )
      );
    return;
  }

  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    res
      .status(503)
      .type('html')
      .send(
        renderPopupCallbackHtml(
          { type: 'GOOGLE_AUTH_ERROR', error: 'کلیدهای Google OAuth روی سرور پیکربندی نشده است.' },
          'خطای پیکربندی سرور.'
        )
      );
    return;
  }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: getGoogleCallbackUrl(req),
        grant_type: 'authorization_code',
      }),
    });

    if (!tokenRes.ok) {
      throw new Error('Token exchange failed');
    }

    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      throw new Error('Missing access_token');
    }

    const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    if (!profileRes.ok) {
      throw new Error('Failed to load Google profile');
    }

    const profile = (await profileRes.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };

    if (!profile.sub || !profile.email || !profile.email_verified) {
      throw new Error('Google email is not verified');
    }

    const uid = `g_${profile.sub}`;
    const email = profile.email.trim().toLowerCase();
    const displayName = clampString(profile.name || email.split('@')[0] || 'کاربر هم‌زمان', 100);
    const photoURL = sanitizePhotoUrl(profile.picture);
    const now = Date.now();

    const existingUser = db
      .prepare('SELECT * FROM users WHERE uid = ?')
      .get(uid) as DbUserRow | undefined;

    if (existingUser) {
      db.prepare(
        'UPDATE users SET email = ?, display_name = ?, photo_url = ?, updated_at = ? WHERE uid = ?'
      ).run(email, displayName, photoURL, now, uid);
      db.prepare(
        'UPDATE workgroup_members SET display_name = ?, photo_url = ?, email = ? WHERE uid = ?'
      ).run(displayName, photoURL, email, uid);
    } else {
      db.prepare(`
        INSERT INTO users (
          uid, email, display_name, photo_url, reminder_default_minutes,
          browser_notifications_enabled, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 15, 0, ?, ?)
      `).run(uid, email, displayName, photoURL, now, now);
    }

    const freshUser = db.prepare('SELECT * FROM users WHERE uid = ?').get(uid) as DbUserRow;
    const token = signSessionToken(uid, email);
    setSessionCookie(req, res, token);

    res
      .status(200)
      .type('html')
      .send(
        renderPopupCallbackHtml(
          { type: 'GOOGLE_AUTH_SUCCESS', token, user: mapUser(freshUser) },
          'ورود با موفقیت انجام شد! در حال انتقال به هم‌زمان...'
        )
      );
  } catch (err) {
    console.error('Google OAuth callback error:', err);
    res
      .status(500)
      .type('html')
      .send(
        renderPopupCallbackHtml(
          {
            type: 'GOOGLE_AUTH_ERROR',
            error: 'احراز هویت با گوگل تکمیل نشد. لطفاً نشانی بازگشت (Redirect URI) را بررسی کنید.',
          },
          'خطا در اتصال به گوگل.'
        )
      );
  }
}

app.get(['/auth/google/callback', '/auth/google/callback/'], handleGoogleCallback);

// --- Authenticated REST API Routes ---
app.get('/api/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: mapUser(req.authUser!) });
});

app.patch('/api/me/preferences', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const minsRaw = Number(req.body?.reminderDefaultMinutes);
  const reminderDefaultMinutes = Number.isFinite(minsRaw)
    ? Math.max(0, Math.min(180, Math.round(minsRaw)))
    : user.reminder_default_minutes;
  const browserNotificationsEnabled =
    typeof req.body?.browserNotificationsEnabled === 'boolean'
      ? req.body.browserNotificationsEnabled
      : Boolean(user.browser_notifications_enabled);

  db.prepare(
    'UPDATE users SET reminder_default_minutes = ?, browser_notifications_enabled = ?, updated_at = ? WHERE uid = ?'
  ).run(reminderDefaultMinutes, browserNotificationsEnabled ? 1 : 0, Date.now(), user.uid);

  const updated = db.prepare('SELECT * FROM users WHERE uid = ?').get(user.uid) as DbUserRow;
  res.json({ user: mapUser(updated) });
});

// Bootstrap all user state in one fast call
app.get('/api/bootstrap', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const groups = db
    .prepare(`
      SELECT w.* FROM workgroups w
      INNER JOIN workgroup_members m ON m.group_id = w.id
      WHERE m.uid = ?
      ORDER BY w.created_at DESC
    `)
    .all(user.uid) as DbGroupRow[];

  const incomingInvites = db
    .prepare(`
      SELECT * FROM invitations
      WHERE invitee_email = ? AND status = 'pending'
      ORDER BY created_at DESC
    `)
    .all(user.email.toLowerCase()) as DbInviteRow[];

  const sentInvites = db
    .prepare('SELECT * FROM invitations WHERE sender_uid = ? ORDER BY created_at DESC')
    .all(user.uid) as DbInviteRow[];

  const notifications = db
    .prepare('SELECT * FROM notifications WHERE recipient_uid = ? ORDER BY created_at DESC LIMIT 100')
    .all(user.uid) as DbNotifRow[];

  res.json({
    user: mapUser(user),
    workgroups: groups.map(mapGroup),
    incomingInvites: incomingInvites.map(mapInvite),
    sentInvites: sentInvites.map(mapInvite),
    notifications: notifications.map(mapNotif),
  });
});

// Workgroups CRUD
app.post('/api/workgroups', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const name = clampString(req.body?.name, 80);
  const description = clampString(req.body?.description, 250);
  const role = req.body?.role === 'member' ? 'member' : 'admin';
  const workStartHour = Math.max(0, Math.min(22, Number(req.body?.workStartHour) || 8));
  const workEndHour = Math.max(workStartHour + 1, Math.min(24, Number(req.body?.workEndHour) || 20));
  const requireApproval = Boolean(req.body?.requireApproval);

  if (name.length < 2) {
    res.status(400).json({ error: 'نام گروه کاری باید حداقل ۲ حرف باشد.' });
    return;
  }

  const groupId = generateId('wg');
  const now = Date.now();

  const tx = db.transaction(() => {
    db.prepare(`
      INSERT INTO workgroups (
        id, name, description, owner_id, work_start_hour, work_end_hour,
        require_approval, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(groupId, name, description, user.uid, workStartHour, workEndHour, requireApproval ? 1 : 0, now, now);

    db.prepare(`
      INSERT INTO workgroup_members (
        group_id, uid, display_name, email, photo_url, role, joined_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(groupId, user.uid, user.display_name, user.email, user.photo_url, role, now);
  });
  tx();

  const group = mapGroup(getWorkgroupRow(groupId)!);
  sendToUser(user.uid, { type: 'workgroups:sync' });
  res.status(201).json({ workgroup: group });
});

app.get('/api/workgroups/:groupId/state', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const groupId = String(req.params.groupId);
  const membership = getMembership(groupId, user.uid);
  if (!membership) {
    res.status(403).json({ error: 'شما عضو این گروه کاری نیستید.' });
    return;
  }

  const members = db
    .prepare('SELECT * FROM workgroup_members WHERE group_id = ? ORDER BY role ASC, display_name ASC')
    .all(groupId) as DbMemberRow[];

  const items = db
    .prepare('SELECT * FROM schedule_items WHERE group_id = ? ORDER BY jalali_date ASC, start_minutes ASC')
    .all(groupId) as DbItemRow[];

  res.json({
    members: members.map(mapMember),
    items: items.map(mapItem),
    onlineUids: getOnlineUidsForGroup(groupId),
  });
});

app.patch('/api/workgroups/:groupId', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const groupId = String(req.params.groupId);
  const groupRow = getWorkgroupRow(groupId);
  const membership = getMembership(groupId, user.uid);
  if (!groupRow || !membership || (membership.role !== 'admin' && groupRow.owner_id !== user.uid)) {
    res.status(403).json({ error: 'فقط سرپرست گروه می‌تواند تنظیمات را تغییر دهد.' });
    return;
  }

  const name = clampString(req.body?.name, 80);
  const description = clampString(req.body?.description, 250);
  const workStartHour = Math.max(0, Math.min(22, Number(req.body?.workStartHour) || groupRow.work_start_hour));
  const workEndHour = Math.max(
    workStartHour + 1,
    Math.min(24, Number(req.body?.workEndHour) || groupRow.work_end_hour)
  );
  const requireApproval =
    typeof req.body?.requireApproval === 'boolean'
      ? req.body.requireApproval
      : Boolean(groupRow.require_approval);

  if (name.length < 2) {
    res.status(400).json({ error: 'نام گروه نامعتبر است.' });
    return;
  }

  db.prepare(`
    UPDATE workgroups
    SET name = ?, description = ?, work_start_hour = ?, work_end_hour = ?, require_approval = ?, updated_at = ?
    WHERE id = ?
  `).run(name, description, workStartHour, workEndHour, requireApproval ? 1 : 0, Date.now(), groupId);

  const updated = mapGroup(getWorkgroupRow(groupId)!);
  broadcastToGroup(groupId, { type: 'workgroup:updated', workgroup: updated });
  res.json({ workgroup: updated });
});

app.patch('/api/workgroups/:groupId/members/:memberUid', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const groupId = String(req.params.groupId);
  const memberUid = String(req.params.memberUid);
  const groupRow = getWorkgroupRow(groupId);
  const membership = getMembership(groupId, user.uid);
  if (!groupRow || !membership || (membership.role !== 'admin' && groupRow.owner_id !== user.uid)) {
    res.status(403).json({ error: 'دسترسی تغییر نقش ندارید.' });
    return;
  }
  if (memberUid === groupRow.owner_id) {
    res.status(400).json({ error: 'نقش سازنده گروه قابل تغییر نیست.' });
    return;
  }
  const role = req.body?.role === 'admin' ? 'admin' : req.body?.role === 'member' ? 'member' : null;
  if (!role) {
    res.status(400).json({ error: 'نقش نامعتبر است.' });
    return;
  }

  db.prepare('UPDATE workgroup_members SET role = ? WHERE group_id = ? AND uid = ?').run(
    role,
    groupId,
    memberUid
  );
  broadcastToGroup(groupId, { type: 'members:sync', groupId });
  res.json({ ok: true });
});

app.delete('/api/workgroups/:groupId/members/:memberUid', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const groupId = String(req.params.groupId);
  const memberUid = String(req.params.memberUid);
  const groupRow = getWorkgroupRow(groupId);
  const membership = getMembership(groupId, user.uid);
  if (!groupRow || !membership) {
    res.status(403).json({ error: 'دسترسی غیرمجاز.' });
    return;
  }
  if (memberUid === groupRow.owner_id) {
    res.status(400).json({ error: 'سازنده گروه قابل حذف نیست.' });
    return;
  }
  const isAdmin = membership.role === 'admin' || groupRow.owner_id === user.uid;
  if (!isAdmin && memberUid !== user.uid) {
    res.status(403).json({ error: 'دسترسی حذف عضو ندارید.' });
    return;
  }

  db.prepare('DELETE FROM workgroup_members WHERE group_id = ? AND uid = ?').run(groupId, memberUid);
  sendToUser(memberUid, { type: 'workgroups:sync' });
  broadcastToGroup(groupId, { type: 'members:sync', groupId });
  res.json({ ok: true });
});

// Gmail Invitations
app.post('/api/invitations', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const groupId = clampString(req.body?.groupId, 128);
  const inviteeEmail = clampString(req.body?.inviteeEmail, 254).toLowerCase();
  const role = req.body?.role === 'admin' ? 'admin' : 'member';

  if (!isValidEmail(inviteeEmail)) {
    res.status(400).json({ error: 'لطفاً یک آدرس جیمیل یا ایمیل معتبر وارد کنید.' });
    return;
  }
  const groupRow = getWorkgroupRow(groupId);
  const membership = getMembership(groupId, user.uid);
  if (!groupRow || !membership) {
    res.status(403).json({ error: 'شما عضو این گروه کاری نیستید.' });
    return;
  }
  // If requireApproval is off, any colleague can invite peers; otherwise admin/owner invites
  if (groupRow.require_approval && membership.role !== 'admin' && groupRow.owner_id !== user.uid) {
    res.status(403).json({ error: 'فقط سرپرست گروه می‌تواند دعوت‌نامه ارسال کند.' });
    return;
  }

  const alreadyMember = db
    .prepare('SELECT 1 FROM workgroup_members WHERE group_id = ? AND LOWER(email) = ?')
    .get(groupId, inviteeEmail);
  if (alreadyMember) {
    res.status(409).json({ error: 'این فرد هم‌اکنون عضو این گروه است.' });
    return;
  }

  const id = generateId('inv');
  const now = Date.now();
  db.prepare(`
    INSERT INTO invitations (
      id, group_id, group_name, invitee_email, role, sender_uid, sender_name,
      status, accepted_by_uid, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', '', ?, ?)
  `).run(id, groupId, groupRow.name, inviteeEmail, role, user.uid, user.display_name, now, now);

  const invite = mapInvite(
    db.prepare('SELECT * FROM invitations WHERE id = ?').get(id) as DbInviteRow
  );

  // Real-time push to the invited colleague if online with that Gmail!
  sendToEmail(inviteeEmail, { type: 'invites:sync' });
  sendToUser(user.uid, { type: 'invites:sync' });

  res.status(201).json({ invitation: invite });
});

app.post('/api/invitations/:inviteId/accept', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const inviteId = String(req.params.inviteId);
  const inv = db.prepare('SELECT * FROM invitations WHERE id = ?').get(inviteId) as
    | DbInviteRow
    | undefined;
  if (!inv || inv.status !== 'pending' || inv.invitee_email !== user.email.toLowerCase()) {
    res.status(404).json({ error: 'دعوت‌نامه معتبر یا فعالی یافت نشد.' });
    return;
  }

  const now = Date.now();
  const tx = db.transaction(() => {
    db.prepare(
      "UPDATE invitations SET status = 'accepted', accepted_by_uid = ?, updated_at = ? WHERE id = ?"
    ).run(user.uid, now, inviteId);

    db.prepare(`
      INSERT OR IGNORE INTO workgroup_members (
        group_id, uid, display_name, email, photo_url, role, joined_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(inv.group_id, user.uid, user.display_name, user.email, user.photo_url, inv.role, now);
  });
  tx();

  const roleLabel = inv.role === 'admin' ? 'سرپرست گروه' : 'همکار / عضو';
  createAndDeliverNotifications({
    recipientUids: [inv.sender_uid],
    senderUid: user.uid,
    senderName: user.display_name,
    groupId: inv.group_id,
    groupName: inv.group_name,
    itemId: '',
    kind: 'invite_accepted',
    title: 'همکار جدید به گروه پیوست',
    body: `${user.display_name} (${user.email}) با نقش ${roleLabel} به گروه «${inv.group_name}» متصل شد.`,
  });

  sendToUser(user.uid, { type: 'workgroups:sync' });
  sendToUser(user.uid, { type: 'invites:sync' });
  sendToUser(inv.sender_uid, { type: 'invites:sync' });
  broadcastToGroup(inv.group_id, { type: 'members:sync', groupId: inv.group_id });

  res.json({ groupId: inv.group_id });
});

app.post('/api/invitations/:inviteId/decline', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const inviteId = String(req.params.inviteId);
  const inv = db.prepare('SELECT * FROM invitations WHERE id = ?').get(inviteId) as
    | DbInviteRow
    | undefined;
  if (!inv || inv.status !== 'pending' || inv.invitee_email !== user.email.toLowerCase()) {
    res.status(404).json({ error: 'دعوت‌نامه یافت نشد.' });
    return;
  }
  db.prepare("UPDATE invitations SET status = 'declined', updated_at = ? WHERE id = ?").run(
    Date.now(),
    inviteId
  );
  sendToUser(user.uid, { type: 'invites:sync' });
  sendToUser(inv.sender_uid, { type: 'invites:sync' });
  res.json({ ok: true });
});

app.post('/api/invitations/:inviteId/cancel', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const inviteId = String(req.params.inviteId);
  const inv = db.prepare('SELECT * FROM invitations WHERE id = ?').get(inviteId) as
    | DbInviteRow
    | undefined;
  if (!inv || inv.status !== 'pending' || inv.sender_uid !== user.uid) {
    res.status(404).json({ error: 'دعوت‌نامه یافت نشد.' });
    return;
  }
  db.prepare("UPDATE invitations SET status = 'cancelled', updated_at = ? WHERE id = ?").run(
    Date.now(),
    inviteId
  );
  sendToUser(user.uid, { type: 'invites:sync' });
  sendToEmail(inv.invitee_email, { type: 'invites:sync' });
  res.json({ ok: true });
});

// Schedule Items (Meetings, Events, Tasks)
app.post('/api/workgroups/:groupId/items', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const groupId = String(req.params.groupId);
  const groupRow = getWorkgroupRow(groupId);
  const membership = getMembership(groupId, user.uid);
  if (!groupRow || !membership) {
    res.status(403).json({ error: 'شما عضو این گروه نیستید.' });
    return;
  }

  const type = req.body?.type;
  if (type !== 'meeting' && type !== 'event' && type !== 'task') {
    res.status(400).json({ error: 'نوع برنامه نامعتبر است.' });
    return;
  }

  const title = clampString(req.body?.title, 140);
  const description = clampString(req.body?.description, 1000);
  const jalaliDate = clampString(req.body?.jalaliDate, 10);
  const gregorianDate = clampString(req.body?.gregorianDate, 10);
  const startMinutes = Math.max(0, Math.min(1439, Math.round(Number(req.body?.startMinutes) || 540)));
  const endMinutes = Math.max(
    startMinutes + 15,
    Math.min(1440, Math.round(Number(req.body?.endMinutes) || startMinutes + 60))
  );
  const location = clampString(req.body?.location, 200);
  const priority =
    req.body?.priority === 'high' || req.body?.priority === 'low' ? req.body.priority : 'medium';
  const reminderMinutes = Math.max(
    0,
    Math.min(1440, Math.round(Number(req.body?.reminderMinutes) || 0))
  );
  const assigneeUid = clampString(req.body?.assigneeUid, 128);
  const assigneeName = clampString(req.body?.assigneeName, 100);

  if (title.length < 2 || !isValidJalaliDate(jalaliDate) || !isValidGregorianDate(gregorianDate)) {
    res.status(400).json({ error: 'اطلاعات عنوان یا تاریخ شمسی نامعتبر است.' });
    return;
  }

  const needsApproval =
    Boolean(groupRow.require_approval) && membership.role !== 'admin' && type !== 'task';
  const status = needsApproval ? 'pending_approval' : 'approved';
  const id = generateId('itm');
  const now = Date.now();

  db.prepare(`
    INSERT INTO schedule_items (
      id, group_id, type, title, description, jalali_date, gregorian_date,
      start_minutes, end_minutes, location, priority, status, status_note,
      reminder_minutes, created_by_uid, created_by_name, created_by_role,
      assignee_uid, assignee_name, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    groupId,
    type,
    title,
    description,
    jalaliDate,
    gregorianDate,
    startMinutes,
    endMinutes,
    location,
    priority,
    status,
    reminderMinutes,
    user.uid,
    user.display_name,
    membership.role,
    assigneeUid,
    assigneeName,
    now,
    now
  );

  const item = mapItem(db.prepare('SELECT * FROM schedule_items WHERE id = ?').get(id) as DbItemRow);
  broadcastToGroup(groupId, { type: 'item:created', groupId, item });

  const memberRows = db
    .prepare('SELECT uid FROM workgroup_members WHERE group_id = ?')
    .all(groupId) as Array<{ uid: string }>;
  const typeLabel = type === 'meeting' ? 'جلسه' : type === 'event' ? 'رویداد' : 'کار';
  const hh = String(Math.floor(startMinutes / 60)).padStart(2, '0');
  const mm = String(startMinutes % 60).padStart(2, '0');

  createAndDeliverNotifications({
    recipientUids: memberRows.map((m) => m.uid),
    senderUid: user.uid,
    senderName: user.display_name,
    groupId,
    groupName: groupRow.name,
    itemId: id,
    kind: type === 'task' ? 'task_assigned' : 'meeting_requested',
    title: needsApproval ? `درخواست تایید ${typeLabel} جدید` : `${typeLabel} جدید در گروه ثبت شد`,
    body: `${user.display_name} ${typeLabel} «${title.slice(0, 60)}» را برای تاریخ ${jalaliDate} ساعت ${hh}:${mm} ثبت کرد.`,
  });

  res.status(201).json({ item });
});

app.patch('/api/workgroups/:groupId/items/:itemId', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const groupId = String(req.params.groupId);
  const itemId = String(req.params.itemId);
  const groupRow = getWorkgroupRow(groupId);
  const membership = getMembership(groupId, user.uid);
  const existing = db
    .prepare('SELECT * FROM schedule_items WHERE id = ? AND group_id = ?')
    .get(itemId, groupId) as DbItemRow | undefined;

  if (!groupRow || !membership || !existing) {
    res.status(404).json({ error: 'برنامه مورد نظر یافت نشد.' });
    return;
  }

  const canEdit =
    !groupRow.require_approval ||
    membership.role === 'admin' ||
    groupRow.owner_id === user.uid ||
    existing.created_by_uid === user.uid ||
    existing.assignee_uid === user.uid;
  if (!canEdit) {
    res.status(403).json({ error: 'دسترسی ویرایش این برنامه را ندارید.' });
    return;
  }

  const title = clampString(req.body?.title ?? existing.title, 140);
  const description = clampString(req.body?.description ?? existing.description, 1000);
  const jalaliDate = clampString(req.body?.jalaliDate ?? existing.jalali_date, 10);
  const gregorianDate = clampString(req.body?.gregorianDate ?? existing.gregorian_date, 10);
  const startMinutes = Math.max(
    0,
    Math.min(1439, Math.round(Number(req.body?.startMinutes ?? existing.start_minutes)))
  );
  const endMinutes = Math.max(
    startMinutes + 15,
    Math.min(1440, Math.round(Number(req.body?.endMinutes ?? existing.end_minutes)))
  );
  const location = clampString(req.body?.location ?? existing.location, 200);
  const priority =
    req.body?.priority === 'high' || req.body?.priority === 'low' || req.body?.priority === 'medium'
      ? req.body.priority
      : existing.priority;
  const reminderMinutes = Math.max(
    0,
    Math.min(1440, Math.round(Number(req.body?.reminderMinutes ?? existing.reminder_minutes)))
  );
  const assigneeUid = clampString(req.body?.assigneeUid ?? existing.assignee_uid, 128);
  const assigneeName = clampString(req.body?.assigneeName ?? existing.assignee_name, 100);

  if (title.length < 2 || !isValidJalaliDate(jalaliDate) || !isValidGregorianDate(gregorianDate)) {
    res.status(400).json({ error: 'اطلاعات ویرایش نامعتبر است.' });
    return;
  }

  const nextStatus =
    Boolean(groupRow.require_approval) && membership.role !== 'admin' && existing.type !== 'task'
      ? 'pending_approval'
      : existing.status === 'reschedule_requested'
      ? 'approved'
      : existing.status;

  db.prepare(`
    UPDATE schedule_items
    SET title = ?, description = ?, jalali_date = ?, gregorian_date = ?,
        start_minutes = ?, end_minutes = ?, location = ?, priority = ?,
        status = ?, status_note = ?, reminder_minutes = ?,
        assignee_uid = ?, assignee_name = ?, updated_at = ?
    WHERE id = ? AND group_id = ?
  `).run(
    title,
    description,
    jalaliDate,
    gregorianDate,
    startMinutes,
    endMinutes,
    location,
    priority,
    nextStatus,
    existing.status === 'reschedule_requested' ? '' : existing.status_note,
    reminderMinutes,
    assigneeUid,
    assigneeName,
    Date.now(),
    itemId,
    groupId
  );

  const updated = mapItem(
    db.prepare('SELECT * FROM schedule_items WHERE id = ?').get(itemId) as DbItemRow
  );
  broadcastToGroup(groupId, { type: 'item:updated', groupId, item: updated });

  const memberRows = db
    .prepare('SELECT uid FROM workgroup_members WHERE group_id = ?')
    .all(groupId) as Array<{ uid: string }>;
  createAndDeliverNotifications({
    recipientUids: memberRows.map((m) => m.uid),
    senderUid: user.uid,
    senderName: user.display_name,
    groupId,
    groupName: groupRow.name,
    itemId,
    kind: 'meeting_rescheduled',
    title: 'برنامه ویرایش شد',
    body: `${user.display_name} «${title.slice(0, 60)}» را برای تاریخ ${jalaliDate} به‌روزرسانی کرد.`,
  });

  res.json({ item: updated });
});

app.post('/api/workgroups/:groupId/items/:itemId/decide', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const groupId = String(req.params.groupId);
  const itemId = String(req.params.itemId);
  const groupRow = getWorkgroupRow(groupId);
  const membership = getMembership(groupId, user.uid);
  const existing = db
    .prepare('SELECT * FROM schedule_items WHERE id = ? AND group_id = ?')
    .get(itemId, groupId) as DbItemRow | undefined;

  if (!groupRow || !membership || !existing) {
    res.status(404).json({ error: 'برنامه یافت نشد.' });
    return;
  }

  const decision = req.body?.status;
  const statusNote = clampString(req.body?.statusNote, 400);

  if (
    decision !== 'approved' &&
    decision !== 'rejected' &&
    decision !== 'reschedule_requested' &&
    decision !== 'completed'
  ) {
    res.status(400).json({ error: 'وضعیت نامعتبر است.' });
    return;
  }

  // Completing a task is allowed for any member; approving/rejecting meetings requires admin if approval mode is on
  if (
    decision !== 'completed' &&
    groupRow.require_approval &&
    membership.role !== 'admin' &&
    groupRow.owner_id !== user.uid
  ) {
    res.status(403).json({ error: 'فقط سرپرست گروه می‌تواند جلسه را تایید یا رد کند.' });
    return;
  }

  db.prepare(
    'UPDATE schedule_items SET status = ?, status_note = ?, updated_at = ? WHERE id = ? AND group_id = ?'
  ).run(decision, statusNote, Date.now(), itemId, groupId);

  const updated = mapItem(
    db.prepare('SELECT * FROM schedule_items WHERE id = ?').get(itemId) as DbItemRow
  );
  broadcastToGroup(groupId, { type: 'item:updated', groupId, item: updated });

  const memberRows = db
    .prepare('SELECT uid FROM workgroup_members WHERE group_id = ?')
    .all(groupId) as Array<{ uid: string }>;

  const titleMap: Record<string, { kind: string; title: string }> = {
    approved: { kind: 'meeting_approved', title: 'جلسه تایید شد' },
    rejected: { kind: 'meeting_rejected', title: 'جلسه رد شد' },
    reschedule_requested: { kind: 'meeting_rescheduled', title: 'پیشنهاد تغییر زمان' },
    completed: { kind: 'task_completed', title: 'کار تکمیل شد' },
  };
  const meta = titleMap[decision];
  const noteSuffix = statusNote ? ` — ${statusNote.slice(0, 120)}` : '';

  createAndDeliverNotifications({
    recipientUids: memberRows.map((m) => m.uid),
    senderUid: user.uid,
    senderName: user.display_name,
    groupId,
    groupName: groupRow.name,
    itemId,
    kind: meta.kind,
    title: meta.title,
    body: `${user.display_name} وضعیت «${existing.title.slice(0, 60)}» را به «${meta.title}» تغییر داد${noteSuffix}`,
  });

  res.json({ item: updated });
});

app.delete('/api/workgroups/:groupId/items/:itemId', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const groupId = String(req.params.groupId);
  const itemId = String(req.params.itemId);
  const groupRow = getWorkgroupRow(groupId);
  const membership = getMembership(groupId, user.uid);
  const existing = db
    .prepare('SELECT * FROM schedule_items WHERE id = ? AND group_id = ?')
    .get(itemId, groupId) as DbItemRow | undefined;

  if (!groupRow || !membership || !existing) {
    res.status(404).json({ error: 'برنامه یافت نشد.' });
    return;
  }

  const canDelete =
    membership.role === 'admin' ||
    groupRow.owner_id === user.uid ||
    existing.created_by_uid === user.uid;
  if (!canDelete) {
    res.status(403).json({ error: 'دسترسی حذف این مورد را ندارید.' });
    return;
  }

  db.prepare('DELETE FROM schedule_items WHERE id = ? AND group_id = ?').run(itemId, groupId);
  broadcastToGroup(groupId, { type: 'item:deleted', groupId, itemId });
  res.json({ ok: true });
});

// Notifications
app.patch('/api/notifications/:notifId/read', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const notifId = String(req.params.notifId);
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND recipient_uid = ?').run(
    notifId,
    user.uid
  );
  res.json({ ok: true });
});

app.post('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  db.prepare('UPDATE notifications SET is_read = 1 WHERE recipient_uid = ?').run(user.uid);
  res.json({ ok: true });
});

app.delete('/api/notifications/:notifId', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const notifId = String(req.params.notifId);
  db.prepare('DELETE FROM notifications WHERE id = ? AND recipient_uid = ?').run(notifId, user.uid);
  res.json({ ok: true });
});

// --- Server Startup with Vite Middleware (Dev) or Static Dist (Prod) ---
async function startServer() {
  const httpServer = http.createServer(app);

  // Attach Real-Time WebSocket Server on the same port 3000
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws) => {
    let authedUid: string | null = null;
    let authedEmail: string | null = null;

    const authTimeout = setTimeout(() => {
      if (!authedUid) ws.close(4001, 'Auth timeout');
    }, 10_000);

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as { type?: string; token?: string };
        if (msg.type === 'auth' && typeof msg.token === 'string') {
          const payload = verifySessionToken(msg.token);
          if (!payload) {
            ws.close(4002, 'Invalid token');
            return;
          }
          clearTimeout(authTimeout);
          authedUid = payload.uid;
          authedEmail = payload.email;
          registerSocket(authedUid, authedEmail, ws);
          ws.send(JSON.stringify({ type: 'auth:ok' }));

          // Broadcast presence update to all groups this user belongs to
          const groups = db
            .prepare('SELECT group_id FROM workgroup_members WHERE uid = ?')
            .all(authedUid) as Array<{ group_id: string }>;
          for (const g of groups) {
            broadcastToGroup(g.group_id, {
              type: 'presence:updated',
              groupId: g.group_id,
              onlineUids: getOnlineUidsForGroup(g.group_id),
            });
          }
        } else if (msg.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong' }));
        }
      } catch {
        // Ignore malformed packets
      }
    });

    ws.on('close', () => {
      clearTimeout(authTimeout);
      if (authedUid && authedEmail) {
        const uid = authedUid;
        unregisterSocket(uid, authedEmail, ws);
        const groups = db
          .prepare('SELECT group_id FROM workgroup_members WHERE uid = ?')
          .all(uid) as Array<{ group_id: string }>;
        for (const g of groups) {
          broadcastToGroup(g.group_id, {
            type: 'presence:updated',
            groupId: g.group_id,
            onlineUids: getOnlineUidsForGroup(g.group_id),
          });
        }
      }
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { dotfiles: 'allow' }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Hamzaman server running on http://0.0.0.0:${PORT}`);
    console.log(`Google OAuth Callback URL: ${getGoogleCallbackUrl()}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

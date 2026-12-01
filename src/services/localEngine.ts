import type {
  AppNotification,
  AuthUser,
  Invitation,
  MemberRole,
  NotificationKind,
  ScheduleItem,
  ScheduleItemType,
  SchedulePriority,
  ScheduleStatus,
  Workgroup,
  WorkgroupMember,
} from '../types';
import { jalaliKeyToGregorianKey } from '../utils/jalali';

const DB_STORAGE_KEY = 'hamzaman_local_db_v1';
const SESSION_STORAGE_KEY = 'hamzaman_local_session_v1';

interface LocalUserRecord extends AuthUser {
  passwordHash: string;
  googleId?: string;
  createdAt: number;
  updatedAt: number;
}

interface LocalDatabase {
  users: LocalUserRecord[];
  workgroups: Workgroup[];
  members: WorkgroupMember[];
  invitations: Invitation[];
  items: ScheduleItem[];
  notifications: AppNotification[];
}

interface LocalSession {
  token: string;
  uid: string;
  email: string;
  createdAt: number;
}

function emptyDb(): LocalDatabase {
  return {
    users: [],
    workgroups: [],
    members: [],
    invitations: [],
    items: [],
    notifications: [],
  };
}

function readDb(): LocalDatabase {
  try {
    const raw = window.localStorage.getItem(DB_STORAGE_KEY);
    if (!raw) return emptyDb();
    const parsed = JSON.parse(raw) as Partial<LocalDatabase>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      workgroups: Array.isArray(parsed.workgroups) ? parsed.workgroups : [],
      members: Array.isArray(parsed.members) ? parsed.members : [],
      invitations: Array.isArray(parsed.invitations) ? parsed.invitations : [],
      items: Array.isArray(parsed.items) ? parsed.items : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
    };
  } catch {
    return emptyDb();
  }
}

function writeDb(db: LocalDatabase): void {
  window.localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
}

function readSession(): LocalSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalSession>;
    if (!parsed.token || !parsed.uid || !parsed.email) return null;
    return parsed as LocalSession;
  } catch {
    return null;
  }
}

function writeSession(session: LocalSession | null): void {
  if (!session) {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
  } else {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  }
}

function genId(prefix: string): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${Date.now()}_${hex}`;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function hashPasswordWeb(password: string): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100_000, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return `pbkdf2$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(bits))}`;
}

async function verifyPasswordWeb(password: string, stored: string): Promise<boolean> {
  if (!stored || !stored.startsWith('pbkdf2$')) return false;
  const parts = stored.split('$');
  if (parts.length !== 3) return false;
  const [, saltHex, hashHex] = parts;
  try {
    const salt = hexToBytes(saltHex);
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: salt as BufferSource, iterations: 100_000, hash: 'SHA-256' },
      keyMaterial,
      256
    );
    const derivedHex = bytesToHex(new Uint8Array(bits));
    if (derivedHex.length !== hashHex.length) return false;
    let diff = 0;
    for (let i = 0; i < derivedHex.length; i++) {
      diff |= derivedHex.charCodeAt(i) ^ hashHex.charCodeAt(i);
    }
    return diff === 0;
  } catch {
    return false;
  }
}

function toPublicUser(u: LocalUserRecord): AuthUser {
  return {
    uid: u.uid,
    email: u.email,
    displayName: u.displayName,
    photoURL: u.photoURL,
    reminderDefaultMinutes: u.reminderDefaultMinutes,
    browserNotificationsEnabled: u.browserNotificationsEnabled,
  };
}

function requireLocalUser(db: LocalDatabase): LocalUserRecord {
  const ses = readSession();
  if (!ses) throw new Error('احراز هویت انجام نشده است.');
  const user = db.users.find((u) => u.uid === ses.uid);
  if (!user) throw new Error('نشست شما معتبر نیست. لطفاً دوباره وارد شوید.');
  return user;
}

function isValidEmail(email: string): boolean {
  return email.length >= 3 && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function pushLocalNotifications(
  db: LocalDatabase,
  params: {
    recipientUids: string[];
    senderUid: string;
    senderName: string;
    groupId: string;
    groupName: string;
    itemId: string;
    kind: NotificationKind;
    title: string;
    body: string;
  }
) {
  const now = Date.now();
  for (const recipientUid of params.recipientUids) {
    if (!recipientUid || recipientUid === params.senderUid) continue;
    db.notifications.unshift({
      id: genId('ntf'),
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
    });
  }
  if (db.notifications.length > 300) {
    db.notifications = db.notifications.slice(0, 300);
  }
}

export const localEngine = {
  async loginWithGoogle(profile: {
    id: string;
    email: string;
    displayName: string;
    photoURL: string;
  }): Promise<{ token: string; user: AuthUser }> {
    const email = profile.email.trim().toLowerCase().slice(0, 254);
    if (!isValidEmail(email) || !profile.id) {
      throw new Error('اطلاعات حساب گوگل معتبر نیست.');
    }

    const db = readDb();
    const now = Date.now();
    let userRec = db.users.find((u) => u.email.toLowerCase() === email);

    if (userRec) {
      // Link an existing local account by its verified Google email without
      // changing its UID, groups, memberships, invitations, or stored data.
      userRec.googleId = profile.id;
      if (profile.displayName?.trim()) userRec.displayName = profile.displayName.trim().slice(0, 100);
      if (profile.photoURL) userRec.photoURL = profile.photoURL;
      userRec.updatedAt = now;
    } else {
      userRec = {
        uid: genId('usr'),
        email,
        displayName: (profile.displayName || email.split('@')[0]).trim().slice(0, 100),
        photoURL: profile.photoURL || '',
        passwordHash: '',
        googleId: profile.id,
        reminderDefaultMinutes: 15,
        browserNotificationsEnabled: true,
        createdAt: now,
        updatedAt: now,
      };
      db.users.push(userRec);
    }

    writeDb(db);
    const token = genId('gses');
    writeSession({ token, uid: userRec.uid, email: userRec.email, createdAt: now });
    return { token, user: toPublicUser(userRec) };
  },

  async register(params: {
    displayName: string;
    email: string;
    password: string;
  }): Promise<{ token: string; user: AuthUser }> {
    const displayName = params.displayName.trim().slice(0, 100);
    const email = params.email.trim().toLowerCase().slice(0, 254);
    const password = params.password;

    if (displayName.length < 2) {
      throw new Error('لطفاً نام و نام خانوادگی خود را وارد کنید (حداقل ۲ حرف).');
    }
    if (!isValidEmail(email)) {
      throw new Error('لطفاً یک آدرس ایمیل معتبر وارد کنید.');
    }
    if (password.length < 6 || password.length > 128) {
      throw new Error('رمز عبور باید بین ۶ تا ۱۲۸ کاراکتر باشد.');
    }

    const db = readDb();
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      throw new Error('این ایمیل قبلاً ثبت‌نام شده است. لطفاً از بخش ورود استفاده کنید.');
    }

    const now = Date.now();
    const uid = genId('usr');
    const passwordHash = await hashPasswordWeb(password);
    const userRec: LocalUserRecord = {
      uid,
      email,
      displayName,
      photoURL: '',
      passwordHash,
      reminderDefaultMinutes: 15,
      browserNotificationsEnabled: true,
      createdAt: now,
      updatedAt: now,
    };

    db.users.push(userRec);
    writeDb(db);

    const token = genId('lses');
    writeSession({ token, uid, email, createdAt: now });
    return { token, user: toPublicUser(userRec) };
  },

  async login(params: {
    email: string;
    password: string;
  }): Promise<{ token: string; user: AuthUser }> {
    const email = params.email.trim().toLowerCase().slice(0, 254);
    const password = params.password;

    if (!isValidEmail(email) || !password) {
      throw new Error('لطفاً ایمیل و رمز عبور خود را وارد کنید.');
    }

    const db = readDb();
    const userRec = db.users.find((u) => u.email.toLowerCase() === email);
    if (!userRec || !(await verifyPasswordWeb(password, userRec.passwordHash))) {
      throw new Error('ایمیل یا رمز عبور اشتباه است.');
    }

    const token = genId('lses');
    writeSession({ token, uid: userRec.uid, email: userRec.email, createdAt: Date.now() });
    return { token, user: toPublicUser(userRec) };
  },

  async getSession(): Promise<{ token: string | null; user: AuthUser | null }> {
    const ses = readSession();
    if (!ses) return { token: null, user: null };
    const db = readDb();
    const userRec = db.users.find((u) => u.uid === ses.uid);
    if (!userRec) {
      writeSession(null);
      return { token: null, user: null };
    }
    return { token: ses.token, user: toPublicUser(userRec) };
  },

  async logout(): Promise<{ ok: boolean }> {
    writeSession(null);
    return { ok: true };
  },

  async bootstrap(): Promise<{
    user: AuthUser;
    workgroups: Workgroup[];
    incomingInvites: Invitation[];
    sentInvites: Invitation[];
    notifications: AppNotification[];
  }> {
    const db = readDb();
    const user = requireLocalUser(db);
    const memberGroupIds = new Set(
      db.members.filter((m) => m.uid === user.uid).map((m) => m.groupId)
    );
    const workgroups = db.workgroups
      .filter((g) => memberGroupIds.has(g.id))
      .sort((a, b) => b.createdAt - a.createdAt);
    const incomingInvites = db.invitations
      .filter((i) => i.inviteeEmail.toLowerCase() === user.email.toLowerCase() && i.status === 'pending')
      .sort((a, b) => b.createdAt - a.createdAt);
    const sentInvites = db.invitations
      .filter((i) => i.senderUid === user.uid)
      .sort((a, b) => b.createdAt - a.createdAt);
    const notifications = db.notifications
      .filter((n) => n.recipientUid === user.uid)
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 100);

    return {
      user: toPublicUser(user),
      workgroups,
      incomingInvites,
      sentInvites,
      notifications,
    };
  },

  async getWorkgroupState(groupId: string): Promise<{
    members: WorkgroupMember[];
    items: ScheduleItem[];
    onlineUids: string[];
  }> {
    const db = readDb();
    const user = requireLocalUser(db);
    const membership = db.members.find((m) => m.groupId === groupId && m.uid === user.uid);
    if (!membership) throw new Error('شما عضو این گروه کاری نیستید.');

    const members = db.members
      .filter((m) => m.groupId === groupId)
      .sort((a, b) => a.role.localeCompare(b.role) || a.displayName.localeCompare(b.displayName));
    const items = db.items
      .filter((i) => i.groupId === groupId)
      .sort((a, b) => a.jalaliDate.localeCompare(b.jalaliDate) || a.startMinutes - b.startMinutes);

    return { members, items, onlineUids: [user.uid] };
  },

  async updatePreferences(
    reminderDefaultMinutes: number,
    browserNotificationsEnabled: boolean
  ): Promise<{ user: AuthUser }> {
    const db = readDb();
    const user = requireLocalUser(db);
    user.reminderDefaultMinutes = Math.max(0, Math.min(180, Math.round(reminderDefaultMinutes)));
    user.browserNotificationsEnabled = browserNotificationsEnabled;
    user.updatedAt = Date.now();
    writeDb(db);
    return { user: toPublicUser(user) };
  },

  async createWorkgroup(params: {
    name: string;
    description: string;
    role: MemberRole;
    workStartHour: number;
    workEndHour: number;
    requireApproval: boolean;
  }): Promise<{ workgroup: Workgroup }> {
    const db = readDb();
    const user = requireLocalUser(db);
    const name = params.name.trim().slice(0, 80);
    if (name.length < 2) throw new Error('نام گروه کاری باید حداقل ۲ حرف باشد.');
    const now = Date.now();
    const group: Workgroup = {
      id: genId('wg'),
      name,
      description: params.description.trim().slice(0, 250),
      ownerId: user.uid,
      workStartHour: Math.max(0, Math.min(22, params.workStartHour || 8)),
      workEndHour: Math.max((params.workStartHour || 8) + 1, Math.min(24, params.workEndHour || 20)),
      requireApproval: Boolean(params.requireApproval),
      createdAt: now,
      updatedAt: now,
    };
    db.workgroups.unshift(group);
    db.members.push({
      groupId: group.id,
      uid: user.uid,
      displayName: user.displayName,
      email: user.email,
      photoURL: user.photoURL,
      role: params.role === 'member' ? 'member' : 'admin',
      joinedAt: now,
    });
    writeDb(db);
    return { workgroup: group };
  },

  async updateWorkgroup(
    groupId: string,
    params: {
      name: string;
      description: string;
      workStartHour: number;
      workEndHour: number;
      requireApproval: boolean;
    }
  ): Promise<{ workgroup: Workgroup }> {
    const db = readDb();
    const user = requireLocalUser(db);
    const group = db.workgroups.find((g) => g.id === groupId);
    const membership = db.members.find((m) => m.groupId === groupId && m.uid === user.uid);
    if (!group || !membership || (membership.role !== 'admin' && group.ownerId !== user.uid)) {
      throw new Error('فقط سرپرست گروه می‌تواند تنظیمات را تغییر دهد.');
    }
    group.name = params.name.trim().slice(0, 80);
    group.description = params.description.trim().slice(0, 250);
    group.workStartHour = Math.max(0, Math.min(22, params.workStartHour));
    group.workEndHour = Math.max(group.workStartHour + 1, Math.min(24, params.workEndHour));
    group.requireApproval = Boolean(params.requireApproval);
    group.updatedAt = Date.now();
    writeDb(db);
    return { workgroup: { ...group } };
  },

  async updateMemberRole(groupId: string, memberUid: string, role: MemberRole): Promise<{ ok: boolean }> {
    const db = readDb();
    const user = requireLocalUser(db);
    const group = db.workgroups.find((g) => g.id === groupId);
    const membership = db.members.find((m) => m.groupId === groupId && m.uid === user.uid);
    if (!group || !membership || (membership.role !== 'admin' && group.ownerId !== user.uid)) {
      throw new Error('دسترسی تغییر نقش ندارید.');
    }
    if (memberUid === group.ownerId) throw new Error('نقش سازنده گروه قابل تغییر نیست.');
    const target = db.members.find((m) => m.groupId === groupId && m.uid === memberUid);
    if (target) target.role = role;
    writeDb(db);
    return { ok: true };
  },

  async removeMember(groupId: string, memberUid: string): Promise<{ ok: boolean }> {
    const db = readDb();
    const user = requireLocalUser(db);
    const group = db.workgroups.find((g) => g.id === groupId);
    const membership = db.members.find((m) => m.groupId === groupId && m.uid === user.uid);
    if (!group || !membership) throw new Error('دسترسی غیرمجاز.');
    if (memberUid === group.ownerId) throw new Error('سازنده گروه قابل حذف نیست.');
    const isAdmin = membership.role === 'admin' || group.ownerId === user.uid;
    if (!isAdmin && memberUid !== user.uid) throw new Error('دسترسی حذف عضو ندارید.');
    db.members = db.members.filter((m) => !(m.groupId === groupId && m.uid === memberUid));
    writeDb(db);
    return { ok: true };
  },

  async sendInvitation(params: {
    groupId: string;
    inviteeEmail: string;
    role: MemberRole;
  }): Promise<{ invitation: Invitation }> {
    const db = readDb();
    const user = requireLocalUser(db);
    const inviteeEmail = params.inviteeEmail.trim().toLowerCase();
    if (!isValidEmail(inviteeEmail)) throw new Error('لطفاً یک آدرس ایمیل معتبر وارد کنید.');
    if (inviteeEmail === user.email.toLowerCase()) {
      throw new Error('نمی‌توانید برای ایمیل خودتان دعوت‌نامه ارسال کنید.');
    }
    const group = db.workgroups.find((g) => g.id === params.groupId);
    const membership = db.members.find((m) => m.groupId === params.groupId && m.uid === user.uid);
    if (!group || !membership) throw new Error('شما عضو این گروه کاری نیستید.');
    if (group.requireApproval && membership.role !== 'admin' && group.ownerId !== user.uid) {
      throw new Error('فقط سرپرست گروه می‌تواند دعوت‌نامه ارسال کند.');
    }
    if (db.members.some((m) => m.groupId === group.id && m.email.toLowerCase() === inviteeEmail)) {
      throw new Error('این فرد هم‌اکنون عضو این گروه است.');
    }
    if (
      db.invitations.some(
        (i) => i.groupId === group.id && i.inviteeEmail === inviteeEmail && i.status === 'pending'
      )
    ) {
      throw new Error('برای این ایمیل قبلاً دعوت‌نامه در انتظار پذیرش ثبت شده است.');
    }

    const now = Date.now();
    const invitation: Invitation = {
      id: genId('inv'),
      groupId: group.id,
      groupName: group.name,
      inviteeEmail,
      role: params.role === 'admin' ? 'admin' : 'member',
      senderUid: user.uid,
      senderName: user.displayName,
      status: 'pending',
      acceptedByUid: '',
      createdAt: now,
      updatedAt: now,
    };
    db.invitations.unshift(invitation);
    writeDb(db);
    return { invitation };
  },

  async acceptInvitation(inviteId: string): Promise<{ groupId: string }> {
    const db = readDb();
    const user = requireLocalUser(db);
    const inv = db.invitations.find((i) => i.id === inviteId);
    if (!inv || inv.status !== 'pending' || inv.inviteeEmail !== user.email.toLowerCase()) {
      throw new Error('دعوت‌نامه معتبر یا فعالی یافت نشد.');
    }
    const now = Date.now();
    inv.status = 'accepted';
    inv.acceptedByUid = user.uid;
    inv.updatedAt = now;

    if (!db.members.some((m) => m.groupId === inv.groupId && m.uid === user.uid)) {
      db.members.push({
        groupId: inv.groupId,
        uid: user.uid,
        displayName: user.displayName,
        email: user.email,
        photoURL: user.photoURL,
        role: inv.role,
        joinedAt: now,
      });
    }

    const roleLabel = inv.role === 'admin' ? 'سرپرست گروه' : 'همکار / عضو';
    pushLocalNotifications(db, {
      recipientUids: [inv.senderUid],
      senderUid: user.uid,
      senderName: user.displayName,
      groupId: inv.groupId,
      groupName: inv.groupName,
      itemId: '',
      kind: 'invite_accepted',
      title: 'همکار جدید به گروه پیوست',
      body: `${user.displayName} (${user.email}) با نقش ${roleLabel} به گروه «${inv.groupName}» متصل شد.`,
    });

    writeDb(db);
    return { groupId: inv.groupId };
  },

  async declineInvitation(inviteId: string): Promise<{ ok: boolean }> {
    const db = readDb();
    const user = requireLocalUser(db);
    const inv = db.invitations.find((i) => i.id === inviteId);
    if (!inv || inv.status !== 'pending' || inv.inviteeEmail !== user.email.toLowerCase()) {
      throw new Error('دعوت‌نامه یافت نشد.');
    }
    inv.status = 'declined';
    inv.updatedAt = Date.now();
    writeDb(db);
    return { ok: true };
  },

  async cancelInvitation(inviteId: string): Promise<{ ok: boolean }> {
    const db = readDb();
    const user = requireLocalUser(db);
    const inv = db.invitations.find((i) => i.id === inviteId);
    if (!inv || inv.status !== 'pending' || inv.senderUid !== user.uid) {
      throw new Error('دعوت‌نامه یافت نشد.');
    }
    inv.status = 'cancelled';
    inv.updatedAt = Date.now();
    writeDb(db);
    return { ok: true };
  },

  async createScheduleItem(
    groupId: string,
    payload: {
      type: ScheduleItemType;
      title: string;
      description: string;
      jalaliDate: string;
      startMinutes: number;
      endMinutes: number;
      location: string;
      priority: SchedulePriority;
      reminderMinutes: number;
      assigneeUid: string;
      assigneeName: string;
    }
  ): Promise<{ item: ScheduleItem }> {
    const db = readDb();
    const user = requireLocalUser(db);
    const group = db.workgroups.find((g) => g.id === groupId);
    const membership = db.members.find((m) => m.groupId === groupId && m.uid === user.uid);
    if (!group || !membership) throw new Error('شما عضو این گروه نیستید.');

    const needsApproval =
      Boolean(group.requireApproval) && membership.role !== 'admin' && payload.type !== 'task';
    const now = Date.now();
    const item: ScheduleItem = {
      id: genId('itm'),
      groupId,
      type: payload.type,
      title: payload.title.trim().slice(0, 140),
      description: payload.description.trim().slice(0, 1000),
      jalaliDate: payload.jalaliDate,
      gregorianDate: jalaliKeyToGregorianKey(payload.jalaliDate),
      startMinutes: payload.startMinutes,
      endMinutes: payload.endMinutes,
      location: payload.location.trim().slice(0, 200),
      priority: payload.priority,
      status: needsApproval ? 'pending_approval' : 'approved',
      statusNote: '',
      reminderMinutes: payload.reminderMinutes,
      createdByUid: user.uid,
      createdByName: user.displayName,
      createdByRole: membership.role,
      assigneeUid: payload.assigneeUid,
      assigneeName: payload.assigneeName,
      createdAt: now,
      updatedAt: now,
    };

    db.items.push(item);

    const memberUids = db.members.filter((m) => m.groupId === groupId).map((m) => m.uid);
    const typeLabel = payload.type === 'meeting' ? 'جلسه' : payload.type === 'event' ? 'رویداد' : 'کار';
    pushLocalNotifications(db, {
      recipientUids: memberUids,
      senderUid: user.uid,
      senderName: user.displayName,
      groupId,
      groupName: group.name,
      itemId: item.id,
      kind: payload.type === 'task' ? 'task_assigned' : 'meeting_requested',
      title: needsApproval ? `درخواست تایید ${typeLabel} جدید` : `${typeLabel} جدید در گروه ثبت شد`,
      body: `${user.displayName} ${typeLabel} «${item.title.slice(0, 60)}» را برای تاریخ ${item.jalaliDate} ثبت کرد.`,
    });

    writeDb(db);
    return { item };
  },

  async updateScheduleItem(
    groupId: string,
    itemId: string,
    payload: {
      title: string;
      description: string;
      jalaliDate: string;
      startMinutes: number;
      endMinutes: number;
      location: string;
      priority: SchedulePriority;
      reminderMinutes: number;
      assigneeUid: string;
      assigneeName: string;
    }
  ): Promise<{ item: ScheduleItem }> {
    const db = readDb();
    const user = requireLocalUser(db);
    const group = db.workgroups.find((g) => g.id === groupId);
    const membership = db.members.find((m) => m.groupId === groupId && m.uid === user.uid);
    const item = db.items.find((i) => i.id === itemId && i.groupId === groupId);
    if (!group || !membership || !item) throw new Error('برنامه مورد نظر یافت نشد.');

    item.title = payload.title.trim().slice(0, 140);
    item.description = payload.description.trim().slice(0, 1000);
    item.jalaliDate = payload.jalaliDate;
    item.gregorianDate = jalaliKeyToGregorianKey(payload.jalaliDate);
    item.startMinutes = payload.startMinutes;
    item.endMinutes = payload.endMinutes;
    item.location = payload.location.trim().slice(0, 200);
    item.priority = payload.priority;
    item.reminderMinutes = payload.reminderMinutes;
    item.assigneeUid = payload.assigneeUid;
    item.assigneeName = payload.assigneeName;
    if (group.requireApproval && membership.role !== 'admin' && item.type !== 'task') {
      item.status = 'pending_approval';
    } else if (item.status === 'reschedule_requested') {
      item.status = 'approved';
      item.statusNote = '';
    }
    item.updatedAt = Date.now();
    writeDb(db);
    return { item: { ...item } };
  },

  async decideScheduleItem(
    groupId: string,
    itemId: string,
    status: ScheduleStatus,
    statusNote: string
  ): Promise<{ item: ScheduleItem }> {
    const db = readDb();
    const user = requireLocalUser(db);
    const group = db.workgroups.find((g) => g.id === groupId);
    const membership = db.members.find((m) => m.groupId === groupId && m.uid === user.uid);
    const item = db.items.find((i) => i.id === itemId && i.groupId === groupId);
    if (!group || !membership || !item) throw new Error('برنامه یافت نشد.');
    if (
      status !== 'completed' &&
      group.requireApproval &&
      membership.role !== 'admin' &&
      group.ownerId !== user.uid
    ) {
      throw new Error('فقط سرپرست گروه می‌تواند جلسه را تایید یا رد کند.');
    }

    item.status = status;
    item.statusNote = statusNote.trim().slice(0, 400);
    item.updatedAt = Date.now();
    writeDb(db);
    return { item: { ...item } };
  },

  async deleteScheduleItem(groupId: string, itemId: string): Promise<{ ok: boolean }> {
    const db = readDb();
    const user = requireLocalUser(db);
    const group = db.workgroups.find((g) => g.id === groupId);
    const membership = db.members.find((m) => m.groupId === groupId && m.uid === user.uid);
    const item = db.items.find((i) => i.id === itemId && i.groupId === groupId);
    if (!group || !membership || !item) throw new Error('برنامه یافت نشد.');
    const canDelete =
      membership.role === 'admin' || group.ownerId === user.uid || item.createdByUid === user.uid;
    if (!canDelete) throw new Error('دسترسی حذف این مورد را ندارید.');

    db.items = db.items.filter((i) => !(i.id === itemId && i.groupId === groupId));
    writeDb(db);
    return { ok: true };
  },

  async markNotificationRead(notifId: string): Promise<{ ok: boolean }> {
    const db = readDb();
    const user = requireLocalUser(db);
    const notif = db.notifications.find((n) => n.id === notifId && n.recipientUid === user.uid);
    if (notif) notif.isRead = true;
    writeDb(db);
    return { ok: true };
  },

  async markAllNotificationsRead(): Promise<{ ok: boolean }> {
    const db = readDb();
    const user = requireLocalUser(db);
    db.notifications.forEach((n) => {
      if (n.recipientUid === user.uid) n.isRead = true;
    });
    writeDb(db);
    return { ok: true };
  },

  async deleteNotification(notifId: string): Promise<{ ok: boolean }> {
    const db = readDb();
    const user = requireLocalUser(db);
    db.notifications = db.notifications.filter(
      (n) => !(n.id === notifId && n.recipientUid === user.uid)
    );
    writeDb(db);
    return { ok: true };
  },
};

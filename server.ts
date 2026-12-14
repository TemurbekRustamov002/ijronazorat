import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import mammoth from 'mammoth';
import multer from 'multer';

dotenv.config();

type StaffRole = 'super_admin' | 'admin' | 'director' | 'manager' | 'employee';
type TaskStatus = 'new' | 'in_progress' | 'submitted' | 'revision_requested' | 'approved';
type TaskPriority = 'low' | 'medium' | 'high';
type TaskEventAction =
  | 'assigned'
  | 'accepted'
  | 'submitted'
  | 'rejected'
  | 'approved'
  | 'edited'
  | 'file_added'
  | 'file_edited';
type FileCategory = 'attachment' | 'result';
type FileEditorKind = 'document' | 'spreadsheet' | 'text' | 'pdf' | 'image';

interface StoredUser {
  uid: string;
  username: string;
  passwordHash: string;
  displayName: string;
  role: StaffRole;
  departmentId: string;
  department: string;
  position: string;
  phone: string;
  active: boolean;
  createdAt: number;
  updatedAt: number;
}

interface StoredDepartment {
  id: string;
  name: string;
  description: string;
  headId: string;
  headName: string;
  active: boolean;
  createdAt: number;
  updatedAt: number;
}

interface StoredTask {
  id: string;
  title: string;
  description: string;
  priority: TaskPriority;
  status: TaskStatus;
  assignerId: string;
  assignerName: string;
  assigneeId: string;
  assigneeName: string;
  assigneeDepartmentId: string;
  assigneeDepartment: string;
  dueAt: number;
  createdAt: number;
  updatedAt: number;
  acknowledgedAt?: number;
  submittedAt?: number;
  reviewedAt?: number;
  approvedAt?: number;
  resultNote: string;
  resultLink: string;
  rejectionReason: string;
  reviewNote: string;
  revisionCount: number;
}

interface StoredTaskEvent {
  id: string;
  taskId: string;
  actorId: string;
  actorName: string;
  action: TaskEventAction;
  note: string;
  createdAt: number;
}

interface StoredTaskFile {
  id: string;
  taskId: string;
  name: string;
  mimeType: string;
  category: FileCategory;
  editorKind: FileEditorKind;
  textContent: string;
  localRelPath: string;
  sizeBytes: number;
  version: number;
  uploadedById: string;
  uploadedByName: string;
  lastEditedById: string;
  lastEditedByName: string;
  expiresAt: number;
  telegramArchived: boolean;
  telegramMessageId?: number;
  telegramFileId?: string;
  telegramBotProfileId?: string;
  telegramError?: string;
  createdAt: number;
  updatedAt: number;
}

type TelegramProfileStatus = 'connected' | 'warning' | 'error' | 'unchecked';

interface StoredTelegramProfile {
  id: string;
  label: string;
  botToken: string;
  botId?: number;
  botUsername?: string;
  botName?: string;
  channelId: string;
  channelTitle?: string;
  channelUsername?: string;
  channelType?: string;
  isAdminInChannel?: boolean;
  canPostMessages?: boolean;
  lastStatus: TelegramProfileStatus;
  lastError?: string;
  lastCheckedAt?: number;
  isActive: boolean;
  createdById: string;
  createdAt: number;
  updatedAt: number;
}

interface StoredTelegramSettings {
  enabled: boolean;
  autoSendFiles: boolean;
  autoRetryPending: boolean;
}

interface StoredTelegramLog {
  id: string;
  kind: 'file' | 'task_event' | 'test' | 'health_check';
  status: 'success' | 'error';
  title: string;
  detail: string;
  actorName: string;
  channelId: string;
  botUsername?: string;
  telegramMessageId?: number;
  error?: string;
  createdAt: number;
}

interface StoreData {
  users: StoredUser[];
  departments: StoredDepartment[];
  tasks: StoredTask[];
  events: StoredTaskEvent[];
  files: StoredTaskFile[];
  telegramProfiles: StoredTelegramProfile[];
  telegramSettings: StoredTelegramSettings;
  telegramLogs: StoredTelegramLog[];
}

interface AuthedRequest extends Request {
  currentUser?: StoredUser;
}

const PORT = Number(process.env.PORT) || 3000;
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB
const FILE_TTL_MS = 5 * 24 * 60 * 60 * 1000; // 5 days
const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const UPLOAD_ROOT = path.resolve(DATA_DIR, 'uploads');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_ROOT, { recursive: true });

const DEFAULT_TELEGRAM_SETTINGS: StoredTelegramSettings = {
  enabled: true,
  autoSendFiles: true,
  autoRetryPending: true,
};

function loadStore(): StoreData {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<StoreData>;
      const rawSettings: Partial<StoredTelegramSettings> = parsed.telegramSettings || {};
      return {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        departments: Array.isArray(parsed.departments) ? parsed.departments : [],
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
        events: Array.isArray(parsed.events) ? parsed.events : [],
        files: Array.isArray(parsed.files) ? parsed.files : [],
        telegramProfiles: Array.isArray(parsed.telegramProfiles) ? parsed.telegramProfiles : [],
        telegramSettings: {
          enabled: rawSettings.enabled !== undefined ? Boolean(rawSettings.enabled) : true,
          autoSendFiles:
            rawSettings.autoSendFiles !== undefined ? Boolean(rawSettings.autoSendFiles) : true,
          autoRetryPending:
            rawSettings.autoRetryPending !== undefined
              ? Boolean(rawSettings.autoRetryPending)
              : true,
        },
        telegramLogs: Array.isArray(parsed.telegramLogs) ? parsed.telegramLogs : [],
      };
    }
  } catch (err) {
    console.error('Failed to read store.json, starting fresh:', err);
  }
  return {
    users: [],
    departments: [],
    tasks: [],
    events: [],
    files: [],
    telegramProfiles: [],
    telegramSettings: { ...DEFAULT_TELEGRAM_SETTINGS },
    telegramLogs: [],
  };
}

const store: StoreData = loadStore();
let writeChain: Promise<void> = Promise.resolve();

function persistStore(): Promise<void> {
  writeChain = writeChain.then(async () => {
    const tmpPath = `${STORE_PATH}.${process.pid}.tmp`;
    await fs.promises.writeFile(tmpPath, JSON.stringify(store, null, 2), 'utf-8');
    await fs.promises.rename(tmpPath, STORE_PATH);
  });
  return writeChain;
}

function getEnvAdminPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}

function maskBotToken(token: string): string {
  const trimmed = (token || '').trim();
  if (!trimmed) return '';
  if (trimmed.length <= 12) return '****';
  return `${trimmed.slice(0, 6)}***${trimmed.slice(-4)}`;
}

function isValidBotToken(token: string): boolean {
  return /^\d{5,20}:[A-Za-z0-9_-]{20,120}$/.test(token.trim());
}

function isValidChannelId(channelId: string): boolean {
  return /^(-\d{5,20}|@[a-zA-Z0-9_]{4,64})$/.test(channelId.trim());
}

function isValidTelegramFileId(fileId: string): boolean {
  return /^[A-Za-z0-9_-]{10,256}$/.test(fileId.trim());
}

function getEnvTelegramRaw(): { token: string; channelId: string } {
  return {
    token: (process.env.TELEGRAM_BOT_TOKEN || '').trim(),
    channelId: (process.env.TELEGRAM_CHANNEL_ID || '').trim(),
  };
}

function getTelegramConfig(): {
  source: 'profile' | 'env' | 'none';
  profileId?: string;
  label: string;
  token: string;
  channelId: string;
  botUsername?: string;
  enabled: boolean;
  configured: boolean;
  settings: StoredTelegramSettings;
} {
  const settings = store.telegramSettings || DEFAULT_TELEGRAM_SETTINGS;
  const activeProfile = store.telegramProfiles.find((p) => p.isActive);
  if (activeProfile && activeProfile.botToken && activeProfile.channelId) {
    return {
      source: 'profile',
      profileId: activeProfile.id,
      label: activeProfile.label,
      token: activeProfile.botToken.trim(),
      channelId: activeProfile.channelId.trim(),
      botUsername: activeProfile.botUsername,
      enabled: settings.enabled,
      configured: settings.enabled,
      settings,
    };
  }

  const env = getEnvTelegramRaw();
  if (env.token && env.channelId) {
    return {
      source: 'env',
      label: "Muhit o'zgaruvchilari (.env)",
      token: env.token,
      channelId: env.channelId,
      enabled: settings.enabled,
      configured: settings.enabled,
      settings,
    };
  }

  return {
    source: 'none',
    label: '',
    token: '',
    channelId: '',
    enabled: settings.enabled,
    configured: false,
    settings,
  };
}

function sanitizeTelegramProfile(p: StoredTelegramProfile) {
  return {
    id: p.id,
    label: p.label,
    tokenPreview: maskBotToken(p.botToken),
    hasToken: Boolean(p.botToken),
    botId: p.botId,
    botUsername: p.botUsername,
    botName: p.botName,
    channelId: p.channelId,
    channelTitle: p.channelTitle,
    channelUsername: p.channelUsername,
    channelType: p.channelType,
    isAdminInChannel: p.isAdminInChannel,
    canPostMessages: p.canPostMessages,
    lastStatus: p.lastStatus,
    lastError: p.lastError,
    lastCheckedAt: p.lastCheckedAt,
    isActive: p.isActive,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

function appendTelegramLog(entry: Omit<StoredTelegramLog, 'id' | 'createdAt'>): void {
  store.telegramLogs.unshift({
    id: generateId('tlog_'),
    createdAt: Date.now(),
    ...entry,
  });
  if (store.telegramLogs.length > 150) {
    store.telegramLogs.length = 150;
  }
}

function clampString(value: unknown, maxLen: number): string {
  return String(value ?? '').trim().slice(0, maxLen);
}

function generateId(prefix = ''): string {
  return `${prefix}${crypto.randomBytes(10).toString('hex')}`;
}

function sanitizeFileName(rawName: string): string {
  const base = path.basename(String(rawName || 'hujjat.bin')).replace(/[\0<>:"/\\|?*]+/g, '_').trim();
  return (base || 'hujjat.bin').slice(0, 180);
}

function resolveSafeUploadPath(relPath: string): string {
  const resolved = path.resolve(UPLOAD_ROOT, relPath);
  if (!resolved.startsWith(UPLOAD_ROOT + path.sep)) {
    throw new Error('Noto‘g‘ri fayl yo‘li.');
  }
  return resolved;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const actualBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function safeTimingEqualStrings(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function signSessionToken(uid: string): string {
  const now = Date.now();
  const payload = Buffer.from(
    JSON.stringify({ uid, iat: now, exp: now + TOKEN_TTL_MS }),
    'utf-8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string): string | null {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!payload || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      uid?: string;
      exp?: number;
    };
    if (!parsed.uid || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return parsed.uid;
  } catch {
    return null;
  }
}

function sanitizeUser(user: StoredUser) {
  return {
    uid: user.uid,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    departmentId: user.departmentId,
    department: user.department,
    position: user.position,
    phone: user.phone,
    active: user.active,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function isSuperAdmin(u: StoredUser): boolean {
  return u.role === 'super_admin';
}

function isDirectorOrAbove(u: StoredUser): boolean {
  return u.role === 'super_admin' || u.role === 'director';
}

function isStaffAdmin(u: StoredUser): boolean {
  return u.role === 'super_admin' || u.role === 'admin' || u.role === 'director';
}

function isTaskSupervisor(u: StoredUser): boolean {
  return u.role === 'super_admin' || u.role === 'director' || u.role === 'manager';
}

function canViewTask(u: StoredUser, task: StoredTask): boolean {
  if (isDirectorOrAbove(u)) return true;
  if (u.role === 'manager') {
    return task.assignerId === u.uid || task.assigneeId === u.uid;
  }
  return task.assigneeId === u.uid;
}

function canManageTask(u: StoredUser, task: StoredTask): boolean {
  if (isDirectorOrAbove(u)) return true;
  return u.role === 'manager' && task.assignerId === u.uid;
}

function detectEditorKind(fileName: string, mimeType: string): FileEditorKind {
  const lower = fileName.toLowerCase();
  if (
    lower.endsWith('.xlsx') ||
    lower.endsWith('.xls') ||
    lower.endsWith('.csv') ||
    mimeType.includes('spreadsheet') ||
    mimeType === 'text/csv'
  ) {
    return 'spreadsheet';
  }
  if (
    lower.endsWith('.docx') ||
    lower.endsWith('.doc') ||
    lower.endsWith('.rtf') ||
    mimeType.includes('wordprocessingml') ||
    mimeType === 'application/msword'
  ) {
    return 'document';
  }
  if (lower.endsWith('.pdf') || mimeType === 'application/pdf') {
    return 'pdf';
  }
  if (/\.(png|jpg|jpeg|webp|gif|svg)$/i.test(lower) || mimeType.startsWith('image/')) {
    return 'image';
  }
  return 'text';
}

function sanitizeServerHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/<(iframe|object|embed|link|meta|base)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(iframe|object|embed|link|meta|base)[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(['"])[\s\S]*?\1/gi, '')
    .replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/data:text\/html/gi, '');
}

function formatTashkentDateTime(ms: number): string {
  try {
    return new Intl.DateTimeFormat('uz-UZ', {
      timeZone: 'Asia/Tashkent',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString();
  }
}

function formatBytesHuman(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function verifyTelegramBotAndChannel(
  token: string,
  channelId: string
): Promise<{
  lastStatus: TelegramProfileStatus;
  botId?: number;
  botUsername?: string;
  botName?: string;
  channelTitle?: string;
  channelUsername?: string;
  channelType?: string;
  isAdminInChannel?: boolean;
  canPostMessages?: boolean;
  lastError?: string;
}> {
  if (!isValidBotToken(token)) {
    return {
      lastStatus: 'error',
      lastError: "Bot token formati noto'g'ri (masalan: 123456789:ABCdef...).",
    };
  }
  if (!isValidChannelId(channelId)) {
    return {
      lastStatus: 'error',
      lastError: "Kanal ID noto'g'ri (-100... yoki @kanal_nomi ko'rinishida kiriting).",
    };
  }

  try {
    const encodedToken = encodeURIComponent(token.trim());
    const meResp = await fetch(`https://api.telegram.org/bot${encodedToken}/getMe`);
    const meData = (await meResp.json()) as {
      ok?: boolean;
      description?: string;
      result?: { id?: number; username?: string; first_name?: string };
    };
    if (!meResp.ok || !meData.ok || !meData.result?.id) {
      return {
        lastStatus: 'error',
        lastError: meData.description || 'Telegram bot tokeni yaroqsiz yoki rad etildi.',
      };
    }

    const botId = meData.result.id;
    const botUsername = meData.result.username;
    const botName = meData.result.first_name;

    const chatResp = await fetch(
      `https://api.telegram.org/bot${encodedToken}/getChat?chat_id=${encodeURIComponent(
        channelId.trim()
      )}`
    );
    const chatData = (await chatResp.json()) as {
      ok?: boolean;
      description?: string;
      result?: { title?: string; username?: string; type?: string };
    };

    if (!chatResp.ok || !chatData.ok || !chatData.result) {
      return {
        lastStatus: 'error',
        botId,
        botUsername,
        botName,
        lastError:
          chatData.description ||
          "Kanal topilmadi. Botni kanalga qo'shing va kanal ID sini tekshiring.",
      };
    }

    const channelTitle = chatData.result.title || channelId;
    const channelUsername = chatData.result.username;
    const channelType = chatData.result.type;

    const memberResp = await fetch(
      `https://api.telegram.org/bot${encodedToken}/getChatMember?chat_id=${encodeURIComponent(
        channelId.trim()
      )}&user_id=${botId}`
    );
    const memberData = (await memberResp.json()) as {
      ok?: boolean;
      description?: string;
      result?: { status?: string; can_post_messages?: boolean };
    };

    const status = memberData.result?.status;
    const isAdminInChannel = status === 'administrator' || status === 'creator';
    const canPostMessages =
      status === 'creator' ||
      (status === 'administrator' && memberData.result?.can_post_messages !== false);

    if (!memberResp.ok || !memberData.ok || !isAdminInChannel) {
      return {
        lastStatus: 'warning',
        botId,
        botUsername,
        botName,
        channelTitle,
        channelUsername,
        channelType,
        isAdminInChannel: false,
        canPostMessages: false,
        lastError:
          "Bot kanalda admin emas. Kanal administratorlari ro'yxatiga botni qo'shing.",
      };
    }

    if (!canPostMessages) {
      return {
        lastStatus: 'warning',
        botId,
        botUsername,
        botName,
        channelTitle,
        channelUsername,
        channelType,
        isAdminInChannel: true,
        canPostMessages: false,
        lastError: "Botda kanalga xabar/fayl yuborish (Post messages) huquqi yoqilmagan.",
      };
    }

    return {
      lastStatus: 'connected',
      botId,
      botUsername,
      botName,
      channelTitle,
      channelUsername,
      channelType,
      isAdminInChannel: true,
      canPostMessages: true,
    };
  } catch (err) {
    return {
      lastStatus: 'error',
      lastError:
        err instanceof Error ? err.message : 'Telegram serveriga ulanishda tarmoq xatosi.',
    };
  }
}

async function sendFileToTelegramChannel(params: {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  task: StoredTask;
  actor: StoredUser;
  category: FileCategory;
  version: number;
  expiresAt: number;
  forceSend?: boolean;
}): Promise<{
  archived: boolean;
  messageId?: number;
  fileId?: string;
  profileId?: string;
  error?: string;
}> {
  const tg = getTelegramConfig();
  if (!tg.enabled) {
    return {
      archived: false,
      error: "Telegram integratsiyasi Super Admin tomonidan vaqtincha o'chirilgan.",
    };
  }
  if (!params.forceSend && !tg.settings.autoSendFiles) {
    return {
      archived: false,
      error: "Fayllarni avtomatik yuborish o'chirilgan.",
    };
  }
  if (!tg.token || !tg.channelId) {
    return {
      archived: false,
      error: 'Telegram bot yoki kanal biriktirilmagan.',
    };
  }

  const nowStr = formatTashkentDateTime(Date.now());
  const dueStr = formatTashkentDateTime(params.task.dueAt);
  const expiryStr = formatTashkentDateTime(params.expiresAt);
  const categoryText =
    params.category === 'attachment' ? 'Topshiriqqa biriktirilgan fayl' : 'Xodim yuklagan natija fayli';
  const versionText = params.version > 1 ? ` (Tahrirlangan v${params.version})` : ' (v1)';
  const priorityLabel =
    params.task.priority === 'high'
      ? 'Yuqori'
      : params.task.priority === 'low'
      ? 'Oddiy'
      : "O'rta";
  const statusLabelMap: Record<TaskStatus, string> = {
    new: 'Yangi (Qabul qilinmagan)',
    in_progress: 'Jarayonda',
    submitted: 'Tekshiruvda',
    revision_requested: 'Kamchilik bilan qaytarilgan',
    approved: 'Bajarildi (Tasdiqlangan)',
  };

  const actorDetails = [
    params.actor.displayName,
    params.actor.position ? params.actor.position : '',
    params.actor.department ? params.actor.department : '',
    params.actor.username ? `@${params.actor.username}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const lines = [
    `📎 ${categoryText}${versionText}`,
    `━━━━━━━━━━━━━━━━━━`,
    `📄 Fayl: ${params.fileName}`,
    `📦 Hajmi: ${formatBytesHuman(params.buffer.byteLength)} (${params.mimeType || 'hujjat'})`,
    `📌 Topshiriq: ${params.task.title}`,
    `📊 Holati: ${statusLabelMap[params.task.status]} · Muhimlik: ${priorityLabel}`,
    `📅 Topshiriq muddati: ${dueStr}`,
    `👤 Yuborgan xodim: ${actorDetails}`,
    `🎯 Kimga tegishli (Ijrochi): ${params.task.assigneeName}${params.task.assigneeDepartment ? ` (${params.task.assigneeDepartment})` : ''}`,
    `👔 Topshiriq beruvchi: ${params.task.assignerName}`,
    `🕒 Yuborilgan vaqt: ${nowStr}`,
    `⏳ Tizimdan o'chish muddati: 5 kun (${expiryStr})`,
  ];

  if (params.category === 'result' && params.task.resultNote?.trim()) {
    lines.push(`📝 Natija izohi: ${params.task.resultNote.trim().slice(0, 140)}`);
  } else if (params.task.description?.trim()) {
    lines.push(`📝 Topshiriq mazmuni: ${params.task.description.trim().slice(0, 140)}`);
  }

  const caption = lines.join('\n').slice(0, 1020);

  try {
    const form = new FormData();
    form.append('chat_id', tg.channelId);
    form.append('caption', caption);
    const blob = new Blob([new Uint8Array(params.buffer)], {
      type: params.mimeType || 'application/octet-stream',
    });
    form.append('document', blob, params.fileName);

    const tgResp = await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(tg.token)}/sendDocument`,
      {
        method: 'POST',
        body: form,
      }
    );
    const data = (await tgResp.json()) as {
      ok?: boolean;
      description?: string;
      result?: { message_id?: number; document?: { file_id?: string } };
    };

    if (!tgResp.ok || !data.ok) {
      const errMsg = data.description || `Telegram API xatosi (${tgResp.status})`;
      appendTelegramLog({
        kind: 'file',
        status: 'error',
        title: params.fileName,
        detail: `${params.task.title} · ${categoryText}`,
        actorName: params.actor.displayName,
        channelId: tg.channelId,
        botUsername: tg.botUsername,
        error: errMsg,
      });
      return {
        archived: false,
        error: errMsg,
      };
    }

    appendTelegramLog({
      kind: 'file',
      status: 'success',
      title: params.fileName,
      detail: `${params.task.title} (${formatBytesHuman(params.buffer.byteLength)})`,
      actorName: params.actor.displayName,
      channelId: tg.channelId,
      botUsername: tg.botUsername,
      telegramMessageId: data.result?.message_id,
    });

    return {
      archived: true,
      messageId: data.result?.message_id,
      fileId: data.result?.document?.file_id,
      profileId: tg.profileId,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Telegram serveriga ulanib bo‘lmadi';
    appendTelegramLog({
      kind: 'file',
      status: 'error',
      title: params.fileName,
      detail: `${params.task.title} · ${categoryText}`,
      actorName: params.actor.displayName,
      channelId: tg.channelId,
      botUsername: tg.botUsername,
      error: errMsg,
    });
    return {
      archived: false,
      error: errMsg,
    };
  }
}

async function sendTelegramTestMessage(params: {
  token: string;
  channelId: string;
  actorName: string;
  label: string;
  botUsername?: string;
}): Promise<{ ok: boolean; messageId?: number; error?: string }> {
  if (!isValidBotToken(params.token) || !isValidChannelId(params.channelId)) {
    return { ok: false, error: "Bot token yoki kanal ID formati noto'g'ri." };
  }
  const text = [
    '🔔 IjroNazorat — Telegram arxiv testi',
    '━━━━━━━━━━━━━━━━━━',
    `📡 Profil: ${params.label || 'Asosiy kanal'}`,
    `👤 Tekshirgan Super Admin: ${params.actorName}`,
    `🕒 Vaqt: ${formatTashkentDateTime(Date.now())}`,
    "✅ Bot kanalga faqat fayllarni to'liq ma'lumot bilan avtomatik arxivlashga tayyor.",
  ].join('\n');

  try {
    const resp = await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(params.token.trim())}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: params.channelId.trim(),
          text,
        }),
      }
    );
    const data = (await resp.json()) as {
      ok?: boolean;
      description?: string;
      result?: { message_id?: number };
    };
    if (!resp.ok || !data.ok) {
      const errMsg = data.description || `Telegram API xatosi (${resp.status})`;
      appendTelegramLog({
        kind: 'test',
        status: 'error',
        title: `Test xabari (${params.label})`,
        detail: `Kanal: ${params.channelId}`,
        actorName: params.actorName,
        channelId: params.channelId,
        botUsername: params.botUsername,
        error: errMsg,
      });
      return { ok: false, error: errMsg };
    }

    appendTelegramLog({
      kind: 'test',
      status: 'success',
      title: `Test xabari (${params.label})`,
      detail: `Kanalga muvaffaqiyatli yuborildi`,
      actorName: params.actorName,
      channelId: params.channelId,
      botUsername: params.botUsername,
      telegramMessageId: data.result?.message_id,
    });
    return { ok: true, messageId: data.result?.message_id };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Telegram serveriga ulanish xatosi';
    appendTelegramLog({
      kind: 'test',
      status: 'error',
      title: `Test xabari (${params.label})`,
      detail: `Kanal: ${params.channelId}`,
      actorName: params.actorName,
      channelId: params.channelId,
      botUsername: params.botUsername,
      error: errMsg,
    });
    return { ok: false, error: errMsg };
  }
}

async function syncPendingFilesToTelegram(actorOverride?: StoredUser): Promise<{
  attempted: number;
  synced: number;
  failed: number;
}> {
  const tg = getTelegramConfig();
  if (!tg.enabled || !tg.token || !tg.channelId) {
    return { attempted: 0, synced: 0, failed: 0 };
  }

  const now = Date.now();
  const pendingFiles = store.files.filter(
    (f) => !f.telegramArchived && f.expiresAt > now && Boolean(f.localRelPath)
  );
  if (pendingFiles.length === 0) {
    return { attempted: 0, synced: 0, failed: 0 };
  }

  let attempted = 0;
  let synced = 0;
  let failed = 0;

  for (const file of pendingFiles) {
    const task = store.tasks.find((t) => t.id === file.taskId);
    if (!task) continue;
    let buf: Buffer | null = null;
    try {
      const abs = resolveSafeUploadPath(file.localRelPath);
      if (fs.existsSync(abs)) {
        buf = await fs.promises.readFile(abs);
      }
    } catch {
      buf = null;
    }
    if (!buf || buf.byteLength === 0) continue;

    attempted += 1;
    const uploader =
      store.users.find((u) => u.uid === file.uploadedById) ||
      actorOverride || {
        uid: file.uploadedById,
        username: 'tizim',
        passwordHash: '',
        displayName: file.uploadedByName || 'Xodim',
        role: 'employee' as StaffRole,
        departmentId: '',
        department: '',
        position: '',
        phone: '',
        active: true,
        createdAt: now,
        updatedAt: now,
      };

    const tgResult = await sendFileToTelegramChannel({
      buffer: buf,
      fileName: file.name,
      mimeType: file.mimeType,
      task,
      actor: uploader,
      category: file.category,
      version: file.version,
      expiresAt: file.expiresAt,
      forceSend: true,
    });

    if (tgResult.archived) {
      file.telegramArchived = true;
      file.telegramMessageId = tgResult.messageId;
      file.telegramFileId = tgResult.fileId;
      file.telegramBotProfileId = tgResult.profileId;
      file.telegramError = undefined;
      synced += 1;
    } else {
      file.telegramError = tgResult.error;
      failed += 1;
    }
  }

  if (attempted > 0) {
    await persistStore();
  }
  return { attempted, synced, failed };
}

async function fetchFromTelegramFileId(
  fileId: string,
  preferredProfileId?: string
): Promise<Buffer | null> {
  if (!isValidTelegramFileId(fileId)) return null;
  const preferredProfile = preferredProfileId
    ? store.telegramProfiles.find((p) => p.id === preferredProfileId)
    : undefined;
  const tg = getTelegramConfig();
  const token = preferredProfile?.botToken || tg.token;
  if (!token) return null;
  try {
    const encodedToken = encodeURIComponent(token.trim());
    const infoResp = await fetch(
      `https://api.telegram.org/bot${encodedToken}/getFile?file_id=${encodeURIComponent(fileId)}`
    );
    const infoJson = (await infoResp.json()) as {
      ok?: boolean;
      result?: { file_path?: string };
    };
    const filePath = infoJson.result?.file_path;
    if (!infoJson.ok || !filePath || filePath.includes('..')) return null;

    const dlResp = await fetch(
      `https://api.telegram.org/file/bot${encodedToken}/${filePath.replace(/^\/+/, '')}`
    );
    if (!dlResp.ok) return null;
    const arr = await dlResp.arrayBuffer();
    return Buffer.from(arr);
  } catch {
    return null;
  }
}

async function cleanupExpiredFiles(): Promise<void> {
  const now = Date.now();
  const expired = store.files.filter((f) => now >= f.expiresAt);
  if (expired.length === 0) return;

  const expiredIds = new Set<string>();
  for (const file of expired) {
    expiredIds.add(file.id);
    if (file.localRelPath) {
      try {
        const abs = resolveSafeUploadPath(file.localRelPath);
        if (fs.existsSync(abs)) {
          fs.unlinkSync(abs);
        }
      } catch {
        // Ignore cleanup path errors
      }
    }
    store.events.push({
      id: generateId('ev_'),
      taskId: file.taskId,
      actorId: 'system',
      actorName: 'Tizim (Avto-tozalash)',
      action: 'edited',
      note: `"${file.name}" fayli 5 kunlik muddati tugagani sababli serverdan avtomatik o'chirildi${file.telegramArchived ? ' (Telegram kanal arxivida saqlanadi)' : ''}.`,
      createdAt: now,
    });
  }

  store.files = store.files.filter((f) => !expiredIds.has(f.id));
  await persistStore();
}

const SESSION_COOKIE_NAME = 'ijro_session';

function parseCookieValue(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === name) {
      const rawVal = part.slice(eqIdx + 1).trim();
      try {
        return decodeURIComponent(rawVal);
      } catch {
        return rawVal;
      }
    }
  }
  return null;
}

function setSessionCookie(res: Response, token: string): void {
  const maxAgeSec = Math.floor(TOKEN_TTL_MS / 1000);
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(
      token
    )}; Path=/; Max-Age=${maxAgeSec}; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function isSafeCookieMutation(req: Request): boolean {
  if (req.headers['x-requested-with'] === 'IjroNazorat') {
    return true;
  }
  const origin = req.headers.origin;
  const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (origin && expectedHost) {
    try {
      return new URL(origin).host.toLowerCase() === expectedHost;
    } catch {
      return false;
    }
  }
  return false;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  let token = '';
  let usedCookieAuth = false;

  if (authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    const cookieToken = parseCookieValue(req.headers.cookie, SESSION_COOKIE_NAME);
    if (cookieToken) {
      token = cookieToken;
      usedCookieAuth = true;
    }
  }

  if (!token) {
    res.status(401).json({ error: 'Avtorizatsiya talab qilinadi. Qaytadan kiring.' });
    return;
  }

  if (
    usedCookieAuth &&
    ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase()) &&
    !isSafeCookieMutation(req)
  ) {
    res.status(403).json({ error: "So'rov manbasi tasdiqlanmadi." });
    return;
  }

  const uid = verifySessionToken(token);
  if (!uid) {
    res.status(401).json({ error: 'Sessiya muddati tugagan. Qaytadan kiring.' });
    return;
  }
  const user = store.users.find((u) => u.uid === uid);
  if (!user) {
    res.status(401).json({ error: 'Foydalanuvchi topilmadi.' });
    return;
  }
  if (!user.active) {
    res.status(403).json({ error: 'Hisobingiz faolsizlantirilgan.' });
    return;
  }
  req.currentUser = user;
  next();
}

const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES },
});

async function startServer() {
  await cleanupExpiredFiles();
  setInterval(() => {
    cleanupExpiredFiles().catch((err) => console.error('Cleanup error:', err));
    const tg = getTelegramConfig();
    if (tg.enabled && tg.settings.autoSendFiles && tg.settings.autoRetryPending) {
      syncPendingFilesToTelegram().catch((err) => console.error('Telegram sync error:', err));
    }
  }, 15 * 60 * 1000);

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '30mb' }));

  // --- Auth Routes ---
  app.get('/api/auth/status', (_req, res) => {
    const hasSuperAdmin = store.users.some((u) => u.role === 'super_admin');
    const envPasscodeConfigured = Boolean(getEnvAdminPasscode());
    const tg = getTelegramConfig();
    res.json({
      needsBootstrap: !hasSuperAdmin && !envPasscodeConfigured,
      envPasscodeConfigured,
      telegramConfigured: tg.configured,
    });
  });

  app.post('/api/auth/bootstrap-admin', async (req, res) => {
    const hasSuperAdmin = store.users.some((u) => u.role === 'super_admin');
    if (hasSuperAdmin || getEnvAdminPasscode()) {
      res.status(409).json({ error: 'Super Admin allaqachon sozlangan. Login orqali kiring.' });
      return;
    }

    const displayName = clampString(req.body?.displayName, 120) || 'Super Admin';
    const username = clampString(req.body?.username, 60).toLowerCase();
    const password = String(req.body?.password || '');

    if (!/^[a-zA-Z0-9._-]{3,60}$/.test(username)) {
      res.status(400).json({
        error: 'Login kamida 3 ta belgidan iborat bo‘lishi kerak (faqat lotin harflari, raqam, ., _, -).',
      });
      return;
    }
    if (password.length < 4 || password.length > 128) {
      res.status(400).json({ error: 'Parol kamida 4 ta belgidan iborat bo‘lishi kerak.' });
      return;
    }
    if (store.users.some((u) => u.username.toLowerCase() === username)) {
      res.status(409).json({ error: 'Bu login allaqachon band.' });
      return;
    }

    const now = Date.now();
    const adminUser: StoredUser = {
      uid: generateId('usr_'),
      username,
      passwordHash: hashPassword(password),
      displayName,
      role: 'super_admin',
      departmentId: '',
      department: 'Boshqaruv markazi',
      position: 'Super Admin',
      phone: '',
      active: true,
      createdAt: now,
      updatedAt: now,
    };

    store.users.push(adminUser);
    await persistStore();

    const token = signSessionToken(adminUser.uid);
    setSessionCookie(res, token);
    res.status(201).json({ token, user: sanitizeUser(adminUser) });
  });

  app.post('/api/auth/login', async (req, res) => {
    const username = clampString(req.body?.username, 60).toLowerCase();
    const password = String(req.body?.password || '');
    if (!username || !password) {
      res.status(400).json({ error: 'Login va parolni kiriting.' });
      return;
    }

    const envPasscode = getEnvAdminPasscode();
    let user = store.users.find((u) => u.username.toLowerCase() === username);

    // If ADMIN_PASSCODE secret is set and no super_admin exists yet, allow claiming 'superadmin' directly
    if (!user && envPasscode && username === 'superadmin' && safeTimingEqualStrings(password, envPasscode)) {
      const now = Date.now();
      user = {
        uid: generateId('usr_'),
        username: 'superadmin',
        passwordHash: hashPassword(password),
        displayName: 'Super Admin',
        role: 'super_admin',
        departmentId: '',
        department: 'Boshqaruv markazi',
        position: 'Super Admin',
        phone: '',
        active: true,
        createdAt: now,
        updatedAt: now,
      };
      store.users.push(user);
      await persistStore();
    }

    if (!user) {
      res.status(401).json({ error: "Login yoki parol noto'g'ri." });
      return;
    }

    const envOverrideValid =
      user.role === 'super_admin' &&
      Boolean(envPasscode) &&
      safeTimingEqualStrings(password, envPasscode);

    const passwordValid = envOverrideValid || verifyPassword(password, user.passwordHash);
    if (!passwordValid) {
      res.status(401).json({ error: "Login yoki parol noto'g'ri." });
      return;
    }

    if (!user.active) {
      res.status(403).json({
        error: 'Sizning hisobingiz vaqtincha faol emas. Rahbar yoki adminga murojaat qiling.',
      });
      return;
    }

    const token = signSessionToken(user.uid);
    setSessionCookie(res, token);
    res.json({ token, user: sanitizeUser(user) });
  });

  app.post('/api/auth/logout', (_req, res) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const tg = getTelegramConfig();
    res.json({
      user: sanitizeUser(req.currentUser!),
      telegramConfigured: tg.configured,
    });
  });

  app.post('/api/auth/change-password', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');

    if (!verifyPassword(currentPassword, user.passwordHash)) {
      res.status(400).json({ error: "Joriy parol noto'g'ri." });
      return;
    }
    if (newPassword.length < 4 || newPassword.length > 128) {
      res.status(400).json({ error: 'Yangi parol kamida 4 ta belgidan iborat bo‘lishi kerak.' });
      return;
    }

    user.passwordHash = hashPassword(newPassword);
    user.updatedAt = Date.now();
    await persistStore();
    res.json({ ok: true });
  });

  // --- Departments Routes ---
  app.get('/api/departments', requireAuth, (req: AuthedRequest, res) => {
    const u = req.currentUser!;
    const list =
      u.role === 'employee' ? store.departments.filter((d) => d.active) : store.departments;
    res.json({
      departments: [...list].sort((a, b) => a.name.localeCompare(b.name)),
    });
  });

  app.post('/api/departments', requireAuth, async (req: AuthedRequest, res) => {
    const u = req.currentUser!;
    if (!isStaffAdmin(u)) {
      res.status(403).json({ error: "Bo'lim yaratish uchun ruxsat yo'q." });
      return;
    }

    const name = clampString(req.body?.name, 100);
    if (!name) {
      res.status(400).json({ error: "Bo'lim nomini kiriting." });
      return;
    }
    const description = clampString(req.body?.description, 500);
    const headId = clampString(req.body?.headId, 128);
    const headUser = headId ? store.users.find((x) => x.uid === headId) : undefined;

    const now = Date.now();
    const dept: StoredDepartment = {
      id: generateId('dept_'),
      name,
      description,
      headId: headUser ? headUser.uid : '',
      headName: headUser ? headUser.displayName : '',
      active: true,
      createdAt: now,
      updatedAt: now,
    };

    store.departments.push(dept);

    if (headUser) {
      headUser.departmentId = dept.id;
      headUser.department = dept.name;
      if (headUser.role === 'employee') {
        headUser.role = 'manager';
      }
      headUser.updatedAt = now;
    }

    await persistStore();
    res.status(201).json({ department: dept });
  });

  app.put('/api/departments/:id', requireAuth, async (req: AuthedRequest, res) => {
    const u = req.currentUser!;
    if (!isStaffAdmin(u)) {
      res.status(403).json({ error: "Bo'limni tahrirlash uchun ruxsat yo'q." });
      return;
    }
    const dept = store.departments.find((d) => d.id === req.params.id);
    if (!dept) {
      res.status(404).json({ error: "Bo'lim topilmadi." });
      return;
    }

    const name = clampString(req.body?.name, 100);
    if (!name) {
      res.status(400).json({ error: "Bo'lim nomini kiriting." });
      return;
    }

    const headId = clampString(req.body?.headId, 128);
    const headUser = headId ? store.users.find((x) => x.uid === headId) : undefined;
    const now = Date.now();

    dept.name = name;
    dept.description = clampString(req.body?.description, 500);
    dept.headId = headUser ? headUser.uid : '';
    dept.headName = headUser ? headUser.displayName : '';
    dept.active = req.body?.active !== undefined ? Boolean(req.body.active) : dept.active;
    dept.updatedAt = now;

    store.users.forEach((m) => {
      if (m.departmentId === dept.id) {
        m.department = dept.name;
        m.updatedAt = now;
      }
    });

    if (headUser) {
      headUser.departmentId = dept.id;
      headUser.department = dept.name;
      if (headUser.role === 'employee') {
        headUser.role = 'manager';
      }
      headUser.updatedAt = now;
    }

    await persistStore();
    res.json({ department: dept });
  });

  app.delete('/api/departments/:id', requireAuth, async (req: AuthedRequest, res) => {
    const u = req.currentUser!;
    if (u.role !== 'super_admin' && u.role !== 'admin') {
      res.status(403).json({ error: "Bo'limni o'chirish uchun faqat Super Admin yoki Admin ruxsatiga ega." });
      return;
    }

    const idx = store.departments.findIndex((d) => d.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: "Bo'lim topilmadi." });
      return;
    }

    const [removed] = store.departments.splice(idx, 1);
    const now = Date.now();
    store.users.forEach((m) => {
      if (m.departmentId === removed.id) {
        m.departmentId = '';
        m.department = "Umumiy bo'lim";
        m.updatedAt = now;
      }
    });

    await persistStore();
    res.json({ ok: true });
  });

  // --- Staff Management Routes ---
  app.get('/api/staff', requireAuth, (req: AuthedRequest, res) => {
    const u = req.currentUser!;
    if (u.role === 'employee') {
      res.json({ staff: [sanitizeUser(u)] });
      return;
    }
    const sorted = [...store.users]
      .sort((a, b) => a.displayName.localeCompare(b.displayName))
      .map(sanitizeUser);
    res.json({ staff: sorted });
  });

  app.post('/api/staff', requireAuth, async (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (!isStaffAdmin(actor)) {
      res.status(403).json({ error: "Xodim yaratish uchun ruxsat yo'q." });
      return;
    }

    const displayName = clampString(req.body?.displayName, 120);
    const username = clampString(req.body?.username, 60).toLowerCase();
    const password = String(req.body?.password || '');
    const requestedRole = String(req.body?.role || 'employee') as StaffRole;
    const validRoles: StaffRole[] = ['super_admin', 'admin', 'director', 'manager', 'employee'];

    if (!displayName) {
      res.status(400).json({ error: 'Xodim ism-sharifini kiriting.' });
      return;
    }
    if (!/^[a-zA-Z0-9._-]{3,60}$/.test(username)) {
      res.status(400).json({
        error: 'Login kamida 3 ta belgidan iborat bo‘lishi kerak (faqat lotin harflari, raqam, ., _, -).',
      });
      return;
    }
    if (password.length < 4 || password.length > 128) {
      res.status(400).json({ error: 'Parol kamida 4 ta belgidan iborat bo‘lishi kerak.' });
      return;
    }
    if (store.users.some((u) => u.username.toLowerCase() === username)) {
      res.status(409).json({ error: `"${username}" logini allaqachon mavjud. Boshqa login kiriting.` });
      return;
    }
    if (!validRoles.includes(requestedRole)) {
      res.status(400).json({ error: "Noto'g'ri rol tanlandi." });
      return;
    }

    // Only super_admin can create another super_admin
    const finalRole: StaffRole =
      !isSuperAdmin(actor) && requestedRole === 'super_admin' ? 'director' : requestedRole;

    const departmentId = clampString(req.body?.departmentId, 128);
    const linkedDept = departmentId ? store.departments.find((d) => d.id === departmentId) : undefined;
    const department = linkedDept
      ? linkedDept.name
      : clampString(req.body?.department, 100) || "Umumiy bo'lim";

    const now = Date.now();
    const newUser: StoredUser = {
      uid: generateId('usr_'),
      username,
      passwordHash: hashPassword(password),
      displayName,
      role: finalRole,
      departmentId: linkedDept ? linkedDept.id : '',
      department,
      position: clampString(req.body?.position, 100) || 'Mutaxassis',
      phone: clampString(req.body?.phone, 40),
      active: req.body?.active !== undefined ? Boolean(req.body.active) : true,
      createdAt: now,
      updatedAt: now,
    };

    store.users.push(newUser);
    await persistStore();
    res.status(201).json({ member: sanitizeUser(newUser) });
  });

  app.put('/api/staff/:uid', requireAuth, async (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    const target = store.users.find((u) => u.uid === req.params.uid);
    if (!target) {
      res.status(404).json({ error: 'Xodim topilmadi.' });
      return;
    }

    const isSelf = actor.uid === target.uid;
    const canAdminEdit =
      isStaffAdmin(actor) && (isSuperAdmin(actor) || target.role !== 'super_admin');

    if (!isSelf && !canAdminEdit) {
      res.status(403).json({ error: "Ushbu xodim ma'lumotlarini tahrirlashga ruxsat yo'q." });
      return;
    }

    const now = Date.now();
    const displayName = clampString(req.body?.displayName, 120);
    if (!displayName) {
      res.status(400).json({ error: "Xodim ismi bo'sh bo'lishi mumkin emas." });
      return;
    }
    target.displayName = displayName;
    target.phone = clampString(req.body?.phone ?? target.phone, 40);
    target.position = clampString(req.body?.position ?? target.position, 100);

    if (canAdminEdit) {
      // Admin / Director / SuperAdmin can edit login, password, role, department, active
      if (req.body?.username !== undefined) {
        const nextUsername = clampString(req.body.username, 60).toLowerCase();
        if (!/^[a-zA-Z0-9._-]{3,60}$/.test(nextUsername)) {
          res.status(400).json({
            error: 'Login kamida 3 ta belgidan iborat bo‘lishi kerak (lotin harf, raqam, ., _, -).',
          });
          return;
        }
        const conflict = store.users.find(
          (u) => u.uid !== target.uid && u.username.toLowerCase() === nextUsername
        );
        if (conflict) {
          res.status(409).json({ error: `"${nextUsername}" logini boshqa xodimda band.` });
          return;
        }
        target.username = nextUsername;
      }

      const newPassword = String(req.body?.newPassword || '');
      if (newPassword) {
        if (newPassword.length < 4 || newPassword.length > 128) {
          res.status(400).json({ error: 'Yangi parol kamida 4 ta belgidan iborat bo‘lishi kerak.' });
          return;
        }
        target.passwordHash = hashPassword(newPassword);
      }

      if (req.body?.role !== undefined) {
        const requestedRole = String(req.body.role) as StaffRole;
        const validRoles: StaffRole[] = ['super_admin', 'admin', 'director', 'manager', 'employee'];
        if (validRoles.includes(requestedRole)) {
          if (isSuperAdmin(actor) || requestedRole !== 'super_admin') {
            target.role = requestedRole;
          }
        }
      }

      if (req.body?.departmentId !== undefined) {
        const deptId = clampString(req.body.departmentId, 128);
        const linkedDept = deptId ? store.departments.find((d) => d.id === deptId) : undefined;
        target.departmentId = linkedDept ? linkedDept.id : '';
        target.department = linkedDept
          ? linkedDept.name
          : clampString(req.body?.department, 100) || "Umumiy bo'lim";
      } else if (req.body?.department !== undefined) {
        target.department = clampString(req.body.department, 100);
      }

      if (req.body?.active !== undefined && target.uid !== actor.uid) {
        target.active = Boolean(req.body.active);
      }
    } else if (isSelf) {
      if (req.body?.department !== undefined) {
        target.department = clampString(req.body.department, 100);
      }
    }

    target.updatedAt = now;

    // Sync display name / department on active tasks
    store.tasks.forEach((t) => {
      if (t.assigneeId === target.uid) {
        t.assigneeName = target.displayName;
        t.assigneeDepartmentId = target.departmentId;
        t.assigneeDepartment = target.department;
      }
      if (t.assignerId === target.uid) {
        t.assignerName = target.displayName;
      }
    });

    await persistStore();
    res.json({ member: sanitizeUser(target) });
  });

  app.delete('/api/staff/:uid', requireAuth, async (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (!isStaffAdmin(actor)) {
      res.status(403).json({ error: "Xodimni o'chirishga ruxsat yo'q." });
      return;
    }
    const idx = store.users.findIndex((u) => u.uid === req.params.uid);
    if (idx === -1) {
      res.status(404).json({ error: 'Xodim topilmadi.' });
      return;
    }
    const target = store.users[idx];
    if (target.uid === actor.uid) {
      res.status(400).json({ error: "O'zingizning hisobingizni o'chira olmaysiz." });
      return;
    }
    if (target.role === 'super_admin' && !isSuperAdmin(actor)) {
      res.status(403).json({ error: "Super Adminni o'chirishga ruxsat yo'q." });
      return;
    }

    store.users.splice(idx, 1);
    store.departments.forEach((d) => {
      if (d.headId === target.uid) {
        d.headId = '';
        d.headName = '';
      }
    });
    await persistStore();
    res.json({ ok: true });
  });

  // --- Tasks & Events Routes ---
  app.get('/api/tasks', requireAuth, (req: AuthedRequest, res) => {
    const u = req.currentUser!;
    const visible = store.tasks
      .filter((t) => canViewTask(u, t))
      .sort((a, b) => a.dueAt - b.dueAt);
    res.json({ tasks: visible });
  });

  app.post('/api/tasks', requireAuth, async (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (!isTaskSupervisor(actor)) {
      res.status(403).json({ error: "Topshiriq biriktirish uchun rahbar yoki mas'ul huquqi kerak." });
      return;
    }

    const title = clampString(req.body?.title, 160);
    if (!title) {
      res.status(400).json({ error: 'Topshiriq sarlavhasini kiriting.' });
      return;
    }

    const assigneeId = clampString(req.body?.assigneeId, 128);
    const assignee = store.users.find((u) => u.uid === assigneeId && u.active);
    if (!assignee) {
      res.status(400).json({ error: 'Faol ijrochi xodimni tanlang.' });
      return;
    }

    const dueAt = Number(req.body?.dueAt);
    if (!Number.isFinite(dueAt) || dueAt <= 0) {
      res.status(400).json({ error: "To'g'ri muddat kiriting." });
      return;
    }

    const priorityRaw = String(req.body?.priority || 'medium');
    const priority: TaskPriority =
      priorityRaw === 'high' || priorityRaw === 'low' ? priorityRaw : 'medium';

    const now = Date.now();
    const task: StoredTask = {
      id: generateId('tsk_'),
      title,
      description: clampString(req.body?.description, 3000),
      priority,
      status: 'new',
      assignerId: actor.uid,
      assignerName: actor.displayName,
      assigneeId: assignee.uid,
      assigneeName: assignee.displayName,
      assigneeDepartmentId: assignee.departmentId || '',
      assigneeDepartment: assignee.department || '',
      dueAt,
      createdAt: now,
      updatedAt: now,
      resultNote: '',
      resultLink: '',
      rejectionReason: '',
      reviewNote: '',
      revisionCount: 0,
    };

    store.tasks.push(task);
    store.events.push({
      id: generateId('ev_'),
      taskId: task.id,
      actorId: actor.uid,
      actorName: actor.displayName,
      action: 'assigned',
      note: `${assignee.displayName}ga biriktirildi`,
      createdAt: now,
    });

    await persistStore();
    res.status(201).json({ task });
  });

  app.put('/api/tasks/:id', requireAuth, async (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    const task = store.tasks.find((t) => t.id === req.params.id);
    if (!task) {
      res.status(404).json({ error: 'Topshiriq topilmadi.' });
      return;
    }
    if (!canManageTask(actor, task)) {
      res.status(403).json({ error: 'Topshiriqni tahrirlashga ruxsat yo‘q.' });
      return;
    }
    if (task.status === 'approved' && !isSuperAdmin(actor)) {
      res.status(400).json({ error: 'Yakunlangan topshiriqni tahrirlab bo‘lmaydi.' });
      return;
    }

    const title = clampString(req.body?.title, 160);
    if (!title) {
      res.status(400).json({ error: "Sarlavha bo'sh bo'lishi mumkin emas." });
      return;
    }

    const dueAt = Number(req.body?.dueAt);
    if (Number.isFinite(dueAt) && dueAt > 0) {
      task.dueAt = dueAt;
    }

    const priorityRaw = String(req.body?.priority || task.priority);
    if (priorityRaw === 'high' || priorityRaw === 'medium' || priorityRaw === 'low') {
      task.priority = priorityRaw;
    }

    task.title = title;
    task.description = clampString(req.body?.description ?? task.description, 3000);

    if (isDirectorOrAbove(actor) && req.body?.assigneeId) {
      const nextAssignee = store.users.find(
        (u) => u.uid === String(req.body.assigneeId) && u.active
      );
      if (nextAssignee) {
        task.assigneeId = nextAssignee.uid;
        task.assigneeName = nextAssignee.displayName;
        task.assigneeDepartmentId = nextAssignee.departmentId;
        task.assigneeDepartment = nextAssignee.department;
      }
    }

    if (isSuperAdmin(actor) && req.body?.status) {
      const st = String(req.body.status) as TaskStatus;
      if (['new', 'in_progress', 'submitted', 'revision_requested', 'approved'].includes(st)) {
        task.status = st;
      }
    }

    const now = Date.now();
    task.updatedAt = now;
    store.events.push({
      id: generateId('ev_'),
      taskId: task.id,
      actorId: actor.uid,
      actorName: actor.displayName,
      action: 'edited',
      note: "Topshiriq shartlari, ijrochisi yoki muddati yangilandi",
      createdAt: now,
    });

    await persistStore();
    res.json({ task });
  });

  app.post('/api/tasks/:id/acknowledge', requireAuth, async (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    const task = store.tasks.find((t) => t.id === req.params.id);
    if (!task) {
      res.status(404).json({ error: 'Topshiriq topilmadi.' });
      return;
    }
    if (task.assigneeId !== actor.uid) {
      res.status(403).json({ error: 'Faqat ijrochi topshiriqni qabul qila oladi.' });
      return;
    }
    if (task.status !== 'new') {
      res.status(400).json({ error: 'Ushbu topshiriq allaqachon qabul qilingan.' });
      return;
    }

    const now = Date.now();
    task.status = 'in_progress';
    task.acknowledgedAt = now;
    task.updatedAt = now;

    store.events.push({
      id: generateId('ev_'),
      taskId: task.id,
      actorId: actor.uid,
      actorName: actor.displayName,
      action: 'accepted',
      note: 'Xodim topshiriqni qabul qildi va ijroga kirishdi',
      createdAt: now,
    });

    await persistStore();
    res.json({ task });
  });

  app.post('/api/tasks/:id/submit', requireAuth, async (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    const task = store.tasks.find((t) => t.id === req.params.id);
    if (!task) {
      res.status(404).json({ error: 'Topshiriq topilmadi.' });
      return;
    }
    if (task.assigneeId !== actor.uid) {
      res.status(403).json({ error: 'Faqat ijrochi natija topshira oladi.' });
      return;
    }
    if (task.status !== 'in_progress' && task.status !== 'revision_requested') {
      res.status(400).json({ error: 'Hozirgi holatda natija topshirib bo‘lmaydi.' });
      return;
    }

    const resultNote = clampString(req.body?.resultNote, 3000);
    if (!resultNote) {
      res.status(400).json({ error: 'Bajarilgan ish natijasi haqida izoh kiriting.' });
      return;
    }
    const resultLink = clampString(req.body?.resultLink, 500);
    const now = Date.now();

    task.status = 'submitted';
    task.resultNote = resultNote;
    task.resultLink = resultLink;
    task.submittedAt = now;
    task.updatedAt = now;

    store.events.push({
      id: generateId('ev_'),
      taskId: task.id,
      actorId: actor.uid,
      actorName: actor.displayName,
      action: 'submitted',
      note: clampString(resultNote, 2000),
      createdAt: now,
    });

    await persistStore();
    res.json({ task });
  });

  app.post('/api/tasks/:id/approve', requireAuth, async (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    const task = store.tasks.find((t) => t.id === req.params.id);
    if (!task) {
      res.status(404).json({ error: 'Topshiriq topilmadi.' });
      return;
    }
    if (!canManageTask(actor, task)) {
      res.status(403).json({ error: 'Natijani tasdiqlashga ruxsat yo‘q.' });
      return;
    }
    if (task.status !== 'submitted') {
      res.status(400).json({ error: 'Topshiriq tekshiruv holatida emas.' });
      return;
    }

    const reviewNote = clampString(req.body?.reviewNote, 2000);
    const now = Date.now();
    task.status = 'approved';
    task.reviewNote = reviewNote;
    task.rejectionReason = '';
    task.reviewedAt = now;
    task.approvedAt = now;
    task.updatedAt = now;

    store.events.push({
      id: generateId('ev_'),
      taskId: task.id,
      actorId: actor.uid,
      actorName: actor.displayName,
      action: 'approved',
      note: reviewNote || 'Topshiriq natijasi qabul qilindi va tasdiqlandi',
      createdAt: now,
    });

    await persistStore();
    res.json({ task });
  });

  app.post('/api/tasks/:id/reject', requireAuth, async (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    const task = store.tasks.find((t) => t.id === req.params.id);
    if (!task) {
      res.status(404).json({ error: 'Topshiriq topilmadi.' });
      return;
    }
    if (!canManageTask(actor, task)) {
      res.status(403).json({ error: 'Topshiriqni qaytarishga ruxsat yo‘q.' });
      return;
    }
    if (task.status !== 'submitted') {
      res.status(400).json({ error: 'Topshiriq tekshiruv holatida emas.' });
      return;
    }

    const reason = clampString(req.body?.reason, 2000);
    if (reason.length < 3) {
      res.status(400).json({ error: "Kamchilik sababini aniq ko'rsating (kamida 3 ta belgi)." });
      return;
    }

    const now = Date.now();
    task.status = 'revision_requested';
    task.rejectionReason = reason;
    task.reviewedAt = now;
    task.revisionCount += 1;
    task.updatedAt = now;

    store.events.push({
      id: generateId('ev_'),
      taskId: task.id,
      actorId: actor.uid,
      actorName: actor.displayName,
      action: 'rejected',
      note: reason,
      createdAt: now,
    });

    await persistStore();
    res.json({ task });
  });

  app.delete('/api/tasks/:id', requireAuth, async (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (!isDirectorOrAbove(actor)) {
      res.status(403).json({ error: "Topshiriqni faqat Super Admin yoki Rahbar o'chira oladi." });
      return;
    }
    const idx = store.tasks.findIndex((t) => t.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Topshiriq topilmadi.' });
      return;
    }

    const [removed] = store.tasks.splice(idx, 1);
    store.events = store.events.filter((e) => e.taskId !== removed.id);
    const taskFiles = store.files.filter((f) => f.taskId === removed.id);
    for (const f of taskFiles) {
      if (f.localRelPath) {
        try {
          const abs = resolveSafeUploadPath(f.localRelPath);
          if (fs.existsSync(abs)) fs.unlinkSync(abs);
        } catch {
          // Ignore file removal error
        }
      }
    }
    store.files = store.files.filter((f) => f.taskId !== removed.id);

    await persistStore();
    res.json({ ok: true });
  });

  app.get('/api/tasks/:id/events', requireAuth, (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    const task = store.tasks.find((t) => t.id === req.params.id);
    if (!task || !canViewTask(actor, task)) {
      res.status(403).json({ error: 'Topshiriq tarixiga ruxsat yo‘q.' });
      return;
    }
    const events = store.events
      .filter((e) => e.taskId === task.id)
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 60);
    res.json({ events });
  });

  // --- Task Files Routes (20 MB, 5-day TTL, Telegram Archival, In-Browser Edit) ---
  app.get('/api/tasks/:id/files', requireAuth, async (req: AuthedRequest, res) => {
    await cleanupExpiredFiles();
    const actor = req.currentUser!;
    const task = store.tasks.find((t) => t.id === req.params.id);
    if (!task || !canViewTask(actor, task)) {
      res.status(403).json({ error: 'Topshiriq fayllariga ruxsat yo‘q.' });
      return;
    }

    const files = store.files
      .filter((f) => f.taskId === task.id)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((f) => ({
        id: f.id,
        taskId: f.taskId,
        name: f.name,
        mimeType: f.mimeType,
        category: f.category,
        editorKind: f.editorKind,
        textContent: f.editorKind === 'text' && f.textContent.length < 4096 ? f.textContent : '',
        dataBase64: '',
        sizeBytes: f.sizeBytes,
        version: f.version,
        uploadedById: f.uploadedById,
        uploadedByName: f.uploadedByName,
        lastEditedById: f.lastEditedById,
        lastEditedByName: f.lastEditedByName,
        expiresAt: f.expiresAt,
        telegramArchived: f.telegramArchived,
        telegramMessageId: f.telegramMessageId,
        telegramFileId: f.telegramFileId,
        telegramError: f.telegramError,
        hasBinaryContent: Boolean(f.localRelPath || f.telegramFileId),
        createdAt: f.createdAt,
        updatedAt: f.updatedAt,
      }));

    res.json({ files });
  });

  app.post(
    '/api/tasks/:id/files',
    requireAuth,
    (req: AuthedRequest, res: Response, next: NextFunction) => {
      uploadMiddleware.single('file')(req, res, (err: unknown) => {
        if (err) {
          const msg =
            err instanceof Error && err.message.includes('File too large')
              ? 'Fayl hajmi juda katta. Maksimal ruxsat etilgan hajm: 20 MB.'
              : err instanceof Error
              ? err.message
              : 'Fayl yuklashda xatolik yuz berdi.';
          res.status(400).json({ error: msg });
          return;
        }
        next();
      });
    },
    async (req: AuthedRequest, res: Response) => {
      const actor = req.currentUser!;
      const task = store.tasks.find((t) => t.id === req.params.id);
      if (!task || !canViewTask(actor, task)) {
        res.status(403).json({ error: 'Ushbu topshiriqqa fayl yuklash huquqi yo‘q.' });
        return;
      }

      const category: FileCategory =
        String(req.body?.category) === 'attachment' ? 'attachment' : 'result';

      if (category === 'attachment' && !canManageTask(actor, task)) {
        res.status(403).json({ error: 'Topshiriq faylini faqat rahbar biriktira oladi.' });
        return;
      }
      if (category === 'result' && task.status === 'approved' && !isDirectorOrAbove(actor)) {
        res.status(400).json({ error: 'Tasdiqlangan topshiriqqa yangi natija fayli yuklab bo‘lmaydi.' });
        return;
      }

      const uploaded = req.file;
      if (!uploaded) {
        res.status(400).json({ error: 'Yuklanadigan fayl tanlanmadi.' });
        return;
      }

      const safeName = sanitizeFileName(uploaded.originalname);
      const mimeType = clampString(uploaded.mimetype || 'application/octet-stream', 120);
      const editorKind = detectEditorKind(safeName, mimeType);
      const fileId = generateId('fil_');
      const now = Date.now();
      const expiresAt = now + FILE_TTL_MS;

      const taskUploadDir = path.resolve(UPLOAD_ROOT, task.id);
      if (!taskUploadDir.startsWith(UPLOAD_ROOT + path.sep)) {
        res.status(400).json({ error: 'Noto‘g‘ri topshiriq identifikatori.' });
        return;
      }
      fs.mkdirSync(taskUploadDir, { recursive: true });
      const relPath = path.join(task.id, `${fileId}_${safeName}`);
      const absPath = resolveSafeUploadPath(relPath);
      await fs.promises.writeFile(absPath, uploaded.buffer);

      let extractedText = '';
      const lower = safeName.toLowerCase();
      if (editorKind === 'text' || lower.endsWith('.csv')) {
        extractedText = uploaded.buffer.toString('utf-8').slice(0, 2 * 1024 * 1024);
      } else if (editorKind === 'document' && lower.endsWith('.docx')) {
        try {
          const result = await mammoth.convertToHtml({ buffer: uploaded.buffer });
          extractedText = sanitizeServerHtml(result.value || '').slice(0, 2 * 1024 * 1024);
        } catch {
          extractedText = '';
        }
      } else if (editorKind === 'document' && lower.endsWith('.doc')) {
        const rawText = uploaded.buffer.toString('utf-8');
        if (rawText.includes('<html') || rawText.includes('<body')) {
          extractedText = sanitizeServerHtml(rawText).slice(0, 2 * 1024 * 1024);
        }
      }

      const tgResult = await sendFileToTelegramChannel({
        buffer: uploaded.buffer,
        fileName: safeName,
        mimeType,
        task,
        actor,
        category,
        version: 1,
        expiresAt,
      });

      const fileRecord: StoredTaskFile = {
        id: fileId,
        taskId: task.id,
        name: safeName,
        mimeType,
        category,
        editorKind,
        textContent: extractedText,
        localRelPath: relPath,
        sizeBytes: uploaded.size,
        version: 1,
        uploadedById: actor.uid,
        uploadedByName: actor.displayName,
        lastEditedById: actor.uid,
        lastEditedByName: actor.displayName,
        expiresAt,
        telegramArchived: tgResult.archived,
        telegramMessageId: tgResult.messageId,
        telegramFileId: tgResult.fileId,
        telegramBotProfileId: tgResult.profileId,
        telegramError: tgResult.error,
        createdAt: now,
        updatedAt: now,
      };

      store.files.push(fileRecord);
      store.events.push({
        id: generateId('ev_'),
        taskId: task.id,
        actorId: actor.uid,
        actorName: actor.displayName,
        action: 'file_added',
        note: `${category === 'attachment' ? 'Topshiriq fayli' : 'Natija fayli'} yuklandi: ${safeName}${
          tgResult.archived ? ' (Telegram kanalga yuborildi)' : ''
        }`,
        createdAt: now,
      });

      await persistStore();
      res.status(201).json({ file: fileRecord });
    }
  );

  app.post('/api/tasks/:id/files/blank', requireAuth, async (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    const task = store.tasks.find((t) => t.id === req.params.id);
    if (!task || !canViewTask(actor, task)) {
      res.status(403).json({ error: 'Ruxsat yo‘q.' });
      return;
    }

    const category: FileCategory =
      String(req.body?.category) === 'attachment' ? 'attachment' : 'result';
    if (category === 'attachment' && !canManageTask(actor, task)) {
      res.status(403).json({ error: 'Topshiriq faylini faqat rahbar biriktira oladi.' });
      return;
    }

    const name = sanitizeFileName(String(req.body?.name || 'Yangi_hujjat.txt'));
    const mimeType = clampString(req.body?.mimeType || 'text/plain', 120);
    const editorKind = detectEditorKind(name, mimeType);
    const textContent = clampString(req.body?.textContent || '', 2 * 1024 * 1024);
    const dataBase64 = String(req.body?.dataBase64 || '');
    const buffer = dataBase64
      ? Buffer.from(dataBase64, 'base64')
      : Buffer.from(textContent, 'utf-8');

    const fileId = generateId('fil_');
    const now = Date.now();
    const expiresAt = now + FILE_TTL_MS;

    const taskUploadDir = path.resolve(UPLOAD_ROOT, task.id);
    fs.mkdirSync(taskUploadDir, { recursive: true });
    const relPath = path.join(task.id, `${fileId}_${name}`);
    const absPath = resolveSafeUploadPath(relPath);
    await fs.promises.writeFile(absPath, buffer);

    const tgResult = await sendFileToTelegramChannel({
      buffer,
      fileName: name,
      mimeType,
      task,
      actor,
      category,
      version: 1,
      expiresAt,
    });

    const fileRecord: StoredTaskFile = {
      id: fileId,
      taskId: task.id,
      name,
      mimeType,
      category,
      editorKind,
      textContent: editorKind === 'document' ? sanitizeServerHtml(textContent) : textContent,
      localRelPath: relPath,
      sizeBytes: buffer.byteLength,
      version: 1,
      uploadedById: actor.uid,
      uploadedByName: actor.displayName,
      lastEditedById: actor.uid,
      lastEditedByName: actor.displayName,
      expiresAt,
      telegramArchived: tgResult.archived,
      telegramMessageId: tgResult.messageId,
      telegramFileId: tgResult.fileId,
      telegramBotProfileId: tgResult.profileId,
      telegramError: tgResult.error,
      createdAt: now,
      updatedAt: now,
    };

    store.files.push(fileRecord);
    store.events.push({
      id: generateId('ev_'),
      taskId: task.id,
      actorId: actor.uid,
      actorName: actor.displayName,
      action: 'file_added',
      note: `Yangi fayl yaratildi: ${name}`,
      createdAt: now,
    });

    await persistStore();
    res.status(201).json({
      file: {
        ...fileRecord,
        dataBase64: dataBase64 || '',
      },
    });
  });

  app.get('/api/files/:fileId/content', requireAuth, async (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    const file = store.files.find((f) => f.id === req.params.fileId);
    if (!file) {
      res.status(404).json({ error: 'Fayl topilmadi (5 kunlik muddati tugagan bo‘lishi mumkin).' });
      return;
    }
    const task = store.tasks.find((t) => t.id === file.taskId);
    if (!task || !canViewTask(actor, task)) {
      res.status(403).json({ error: 'Ushbu faylni ochishga ruxsat yo‘q.' });
      return;
    }

    let fileBuf: Buffer | null = null;
    if (file.localRelPath) {
      try {
        const abs = resolveSafeUploadPath(file.localRelPath);
        if (fs.existsSync(abs)) {
          fileBuf = await fs.promises.readFile(abs);
        }
      } catch {
        fileBuf = null;
      }
    }
    if (!fileBuf && file.telegramFileId) {
      fileBuf = await fetchFromTelegramFileId(file.telegramFileId, file.telegramBotProfileId);
    }

    const dataBase64 =
      fileBuf && file.editorKind !== 'text' ? fileBuf.toString('base64') : '';

    res.json({
      file: {
        ...file,
        dataBase64,
      },
    });
  });

  app.get('/api/files/:fileId/download', requireAuth, async (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    const file = store.files.find((f) => f.id === req.params.fileId);
    if (!file) {
      res.status(404).json({ error: 'Fayl topilmadi.' });
      return;
    }
    const task = store.tasks.find((t) => t.id === file.taskId);
    if (!task || !canViewTask(actor, task)) {
      res.status(403).json({ error: 'Faylni yuklab olishga ruxsat yo‘q.' });
      return;
    }

    let fileBuf: Buffer | null = null;
    if (file.localRelPath) {
      try {
        const abs = resolveSafeUploadPath(file.localRelPath);
        if (fs.existsSync(abs)) {
          fileBuf = await fs.promises.readFile(abs);
        }
      } catch {
        fileBuf = null;
      }
    }
    if (!fileBuf && file.telegramFileId) {
      fileBuf = await fetchFromTelegramFileId(file.telegramFileId, file.telegramBotProfileId);
    }
    if (!fileBuf) {
      fileBuf = Buffer.from(file.textContent || '', 'utf-8');
    }

    res.setHeader('Content-Type', file.mimeType || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`
    );
    res.send(fileBuf);
  });

  app.put('/api/files/:fileId', requireAuth, async (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    const file = store.files.find((f) => f.id === req.params.fileId);
    if (!file) {
      res.status(404).json({ error: 'Fayl topilmadi.' });
      return;
    }
    const task = store.tasks.find((t) => t.id === file.taskId);
    if (!task || !canViewTask(actor, task)) {
      res.status(403).json({ error: 'Faylni tahrirlashga ruxsat yo‘q.' });
      return;
    }
    if (task.status === 'approved' && !isDirectorOrAbove(actor)) {
      res.status(400).json({ error: 'Tasdiqlangan topshiriqdagi faylni tahrirlab bo‘lmaydi.' });
      return;
    }

    const nextName = sanitizeFileName(String(req.body?.name || file.name));
    const nextMime = clampString(req.body?.mimeType || file.mimeType, 120);
    const nextKind = (req.body?.editorKind || file.editorKind) as FileEditorKind;
    const rawText = String(req.body?.textContent || '');
    const cleanText =
      nextKind === 'document'
        ? sanitizeServerHtml(rawText).slice(0, 2 * 1024 * 1024)
        : rawText.slice(0, 2 * 1024 * 1024);
    const nextBase64 = String(req.body?.dataBase64 || '');

    let outBuffer: Buffer;
    if (nextBase64) {
      outBuffer = Buffer.from(nextBase64, 'base64');
    } else if (nextKind === 'document') {
      const docHtml = `<!doctype html><html lang="uz"><head><meta charset="utf-8" /></head><body>${cleanText}</body></html>`;
      outBuffer = Buffer.from('\uFEFF' + docHtml, 'utf-8');
    } else if (cleanText || nextKind === 'text' || nextName.toLowerCase().endsWith('.csv')) {
      outBuffer = Buffer.from(cleanText, 'utf-8');
    } else {
      // Metadata-only rename on PDF/binary
      const absExisting = file.localRelPath ? resolveSafeUploadPath(file.localRelPath) : '';
      outBuffer =
        absExisting && fs.existsSync(absExisting)
          ? await fs.promises.readFile(absExisting)
          : Buffer.alloc(0);
    }

    if (outBuffer.byteLength > MAX_UPLOAD_BYTES) {
      res.status(400).json({ error: 'Tahrirlangan fayl hajmi 20 MB dan oshib ketdi.' });
      return;
    }

    const taskUploadDir = path.resolve(UPLOAD_ROOT, task.id);
    fs.mkdirSync(taskUploadDir, { recursive: true });
    const nextRelPath = path.join(task.id, `${file.id}_${nextName}`);
    const absNext = resolveSafeUploadPath(nextRelPath);
    if (outBuffer.byteLength > 0) {
      await fs.promises.writeFile(absNext, outBuffer);
    }

    if (file.localRelPath && file.localRelPath !== nextRelPath) {
      try {
        const oldAbs = resolveSafeUploadPath(file.localRelPath);
        if (fs.existsSync(oldAbs)) fs.unlinkSync(oldAbs);
      } catch {
        // Ignore cleanup failure
      }
    }

    const now = Date.now();
    file.name = nextName;
    file.mimeType = nextMime;
    file.editorKind = nextKind;
    file.textContent = cleanText;
    file.localRelPath = nextRelPath;
    file.sizeBytes = outBuffer.byteLength || file.sizeBytes;
    file.version += 1;
    file.lastEditedById = actor.uid;
    file.lastEditedByName = actor.displayName;
    file.updatedAt = now;

    if (outBuffer.byteLength > 0) {
      const tgResult = await sendFileToTelegramChannel({
        buffer: outBuffer,
        fileName: nextName,
        mimeType: nextMime,
        task,
        actor,
        category: file.category,
        version: file.version,
        expiresAt: file.expiresAt,
      });
      if (tgResult.archived) {
        file.telegramArchived = true;
        file.telegramMessageId = tgResult.messageId;
        file.telegramFileId = tgResult.fileId;
        file.telegramBotProfileId = tgResult.profileId;
        file.telegramError = undefined;
      } else if (tgResult.error) {
        file.telegramError = tgResult.error;
      }
    }

    store.events.push({
      id: generateId('ev_'),
      taskId: task.id,
      actorId: actor.uid,
      actorName: actor.displayName,
      action: 'file_edited',
      note: `"${nextName}" fayli tahrirlandi (v${file.version})`,
      createdAt: now,
    });

    await persistStore();
    res.json({ file });
  });

  app.delete('/api/files/:fileId', requireAuth, async (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    const idx = store.files.findIndex((f) => f.id === req.params.fileId);
    if (idx === -1) {
      res.status(404).json({ error: 'Fayl topilmadi.' });
      return;
    }
    const file = store.files[idx];
    const task = store.tasks.find((t) => t.id === file.taskId);
    if (!task) {
      res.status(404).json({ error: 'Topshiriq topilmadi.' });
      return;
    }

    const canDelete =
      isDirectorOrAbove(actor) ||
      task.assignerId === actor.uid ||
      (file.uploadedById === actor.uid && file.category === 'result' && task.status !== 'approved');

    if (!canDelete) {
      res.status(403).json({ error: "Faylni o'chirishga ruxsat yo'q." });
      return;
    }

    store.files.splice(idx, 1);
    if (file.localRelPath) {
      try {
        const abs = resolveSafeUploadPath(file.localRelPath);
        if (fs.existsSync(abs)) fs.unlinkSync(abs);
      } catch {
        // Ignore cleanup failure
      }
    }

    await persistStore();
    res.json({ ok: true });
  });

  // --- Super Admin Telegram Bot & Channel Management Routes ---
  function buildTelegramStatusPayload() {
    const tg = getTelegramConfig();
    const envRaw = getEnvTelegramRaw();
    const now = Date.now();
    const activeFiles = store.files.filter((f) => f.expiresAt > now);
    const archivedFiles = activeFiles.filter((f) => f.telegramArchived).length;
    const pendingFiles = activeFiles.filter((f) => !f.telegramArchived).length;
    const failedFiles = activeFiles.filter((f) => !f.telegramArchived && Boolean(f.telegramError)).length;
    const sentMessagesCount = store.telegramLogs.filter((l) => l.status === 'success').length;
    const errorCount = store.telegramLogs.filter((l) => l.status === 'error').length;

    return {
      settings: store.telegramSettings,
      activeSource: tg.source,
      activeProfileId: tg.profileId || null,
      activeLabel: tg.label,
      activeChannelId: tg.channelId,
      activeBotUsername: tg.botUsername || '',
      configured: tg.configured,
      envConfigured: Boolean(envRaw.token && envRaw.channelId),
      envChannelId: envRaw.channelId,
      envTokenPreview: maskBotToken(envRaw.token),
      profiles: store.telegramProfiles.map(sanitizeTelegramProfile),
      stats: {
        totalActiveFiles: activeFiles.length,
        archivedFiles,
        pendingFiles,
        failedFiles,
        totalLogs: store.telegramLogs.length,
        sentMessagesCount,
        errorCount,
      },
      logs: store.telegramLogs.slice(0, 80),
    };
  }

  app.get('/api/telegram/status', requireAuth, (req: AuthedRequest, res) => {
    if (!isSuperAdmin(req.currentUser!)) {
      res.status(403).json({ error: 'Telegram boshqaruvi faqat Super Admin uchun ochiq.' });
      return;
    }
    res.json(buildTelegramStatusPayload());
  });

  app.put('/api/telegram/settings', requireAuth, async (req: AuthedRequest, res) => {
    if (!isSuperAdmin(req.currentUser!)) {
      res.status(403).json({ error: 'Telegram sozlamalarini faqat Super Admin o‘zgartira oladi.' });
      return;
    }

    const body = req.body || {};
    if (body.enabled !== undefined) {
      store.telegramSettings.enabled = Boolean(body.enabled);
    }
    if (body.autoSendFiles !== undefined) {
      store.telegramSettings.autoSendFiles = Boolean(body.autoSendFiles);
    }
    if (body.autoRetryPending !== undefined) {
      store.telegramSettings.autoRetryPending = Boolean(body.autoRetryPending);
    }

    await persistStore();
    res.json(buildTelegramStatusPayload());
  });

  app.post('/api/telegram/profiles', requireAuth, async (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (!isSuperAdmin(actor)) {
      res.status(403).json({ error: 'Yangi bot va kanalni faqat Super Admin biriktira oladi.' });
      return;
    }

    const label = clampString(req.body?.label, 80) || 'Yangi Telegram kanal';
    const botToken = String(req.body?.botToken || '').trim();
    const channelId = String(req.body?.channelId || '').trim();
    const activate = req.body?.activate !== false;

    if (!isValidBotToken(botToken)) {
      res.status(400).json({
        error: "Bot token formati noto'g'ri (masalan: 1234567890:AAF... ko'rinishida bo'lishi kerak).",
      });
      return;
    }
    if (!isValidChannelId(channelId)) {
      res.status(400).json({
        error: "Kanal ID noto'g'ri (-100... raqamli ID yoki @kanal_nomi kiriting).",
      });
      return;
    }

    const verification = await verifyTelegramBotAndChannel(botToken, channelId);
    const now = Date.now();

    if (activate) {
      for (const p of store.telegramProfiles) {
        p.isActive = false;
      }
    }

    const profile: StoredTelegramProfile = {
      id: generateId('tgp_'),
      label,
      botToken,
      botId: verification.botId,
      botUsername: verification.botUsername,
      botName: verification.botName,
      channelId,
      channelTitle: verification.channelTitle,
      channelUsername: verification.channelUsername,
      channelType: verification.channelType,
      isAdminInChannel: verification.isAdminInChannel,
      canPostMessages: verification.canPostMessages,
      lastStatus: verification.lastStatus,
      lastError: verification.lastError,
      lastCheckedAt: now,
      isActive: activate,
      createdById: actor.uid,
      createdAt: now,
      updatedAt: now,
    };

    store.telegramProfiles.unshift(profile);
    appendTelegramLog({
      kind: 'health_check',
      status: verification.lastStatus === 'connected' ? 'success' : 'error',
      title: `Yangi bot va kanal ulandi: ${label}`,
      detail: `@${verification.botUsername || 'bot'} -> ${verification.channelTitle || channelId}`,
      actorName: actor.displayName,
      channelId,
      botUsername: verification.botUsername,
      error: verification.lastError,
    });

    await persistStore();
    res.status(201).json({
      profile: sanitizeTelegramProfile(profile),
      status: buildTelegramStatusPayload(),
    });
  });

  app.put('/api/telegram/profiles/:id', requireAuth, async (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (!isSuperAdmin(actor)) {
      res.status(403).json({ error: 'Faqat Super Admin tahrirlay oladi.' });
      return;
    }

    const profile = store.telegramProfiles.find((p) => p.id === req.params.id);
    if (!profile) {
      res.status(404).json({ error: 'Bot va kanal profili topilmadi.' });
      return;
    }

    const label = clampString(req.body?.label, 80) || profile.label;
    const nextTokenRaw = String(req.body?.botToken || '').trim();
    const nextToken = nextTokenRaw || profile.botToken;
    const nextChannelId = String(req.body?.channelId || profile.channelId).trim();

    if (!isValidBotToken(nextToken)) {
      res.status(400).json({ error: "Bot token formati noto'g'ri." });
      return;
    }
    if (!isValidChannelId(nextChannelId)) {
      res.status(400).json({ error: "Kanal ID formati noto'g'ri." });
      return;
    }

    const verification = await verifyTelegramBotAndChannel(nextToken, nextChannelId);
    const now = Date.now();

    if (req.body?.activate === true) {
      for (const p of store.telegramProfiles) {
        p.isActive = false;
      }
      profile.isActive = true;
    }

    profile.label = label;
    profile.botToken = nextToken;
    profile.channelId = nextChannelId;
    profile.botId = verification.botId;
    profile.botUsername = verification.botUsername;
    profile.botName = verification.botName;
    profile.channelTitle = verification.channelTitle;
    profile.channelUsername = verification.channelUsername;
    profile.channelType = verification.channelType;
    profile.isAdminInChannel = verification.isAdminInChannel;
    profile.canPostMessages = verification.canPostMessages;
    profile.lastStatus = verification.lastStatus;
    profile.lastError = verification.lastError;
    profile.lastCheckedAt = now;
    profile.updatedAt = now;

    appendTelegramLog({
      kind: 'health_check',
      status: verification.lastStatus === 'connected' ? 'success' : 'error',
      title: `Bot/kanal yangilandi: ${label}`,
      detail: `@${verification.botUsername || 'bot'} -> ${verification.channelTitle || nextChannelId}`,
      actorName: actor.displayName,
      channelId: nextChannelId,
      botUsername: verification.botUsername,
      error: verification.lastError,
    });

    await persistStore();
    res.json({
      profile: sanitizeTelegramProfile(profile),
      status: buildTelegramStatusPayload(),
    });
  });

  app.post('/api/telegram/profiles/:id/activate', requireAuth, async (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (!isSuperAdmin(actor)) {
      res.status(403).json({ error: 'Faqat Super Admin faol kanalni almashtira oladi.' });
      return;
    }

    if (req.params.id === 'env') {
      for (const p of store.telegramProfiles) {
        p.isActive = false;
      }
      await persistStore();
      res.json(buildTelegramStatusPayload());
      return;
    }

    const profile = store.telegramProfiles.find((p) => p.id === req.params.id);
    if (!profile) {
      res.status(404).json({ error: 'Bot va kanal profili topilmadi.' });
      return;
    }

    for (const p of store.telegramProfiles) {
      p.isActive = p.id === profile.id;
    }

    const verification = await verifyTelegramBotAndChannel(profile.botToken, profile.channelId);
    profile.botId = verification.botId;
    profile.botUsername = verification.botUsername;
    profile.botName = verification.botName;
    profile.channelTitle = verification.channelTitle;
    profile.channelUsername = verification.channelUsername;
    profile.channelType = verification.channelType;
    profile.isAdminInChannel = verification.isAdminInChannel;
    profile.canPostMessages = verification.canPostMessages;
    profile.lastStatus = verification.lastStatus;
    profile.lastError = verification.lastError;
    profile.lastCheckedAt = Date.now();

    await persistStore();
    res.json(buildTelegramStatusPayload());
  });

  app.post('/api/telegram/profiles/:id/check', requireAuth, async (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (!isSuperAdmin(actor)) {
      res.status(403).json({ error: 'Faqat Super Admin holatni tekshira oladi.' });
      return;
    }

    if (req.params.id === 'env') {
      const env = getEnvTelegramRaw();
      if (!env.token || !env.channelId) {
        res.status(400).json({ error: '.env ichida Telegram sozlamalari mavjud emas.' });
        return;
      }
      const verification = await verifyTelegramBotAndChannel(env.token, env.channelId);
      appendTelegramLog({
        kind: 'health_check',
        status: verification.lastStatus === 'connected' ? 'success' : 'error',
        title: '.env Bot va Kanal holati tekshirildi',
        detail: `@${verification.botUsername || 'bot'} -> ${verification.channelTitle || env.channelId}`,
        actorName: actor.displayName,
        channelId: env.channelId,
        botUsername: verification.botUsername,
        error: verification.lastError,
      });
      await persistStore();
      res.json({ verification, status: buildTelegramStatusPayload() });
      return;
    }

    const profile = store.telegramProfiles.find((p) => p.id === req.params.id);
    if (!profile) {
      res.status(404).json({ error: 'Bot va kanal profili topilmadi.' });
      return;
    }

    const verification = await verifyTelegramBotAndChannel(profile.botToken, profile.channelId);
    const now = Date.now();
    profile.botId = verification.botId;
    profile.botUsername = verification.botUsername;
    profile.botName = verification.botName;
    profile.channelTitle = verification.channelTitle;
    profile.channelUsername = verification.channelUsername;
    profile.channelType = verification.channelType;
    profile.isAdminInChannel = verification.isAdminInChannel;
    profile.canPostMessages = verification.canPostMessages;
    profile.lastStatus = verification.lastStatus;
    profile.lastError = verification.lastError;
    profile.lastCheckedAt = now;
    profile.updatedAt = now;

    appendTelegramLog({
      kind: 'health_check',
      status: verification.lastStatus === 'connected' ? 'success' : 'error',
      title: `Holat tekshirildi: ${profile.label}`,
      detail: `@${verification.botUsername || 'bot'} -> ${verification.channelTitle || profile.channelId}`,
      actorName: actor.displayName,
      channelId: profile.channelId,
      botUsername: verification.botUsername,
      error: verification.lastError,
    });

    await persistStore();
    res.json({ verification, status: buildTelegramStatusPayload() });
  });

  app.delete('/api/telegram/profiles/:id', requireAuth, async (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (!isSuperAdmin(actor)) {
      res.status(403).json({ error: "Faqat Super Admin o'chira oladi." });
      return;
    }

    const idx = store.telegramProfiles.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Profil topilmadi.' });
      return;
    }

    const [removed] = store.telegramProfiles.splice(idx, 1);
    if (removed.isActive && store.telegramProfiles.length > 0 && !getEnvTelegramRaw().token) {
      store.telegramProfiles[0].isActive = true;
    }

    await persistStore();
    res.json(buildTelegramStatusPayload());
  });

  app.post('/api/telegram/test', requireAuth, async (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (!isSuperAdmin(actor)) {
      res.status(403).json({ error: 'Test xabarini faqat Super Admin yubora oladi.' });
      return;
    }

    const profileId = req.body?.profileId ? String(req.body.profileId) : '';
    let token = '';
    let channelId = '';
    let label = '';
    let botUsername = '';

    if (profileId && profileId !== 'active' && profileId !== 'env') {
      const p = store.telegramProfiles.find((x) => x.id === profileId);
      if (!p) {
        res.status(404).json({ error: 'Profil topilmadi.' });
        return;
      }
      token = p.botToken;
      channelId = p.channelId;
      label = p.label;
      botUsername = p.botUsername || '';
    } else if (profileId === 'env') {
      const env = getEnvTelegramRaw();
      token = env.token;
      channelId = env.channelId;
      label = ".env sozlamalari";
    } else {
      const tg = getTelegramConfig();
      token = tg.token;
      channelId = tg.channelId;
      label = tg.label || 'Faol kanal';
      botUsername = tg.botUsername || '';
    }

    if (!token || !channelId) {
      res.status(400).json({ error: 'Faol Telegram bot yoki kanal biriktirilmagan.' });
      return;
    }

    const result = await sendTelegramTestMessage({
      token,
      channelId,
      actorName: actor.displayName,
      label,
      botUsername,
    });
    await persistStore();
    if (!result.ok) {
      res.status(400).json({ error: result.error || 'Test xabarini yuborib bo‘lmadi.', status: buildTelegramStatusPayload() });
      return;
    }
    res.json({ ok: true, messageId: result.messageId, status: buildTelegramStatusPayload() });
  });

  app.post('/api/telegram/sync-pending', requireAuth, async (req: AuthedRequest, res) => {
    const actor = req.currentUser!;
    if (!isSuperAdmin(actor)) {
      res.status(403).json({ error: 'Fayllarni sinxronlash faqat Super Admin uchun.' });
      return;
    }

    const tg = getTelegramConfig();
    if (!tg.enabled || !tg.token || !tg.channelId) {
      res.status(400).json({ error: 'Telegram bot va kanal ulanmagan yoki o‘chirilgan.' });
      return;
    }

    const result = await syncPendingFilesToTelegram(actor);
    res.json({ ...result, status: buildTelegramStatusPayload() });
  });

  app.delete('/api/telegram/logs', requireAuth, async (req: AuthedRequest, res) => {
    if (!isSuperAdmin(req.currentUser!)) {
      res.status(403).json({ error: "Faqat Super Admin jurnalni tozalay oladi." });
      return;
    }
    store.telegramLogs = [];
    await persistStore();
    res.json(buildTelegramStatusPayload());
  });

  // Catch unmatched /api/* routes and API errors as JSON before SPA fallback
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: "API yo'nalishi topilmadi." });
  });

  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api/')) {
      const message = err instanceof Error ? err.message : 'Server xatoligi.';
      if (!res.headersSent) {
        res.status(500).json({ error: message });
      }
      return;
    }
    next(err);
  });

  // --- Frontend Serving (Vite Dev Middleware or Production Dist) ---
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`IjroNazorat server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});

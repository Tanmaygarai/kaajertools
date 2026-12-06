import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import multer from 'multer';

const FIREBASE_PROJECT_ID = 'kaajertools';
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

export const MAX_FILES_PER_TRANSFER = 10;
export const MAX_FILE_BYTES = 20 * 1024 * 1024; // 20 MB per file (Telegram Bot API limit)
export const MAX_TOTAL_BYTES = 45 * 1024 * 1024; // 45 MB per batch

const ephemeralFallbackSecret = crypto.randomBytes(32);

export type HttpReq = IncomingMessage & {
  body?: unknown;
  ip?: string;
  files?: Express.Multer.File[] | Record<string, Express.Multer.File[]>;
};

export type HttpRes = ServerResponse;

export function sendJson(res: HttpRes, status: number, payload: Record<string, unknown>): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req: HttpReq): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > 256 * 1024) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        resolve(parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', reject);
  });
}

function getTelegramToken(): string {
  return (process.env.TELEGRAM_BOT_TOKEN || '').trim();
}

function getEncryptionKey(): Buffer {
  const explicit = (process.env.SHOP_TOKEN_SECRET || '').trim();
  if (explicit.length >= 16) {
    return crypto.createHash('sha256').update(explicit).digest();
  }
  const botToken = getTelegramToken();
  if (botToken) {
    return crypto
      .createHash('sha256')
      .update(`kaajer-shop-routing:${botToken}`)
      .digest();
  }
  return ephemeralFallbackSecret;
}

function isValidShopId(val: unknown): val is string {
  return typeof val === 'string' && /^[a-zA-Z0-9_-]{3,40}$/.test(val);
}

function isValidChatId(val: unknown): val is string {
  return typeof val === 'string' && /^-?\d{5,20}$/.test(val.trim());
}

interface RoutingPayload {
  shopId: string;
  chatId: string;
  ownerUid: string;
  ts: number;
}

function encryptRoutingToken(payload: RoutingPayload): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plain = Buffer.from(JSON.stringify(payload), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

function decryptRoutingToken(token: string): RoutingPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 4 || parts[0] !== 'v1') return null;
    const iv = Buffer.from(parts[1], 'base64url');
    const tag = Buffer.from(parts[2], 'base64url');
    const data = Buffer.from(parts[3], 'base64url');
    if (iv.length !== 12 || tag.length !== 16) return null;

    const decipher = crypto.createDecipheriv('aes-256-gcm', getEncryptionKey(), iv);
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
    const parsed = JSON.parse(plain) as Partial<RoutingPayload>;
    if (
      !isValidShopId(parsed.shopId) ||
      !isValidChatId(parsed.chatId) ||
      typeof parsed.ownerUid !== 'string' ||
      parsed.ownerUid.length < 1
    ) {
      return null;
    }
    return {
      shopId: parsed.shopId,
      chatId: parsed.chatId.trim(),
      ownerUid: parsed.ownerUid,
      ts: typeof parsed.ts === 'number' ? parsed.ts : 0,
    };
  } catch {
    return null;
  }
}

// ====================================
// Firebase ID Token Verifier (Zero IAM)
// ====================================
let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const res = await fetch(GOOGLE_CERTS_URL, {
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    throw new Error('Failed to fetch Google public keys');
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.min(Math.max(Number(maxAgeMatch[1]), 60), 86400) : 3600;
  cachedCerts = (await res.json()) as Record<string, string>;
  certsExpiresAt = now + maxAgeSec * 1000;
  return cachedCerts;
}

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
}

async function verifyFirebaseIdToken(req: HttpReq): Promise<VerifiedFirebaseUser> {
  const rawAuth = req.headers.authorization;
  const authHeader = Array.isArray(rawAuth) ? rawAuth[0] || '' : rawAuth || '';
  if (!authHeader.startsWith('Bearer ')) {
    throw new Error('UNAUTHORIZED');
  }
  const jwt = authHeader.slice(7).trim();
  const segments = jwt.split('.');
  if (segments.length !== 3) {
    throw new Error('UNAUTHORIZED');
  }

  const [headerB64, payloadB64, sigB64] = segments;
  const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('UNAUTHORIZED');
  }

  const certs = await getGooglePublicCerts();
  let pem = certs[header.kid];
  if (!pem) {
    certsExpiresAt = 0;
    const fresh = await getGooglePublicCerts();
    pem = fresh[header.kid];
  }
  if (!pem) {
    throw new Error('UNAUTHORIZED');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const validSig = verifier.verify(pem, Buffer.from(sigB64, 'base64url'));
  if (!validSig) {
    throw new Error('UNAUTHORIZED');
  }

  const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  };
  const nowSec = Math.floor(Date.now() / 1000);
  if (
    payload.aud !== FIREBASE_PROJECT_ID ||
    payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}` ||
    typeof payload.sub !== 'string' ||
    payload.sub.length < 1 ||
    payload.sub.length > 128 ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec ||
    typeof payload.iat !== 'number' ||
    payload.iat > nowSec + 300 ||
    payload.email_verified !== true ||
    typeof payload.email !== 'string'
  ) {
    throw new Error('UNAUTHORIZED');
  }

  return {
    uid: payload.sub,
    email: payload.email.toLowerCase(),
  };
}

// =========================
// Sliding-window Rate Limit
// =========================
const rateBuckets = new Map<string, number[]>();

function isRateLimited(bucketKey: string, maxHits: number, windowMs: number): boolean {
  const now = Date.now();
  if (rateBuckets.size > 5000) {
    rateBuckets.clear();
  }
  const history = (rateBuckets.get(bucketKey) || []).filter((ts) => now - ts < windowMs);
  if (history.length >= maxHits) {
    rateBuckets.set(bucketKey, history);
    return true;
  }
  history.push(now);
  rateBuckets.set(bucketKey, history);
  return false;
}

function getClientIp(req: HttpReq): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded.length > 0) {
    return forwarded[0].split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

// ====================
// Telegram API Helpers
// ====================
interface TelegramApiResponse<T> {
  ok: boolean;
  result?: T;
  description?: string;
}

interface TelegramUser {
  id: number;
  is_bot: boolean;
  username?: string;
  first_name?: string;
}

interface TelegramUpdate {
  update_id: number;
  message?: {
    message_id: number;
    text?: string;
    date?: number;
    chat: {
      id: number;
      type: string;
      title?: string;
      username?: string;
      first_name?: string;
      last_name?: string;
    };
  };
}

let cachedBotInfo: { username: string; checkedAt: number } | null = null;

async function callTelegramJson<T>(
  token: string,
  method: 'getMe' | 'getUpdates' | 'sendMessage',
  body?: Record<string, unknown>
): Promise<TelegramApiResponse<T>> {
  const url = `https://api.telegram.org/bot${token}/${method}`;
  const res = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  return (await res.json()) as TelegramApiResponse<T>;
}

async function getBotUsernameCached(token: string): Promise<string> {
  if (!token) return '';
  const now = Date.now();
  if (cachedBotInfo && now - cachedBotInfo.checkedAt < 5 * 60 * 1000) {
    return cachedBotInfo.username;
  }
  try {
    const info = await callTelegramJson<TelegramUser>(token, 'getMe');
    if (info.ok && info.result?.username) {
      cachedBotInfo = { username: info.result.username, checkedAt: now };
      return info.result.username;
    }
  } catch {
    // ignore transient lookup failure
  }
  return '';
}

function sanitizeFilename(rawName: string, index: number): string {
  const base = path.basename(rawName || `file_${index + 1}`)
    .replace(/[\r\n\t\0/\\]+/g, '_')
    .trim();
  if (!base) return `file_${index + 1}`;
  return base.slice(0, 140);
}

const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    files: MAX_FILES_PER_TRANSFER,
    fileSize: MAX_FILE_BYTES,
    fields: 12,
  },
}).array('files', MAX_FILES_PER_TRANSFER);

function runMulter(req: HttpReq, res: HttpRes): Promise<void> {
  return new Promise((resolve, reject) => {
    uploadMiddleware(req as never, res as never, (err: unknown) => {
      if (err) reject(err);
      else resolve();
    });
  });
}

// ====================
// Route Handlers
// ====================
export async function handlePublicConfig(_req: HttpReq, res: HttpRes): Promise<void> {
  const firebaseApiKey = (process.env.VITE_FIREBASE_API_KEY || '').trim();
  sendJson(res, 200, { firebaseApiKey });
}

export async function handleBotInfo(_req: HttpReq, res: HttpRes): Promise<void> {
  const token = getTelegramToken();
  if (!token) {
    sendJson(res, 200, { configured: false, botUsername: '' });
    return;
  }
  const botUsername = await getBotUsernameCached(token);
  sendJson(res, 200, {
    configured: Boolean(botUsername),
    botUsername,
  });
}

export async function handleDetectTelegram(req: HttpReq, res: HttpRes): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED', message: 'Method not allowed' });
    return;
  }

  const token = getTelegramToken();
  if (!token) {
    sendJson(res, 503, {
      error: 'TELEGRAM_BOT_TOKEN_NOT_CONFIGURED',
      message: 'সার্ভারে TELEGRAM_BOT_TOKEN এখনো সেট করা হয়নি।',
    });
    return;
  }

  let authUser: VerifiedFirebaseUser;
  try {
    authUser = await verifyFirebaseIdToken(req);
  } catch {
    sendJson(res, 401, { error: 'UNAUTHORIZED', message: 'আগে Google দিয়ে সাইন-ইন করুন।' });
    return;
  }

  if (isRateLimited(`detect:${authUser.uid}`, 20, 5 * 60 * 1000)) {
    sendJson(res, 429, {
      error: 'RATE_LIMITED',
      message: 'কিছুক্ষণ পর আবার চেষ্টা করুন।',
    });
    return;
  }

  const body = await readJsonBody(req);
  const shopId = body.shopId;
  if (!isValidShopId(shopId)) {
    sendJson(res, 400, { error: 'INVALID_SHOP_ID', message: 'সঠিক Shop ID দিন।' });
    return;
  }

  try {
    const updatesRes = await callTelegramJson<TelegramUpdate[]>(token, 'getUpdates', {
      limit: 40,
      allowed_updates: ['message'],
    });
    if (!updatesRes.ok || !Array.isArray(updatesRes.result)) {
      sendJson(res, 502, {
        error: 'TELEGRAM_UPDATES_FAILED',
        message: 'Telegram থেকে আপডেট আনা যায়নি। অনুগ্রহ করে বট টোকেন যাচাই করুন।',
      });
      return;
    }

    const updates = [...updatesRes.result].reverse();
    const targetStart = `/start ${shopId}`.toLowerCase();

    const exactMatch = updates.find((u) => {
      const txt = (u.message?.text || '').trim().toLowerCase();
      return txt === targetStart && u.message?.chat?.id !== undefined;
    });

    const fallbackStart =
      exactMatch ||
      updates.find((u) => {
        const txt = (u.message?.text || '').trim().toLowerCase();
        return (
          u.message?.chat?.type === 'private' &&
          txt.startsWith('/start') &&
          u.message?.chat?.id !== undefined
        );
      });

    if (!fallbackStart?.message?.chat) {
      sendJson(res, 200, {
        found: false,
        message:
          'Telegram-এ বট খুলে Start বাটনে চাপ দিন অথবা মেসেজ পাঠান, তারপর আবার Detect ক্লিক করুন।',
      });
      return;
    }

    const chat = fallbackStart.message.chat;
    const displayName =
      chat.title ||
      [chat.first_name, chat.last_name].filter(Boolean).join(' ').trim() ||
      (chat.username ? `@${chat.username}` : 'Telegram User');

    sendJson(res, 200, {
      found: true,
      chatId: String(chat.id),
      displayName,
      matchedExact: Boolean(exactMatch),
    });
  } catch {
    sendJson(res, 502, {
      error: 'TELEGRAM_ERROR',
      message: 'Telegram সার্ভারের সাথে সংযোগ করা যায়নি।',
    });
  }
}

export async function handleTestTelegram(req: HttpReq, res: HttpRes): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED', message: 'Method not allowed' });
    return;
  }

  const token = getTelegramToken();
  if (!token) {
    sendJson(res, 503, {
      error: 'TELEGRAM_BOT_TOKEN_NOT_CONFIGURED',
      message: 'সার্ভারে TELEGRAM_BOT_TOKEN সেট করা হয়নি।',
    });
    return;
  }

  let authUser: VerifiedFirebaseUser;
  try {
    authUser = await verifyFirebaseIdToken(req);
  } catch {
    sendJson(res, 401, { error: 'UNAUTHORIZED', message: 'সাইন-ইন প্রয়োজন।' });
    return;
  }

  if (isRateLimited(`test:${authUser.uid}`, 10, 5 * 60 * 1000)) {
    sendJson(res, 429, {
      error: 'RATE_LIMITED',
      message: 'অনেকগুলো টেস্ট মেসেজ পাঠানো হয়েছে, একটু পর চেষ্টা করুন।',
    });
    return;
  }

  const body = await readJsonBody(req);
  const chatId = body.chatId;
  const shopName = body.shopName;

  if (!isValidChatId(chatId)) {
    sendJson(res, 400, {
      error: 'INVALID_CHAT_ID',
      message: 'সঠিক সংখ্যাসূচক Telegram Chat ID দিন।',
    });
    return;
  }

  const safeShopName =
    typeof shopName === 'string' && shopName.trim().length > 0
      ? shopName.trim().slice(0, 100)
      : 'আপনার দোকান';

  try {
    const sendRes = await callTelegramJson(token, 'sendMessage', {
      chat_id: chatId.trim(),
      text: `✅ Kaajer Tools Shop QR যুক্ত হয়েছে!\nদোকান: ${safeShopName}\nএখন আপনার দোকানের QR স্ক্যান করে কাস্টমাররা ফটো, PDF ও ডকুমেন্ট পাঠাতে পারবে।`,
    });
    if (!sendRes.ok) {
      sendJson(res, 400, {
        error: 'TELEGRAM_SEND_FAILED',
        message:
          'মেসেজ পাঠানো যায়নি। আপনি আগে Telegram-এ গিয়ে বটে Start চাপ দিয়েছেন কিনা নিশ্চিত করুন।',
      });
      return;
    }
    sendJson(res, 200, { ok: true });
  } catch {
    sendJson(res, 502, {
      error: 'TELEGRAM_ERROR',
      message: 'Telegram-এ টেস্ট মেসেজ পাঠানো যায়নি।',
    });
  }
}

export async function handleSealToken(req: HttpReq, res: HttpRes): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED', message: 'Method not allowed' });
    return;
  }

  const token = getTelegramToken();
  if (!token) {
    sendJson(res, 503, {
      error: 'TELEGRAM_BOT_TOKEN_NOT_CONFIGURED',
      message: 'সার্ভারে TELEGRAM_BOT_TOKEN সেট করা হয়নি।',
    });
    return;
  }

  let authUser: VerifiedFirebaseUser;
  try {
    authUser = await verifyFirebaseIdToken(req);
  } catch {
    sendJson(res, 401, { error: 'UNAUTHORIZED', message: 'সাইন-ইন প্রয়োজন।' });
    return;
  }

  const body = await readJsonBody(req);
  const shopId = body.shopId;
  const chatId = body.chatId;

  if (!isValidShopId(shopId)) {
    sendJson(res, 400, { error: 'INVALID_SHOP_ID', message: 'সঠিক Shop ID দিন।' });
    return;
  }
  if (!isValidChatId(chatId)) {
    sendJson(res, 400, {
      error: 'INVALID_CHAT_ID',
      message: 'সঠিক Telegram Chat ID দিন।',
    });
    return;
  }

  const routingToken = encryptRoutingToken({
    shopId,
    chatId: chatId.trim(),
    ownerUid: authUser.uid,
    ts: Date.now(),
  });
  const botUsername = await getBotUsernameCached(token);

  sendJson(res, 200, {
    routingToken,
    botUsername,
  });
}

export async function handleShopSend(req: HttpReq, res: HttpRes): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED', message: 'Method not allowed' });
    return;
  }

  const ip = getClientIp(req);
  if (isRateLimited(`send:${ip}`, 30, 10 * 60 * 1000)) {
    sendJson(res, 429, {
      error: 'RATE_LIMITED',
      message: 'অনেক দ্রুত ফাইল পাঠানো হয়েছে। কয়েক মিনিট পর চেষ্টা করুন।',
    });
    return;
  }

  try {
    await runMulter(req, res);
  } catch (err) {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        sendJson(res, 413, {
          error: 'FILE_TOO_LARGE',
          message: 'প্রতিটি ফাইল সর্বোচ্চ 20 MB পর্যন্ত হতে পারবে।',
        });
        return;
      }
      if (err.code === 'LIMIT_FILE_COUNT') {
        sendJson(res, 400, {
          error: 'TOO_MANY_FILES',
          message: 'একবারে সর্বোচ্চ ১০টি ফাইল পাঠানো যাবে।',
        });
        return;
      }
      sendJson(res, 400, { error: 'UPLOAD_ERROR', message: 'ফাইল আপলোড করা যায়নি।' });
      return;
    }
    sendJson(res, 500, { error: 'SERVER_ERROR', message: 'সার্ভারে সমস্যা হয়েছে।' });
    return;
  }

  const token = getTelegramToken();
  if (!token) {
    sendJson(res, 503, {
      error: 'TELEGRAM_BOT_TOKEN_NOT_CONFIGURED',
      message: 'দোকান রিসিভার সার্ভিস এখনো কনফিগার করা হয়নি।',
    });
    return;
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const shopId = body.shopId;
  const routingToken = body.routingToken;
  const shopName =
    typeof body.shopName === 'string' ? body.shopName.trim().slice(0, 100) : '';
  const customerName =
    typeof body.customerName === 'string' ? body.customerName.trim().slice(0, 80) : '';
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 300) : '';

  const batchIndex = Number(body.batchIndex) || 0;
  const batchTotal = Number(body.batchTotal) || 0;

  if (!isValidShopId(shopId)) {
    sendJson(res, 400, { error: 'INVALID_SHOP_ID', message: 'অবৈধ দোকান আইডি।' });
    return;
  }
  if (typeof routingToken !== 'string' || routingToken.length < 20) {
    sendJson(res, 400, {
      error: 'INVALID_ROUTING_TOKEN',
      message: 'দোকানের Telegram সংযোগ পাওয়া যায়নি।',
    });
    return;
  }
  if (customerName.length < 1) {
    sendJson(res, 400, {
      error: 'CUSTOMER_NAME_REQUIRED',
      message: 'দয়া করে আপনার নাম লিখুন।',
    });
    return;
  }

  const decoded = decryptRoutingToken(routingToken);
  if (!decoded || decoded.shopId !== shopId) {
    sendJson(res, 403, {
      error: 'INVALID_OR_EXPIRED_SHOP_TOKEN',
      message: 'দোকানের Telegram টোকেন যাচাই করা যায়নি। দোকানদারকে সেটিংস সেভ করতে বলুন।',
    });
    return;
  }

  const files = Array.isArray(req.files) ? req.files : [];
  if (files.length === 0) {
    sendJson(res, 400, {
      error: 'NO_FILES',
      message: 'অন্তত ১টি ফটো বা ডকুমেন্ট সিলেক্ট করুন।',
    });
    return;
  }

  const totalBytes = files.reduce((sum, f) => sum + f.size, 0);
  if (totalBytes > MAX_TOTAL_BYTES) {
    sendJson(res, 413, {
      error: 'BATCH_TOO_LARGE',
      message: 'সব ফাইল মিলিয়ে মোট সাইজ 45 MB-এর কম হতে হবে।',
    });
    return;
  }

  const displayTotalFiles = batchTotal > 1 ? batchTotal : files.length;
  const safeFileNames: string[] = [];
  const headerCaptionLines = [
    `📥 নতুন ফাইল এসেছে (${shopName || shopId})`,
    `👤 কাস্টমার: ${customerName}`,
    note ? `📝 নোট: ${note}` : '',
    `📎 মোট ফাইল: ${displayTotalFiles}টি`,
  ].filter(Boolean);
  const firstCaption = headerCaptionLines.join('\n').slice(0, 950);

  try {
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const safeName = sanitizeFilename(file.originalname, i);
      safeFileNames.push(safeName);

      const form = new FormData();
      form.append('chat_id', decoded.chatId);
      const blob = new Blob([new Uint8Array(file.buffer)], {
        type: file.mimetype || 'application/octet-stream',
      });
      form.append('document', blob, safeName);

      const overallIndex = batchTotal > 1 ? batchIndex : i;
      if (overallIndex === 0) {
        form.append('caption', firstCaption);
      } else {
        form.append('caption', `👤 ${customerName} • ফাইল ${overallIndex + 1}/${displayTotalFiles}`);
      }

      const tgRes = await fetch(`https://api.telegram.org/bot${token}/sendDocument`, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(45000),
      });
      const tgJson = (await tgRes.json()) as TelegramApiResponse<unknown>;
      if (!tgJson.ok) {
        sendJson(res, 502, {
          error: 'TELEGRAM_DELIVERY_FAILED',
          message:
            'Telegram-এ ফাইল পাঠানো যায়নি। দোকানদার বট ব্লক করেছেন কিনা বা ফাইল সাইজ 20 MB-এর বেশি কিনা দেখুন।',
        });
        return;
      }
    }

    sendJson(res, 200, {
      ok: true,
      sentCount: files.length,
      fileNames: safeFileNames,
      totalSizeKB: Math.max(1, Math.round(totalBytes / 1024)),
    });
  } catch {
    sendJson(res, 502, {
      error: 'TELEGRAM_DELIVERY_ERROR',
      message: 'ফাইল পাঠানোর সময় নেটওয়ার্ক সমস্যা হয়েছে। আবার চেষ্টা করুন।',
    });
  }
}

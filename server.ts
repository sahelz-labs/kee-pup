import 'dotenv/config';
import crypto from 'crypto';
import dns from 'dns/promises';
import fs from 'fs';
import net from 'net';
import os from 'os';
import path from 'path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { fileURLToPath } from 'url';
import * as webpush from 'web-push';
import { cert, getApps, initializeApp as initializeAdminApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import {
  getFirestore as getAdminFirestore,
  type Firestore,
  type Query,
  type QueryDocumentSnapshot,
} from 'firebase-admin/firestore';
import {
  DEFAULT_FREE_LIMITS,
  getBillingConfig,
  registerAdminAndBillingRoutes,
} from './server/adminAndBilling.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
let notifyMobileExpoPush:
  | ((uid: string, msg: { title: string; body: string; data?: Record<string, unknown> }) => Promise<number>)
  | null = null;

if (IS_PRODUCTION && !process.env.SUBSCRIPTION_SIGNING_SECRET) {
  console.warn(
    '[kee-pup] SUBSCRIPTION_SIGNING_SECRET is not set. A random key is used, so subscription signatures will not survive a restart.',
  );
}
const SUBSCRIPTION_SIGNING_KEY =
  process.env.SUBSCRIPTION_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
const firebaseWebConfig: { projectId: string; firestoreDatabaseId: string } = (() => {
  try {
    const raw = fs.readFileSync(firebaseConfigPath, 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string; firestoreDatabaseId?: string };
    return {
      projectId: parsed.projectId || '',
      firestoreDatabaseId: parsed.firestoreDatabaseId || '(default)',
    };
  } catch {
    return { projectId: '', firestoreDatabaseId: '(default)' };
  }
})();
const firebaseProjectId: string = firebaseWebConfig.projectId;

// Firebase Admin is used for durable server state (triggers, push subscriptions, VAPID keys)
// and for account deletion. Provide the service account JSON via FIREBASE_SERVICE_ACCOUNT_JSON.
const adminApp = (() => {
  const rawEnv = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!rawEnv) return null;
  try {
    let jsonText = rawEnv;
    // Strip accidental surrounding quotes if pasted with them
    if (
      (jsonText.startsWith("'") && jsonText.endsWith("'")) ||
      (jsonText.startsWith('"') && jsonText.endsWith('"'))
    ) {
      jsonText = jsonText.slice(1, -1).trim();
    }
    // Support base64-encoded service account JSON as well as raw JSON
    if (!jsonText.startsWith('{')) {
      const decoded = Buffer.from(jsonText, 'base64').toString('utf8').trim();
      if (decoded.startsWith('{')) {
        jsonText = decoded;
      }
    }
    const serviceAccount = JSON.parse(jsonText) as {
      project_id?: string;
      private_key?: string;
    };
    if (typeof serviceAccount.private_key === 'string') {
      serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
    }
    return (
      getApps()[0] ??
      initializeAdminApp({
        credential: cert(serviceAccount as Parameters<typeof cert>[0]),
        projectId: firebaseProjectId || serviceAccount.project_id,
      })
    );
  } catch (err) {
    console.error('[kee-pup] FIREBASE_SERVICE_ACCOUNT_JSON is invalid:', err);
    return null;
  }
})();
const adminDb: Firestore | null = adminApp
  ? getAdminFirestore(adminApp, firebaseWebConfig.firestoreDatabaseId)
  : null;

if (!adminDb) {
  console.warn(
    IS_PRODUCTION
      ? '[kee-pup] FIREBASE_SERVICE_ACCOUNT_JSON is missing: scheduled triggers and push subscriptions will NOT persist across restarts.'
      : '[kee-pup] No Firebase service account configured; using local temp files for server state (dev only).',
  );
}

const SERVER_STATE_COLLECTIONS = {
  triggers: 'server_triggers',
  pushSubs: 'server_push_subscriptions',
  occasionReminders: 'server_occasion_reminders',
  vapid: 'server_config',
} as const;

// Writes are serialized so concurrent saves cannot reorder.
let persistChain: Promise<void> = Promise.resolve();
const persistedSnapshots: Record<string, Map<string, string>> = {};

/**
 * Syncs an in-memory record map to a Firestore collection, writing only changed documents and
 * deleting removed ones. Falls back to a local JSON file when Firebase Admin is not configured.
 */
function persistCollection(
  name: string,
  data: Record<string, unknown>,
  fallbackFilePath: string,
): void {
  if (!adminDb) {
    try {
      fs.writeFileSync(fallbackFilePath, JSON.stringify(data, null, 2), 'utf8');
    } catch {
      // Non-fatal in read-only containers
    }
    return;
  }
  const db = adminDb;
  persistChain = persistChain
    .then(async () => {
      const previous = persistedSnapshots[name] ?? new Map<string, string>();
      const next = new Map<string, string>();
      const writes: Promise<unknown>[] = [];
      for (const [key, value] of Object.entries(data)) {
        const serialized = JSON.stringify(value);
        next.set(key, serialized);
        if (previous.get(key) !== serialized) {
          writes.push(db.collection(name).doc(encodeURIComponent(key)).set({ data: serialized, key }));
        }
      }
      for (const key of previous.keys()) {
        if (!next.has(key)) {
          writes.push(db.collection(name).doc(encodeURIComponent(key)).delete());
        }
      }
      await Promise.all(writes);
      persistedSnapshots[name] = next;
    })
    .catch((err) => {
      console.error(`[kee-pup] Failed to persist ${name}:`, err);
    });
}

async function loadCollection<T>(name: string, fallbackFilePath: string): Promise<Record<string, T>> {
  if (!adminDb) {
    try {
      if (fs.existsSync(fallbackFilePath)) {
        return JSON.parse(fs.readFileSync(fallbackFilePath, 'utf8')) as Record<string, T>;
      }
    } catch {
      // fall through to empty
    }
    return {};
  }
  try {
    const snap = await adminDb.collection(name).get();
    const result: Record<string, T> = {};
    const snapshot = new Map<string, string>();
    snap.forEach((docSnap: QueryDocumentSnapshot) => {
      const row = docSnap.data() as { data?: string; key?: string };
      if (!row.data || !row.key) return;
      result[row.key] = JSON.parse(row.data) as T;
      snapshot.set(row.key, row.data);
    });
    persistedSnapshots[name] = snapshot;
    return result;
  } catch (err) {
    console.error(`[kee-pup] Failed to load ${name}:`, err);
    return {};
  }
}

interface AuthedRequest extends Request {
  authUser?: {
    uid: string;
    email: string;
    emailVerified?: boolean;
  };
}

// Cached Google public X509 certificates for verifying Firebase Auth ID Tokens without Admin IAM
let cachedCerts: { certs: Record<string, string>; expiresAt: number } = {
  certs: {},
  expiresAt: 0,
};

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  if (Date.now() < cachedCerts.expiresAt && Object.keys(cachedCerts.certs).length > 0) {
    return cachedCerts.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
  );
  if (!resp.ok) {
    throw new Error('Unable to fetch Firebase verification certificates.');
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
  const certs = (await resp.json()) as Record<string, string>;
  cachedCerts = { certs, expiresAt: Date.now() + maxAgeMs };
  return certs;
}

function decodeBase64Url(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64');
}

async function verifyFirebaseIdToken(
  idToken: string,
): Promise<{ uid: string; email: string; emailVerified: boolean }> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Firebase authentication token.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(decodeBase64Url(headerB64).toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    email?: string;
    email_verified?: boolean;
  };

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token signing algorithm.');
  }
  const certs = await getFirebasePublicCerts();
  const cert = certs[header.kid];
  if (!cert) {
    throw new Error('Token signing key not found.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const isValidSig = verifier.verify(cert, decodeBase64Url(sigB64));
  if (!isValidSig) {
    throw new Error('Invalid Firebase token signature.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error('Firebase session token expired.');
  }
  if (firebaseProjectId) {
    if (payload.aud !== firebaseProjectId) {
      throw new Error('Token audience mismatch.');
    }
    if (payload.iss !== `https://securetoken.google.com/${firebaseProjectId}`) {
      throw new Error('Token issuer mismatch.');
    }
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Token subject missing.');
  }
  return {
    uid: payload.sub,
    email: payload.email || '',
    emailVerified: Boolean(payload.email_verified),
  };
}

async function requireFirebaseUser(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const token = authHeader.slice(7).trim();
    if (!token) {
      res.status(401).json({ error: 'Authentication token missing.' });
      return;
    }
    req.authUser = await verifyFirebaseIdToken(token);
    next();
  } catch (err) {
    res.status(401).json({
      error: err instanceof Error ? err.message : 'Invalid or expired authentication session.',
    });
  }
}

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    return (
      lower === '::1' ||
      lower.startsWith('fe80:') ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('::ffff:127.') ||
      lower.startsWith('::ffff:10.') ||
      lower.startsWith('::ffff:169.254.') ||
      lower.startsWith('::ffff:192.168.')
    );
  }
  return true;
}

async function validateSafeWebhookUrl(rawUrl: string): Promise<string> {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Webhook URL must be a valid URL.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Automation webhook URL must use HTTPS.');
  }
  const host = parsed.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('Webhook host cannot be a local or internal address.');
  }
  if (net.isIP(host) && isPrivateIp(host)) {
    throw new Error('Webhook IP address cannot be private or loopback.');
  }
  try {
    const lookup = await dns.lookup(host, { all: true });
    for (const entry of lookup) {
      if (isPrivateIp(entry.address)) {
        throw new Error('Webhook hostname resolves to a restricted private IP address.');
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('restricted')) {
      throw err;
    }
    throw new Error('Unable to resolve webhook hostname.');
  }
  return parsed.toString();
}

// --- Background Scheduled Trigger Store (persisted in OS tmp dir so triggers run while browser is closed) ---
interface ServerTriggerRecord {
  id: string;
  ownerId: string;
  category: string;
  contactId: string;
  contactName: string;
  recipientEmail: string;
  recipientPhone: string;
  recipientSocial: string;
  channel: string;
  subject: string;
  body: string;
  scheduledAtIso: string;
  scheduledUtcMs: number;
  isActive: boolean;
  repeatAnnually?: boolean;
  status: 'scheduled' | 'paused' | 'triggered' | 'delivered' | 'failed' | 'cancelled';
  deliveryMethod: string;
  deliveryNote: string;
  lastAttemptAtIso: string;
  deliveredAtIso: string;
  webhookUrl?: string;
}

const TRIGGERS_STORE_PATH = path.resolve(os.tmpdir(), 'keepup_scheduled_triggers.json');
let triggerStore: Record<string, ServerTriggerRecord> = {};

function saveTriggerStore() {
  persistCollection(SERVER_STATE_COLLECTIONS.triggers, triggerStore, TRIGGERS_STORE_PATH);
}

// --- Web Push (VAPID) Out-of-App Notification Engine ---
interface StoredPushSubscription {
  endpoint: string;
  expirationTime?: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
}

interface StoredOccasionReminder {
  id: string;
  ownerId: string;
  category: string;
  title: string;
  contactName: string;
  monthDay: string;
  reminderDaysBefore: number;
  lastNotifiedDateIso: string;
}

const VAPID_KEYS_PATH = path.resolve(os.tmpdir(), 'keepup_vapid_keys.json');
const PUSH_SUBS_PATH = path.resolve(os.tmpdir(), 'keepup_push_subscriptions.json');
const OCCASION_REMINDERS_PATH = path.resolve(os.tmpdir(), 'keepup_occasion_reminders.json');

async function resolveVapidKeys(): Promise<{ publicKey: string; privateKey: string }> {
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    return {
      publicKey: process.env.VAPID_PUBLIC_KEY,
      privateKey: process.env.VAPID_PRIVATE_KEY,
    };
  }
  if (adminDb) {
    try {
      const snap = await adminDb.collection(SERVER_STATE_COLLECTIONS.vapid).doc('vapid').get();
      const stored = snap.data() as { publicKey?: string; privateKey?: string } | undefined;
      if (stored?.publicKey && stored?.privateKey) {
        return { publicKey: stored.publicKey, privateKey: stored.privateKey };
      }
      const created = webpush.generateVAPIDKeys();
      await adminDb.collection(SERVER_STATE_COLLECTIONS.vapid).doc('vapid').set(created);
      return created;
    } catch (err) {
      console.error('[kee-pup] Failed to load/store VAPID keys in Firestore:', err);
    }
  }
  try {
    if (fs.existsSync(VAPID_KEYS_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(VAPID_KEYS_PATH, 'utf8')) as {
        publicKey?: string;
        privateKey?: string;
      };
      if (parsed.publicKey && parsed.privateKey) {
        return { publicKey: parsed.publicKey, privateKey: parsed.privateKey };
      }
    }
  } catch {
    // Regenerate below
  }
  const keys = webpush.generateVAPIDKeys();
  try {
    fs.writeFileSync(VAPID_KEYS_PATH, JSON.stringify(keys, null, 2), 'utf8');
  } catch {
    // Non-fatal in read-only containers
  }
  return keys;
}

let vapidKeys: { publicKey: string; privateKey: string } = { publicKey: '', privateKey: '' };

let pushSubsStore: Record<string, StoredPushSubscription[]> = {};
let occasionRemindersStore: Record<string, StoredOccasionReminder> = {};

function savePushSubsStore() {
  persistCollection(SERVER_STATE_COLLECTIONS.pushSubs, pushSubsStore, PUSH_SUBS_PATH);
}

function saveOccasionRemindersStore() {
  persistCollection(
    SERVER_STATE_COLLECTIONS.occasionReminders,
    occasionRemindersStore,
    OCCASION_REMINDERS_PATH,
  );
}

/** Loads all durable server state and configures web push. Must complete before listening. */
async function initServerState(): Promise<void> {
  [triggerStore, pushSubsStore, occasionRemindersStore] = await Promise.all([
    loadCollection<ServerTriggerRecord>(SERVER_STATE_COLLECTIONS.triggers, TRIGGERS_STORE_PATH),
    loadCollection<StoredPushSubscription[]>(SERVER_STATE_COLLECTIONS.pushSubs, PUSH_SUBS_PATH),
    loadCollection<StoredOccasionReminder>(
      SERVER_STATE_COLLECTIONS.occasionReminders,
      OCCASION_REMINDERS_PATH,
    ),
  ]);
  vapidKeys = await resolveVapidKeys();
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:notifications@keepup.app',
    vapidKeys.publicKey,
    vapidKeys.privateKey,
  );
}

async function sendPushToUser(
  uid: string,
  payload: { title: string; body: string; url?: string; tag?: string },
): Promise<{ sent: number; failed: number }> {
  const subs = pushSubsStore[uid] || [];
  if (subs.length === 0) return { sent: 0, failed: 0 };

  let sent = 0;
  let failed = 0;
  const surviving: StoredPushSubscription[] = [];

  for (const sub of subs) {
    try {
      await webpush.sendNotification(sub, JSON.stringify(payload));
      sent += 1;
      surviving.push(sub);
    } catch (err: unknown) {
      failed += 1;
      const statusCode = (err as { statusCode?: number })?.statusCode;
      // Prune permanently expired/unsubscribed endpoints (404 / 410)
      if (statusCode !== 404 && statusCode !== 410) {
        surviving.push(sub);
      }
    }
  }

  if (surviving.length !== subs.length) {
    pushSubsStore[uid] = surviving;
    savePushSubsStore();
  }
  return { sent, failed };
}

function getDaysUntilMonthDay(monthDay: string): number {
  const [mmStr, ddStr] = monthDay.split('-');
  const mm = Number(mmStr);
  const dd = Number(ddStr);
  if (!mm || !dd) return 999;
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  let next = new Date(now.getFullYear(), mm - 1, dd).getTime();
  if (next < todayMidnight) {
    next = new Date(now.getFullYear() + 1, mm - 1, dd).getTime();
  }
  return Math.round((next - todayMidnight) / (24 * 60 * 60 * 1000));
}

const subscriptionStatusCache = new Map<string, { active: boolean; checkedAt: number }>();

async function isUserSubscriptionActive(uid: string): Promise<boolean> {
  if (!adminDb || !uid) return true;
  const cached = subscriptionStatusCache.get(uid);
  if (cached && Date.now() - cached.checkedAt < 30_000) {
    return cached.active;
  }
  try {
    const snap = await adminDb.collection('subscriptions').doc(uid).get();
    if (!snap.exists) {
      subscriptionStatusCache.set(uid, { active: true, checkedAt: Date.now() });
      return true;
    }
    const data = snap.data() as { plan?: string; status?: string; expiresAtIso?: string };
    if (data.plan === 'free') {
      subscriptionStatusCache.set(uid, { active: false, checkedAt: Date.now() });
      return false;
    }
    const expiresAtMs = data.expiresAtIso ? new Date(data.expiresAtIso).getTime() : 0;
    const notExpired = Number.isFinite(expiresAtMs) && expiresAtMs > Date.now();
    const active =
      (data.status === 'active' || data.status === 'trialing' || data.status === 'cancelled') &&
      notExpired;
    subscriptionStatusCache.set(uid, { active, checkedAt: Date.now() });
    return active;
  } catch {
    return true;
  }
}

const aiDailyUsage = new Map<string, number>();

async function requireActiveSubscription(req: AuthedRequest, res: Response, next: NextFunction) {
  const uid = req.authUser?.uid;
  if (!uid) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const active = await isUserSubscriptionActive(uid);
  if (active) {
    next();
    return;
  }

  const cfg = await getBillingConfig(adminDb);
  const limits = cfg.freeLimits || DEFAULT_FREE_LIMITS;

  // Trigger sync check
  if (req.originalUrl.startsWith('/api/triggers/sync')) {
    if (!limits.allowAutoTriggers) {
      res.status(402).json({
        error: 'Automated background triggers require Pro. Start your Pro Trial or upgrade in Settings → Subscription.',
        code: 'SUBSCRIPTION_EXPIRED',
      });
      return;
    }
    next();
    return;
  }

  // AI endpoint-specific checks for Free users
  if (req.originalUrl.startsWith('/api/ai')) {
    if (req.path === '/voice-briefing' && !limits.allowVoiceBriefing) {
      res.status(402).json({
        error: 'Voice Briefings require Pro. Start your Pro Trial or upgrade for $1.50/mo.',
        code: 'PRO_FEATURE_LOCKED',
      });
      return;
    }
    if (req.path === '/scan-contacts-image' && !limits.allowCameraScan) {
      res.status(402).json({
        error: 'AI Camera Scanner requires Pro. Start your Pro Trial or upgrade for $1.50/mo.',
        code: 'PRO_FEATURE_LOCKED',
      });
      return;
    }
    const dayKey = `${uid}_${new Date().toISOString().slice(0, 10)}`;
    const used = aiDailyUsage.get(dayKey) || 0;
    if (used >= limits.maxAiCallsPerDay) {
      res.status(402).json({
        error: `Free daily AI limit (${limits.maxAiCallsPerDay}/day) reached. Upgrade to Pro for unlimited AI!`,
        code: 'FREE_AI_LIMIT_REACHED',
      });
      return;
    }
    aiDailyUsage.set(dayKey, used + 1);
    next();
    return;
  }

  res.status(402).json({
    error: 'This feature requires Pro. Upgrade in Settings → Subscription to continue.',
    code: 'SUBSCRIPTION_EXPIRED',
  });
}

async function processDueOccasionRemindersLoop() {
  const todayIso = new Date().toISOString().slice(0, 10);
  let changed = false;
  for (const key of Object.keys(occasionRemindersStore)) {
    const rec = occasionRemindersStore[key];
    if (!rec) continue;
    if (rec.lastNotifiedDateIso === todayIso) continue;
    if (!(await isUserSubscriptionActive(rec.ownerId))) continue;
    const daysUntil = getDaysUntilMonthDay(rec.monthDay);
    if (daysUntil <= rec.reminderDaysBefore) {
      const when =
        daysUntil === 0
          ? 'Today'
          : daysUntil === 1
            ? 'Tomorrow'
            : `In ${daysUntil} days`;
      let notified = false;
      const subs = pushSubsStore[rec.ownerId] || [];
      if (subs.length > 0) {
        const res = await sendPushToUser(rec.ownerId, {
          title: `Kee Pup Reminder: ${rec.title}`,
          body: `${when} (${rec.monthDay}) — Open Kee Pup to send or schedule a personalized wish for ${rec.contactName}.`,
          url: '/app',
          tag: `occ-${rec.id}-${todayIso}`,
        });
        if (res.sent > 0) notified = true;
      }
      if (notifyMobileExpoPush) {
        const expoSent = await notifyMobileExpoPush(rec.ownerId, {
          title: `Kee Pup Reminder: ${rec.title}`,
          body: `${when} (${rec.monthDay}) — Tap to send a warm wish to ${rec.contactName}.`,
          data: { screen: 'occasions', occasionId: rec.id, categoryId: 'occasion_vip' },
        });
        if (expoSent > 0) notified = true;
      }

      if (adminApp && process.env.RESEND_API_KEY) {
        try {
          const userRecord = await getAdminAuth(adminApp).getUser(rec.ownerId);
          const ownerEmail = userRecord.email;
          if (ownerEmail) {
            const fromAddress = process.env.RESEND_FROM_EMAIL || 'Kee Pup <onboarding@resend.dev>';
            const mailRes = await fetch('https://api.resend.com/emails', {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                from: fromAddress,
                to: [ownerEmail],
                subject: `Kee Pup Reminder: ${rec.title} (${when})`,
                html: `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#07151a;color:#e2e8f0;border-radius:16px;border:1px solid #14b8a633"><p style="font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:#2dd4bf;margin:0 0 8px">Kee Pup Occasion Reminder</p><h2 style="margin:0 0 12px;color:#ffffff">${rec.title} — ${when}</h2><p style="line-height:1.6;color:#cbd5e1"><strong>${rec.contactName}</strong> has an upcoming occasion on <strong>${rec.monthDay}</strong>.</p><p style="line-height:1.6;color:#cbd5e1">Open Kee Pup to generate an AI-personalized wish or schedule an automated delivery.</p><p style="margin-top:20px"><a href="${process.env.APP_URL || 'https://kee-pup.up.railway.app'}/app" style="display:inline-block;padding:10px 18px;background:#14b8a6;color:#042f2e;font-weight:700;border-radius:10px;text-decoration:none">Open Kee Pup</a></p><p style="margin-top:20px;font-size:12px;color:#64748b">Sahelz Labs · Kee Pup</p></div>`,
              }),
            });
            if (mailRes.ok) notified = true;
          }
        } catch {
          // non-fatal
        }
      }

      if (notified) {
        rec.lastNotifiedDateIso = todayIso;
        changed = true;
      }
    }
  }
  if (changed) {
    saveOccasionRemindersStore();
  }
}

async function dispatchDueTrigger(record: ServerTriggerRecord): Promise<void> {
  const nowIso = new Date().toISOString();
  record.lastAttemptAtIso = nowIso;

  // 1. User-configured HTTPS automation webhook (Zapier / Make / n8n / Custom Relay)
  if (record.webhookUrl) {
    try {
      const safeUrl = await validateSafeWebhookUrl(record.webhookUrl);
      const hookResp = await fetch(safeUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: 'keepup.scheduled_message.triggered',
          triggerId: record.id,
          contactName: record.contactName,
          category: record.category,
          channel: record.channel,
          recipientEmail: record.recipientEmail,
          recipientPhone: record.recipientPhone,
          recipientSocial: record.recipientSocial,
          subject: record.subject,
          body: record.body,
          scheduledAtIso: record.scheduledAtIso,
          triggeredAtIso: nowIso,
        }),
      });
      if (hookResp.ok) {
        record.status = 'delivered';
        record.isActive = false;
        record.deliveryMethod = 'HTTPS Automation Webhook';
        record.deliveryNote = `Delivered to configured HTTPS webhook (HTTP ${hookResp.status}).`;
        record.deliveredAtIso = nowIso;
        return;
      }
      record.status = 'failed';
      record.isActive = false;
      record.deliveryMethod = 'HTTPS Automation Webhook';
      record.deliveryNote = `Webhook responded with HTTP ${hookResp.status}.`;
      return;
    } catch (err) {
      record.status = 'failed';
      record.isActive = false;
      record.deliveryMethod = 'HTTPS Automation Webhook';
      record.deliveryNote =
        err instanceof Error ? err.message : 'Webhook delivery failed validation.';
      return;
    }
  }

  // 2. Automated Email API via Resend (if configured in server Secrets)
  if (
    record.channel === 'email' &&
    process.env.RESEND_API_KEY &&
    record.recipientEmail
  ) {
    try {
      const fromAddress = process.env.RESEND_FROM_EMAIL || 'Kee Pup <onboarding@resend.dev>';
      const emailResp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [record.recipientEmail],
          subject: record.subject || `Message for ${record.contactName}`,
          text: record.body,
        }),
      });
      if (emailResp.ok) {
        record.status = 'delivered';
        record.isActive = false;
        record.deliveryMethod = 'Automated Email (Resend)';
        record.deliveryNote = `Email sent automatically to ${record.recipientEmail}.`;
        record.deliveredAtIso = nowIso;
        return;
      }
      record.status = 'failed';
      record.isActive = false;
      record.deliveryMethod = 'Automated Email (Resend)';
      record.deliveryNote = `Email provider returned HTTP ${emailResp.status}.`;
      return;
    } catch (err) {
      record.status = 'failed';
      record.isActive = false;
      record.deliveryMethod = 'Automated Email (Resend)';
      record.deliveryNote = err instanceof Error ? err.message : 'Email send error.';
      return;
    }
  }

  // 3. Automated SMS via Twilio (if configured in server Secrets)
  if (
    record.channel === 'sms' &&
    process.env.TWILIO_ACCOUNT_SID &&
    process.env.TWILIO_AUTH_TOKEN &&
    process.env.TWILIO_FROM_NUMBER &&
    record.recipientPhone
  ) {
    try {
      const creds = Buffer.from(
        `${process.env.TWILIO_ACCOUNT_SID}:${process.env.TWILIO_AUTH_TOKEN}`,
      ).toString('base64');
      const form = new URLSearchParams({
        From: process.env.TWILIO_FROM_NUMBER,
        To: record.recipientPhone,
        Body: record.body,
      });
      const smsResp = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(process.env.TWILIO_ACCOUNT_SID)}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${creds}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        },
      );
      if (smsResp.ok) {
        record.status = 'delivered';
        record.isActive = false;
        record.deliveryMethod = 'Automated SMS (Twilio)';
        record.deliveryNote = `SMS delivered automatically to ${record.recipientPhone}.`;
        record.deliveredAtIso = nowIso;
        return;
      }
      record.status = 'failed';
      record.isActive = false;
      record.deliveryMethod = 'Automated SMS (Twilio)';
      record.deliveryNote = `SMS gateway returned HTTP ${smsResp.status}.`;
      return;
    } catch (err) {
      record.status = 'failed';
      record.isActive = false;
      record.deliveryMethod = 'Automated SMS (Twilio)';
      record.deliveryNote = err instanceof Error ? err.message : 'SMS send error.';
      return;
    }
  }

  // 4. Fallback: Background timer triggers cleanly at exact scheduled time & queues 1-click dispatch
  record.status = 'triggered';
  record.isActive = false;
  record.deliveryMethod = 'Server Auto-Trigger (Manual Handoff)';
  record.deliveryNote =
    'Triggered automatically at scheduled time. Connect an HTTPS Webhook or Email/SMS gateway for unattended external delivery, or send now in 1 click.';
}

let processingTriggers = false;
async function processDueTriggersLoop() {
  if (processingTriggers) return;
  processingTriggers = true;
  try {
    const now = Date.now();
    let changed = false;
    for (const id of Object.keys(triggerStore)) {
      const rec = triggerStore[id];
      if (rec && rec.isActive && rec.status === 'scheduled' && rec.scheduledUtcMs <= now) {
        if (!(await isUserSubscriptionActive(rec.ownerId))) {
          rec.status = 'failed';
          rec.isActive = false;
          rec.lastAttemptAtIso = new Date(now).toISOString();
          rec.deliveryNote = 'Skipped: your trial or subscription has expired.';
          changed = true;
          continue;
        }
        await dispatchDueTrigger(rec);
        const postStatus = rec.status as ServerTriggerRecord['status'];
        // Feature 2: Recurring Annual Auto-Triggers
        if (rec.repeatAnnually && (postStatus === 'delivered' || postStatus === 'triggered')) {
          const nextDate = new Date(rec.scheduledUtcMs);
          nextDate.setUTCFullYear(nextDate.getUTCFullYear() + 1);
          rec.scheduledUtcMs = nextDate.getTime();
          rec.scheduledAtIso = nextDate.toISOString().slice(0, 16);
          rec.status = 'scheduled';
          rec.isActive = true;
          rec.deliveryNote = `${rec.deliveryNote} (Repeats annually · next run ${nextDate.toISOString().slice(0, 10)})`;
        }
        void sendPushToUser(rec.ownerId, {
          title: `Kee Pup Auto-Trigger: ${rec.contactName}`,
          body:
            postStatus === 'delivered'
              ? `${rec.subject} — ${rec.deliveryNote}`
              : `${rec.subject} is due now (${rec.channel.toUpperCase()}). Tap to review or send.`,
          url: '/app',
          tag: `trg-${rec.id}`,
        });
        changed = true;
      }
    }
    if (changed) {
      saveTriggerStore();
    }
  } finally {
    processingTriggers = false;
  }
}

function luhnCheck(cardDigits: string): boolean {
  if (!/^\d{13,19}$/.test(cardDigits)) return false;
  let sum = 0;
  let alternate = false;
  for (let i = cardDigits.length - 1; i >= 0; i -= 1) {
    let n = Number(cardDigits[i]);
    if (alternate) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alternate = !alternate;
  }
  return sum % 10 === 0;
}

function detectCardBrand(digits: string): string {
  if (digits.startsWith('4')) return 'Visa';
  if (/^5[1-5]/.test(digits) || /^2[2-7]/.test(digits)) return 'Mastercard';
  if (/^3[47]/.test(digits)) return 'Amex';
  if (/^6(?:011|5)/.test(digits)) return 'Discover';
  return 'Card';
}

const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';
const OPENAI_VISION_MODEL = process.env.OPENAI_VISION_MODEL || OPENAI_MODEL;
const OPENAI_TRANSCRIBE_MODEL = process.env.OPENAI_TRANSCRIBE_MODEL || 'whisper-1';
const OPENAI_TTS_MODEL = process.env.OPENAI_TTS_MODEL || 'tts-1';

function getOpenAiKey(): string {
  return (process.env.OPENAI_API_KEY || '').trim();
}

const VOICE_MAP: Record<string, string> = {
  Kore: 'nova',
  Puck: 'echo',
  Charon: 'onyx',
  Fenrir: 'fable',
  Zephyr: 'alloy',
};

class OpenAiHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function parseOpenAiError(err: unknown): { status: number; message: string } {
  if (err instanceof OpenAiHttpError) {
    return { status: err.status, message: err.message };
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('401') || msg.includes('invalid_api_key')) {
    return {
      status: 401,
      message: 'OpenAI API key is invalid or missing. Please verify OPENAI_API_KEY.',
    };
  }
  if (msg.includes('429') || msg.includes('rate_limit') || msg.includes('insufficient_quota')) {
    return {
      status: 429,
      message: 'OpenAI API rate limit or quota reached. Please check billing or wait a moment.',
    };
  }
  return {
    status: 500,
    message: msg || 'Unexpected error communicating with OpenAI API.',
  };
}

async function openAiChatJson<T>(params: {
  system: string;
  userContent: string | Array<{ type: string; text?: string; image_url?: { url: string } }>;
  model?: string;
}): Promise<T> {
  const apiKey = getOpenAiKey();
  if (!apiKey) {
    throw new OpenAiHttpError(503, 'OpenAI API key is not configured on the server.');
  }
  const resp = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: params.model || OPENAI_MODEL,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: `${params.system}\nReturn valid JSON only.` },
        { role: 'user', content: params.userContent },
      ],
    }),
  });
  const data = (await resp.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    error?: { message?: string };
  };
  if (!resp.ok) {
    throw new OpenAiHttpError(resp.status, data.error?.message || `OpenAI HTTP ${resp.status}`);
  }
  const raw = data.choices?.[0]?.message?.content?.trim() || '{}';
  return JSON.parse(raw) as T;
}

async function openAiTranscribe(audioBase64: string, mimeType: string): Promise<string> {
  const apiKey = getOpenAiKey();
  if (!apiKey) {
    throw new OpenAiHttpError(503, 'OpenAI API key is not configured on the server.');
  }
  const cleanB64 = audioBase64.includes(',') ? audioBase64.split(',')[1] : audioBase64;
  const buf = Buffer.from(cleanB64, 'base64');
  const ext = mimeType.includes('mp4')
    ? 'mp4'
    : mimeType.includes('ogg')
      ? 'ogg'
      : mimeType.includes('wav')
        ? 'wav'
        : mimeType.includes('mpeg') || mimeType.includes('mp3')
          ? 'mp3'
          : 'webm';
  const form = new FormData();
  form.append('file', new Blob([buf], { type: mimeType }), `voice-note.${ext}`);
  form.append('model', OPENAI_TRANSCRIBE_MODEL);

  const resp = await fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });
  const data = (await resp.json()) as { text?: string; error?: { message?: string } };
  if (!resp.ok) {
    throw new OpenAiHttpError(resp.status, data.error?.message || `OpenAI HTTP ${resp.status}`);
  }
  return (data.text || '').trim();
}

async function openAiTts(text: string, voiceName: string): Promise<string> {
  const apiKey = getOpenAiKey();
  if (!apiKey) {
    throw new OpenAiHttpError(503, 'OpenAI API key is not configured on the server.');
  }
  const voice = VOICE_MAP[voiceName] || 'nova';
  const resp = await fetch('https://api.openai.com/v1/audio/speech', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: OPENAI_TTS_MODEL,
      input: text,
      voice,
      response_format: 'mp3',
    }),
  });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new OpenAiHttpError(resp.status, errText || `OpenAI TTS HTTP ${resp.status}`);
  }
  const arrayBuf = await resp.arrayBuffer();
  return Buffer.from(arrayBuf).toString('base64');
}

// Simple in-memory per-user rate limiter for the (billable) AI endpoints.
const AI_RATE_WINDOW_MS = 60_000;
const AI_RATE_MAX_REQUESTS = Number(process.env.AI_RATE_LIMIT_PER_MINUTE || 30);
const aiRateBuckets = new Map<string, { count: number; resetAt: number }>();

function aiRateLimit(req: AuthedRequest, res: Response, next: NextFunction) {
  const key = req.authUser?.uid || req.ip || 'anonymous';
  const now = Date.now();
  const bucket = aiRateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    aiRateBuckets.set(key, { count: 1, resetAt: now + AI_RATE_WINDOW_MS });
    next();
    return;
  }
  bucket.count += 1;
  if (bucket.count > AI_RATE_MAX_REQUESTS) {
    res.setHeader('Retry-After', String(Math.ceil((bucket.resetAt - now) / 1000)));
    res.status(429).json({ error: 'Too many AI requests. Please wait a minute and try again.' });
    return;
  }
  next();
}

setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of aiRateBuckets) {
    if (bucket.resetAt <= now) aiRateBuckets.delete(key);
  }
}, AI_RATE_WINDOW_MS);

async function deleteQueryInBatches(query: Query): Promise<void> {
  if (!adminDb) return;
  for (;;) {
    const snap = await query.limit(400).get();
    if (snap.empty) return;
    const batch = adminDb.batch();
    snap.docs.forEach((d: QueryDocumentSnapshot) => batch.delete(d.ref));
    await batch.commit();
  }
}

async function startServer() {
  await initServerState();

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
    next();
  });
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      persistence: adminDb ? 'firestore' : 'local-temp-files',
      openaiConfigured: Boolean(getOpenAiKey()),
    });
  });

  // Public Android launch waitlist signup (rate-limited by IP, backed by Firestore + Resend)
  const waitlistBuckets = new Map<string, { count: number; resetAt: number }>();
  app.post('/api/waitlist', async (req, res) => {
    const ip = req.ip || 'unknown';
    const now = Date.now();
    const bucket = waitlistBuckets.get(ip);
    if (!bucket || bucket.resetAt <= now) {
      waitlistBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
    } else {
      bucket.count += 1;
      if (bucket.count > 5) {
        res.status(429).json({ error: 'Too many requests. Please wait a minute and try again.' });
        return;
      }
    }

    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const platform = req.body?.platform === 'web' ? 'web' : 'android';
    if (!rawEmail || rawEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(rawEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    try {
      const record = {
        email: rawEmail,
        platform,
        createdAtIso: new Date().toISOString(),
      };

      if (adminDb) {
        const docId = crypto.createHash('sha256').update(rawEmail).digest('hex').slice(0, 32);
        await adminDb.collection('android_waitlist').doc(docId).set(record, { merge: true });
      } else {
        const tmpPath = path.resolve(os.tmpdir(), 'keepup_android_waitlist.json');
        let list: typeof record[] = [];
        try {
          if (fs.existsSync(tmpPath)) {
            list = JSON.parse(fs.readFileSync(tmpPath, 'utf8')) as typeof record[];
          }
        } catch {
          list = [];
        }
        if (!list.some((item) => item.email === rawEmail)) {
          list.push(record);
          fs.writeFileSync(tmpPath, JSON.stringify(list, null, 2), 'utf8');
        }
      }

      let emailSent = false;
      if (process.env.RESEND_API_KEY && process.env.RESEND_FROM_EMAIL) {
        const cfg = await getBillingConfig(adminDb);
        const emailResp = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: process.env.RESEND_FROM_EMAIL,
            to: [rawEmail],
            subject: 'You are on the Kee Pup Android launch list',
            text: [
              'Hi there,',
              '',
              'Thanks for joining the Kee Pup Android early-access list! We will email you as soon as the Android app is live on Google Play.',
              '',
              `In the meantime, you can start on the Kee Pup Web App right away with our Free Forever tier (up to ${cfg.freeLimits?.maxContacts ?? 5} contacts) or activate a ${cfg.trialDays ?? 7}-day Pro Trial — your contacts, occasions, and reminders sync seamlessly between Web and Android.`,
              '',
              '— Sahelz Labs · Kee Pup Team',
            ].join('\n'),
          }),
        });
        emailSent = emailResp.ok;
      }

      res.json({
        ok: true,
        emailSent,
        message: emailSent
          ? 'You are on the list! Check your inbox for confirmation.'
          : 'You are on the list! We will notify you as soon as Android launches.',
      });
    } catch (err) {
      console.error('[kee-pup] Waitlist error:', err);
      res.status(500).json({ error: 'Unable to save your request right now. Please try again.' });
    }
  });

  // Every AI endpoint is billable, so it requires a signed-in user, active subscription/trial, and is rate limited.
  app.use('/api/ai', requireFirebaseUser, requireActiveSubscription, aiRateLimit);

  app.delete('/api/account', requireFirebaseUser, async (req: AuthedRequest, res) => {
    if (!adminDb || !adminApp) {
      res.status(503).json({
        error: 'Account deletion is not available because the server has no Firebase Admin credentials.',
      });
      return;
    }
    const uid = req.authUser!.uid;
    try {
      const ownerCollections = [
        'personal_contacts',
        'business_contacts',
        'occasions',
        'messages',
        'scheduled_triggers',
        'payment_transactions',
        'activities',
      ];
      for (const name of ownerCollections) {
        await deleteQueryInBatches(adminDb.collection(name).where('ownerId', '==', uid));
      }
      await adminDb.collection('users').doc(uid).delete();
      await adminDb.collection('subscriptions').doc(uid).delete();

      for (const [id, rec] of Object.entries(triggerStore)) {
        if (rec.ownerId === uid) delete triggerStore[id];
      }
      delete pushSubsStore[uid];
      for (const key of Object.keys(occasionRemindersStore)) {
        if (key.startsWith(`${uid}:`)) delete occasionRemindersStore[key];
      }
      saveTriggerStore();
      savePushSubsStore();
      saveOccasionRemindersStore();

      await getAdminAuth(adminApp).deleteUser(uid);
      res.json({ ok: true });
    } catch (err) {
      console.error('[kee-pup] Account deletion failed:', err);
      res.status(500).json({ error: 'Unable to delete your account right now. Please try again.' });
    }
  });

  // Start background trigger check every 15 seconds & occasion push check every 60 seconds
  setInterval(() => {
    void processDueTriggersLoop();
  }, 15000);
  setInterval(() => {
    void processDueOccasionRemindersLoop();
  }, 60000);

  // =========================================================================
  // MOBILE HTTPS WORKSPACE SYNC & CONTACT FALLBACK ROUTES (Authenticated)
  // =========================================================================
  app.get('/api/mobile/workspace', requireFirebaseUser, async (req: AuthedRequest, res) => {
    if (!adminDb) {
      res.status(503).json({ error: 'Database service unavailable.' });
      return;
    }
    try {
      const uid = req.authUser!.uid;
      const email = req.authUser!.email || '';
      const displayName = email.split('@')[0] || 'Friend';

      const userRef = adminDb.collection('users').doc(uid);
      const subRef = adminDb.collection('subscriptions').doc(uid);

      const [userSnap, subSnap, pSnap, bSnap, oSnap, mSnap, tSnap] = await Promise.all([
        userRef.get(),
        subRef.get(),
        adminDb.collection('personal_contacts').where('ownerId', '==', uid).get(),
        adminDb.collection('business_contacts').where('ownerId', '==', uid).get(),
        adminDb.collection('occasions').where('ownerId', '==', uid).get(),
        adminDb.collection('messages').where('ownerId', '==', uid).get(),
        adminDb.collection('scheduled_triggers').where('ownerId', '==', uid).get(),
      ]);

      let profileData = userSnap.exists ? userSnap.data() : null;
      if (!profileData) {
        profileData = {
          uid,
          email,
          displayName,
          photoURL: '',
          categoryMode: 'unset',
          voiceBriefingEnabled: true,
          voiceName: 'Kore',
          reminderDaysBefore: 2,
          timezoneName: 'UTC',
          autoSendEnabled: false,
          defaultPersonalChannel: 'whatsapp',
          defaultBusinessChannel: 'email',
          favoriteMessageIds: [],
          webhookUrl: '',
        };
        await userRef.set({
          ...profileData,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      }

      let subData = subSnap.exists ? subSnap.data() : null;
      if (!subData) {
        const now = new Date();
        const farFuture = new Date(now.getTime() + 3650 * 24 * 60 * 60 * 1000);
        subData = {
          uid,
          plan: 'free',
          status: 'active',
          priceUsd: 0,
          billingCycle: 'free',
          activatedAtIso: now.toISOString(),
          expiresAtIso: farFuture.toISOString(),
          autoRenew: false,
          autoRenewConsentAtIso: '',
          paymentStatus: 'free_tier',
          paymentMethodLabel: 'Free Forever Plan',
          lastTransactionId: '',
          verificationSignature: '',
          renewalReminderDaysBefore: 5,
          dismissedNoticeForPeriod: '',
        };
        await subRef.set({
          ...subData,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      }

      res.json({
        profile: profileData,
        subscription: subData,
        personalContacts: pSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
        businessContacts: bSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
        occasions: oSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
        messages: mSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
        scheduledTriggers: tSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to sync workspace.' });
    }
  });

  app.post('/api/mobile/profile', requireFirebaseUser, async (req: AuthedRequest, res) => {
    if (!adminDb) {
      res.status(503).json({ error: 'Database service unavailable.' });
      return;
    }
    try {
      const uid = req.authUser!.uid;
      const body = req.body as Record<string, unknown>;
      const allowedKeys = [
        'categoryMode',
        'voiceBriefingEnabled',
        'voiceName',
        'reminderDaysBefore',
        'timezoneName',
        'autoSendEnabled',
        'defaultPersonalChannel',
        'defaultBusinessChannel',
        'displayName',
      ];
      const updates: Record<string, unknown> = { updatedAt: new Date() };
      for (const k of allowedKeys) {
        if (k in body) updates[k] = body[k];
      }
      await adminDb.collection('users').doc(uid).set(updates, { merge: true });
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Profile update failed.' });
    }
  });

  app.post('/api/mobile/contacts', requireFirebaseUser, async (req: AuthedRequest, res) => {
    if (!adminDb) {
      res.status(503).json({ error: 'Database service unavailable.' });
      return;
    }
    try {
      const uid = req.authUser!.uid;
      const body = req.body as {
        category: 'personal' | 'business';
        name: string;
        businessName?: string;
        relationship?: string;
        importantDate?: string;
        importantDateLabel?: string;
        notes?: string;
        phone?: string;
        email?: string;
      };
      if (!body.name?.trim()) {
        res.status(400).json({ error: 'Contact name is required.' });
        return;
      }
      const isBiz = body.category === 'business';
      const id = `${isBiz ? 'bc' : 'pc'}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const monthDay = /^\d{2}-\d{2}$/.test(body.importantDate || '') ? body.importantDate! : '01-01';
      const now = new Date();

      if (isBiz) {
        await adminDb
          .collection('business_contacts')
          .doc(id)
          .set({
            ownerId: uid,
            name: body.name.trim(),
            businessName: (body.businessName || body.name).trim(),
            relationship: (body.relationship || 'Client').trim(),
            importantDate: monthDay,
            importantDateLabel: body.importantDateLabel || 'Client Milestone',
            importantDateYear: '',
            businessNotes: body.notes || '',
            phone: body.phone || '',
            email: body.email || '',
            channels: '',
            accountTier: 'Standard',
            createdAt: now,
            updatedAt: now,
          });
      } else {
        await adminDb
          .collection('personal_contacts')
          .doc(id)
          .set({
            ownerId: uid,
            name: body.name.trim(),
            relationship: (body.relationship || 'Friend').trim(),
            importantDate: monthDay,
            importantDateLabel: body.importantDateLabel || 'Birthday',
            importantDateYear: '',
            memories: body.notes || '',
            phone: body.phone || '',
            email: body.email || '',
            socialMedia: '',
            giftIdeas: '',
            location: '',
            createdAt: now,
            updatedAt: now,
          });
      }

      const occId = `occ_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      await adminDb
        .collection('occasions')
        .doc(occId)
        .set({
          ownerId: uid,
          category: isBiz ? 'business' : 'personal',
          contactId: id,
          contactName: body.name.trim(),
          title: isBiz
            ? `${body.name.trim()} · ${body.importantDateLabel || 'Client Milestone'}`
            : `${body.name.trim()}'s ${body.importantDateLabel || 'Birthday'}`,
          occasionType: isBiz ? 'Customer Milestone' : 'Birthday',
          monthDay,
          year: '',
          notes: body.notes || '',
          reminderDaysBefore: 2,
          autoSend: false,
          preferredChannel: isBiz ? 'email' : 'whatsapp',
          createdAt: now,
          updatedAt: now,
        });

      res.json({ ok: true, id, occId });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to save contact.' });
    }
  });

  app.delete('/api/mobile/contacts/:category/:id', requireFirebaseUser, async (req: AuthedRequest, res) => {
    if (!adminDb) {
      res.status(503).json({ error: 'Database service unavailable.' });
      return;
    }
    try {
      const uid = req.authUser!.uid;
      const category = req.params.category === 'business' ? 'business_contacts' : 'personal_contacts';
      const id = String(req.params.id || '');
      const docRef = adminDb.collection(category).doc(id);
      const snap = await docRef.get();
      if (snap.exists && snap.data()?.ownerId === uid) {
        await docRef.delete();
        await deleteQueryInBatches(
          adminDb.collection('occasions').where('ownerId', '==', uid).where('contactId', '==', id),
        );
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete contact.' });
    }
  });

  app.patch('/api/mobile/contacts/:category/:id', requireFirebaseUser, async (req: AuthedRequest, res) => {
    if (!adminDb) {
      res.status(503).json({ error: 'Database service unavailable.' });
      return;
    }
    try {
      const uid = req.authUser!.uid;
      const isBiz = req.params.category === 'business';
      const colName = isBiz ? 'business_contacts' : 'personal_contacts';
      const id = String(req.params.id || '');
      const docRef = adminDb.collection(colName).doc(id);
      const snap = await docRef.get();
      if (!snap.exists || snap.data()?.ownerId !== uid) {
        res.status(404).json({ error: 'Contact not found.' });
        return;
      }
      const b = req.body as Record<string, unknown>;
      const updates: Record<string, unknown> = { updatedAt: new Date() };
      const fields = isBiz
        ? ['name', 'businessName', 'relationship', 'importantDate', 'importantDateLabel', 'businessNotes', 'phone', 'email', 'channels', 'accountTier']
        : ['name', 'relationship', 'importantDate', 'importantDateLabel', 'memories', 'phone', 'email', 'socialMedia', 'giftIdeas', 'location'];
      for (const f of fields) {
        if (typeof b[f] === 'string') updates[f] = b[f];
      }
      await docRef.set(updates, { merge: true });
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update contact.' });
    }
  });

  app.post('/api/mobile/triggers', requireFirebaseUser, async (req: AuthedRequest, res) => {
    if (!adminDb) {
      res.status(503).json({ error: 'Database service unavailable.' });
      return;
    }
    try {
      const uid = req.authUser!.uid;
      const body = req.body as Record<string, unknown>;
      const id = typeof body.id === 'string' && body.id ? body.id : `trg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const scheduledAtIso = String(body.scheduledAtIso || new Date(Date.now() + 86_400_000).toISOString());
      const scheduledUtcMs = Number(body.scheduledUtcMs || new Date(scheduledAtIso).getTime());
      const docPayload = {
        ownerId: uid,
        category: String(body.category || 'personal'),
        contactId: String(body.contactId || ''),
        contactName: String(body.contactName || 'Contact'),
        recipientEmail: String(body.recipientEmail || ''),
        recipientPhone: String(body.recipientPhone || ''),
        recipientSocial: String(body.recipientSocial || ''),
        channel: String(body.channel || 'whatsapp'),
        subject: String(body.subject || ''),
        body: String(body.body || ''),
        libraryMessageId: String(body.libraryMessageId || ''),
        scheduledAtIso,
        scheduledUtcMs,
        timezoneName: String(body.timezoneName || 'UTC'),
        isActive: body.isActive !== false,
        repeatAnnually: Boolean(body.repeatAnnually),
        status: String(body.status || 'scheduled'),
        deliveryMethod: '',
        deliveryNote: '',
        lastAttemptAtIso: '',
        deliveredAtIso: '',
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      await adminDb.collection('scheduled_triggers').doc(id).set(docPayload);
      triggerStore[id] = {
        id,
        ...docPayload,
        category: docPayload.category as 'personal' | 'business' | 'custom',
        channel: docPayload.channel as 'email' | 'sms' | 'whatsapp' | 'social',
        status: docPayload.status as 'scheduled' | 'paused' | 'triggered' | 'delivered' | 'failed' | 'cancelled',
      };
      saveTriggerStore();
      res.json({ ok: true, id, trigger: { id, ...docPayload } });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to save trigger.' });
    }
  });

  app.delete('/api/mobile/triggers/:id', requireFirebaseUser, async (req: AuthedRequest, res) => {
    try {
      const uid = req.authUser!.uid;
      const id = String(req.params.id || '');
      if (adminDb) {
        const ref = adminDb.collection('scheduled_triggers').doc(id);
        const snap = await ref.get();
        if (snap.exists && snap.data()?.ownerId === uid) {
          await ref.delete();
        }
      }
      if (triggerStore[id]?.ownerId === uid) {
        delete triggerStore[id];
        saveTriggerStore();
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to delete trigger.' });
    }
  });

  // =========================================================================
  // AUTO-TRIGGER, PUSH NOTIFICATION & CAPABILITY ROUTES (Authenticated)
  // =========================================================================
  app.get('/api/triggers/capabilities', requireFirebaseUser, (req: AuthedRequest, res) => {
    const uid = req.authUser!.uid;
    res.json({
      schedulerRunning: true,
      emailGatewayReady: Boolean(process.env.RESEND_API_KEY),
      smsGatewayReady: Boolean(
        process.env.TWILIO_ACCOUNT_SID &&
          process.env.TWILIO_AUTH_TOKEN &&
          process.env.TWILIO_FROM_NUMBER,
      ),
      stripeLiveReady: Boolean(process.env.FLW_SECRET_KEY),
      flutterwaveLiveReady: Boolean(process.env.FLW_SECRET_KEY),
      webPushReady: true,
      subscribedDevicesCount: (pushSubsStore[uid] || []).length,
    });
  });

  app.get('/api/notifications/vapid-public-key', requireFirebaseUser, (_req, res) => {
    res.json({ publicKey: vapidKeys.publicKey });
  });

  app.post('/api/notifications/subscribe', requireFirebaseUser, (req: AuthedRequest, res) => {
    const uid = req.authUser!.uid;
    const sub = req.body?.subscription as StoredPushSubscription | undefined;
    if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) {
      res.status(400).json({ error: 'Valid PushSubscription object is required.' });
      return;
    }
    const existing = pushSubsStore[uid] || [];
    const filtered = existing.filter((s) => s.endpoint !== sub.endpoint);
    filtered.push({
      endpoint: sub.endpoint,
      expirationTime: sub.expirationTime ?? null,
      keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth },
    });
    pushSubsStore[uid] = filtered.slice(-10);
    savePushSubsStore();
    res.json({ ok: true, subscribedDevicesCount: pushSubsStore[uid].length });
  });

  app.delete('/api/notifications/subscribe', requireFirebaseUser, (req: AuthedRequest, res) => {
    const uid = req.authUser!.uid;
    const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint : '';
    const existing = pushSubsStore[uid] || [];
    pushSubsStore[uid] = endpoint ? existing.filter((s) => s.endpoint !== endpoint) : [];
    savePushSubsStore();
    res.json({ ok: true, subscribedDevicesCount: pushSubsStore[uid].length });
  });

  app.post('/api/notifications/test', requireFirebaseUser, async (req: AuthedRequest, res) => {
    const uid = req.authUser!.uid;
    const subs = pushSubsStore[uid] || [];
    if (subs.length === 0) {
      res.status(400).json({
        error: 'No device push subscription registered yet. Enable Out-of-App Push Notifications first.',
      });
      return;
    }
    const result = await sendPushToUser(uid, {
      title: 'Kee Pup Out-of-App Notifications Active',
      body: 'You will receive reminders for birthdays, customer milestones, and scheduled messages even when the app is closed.',
      url: '/app',
      tag: `keepup-test-${Date.now()}`,
    });
    if (result.sent === 0) {
      res.status(502).json({
        error: 'Push delivery could not reach your browser push service. Try re-enabling notifications on this device.',
      });
      return;
    }
    res.json({
      ok: true,
      sent: result.sent,
      message: `Sent live push notification to ${result.sent} device${result.sent === 1 ? '' : 's'}.`,
    });
  });

  app.post(
    '/api/notifications/sync-occasions',
    requireFirebaseUser,
    requireActiveSubscription,
    async (req: AuthedRequest, res) => {
    const uid = req.authUser!.uid;
    const occasions = Array.isArray(req.body?.occasions)
      ? (req.body.occasions as {
          id?: string;
          category?: string;
          title?: string;
          contactName?: string;
          monthDay?: string;
          reminderDaysBefore?: number;
        }[])
      : [];

    const incomingIds = new Set<string>();
    for (const occ of occasions.slice(0, 200)) {
      if (!occ?.id || !occ?.monthDay) continue;
      const storeKey = `${uid}:${occ.id}`;
      incomingIds.add(storeKey);
      const existing = occasionRemindersStore[storeKey];
      occasionRemindersStore[storeKey] = {
        id: occ.id,
        ownerId: uid,
        category: String(occ.category || 'personal'),
        title: String(occ.title || 'Special Occasion'),
        contactName: String(occ.contactName || 'Contact'),
        monthDay: String(occ.monthDay),
        reminderDaysBefore: Math.max(0, Math.min(30, Number(occ.reminderDaysBefore ?? 2))),
        lastNotifiedDateIso: existing?.lastNotifiedDateIso || '',
      };
    }

    // Remove deleted occasions for this user
    for (const key of Object.keys(occasionRemindersStore)) {
      if (key.startsWith(`${uid}:`) && !incomingIds.has(key)) {
        delete occasionRemindersStore[key];
      }
    }
    saveOccasionRemindersStore();
    void processDueOccasionRemindersLoop();
    res.json({ synced: incomingIds.size });
  });

  app.post('/api/triggers/sync', requireFirebaseUser, requireActiveSubscription, async (req: AuthedRequest, res) => {
    try {
      const uid = req.authUser!.uid;
      const { triggers = [], webhookUrl = '' } = req.body as {
        triggers?: ServerTriggerRecord[];
        webhookUrl?: string;
      };

      let cleanWebhook = '';
      if (webhookUrl && webhookUrl.trim()) {
        cleanWebhook = await validateSafeWebhookUrl(webhookUrl);
      }

      // First run due check so any elapsed triggers flip immediately
      await processDueTriggersLoop();

      const clientIds = new Set<string>();
      for (const t of triggers) {
        if (!t?.id || typeof t.id !== 'string') continue;
        clientIds.add(t.id);
        const existing = triggerStore[t.id];
        if (existing && existing.ownerId !== uid) continue;

        // If server already triggered/delivered/failed while client was away, preserve server outcome
        if (
          existing &&
          (existing.status === 'delivered' ||
            existing.status === 'triggered' ||
            existing.status === 'failed') &&
          t.status === 'scheduled'
        ) {
          continue;
        }

        triggerStore[t.id] = {
          id: t.id,
          ownerId: uid,
          category: String(t.category || 'custom'),
          contactId: String(t.contactId || ''),
          contactName: String(t.contactName || ''),
          recipientEmail: String(t.recipientEmail || ''),
          recipientPhone: String(t.recipientPhone || ''),
          recipientSocial: String(t.recipientSocial || ''),
          channel: String(t.channel || 'email'),
          subject: String(t.subject || ''),
          body: String(t.body || ''),
          scheduledAtIso: String(t.scheduledAtIso || ''),
          scheduledUtcMs: Number(t.scheduledUtcMs || 0),
          isActive: Boolean(t.isActive),
          repeatAnnually: Boolean(t.repeatAnnually),
          status: t.status || 'scheduled',
          deliveryMethod: String(t.deliveryMethod || ''),
          deliveryNote: String(t.deliveryNote || ''),
          lastAttemptAtIso: String(t.lastAttemptAtIso || ''),
          deliveredAtIso: String(t.deliveredAtIso || ''),
          webhookUrl: cleanWebhook,
        };
      }

      saveTriggerStore();

      const updatesForUser = Object.values(triggerStore).filter((r) => r.ownerId === uid);
      res.json({ triggers: updatesForUser });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to sync scheduled triggers.',
      });
    }
  });

  app.post('/api/triggers/test-webhook', requireFirebaseUser, async (req, res) => {
    try {
      const { webhookUrl } = req.body as { webhookUrl?: string };
      if (!webhookUrl?.trim()) {
        res.status(400).json({ error: 'Please enter an HTTPS webhook URL first.' });
        return;
      }
      const safeUrl = await validateSafeWebhookUrl(webhookUrl);
      const hookResp = await fetch(safeUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: 'keepup.webhook.test',
          message: 'Kee Pup automated message webhook verification test.',
          sentAtIso: new Date().toISOString(),
        }),
      });
      res.json({
        ok: hookResp.ok,
        status: hookResp.status,
        message: hookResp.ok
          ? `Webhook verified (HTTP ${hookResp.status}).`
          : `Webhook endpoint returned HTTP ${hookResp.status}.`,
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Webhook test failed.',
      });
    }
  });

  app.delete('/api/triggers/:id', requireFirebaseUser, (req: AuthedRequest, res) => {
    const uid = req.authUser!.uid;
    const id = req.params.id;
    const existing = triggerStore[id];
    if (existing && existing.ownerId === uid) {
      delete triggerStore[id];
      saveTriggerStore();
    }
    res.json({ removed: true });
  });

  // =========================================================================
  // FLUTTERWAVE BILLING, PUBLIC CONFIG, ANALYTICS & SECURED ADMIN PANEL
  // =========================================================================
  const adminExports = registerAdminAndBillingRoutes({
    app,
    adminApp,
    adminDb,
    isProduction: IS_PRODUCTION,
    port: PORT,
    subscriptionSigningKey: SUBSCRIPTION_SIGNING_KEY,
    requireFirebaseUser,
    verifyFirebaseIdToken,
    deleteQueryInBatches,
    deleteUserFromServerStores: (uid: string) => {
      for (const [id, rec] of Object.entries(triggerStore)) {
        if (rec.ownerId === uid) delete triggerStore[id];
      }
      delete pushSubsStore[uid];
      for (const key of Object.keys(occasionRemindersStore)) {
        if (key.startsWith(`${uid}:`)) delete occasionRemindersStore[key];
      }
      saveTriggerStore();
      savePushSubsStore();
      saveOccasionRemindersStore();
    },
  });
  notifyMobileExpoPush = adminExports.sendExpoPushToUser;

  // =========================================================================
  // AI AGENT, CAMERA VISION SCANNER & MESSAGE ROUTES
  // =========================================================================

  // 0. Camera / Photo Contact List Scanner via OpenAI Vision
  app.post('/api/ai/scan-contacts-image', async (req, res) => {
    try {
      const {
        imageBase64,
        mimeType = 'image/jpeg',
        allowedMode = 'both',
        userHint = '',
      } = req.body as {
        imageBase64?: string;
        mimeType?: string;
        allowedMode?: 'personal' | 'business' | 'both';
        userHint?: string;
      };

      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({ error: 'A captured or uploaded image is required.' });
        return;
      }

      const cleanBase64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
      if (!cleanBase64 || cleanBase64.length > 10_000_000) {
        res.status(400).json({ error: 'Image is empty or exceeds the maximum supported size.' });
        return;
      }

      const modeRule =
        allowedMode === 'personal'
          ? 'Classify ALL extracted contacts into "personal".'
          : allowedMode === 'business'
            ? 'Classify ALL extracted contacts into "business".'
            : 'Classify each extracted entry strictly into "personal" (friends, family, relatives, personal contacts) or "business" (customers, clients, vendors, partners, business names).';

      const systemInstruction = `You are Kee Pup's visual contact list extraction specialist.
Inspect the provided photo or screenshot (which may be a handwritten notebook page, printed roster, spreadsheet photo, contact card, or customer directory).
${modeRule}
Extract EVERY distinct person or business listed in the image into "contacts".
Rules:
- Convert any dates (birthdays, anniversaries, milestones) into "MM-DD" format (e.g., "December 15" or "12/15" -> "12-15"). If a contact has no visible date in the image, leave importantDate as "" and include "Important Date (MM-DD)" in missingFields.
- Populate phone, email, socialOrChannels, relationship, businessName, location, and notesOrMemories whenever visible in the photo.
- Do not invent people, phone numbers, or dates that are not visible.
- Write a helpful summary in "reply" explaining how many contacts were extracted and noting any fields the user should quickly review before adding them to People & Contacts.
- Return JSON with shape: { "reply": string, "contacts": Array<{ category: "personal"|"business", name: string, businessName: string, relationship: string, importantDate: string, occasionType: "Birthday"|"Wedding"|"Anniversary"|"Graduation"|"Promotion"|"Customer Milestone"|"Other", importantDateLabel: string, importantDateYear: string, notesOrMemories: string, phone: string, email: string, socialOrChannels: string, giftIdeasOrTier: string, location: string, missingFields: string[] }> }.`;

      const dataUrl = `data:${mimeType || 'image/jpeg'};base64,${cleanBase64}`;
      const parsed = await openAiChatJson<{ reply: string; contacts: unknown[] }>({
        model: OPENAI_VISION_MODEL,
        system: systemInstruction,
        userContent: [
          {
            type: 'text',
            text: userHint.trim()
              ? `Extract all friends, family, or customer/client contacts from this image. User note: ${userHint.trim()}`
              : 'Extract all friends, family, or customer/client contacts visible in this image.',
          },
          { type: 'image_url', image_url: { url: dataUrl } },
        ],
      });

      res.json({
        reply: parsed.reply || '',
        contacts: Array.isArray(parsed.contacts) ? parsed.contacts : [],
      });
    } catch (err) {
      const { status, message } = parseOpenAiError(err);
      res.status(status).json({ error: message });
    }
  });

  // 1. AI Agent: Read, Retrieve, Update, Add table records + Recommend Library Messages
  app.post('/api/ai/agent-parse', async (req, res) => {
    try {
      const {
        messages,
        allowedMode = 'both',
        todayIso,
        personalContacts = [],
        businessContacts = [],
        occasions = [],
        librarySummary = [],
      } = req.body as {
        messages?: { role: 'user' | 'assistant'; text: string }[];
        allowedMode?: 'personal' | 'business' | 'both';
        todayIso?: string;
        personalContacts?: Record<string, string>[];
        businessContacts?: Record<string, string>[];
        occasions?: Record<string, string>[];
        librarySummary?: { id: string; title: string; category: string; audience: string; tone: string; content: string }[];
      };

      if (!Array.isArray(messages) || messages.length === 0) {
        res.status(400).json({ error: 'Conversation messages are required.' });
        return;
      }

      const conversationText = messages
        .slice(-12)
        .map((m) => `${m.role === 'user' ? 'User' : 'Kee Pup'}: ${m.text}`)
        .join('\n');

      const modeInstruction =
        allowedMode === 'personal'
          ? 'The user only has Personal mode enabled, so classify new contacts as "personal".'
          : allowedMode === 'business'
            ? 'The user only has Business mode enabled, so classify new contacts as "business".'
            : 'Classify contacts strictly into "personal" (friends, family, partner, schoolmates) or "business" (customers, clients, vendors, partners). Personal and Business records must never mix.';

      const systemInstruction = `You are Kee Pup, an AI relationship assistant connected directly to the user's spreadsheet tables:
- Personal Contacts Table (columns: Name | Relationship | Birthday / Special Dates | Personal Memories & What Makes Them Special | Contact Details)
- Business Contacts Table (columns: Name / Business Name | Relationship | Birthday / Business Special Dates | Business Notes / Customer Memories | Contact Details)
- Special Occasions Table (columns: Person / Business | Occasion Type | Occasion Date | Description / Notes | Reminder Status)
- Special Messages Library (120 templates across 12 categories).

Today's date is ${todayIso || new Date().toISOString().slice(0, 10)}.
${modeInstruction}

Current Database Tables:
Personal Contacts Table (${personalContacts.length} rows): ${JSON.stringify(personalContacts.slice(0, 40))}
Business Contacts Table (${businessContacts.length} rows): ${JSON.stringify(businessContacts.slice(0, 40))}
Special Occasions Table (${occasions.length} rows): ${JSON.stringify(occasions.slice(0, 40))}
Special Messages Library (${librarySummary.length} templates): ${JSON.stringify(librarySummary.slice(0, 120))}

Decide the user's intent ("actionType"):
1. "add": User is introducing a NEW person or business to add as a row.
   - Extract all details into "extracted" (convert dates like "December 15" into "12-15").
   - When the user provides partial info, explicitly ask in "reply" for missing details BEFORE saving.
   - Set readyToSave to true as soon as name, category, relationship, and valid MM-DD importantDate are known; otherwise false.
2. "update": User wants to update or add details to an EXISTING person/business row.
   - Set "targetContactId" to the matching row's "id", "category" to "personal" or "business", and populate "extracted" with the COMPLETE merged fields. Set readyToSave to true.
3. "retrieve": User is asking to read, look up, search, or list records from their tables.
   - Answer accurately in "reply" strictly from the provided rows, and list matching rows in "matchedRecords".
4. "recommend_message": User asks to recommend, draft, or personalize a message from the Special Messages library.
   - Pick the best matching templateId from librarySummary, adapt it using the recipient's saved details, and populate "recommendedMessage".
5. "chat": General guidance if none of the above apply.

Return JSON with required fields:
{
  "reply": string,
  "actionType": "add"|"update"|"retrieve"|"recommend_message"|"chat",
  "targetContactId"?: string,
  "category": "personal"|"business",
  "readyToSave": boolean,
  "missingFields": string[],
  "extracted": { "name": string, "businessName": string, "relationship": string, "importantDate": string, "occasionType": string, "importantDateLabel": string, "importantDateYear": string, "notesOrMemories": string, "phone": string, "email": string, "socialOrChannels": string, "giftIdeasOrTier": string, "location": string },
  "matchedRecords"?: Array<{ "id": string, "category": string, "name": string, "relationship": string, "importantDate": string, "summary": string }>,
  "recommendedMessage"?: { "templateId": string, "templateTitle": string, "category": string, "personalizedSubject": string, "personalizedBody": string, "recipientName": string, "recipientCategory": string, "recipientId": string }
}`;

      const parsed = await openAiChatJson<Record<string, unknown>>({
        system: systemInstruction,
        userContent: `Conversation:\n\n${conversationText}`,
      });
      res.json(parsed);
    } catch (err) {
      const { status, message } = parseOpenAiError(err);
      res.status(status).json({ error: message });
    }
  });

  // 1b. Special Messages Library: Personalize, Rewrite, Shorten, Expand, Change Tone, or Generate New
  app.post('/api/ai/personalize-library-message', async (req, res) => {
    try {
      const {
        templateTitle,
        templateCategory,
        templateContent,
        operation = 'personalize',
        desiredTone,
        customInstruction,
        recipient,
      } = req.body as {
        templateTitle?: string;
        templateCategory: string;
        templateContent?: string;
        operation?: 'personalize' | 'rewrite' | 'shorten' | 'expand' | 'change_tone' | 'generate_new';
        desiredTone?: string;
        customInstruction?: string;
        recipient?: {
          category: 'personal' | 'business';
          name: string;
          businessName?: string;
          relationship?: string;
          notes?: string;
        };
      };

      const isBusiness =
        recipient?.category === 'business' || templateCategory === 'Appreciation and Thank-You Messages';

      const systemInstruction = `You are Kee Pup's relationship message editor.
${
  isBusiness && recipient?.category === 'business'
    ? 'Recipient context is BUSINESS: maintain a professional, warm, respectful, and customer-oriented tone.'
    : 'Recipient context is PERSONAL: write in a sweet, warm, emotional, friendly, thoughtful (or romantic if partner/spouse) tone.'
}
Perform the requested operation ("${operation}") cleanly and return JSON: { "subject": string, "body": string, "toneUsed": string }.`;

      const prompt = `Category: ${templateCategory}
Operation: ${operation}
${desiredTone ? `Target Tone: ${desiredTone}` : ''}
${templateTitle ? `Template Title: ${templateTitle}` : ''}
${templateContent ? `Starting Message:\n${templateContent}` : ''}
${
  recipient
    ? `Recipient Details:\nName: ${recipient.name}\nCategory: ${recipient.category}\nRelationship: ${recipient.relationship || ''}\n${recipient.businessName ? `Business: ${recipient.businessName}\n` : ''}Notes/Memories: ${recipient.notes || 'None'}`
    : 'No specific recipient selected; keep it versatile and ready to send.'
}
${customInstruction ? `Extra Guidance: ${customInstruction}` : ''}`;

      const parsed = await openAiChatJson<{ subject: string; body: string; toneUsed: string }>({
        system: systemInstruction,
        userContent: prompt,
      });
      res.json(parsed);
    } catch (err) {
      const { status, message } = parseOpenAiError(err);
      res.status(status).json({ error: message });
    }
  });

  // 1c. Special Messages Library: AI Recommend Best Templates for a Recipient/Occasion
  app.post('/api/ai/recommend-library-messages', async (req, res) => {
    try {
      const { recipient, occasionType, occasionNotes, libraryIndex } = req.body as {
        recipient: {
          category: 'personal' | 'business';
          name: string;
          businessName?: string;
          relationship?: string;
          notes?: string;
        };
        occasionType: string;
        occasionNotes?: string;
        libraryIndex: { id: string; title: string; category: string; audience: string; tone: string; content: string }[];
      };

      const parsed = await openAiChatJson<{ recommendations?: unknown[] }>({
        system: `${
          recipient.category === 'business'
            ? 'Strictly choose business-appropriate, professional, warm, customer-oriented messages.'
            : 'Strictly choose personal, emotional, sweet, friendly, comforting, or romantic (where appropriate) messages.'
        } Return JSON: { "recommendations": Array<{ "templateId": string, "reason": string, "personalizedSubject": string, "personalizedBody": string }> }.`,
        userContent: `Select the 3 best message templates from libraryIndex for this recipient and occasion, and personalize each one with their name, relationship, and saved memories/notes.
Recipient: ${JSON.stringify(recipient)}
Occasion Type: ${occasionType}
Occasion Notes: ${occasionNotes || ''}
Library Index: ${JSON.stringify(libraryIndex)}`,
      });
      res.json({ recommendations: Array.isArray(parsed.recommendations) ? parsed.recommendations : [] });
    } catch (err) {
      const { status, message } = parseOpenAiError(err);
      res.status(status).json({ error: message });
    }
  });

  // 2. Voice Note Audio Transcription via OpenAI Whisper
  app.post('/api/ai/transcribe', async (req, res) => {
    try {
      const { audioBase64, mimeType } = req.body as {
        audioBase64?: string;
        mimeType?: string;
      };
      if (!audioBase64 || !mimeType) {
        res.status(400).json({ error: 'Audio data and MIME type are required.' });
        return;
      }
      const transcript = await openAiTranscribe(audioBase64, mimeType);
      res.json({ transcript });
    } catch (err) {
      const { status, message } = parseOpenAiError(err);
      res.status(status).json({ error: message });
    }
  });

  // 3. Personalized AI Message Generation (distinct Personal vs Business tones)
  app.post('/api/ai/generate-message', async (req, res) => {
    try {
      const { category, contact, occasion, channel, tonePreference, customGuidance } = req.body as {
        category: 'personal' | 'business';
        contact: Record<string, string>;
        occasion: { title: string; occasionType: string; monthDay: string };
        channel: string;
        tonePreference?: string;
        customGuidance?: string;
      };

      if (!category || !contact?.name || !occasion?.title) {
        res.status(400).json({ error: 'Category, contact details, and occasion details are required.' });
        return;
      }

      const isPersonal = category === 'personal';
      const systemInstruction = isPersonal
        ? `You are writing a personal celebration message for someone close to the user.
Tone requirements:
- Sweet, emotional, friendly, thoughtful, and heartfelt.
- If the relationship indicates a romantic partner (spouse, wife, husband, partner, girlfriend, boyfriend, fiancé), make it genuinely affectionate and romantic where appropriate.
- Naturally weave in specific personal memories or details from their profile so it feels deeply personal, never generic or corporate.
- Match the message length to the channel (${channel === 'sms' ? 'concise 2-4 sentences' : 'warm 1-2 short paragraphs'}).
Return JSON: { "subject": string, "body": string, "toneUsed": string }.`
        : `You are writing a business relationship message for a valued customer, client, or partner.
Tone requirements:
- Professional, warm, respectful, appreciative, and customer-oriented.
- Mention their name, company (if known), and subtly honor any business preferences or milestones without sounding robotic or overly intimate.
- Match the message length to the channel (${channel === 'sms' ? 'crisp 2-3 polite sentences' : 'polished short email or note'}).
Return JSON: { "subject": string, "body": string, "toneUsed": string }.`;

      const prompt = `Draft a ${channel} message for this ${category} occasion:
Contact Name: ${contact.name}
Relationship: ${contact.relationship || ''}
${contact.businessName ? `Business Name: ${contact.businessName}` : ''}
Occasion: ${occasion.title} (${occasion.occasionType} on ${occasion.monthDay})
${isPersonal ? `Personal Memories / What Makes Them Special: ${contact.memories || 'None recorded yet'}` : `Business Notes / Customer Preferences: ${contact.businessNotes || 'None recorded yet'}`}
${contact.giftIdeas ? `Gift/Thoughtful Note: ${contact.giftIdeas}` : ''}
${tonePreference ? `Requested Tone Adjustment: ${tonePreference}` : ''}
${customGuidance ? `User Guidance: ${customGuidance}` : ''}`;

      const parsed = await openAiChatJson<{ subject: string; body: string; toneUsed: string }>({
        system: systemInstruction,
        userContent: prompt,
      });
      res.json(parsed);
    } catch (err) {
      const { status, message } = parseOpenAiError(err);
      res.status(status).json({ error: message });
    }
  });

  // 4. AI Voice Assistant Greeting & Upcoming Occasions Briefing (OpenAI Text + TTS)
  app.post('/api/ai/voice-briefing', async (req, res) => {
    try {
      const { userName, partOfDay, occasionsSummary, voiceName = 'Kore' } = req.body as {
        userName?: string;
        partOfDay?: string;
        occasionsSummary?: {
          contactName: string;
          title: string;
          category: 'personal' | 'business';
          daysUntil: number;
        }[];
        voiceName?: string;
      };

      const firstName = (userName || 'there').split(' ')[0];
      const greeting = `Good ${partOfDay || 'morning'}, ${firstName}!`;
      const items = Array.isArray(occasionsSummary) ? occasionsSummary : [];

      let script = '';
      if (items.length === 0) {
        script = `${greeting} Welcome to Kee Pup. You have no upcoming occasions in the next two weeks. Whenever you add a friend, family member, or client, I will keep track of every special date and remind you two days ahead.`;
      } else {
        const urgentTwoDays = items.filter((o) => o.daysUntil <= 2);
        const laterUpcoming = items.filter((o) => o.daysUntil > 2);

        const parts: string[] = [
          `${greeting} You have ${items.length} upcoming ${items.length === 1 ? 'occasion' : 'occasions'}.`,
        ];

        for (const item of urgentTwoDays.slice(0, 3)) {
          const when =
            item.daysUntil === 0
              ? 'today'
              : item.daysUntil === 1
                ? 'tomorrow'
                : 'in two days';
          parts.push(`${item.title} is ${when}.`);
        }

        if (laterUpcoming.length > 0) {
          const businessCount = laterUpcoming.filter((o) => o.category === 'business').length;
          const personalCount = laterUpcoming.filter((o) => o.category === 'personal').length;
          const segments: string[] = [];
          if (personalCount > 0) {
            segments.push(`${personalCount} personal ${personalCount === 1 ? 'occasion' : 'occasions'}`);
          }
          if (businessCount > 0) {
            segments.push(`${businessCount} client ${businessCount === 1 ? 'milestone' : 'milestones'}`);
          }
          if (segments.length > 0) {
            parts.push(`Also coming up soon: ${segments.join(' and ')}.`);
          }
        }
        script = parts.join(' ');
      }

      if (!getOpenAiKey()) {
        res.json({ script, audioBase64: null, mimeType: null });
        return;
      }

      try {
        const base64Audio = await openAiTts(script, voiceName);
        res.json({
          script,
          audioBase64: base64Audio,
          mimeType: base64Audio ? 'audio/mpeg' : null,
        });
      } catch (ttsErr) {
        const parsed = parseOpenAiError(ttsErr);
        res.json({
          script,
          audioBase64: null,
          mimeType: null,
          ttsWarning: parsed.message,
        });
      }
    } catch (err) {
      const { status, message } = parseOpenAiError(err);
      res.status(status).json({ error: message });
    }
  });

  // 5. Relationship Insights & Follow-up Suggestions
  app.post('/api/ai/relationship-insights', async (req, res) => {
    try {
      const { personalContacts, businessContacts, upcomingOccasions } = req.body as {
        personalContacts: { name: string; relationship: string; memories: string }[];
        businessContacts: { name: string; businessName: string; relationship: string; businessNotes: string }[];
        upcomingOccasions: { title: string; category: string; daysUntil: number }[];
      };

      const totalCount = (personalContacts?.length || 0) + (businessContacts?.length || 0);
      if (totalCount === 0) {
        res.json({ insights: [] });
        return;
      }

      const parsed = await openAiChatJson<{ insights?: unknown[] }>({
        system:
          'You are a thoughtful relationship strategist. Provide concise, practical follow-up ideas separated by personal vs business context. Return JSON: { "insights": Array<{ "category": "personal"|"business", "contactName": string, "title": string, "suggestion": string }> }.',
        userContent: `Generate up to 3 concrete, actionable relationship follow-up suggestions strictly based on these real contacts and occasions. Never invent people who are not listed.
Personal contacts: ${JSON.stringify((personalContacts || []).slice(0, 12))}
Business contacts: ${JSON.stringify((businessContacts || []).slice(0, 12))}
Upcoming occasions: ${JSON.stringify((upcomingOccasions || []).slice(0, 12))}`,
      });
      res.json({ insights: Array.isArray(parsed.insights) ? parsed.insights : [] });
    } catch (err) {
      const { status, message } = parseOpenAiError(err);
      res.status(status).json({ error: message });
    }
  });

  app.get('/sitemap.xml', (_req, res) => {
    const filePath = path.resolve(__dirname, IS_PRODUCTION ? 'dist/sitemap.xml' : 'public/sitemap.xml');
    res.type('application/xml').sendFile(filePath);
  });

  app.get('/robots.txt', (_req, res) => {
    const filePath = path.resolve(__dirname, IS_PRODUCTION ? 'dist/robots.txt' : 'public/robots.txt');
    res.type('text/plain').sendFile(filePath);
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kee Pup server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Kee Pup server:', err);
  process.exit(1);
});

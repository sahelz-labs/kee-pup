import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import type { App as AdminApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import {
  FieldValue,
  type Firestore,
  type Query,
  type QueryDocumentSnapshot,
} from 'firebase-admin/firestore';

export type AdminRole = 'super_admin' | 'admin' | 'support';

export interface AuthedUser {
  uid: string;
  email: string;
  emailVerified?: boolean;
}

export interface AdminRequest extends Request {
  authUser?: AuthedUser;
  adminUser?: {
    uid: string;
    email: string;
    role: AdminRole;
  };
}

export interface FreeTierLimits {
  maxContacts: number;
  maxAiCallsPerDay: number;
  maxTemplates: number;
  allowWhatsAppHandoff: boolean;
  allowCsvExport: boolean;
  allowAutoTriggers: boolean;
  allowVoiceBriefing: boolean;
  allowCameraScan: boolean;
}

export interface BillingConfig {
  currency: 'USD';
  trialDays: number;
  monthlyPriceUsd: number;
  annualPriceUsd: number;
  trialLabel: string;
  monthlyLabel: string;
  annualLabel: string;
  trialDescription: string;
  monthlyDescription: string;
  annualDescription: string;
  trialPoints: string[];
  monthlyPoints: string[];
  annualPoints: string[];
  googlePlayUrl: string;
  androidApkUrl: string;
  androidApkVersion: string;
  maintenanceBanner: string;
  announcementBanner?: string;
  announcementEnabled?: boolean;
  heroBadge?: string;
  heroHeadline?: string;
  heroSubtitle?: string;
  heroImageUrl?: string;
  featureHighlights?: string[];
  aiRateLimitPerMinute: number;
  freeLimits: FreeTierLimits;
  updatedAtIso: string;
  updatedBy: string;
}

export const DEFAULT_FREE_LIMITS: FreeTierLimits = {
  maxContacts: 5,
  maxAiCallsPerDay: 3,
  maxTemplates: 12,
  allowWhatsAppHandoff: false,
  allowCsvExport: false,
  allowAutoTriggers: false,
  allowVoiceBriefing: false,
  allowCameraScan: false,
};

export const DEFAULT_BILLING_CONFIG: BillingConfig = {
  currency: 'USD',
  trialDays: 7,
  monthlyPriceUsd: 1.5,
  annualPriceUsd: 12.0,
  trialLabel: '7-Day Pro Trial',
  monthlyLabel: 'Monthly',
  annualLabel: 'Annual',
  trialDescription: 'Add your card to unlock all AI & automation features free for 7 days. Auto-renews after trial unless cancelled.',
  monthlyDescription: 'Flexible month-to-month access with full AI & automation.',
  annualDescription: 'Best value for staying consistent all year round.',
  trialPoints: [
    'Full AI Agent, Camera Scan & Voice Briefings',
    'Automated email, webhook & annual triggers',
    'Unlimited contacts & out-of-app push alerts',
    'Cancel anytime before day 7 or stay on Free',
  ],
  monthlyPoints: [
    'Unlimited contacts & special occasions',
    'Scheduled auto-triggers & webhooks',
    'Out-of-app Web & Android push alerts',
    'Cancel anytime in Settings',
  ],
  annualPoints: [
    'Everything in Monthly',
    'Save 33% compared to monthly billing',
    'Priority sync across Web & Android',
    'Supports ongoing AI & push infrastructure',
  ],
  googlePlayUrl: '',
  androidApkUrl: '',
  androidApkVersion: 'v1.0.0',
  maintenanceBanner: '',
  announcementBanner: '',
  announcementEnabled: false,
  heroBadge: 'Web & Native Android App · By Sahelz Labs',
  heroHeadline: 'Remember. Reach. Stay Close.',
  heroSubtitle: 'Kee Pup keeps your friends and family completely separate from your business clients, reminds you before every big date (even offline on Android), and writes thoughtful AI wishes that sound like you.',
  heroImageUrl: 'https://images.unsplash.com/photo-1511632765486-a01980e01a18?auto=format&fit=crop&w=1400&q=80',
  featureHighlights: [
    'Strict Personal vs. Business Contact Isolation',
    'Offline Android Reminders & Native Phone Contact Sync',
    'AI Camera List Scanner & Handwritten Note Import',
    'Morning Voice Briefings for Upcoming Occasions',
    '120+ Personalized Message Templates & Tone Controls',
    'One-Tap WhatsApp, SMS, Email & Automated Triggers',
  ],
  aiRateLimitPerMinute: 30,
  freeLimits: DEFAULT_FREE_LIMITS,
  updatedAtIso: new Date().toISOString(),
  updatedBy: 'system',
};

const CONFIG_TMP_PATH = path.resolve(os.tmpdir(), 'keepup_billing_config.json');
const VISITS_TMP_PATH = path.resolve(os.tmpdir(), 'keepup_site_visits.json');
const ADMINS_TMP_PATH = path.resolve(os.tmpdir(), 'keepup_admin_users.json');

let cachedConfig: { value: BillingConfig; expiresAt: number } | null = null;

function getBootstrapSuperAdmins(): Set<string> {
  const extra = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return new Set(['sahelzlabs@gmail.com', ...extra]);
}

function parseDeviceInfo(ua: string): { deviceType: 'mobile' | 'tablet' | 'desktop'; browser: string } {
  const lower = ua.toLowerCase();
  const deviceType = /ipad|tablet/.test(lower)
    ? 'tablet'
    : /mobi|android|iphone|ipod/.test(lower)
      ? 'mobile'
      : 'desktop';
  const browser = lower.includes('edg/')
    ? 'Edge'
    : lower.includes('chrome/')
      ? 'Chrome'
      : lower.includes('safari/') && !lower.includes('chrome/')
        ? 'Safari'
        : lower.includes('firefox/')
          ? 'Firefox'
          : 'Other';
  return { deviceType, browser };
}

export async function getBillingConfig(adminDb: Firestore | null): Promise<BillingConfig> {
  if (cachedConfig && Date.now() < cachedConfig.expiresAt) {
    return cachedConfig.value;
  }
  if (adminDb) {
    try {
      const snap = await adminDb.collection('app_config').doc('billing').get();
      if (snap.exists) {
        const merged = { ...DEFAULT_BILLING_CONFIG, ...(snap.data() as Partial<BillingConfig>) };
        cachedConfig = { value: merged, expiresAt: Date.now() + 30_000 };
        return merged;
      }
      await adminDb.collection('app_config').doc('billing').set(DEFAULT_BILLING_CONFIG);
    } catch (err) {
      console.error('[kee-pup] Failed to load billing config:', err);
    }
  } else {
    try {
      if (fs.existsSync(CONFIG_TMP_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(CONFIG_TMP_PATH, 'utf8')) as Partial<BillingConfig>;
        const merged = { ...DEFAULT_BILLING_CONFIG, ...parsed };
        cachedConfig = { value: merged, expiresAt: Date.now() + 30_000 };
        return merged;
      }
    } catch {
      // ignore
    }
  }
  cachedConfig = { value: DEFAULT_BILLING_CONFIG, expiresAt: Date.now() + 30_000 };
  return DEFAULT_BILLING_CONFIG;
}

export async function saveBillingConfig(
  adminDb: Firestore | null,
  next: BillingConfig,
): Promise<BillingConfig> {
  cachedConfig = { value: next, expiresAt: Date.now() + 30_000 };
  if (adminDb) {
    await adminDb.collection('app_config').doc('billing').set(next, { merge: true });
  } else {
    fs.writeFileSync(CONFIG_TMP_PATH, JSON.stringify(next, null, 2), 'utf8');
  }
  return next;
}

export interface AdminSetupDeps {
  app: Express;
  adminApp: AdminApp | null;
  adminDb: Firestore | null;
  isProduction: boolean;
  port: number;
  subscriptionSigningKey: string;
  requireFirebaseUser: (req: AdminRequest, res: Response, next: NextFunction) => Promise<void>;
  verifyFirebaseIdToken?: (
    idToken: string,
  ) => Promise<{ uid: string; email: string; emailVerified: boolean }>;
  deleteUserFromServerStores: (uid: string) => void;
  deleteQueryInBatches: (q: Query) => Promise<void>;
}

export function registerAdminAndBillingRoutes(deps: AdminSetupDeps): {
  sendExpoPushToUser: (
    uid: string,
    msg: { title: string; body: string; data?: Record<string, unknown> },
  ) => Promise<number>;
} {
  const {
    app,
    adminApp,
    adminDb,
    isProduction,
    port,
    subscriptionSigningKey,
    requireFirebaseUser,
    verifyFirebaseIdToken,
    deleteUserFromServerStores,
    deleteQueryInBatches,
  } = deps;

  async function resolveAdminRole(email: string): Promise<AdminRole | null> {
    const clean = email.trim().toLowerCase();
    if (!clean) return null;
    if (getBootstrapSuperAdmins().has(clean)) return 'super_admin';

    if (adminDb) {
      const snap = await adminDb.collection('admin_users').doc(clean).get();
      if (snap.exists) {
        const data = snap.data() as { role?: AdminRole; active?: boolean };
        if (data.active !== false && data.role) return data.role;
      }
    } else {
      try {
        if (fs.existsSync(ADMINS_TMP_PATH)) {
          const list = JSON.parse(fs.readFileSync(ADMINS_TMP_PATH, 'utf8')) as Array<{
            email: string;
            role: AdminRole;
            active?: boolean;
          }>;
          const found = list.find((a) => a.email === clean && a.active !== false);
          if (found) return found.role;
        }
      } catch {
        // ignore
      }
    }
    return null;
  }

  async function requireAdmin(req: AdminRequest, res: Response, next: NextFunction) {
    await requireFirebaseUser(req, res, async () => {
      try {
        const user = req.authUser;
        if (!user?.email) {
          res.status(403).json({ error: 'Verified admin email is required.' });
          return;
        }
        if (user.emailVerified === false) {
          res.status(403).json({ error: 'Verify your Google account email before accessing /admin.' });
          return;
        }
        if (adminApp) {
          const authRecord = await getAdminAuth(adminApp).getUser(user.uid);
          if (authRecord.disabled) {
            res.status(403).json({ error: 'This administrator account has been disabled.' });
            return;
          }
        }
        const role = await resolveAdminRole(user.email);
        if (!role) {
          res.status(403).json({ error: 'Access denied. You do not have admin privileges.' });
          return;
        }
        req.adminUser = { uid: user.uid, email: user.email.toLowerCase(), role };
        next();
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Unable to verify admin access.',
        });
      }
    });
  }

  function requireSuperAdmin(req: AdminRequest, res: Response, next: NextFunction) {
    if (req.adminUser?.role !== 'super_admin') {
      res.status(403).json({ error: 'Super Admin privileges are required for this action.' });
      return;
    }
    next();
  }

  async function logAdminAudit(
    actor: { uid: string; email: string },
    action: string,
    target: string,
    detail: string,
  ): Promise<void> {
    if (!adminDb) return;
    try {
      await adminDb.collection('admin_audit_logs').add({
        actorUid: actor.uid,
        actorEmail: actor.email,
        action,
        target,
        detail,
        createdAtIso: new Date().toISOString(),
      });
    } catch (err) {
      console.error('[kee-pup] Audit log failed:', err);
    }
  }

  async function activateSubscriptionOnServer(params: {
    uid: string;
    plan: 'monthly' | 'annual' | 'free_trial';
    status: 'trialing' | 'active' | 'cancelled' | 'expired';
    priceUsd: number;
    durationDays: number;
    autoRenew: boolean;
    paymentMethodLabel: string;
    transactionId: string;
    verificationMode: 'flutterwave_live' | 'verified_checkout' | 'admin_grant';
    recordTransaction: boolean;
    note?: string;
  }) {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + params.durationDays * 24 * 60 * 60 * 1000);
    const activatedAtIso = now.toISOString();
    const expiresAtIso = expiresAt.toISOString();
    const autoRenewConsentAtIso = params.autoRenew ? activatedAtIso : '';
    const billingCycle = params.plan === 'free_trial' ? 'trial' : params.plan;
    const paymentStatus =
      params.plan === 'free_trial'
        ? 'trial_active'
        : params.status === 'cancelled'
          ? 'cancelled'
          : params.status === 'expired'
            ? 'expired'
            : 'paid';

    const signaturePayload = `${params.uid}:${params.plan}:${params.priceUsd}:${params.transactionId}:${expiresAtIso}`;
    const verificationSignature = crypto
      .createHmac('sha256', subscriptionSigningKey)
      .update(signaturePayload)
      .digest('hex');

    const subPayload = {
      uid: params.uid,
      plan: params.plan,
      status: params.status,
      priceUsd: params.priceUsd,
      billingCycle,
      activatedAtIso,
      expiresAtIso,
      autoRenew: params.autoRenew,
      autoRenewConsentAtIso,
      paymentStatus,
      paymentMethodLabel: params.paymentMethodLabel.slice(0, 80),
      lastTransactionId: params.transactionId.slice(0, 128),
      verificationSignature,
      renewalReminderDaysBefore: 5,
      dismissedNoticeForPeriod: '',
      updatedAt: FieldValue.serverTimestamp(),
    };

    let txPayload: Record<string, unknown> | null = null;
    if (adminDb) {
      const subRef = adminDb.collection('subscriptions').doc(params.uid);
      const existing = await subRef.get();
      await subRef.set(
        existing.exists ? subPayload : { ...subPayload, createdAt: FieldValue.serverTimestamp() },
        { merge: true },
      );

      if (params.recordTransaction && params.plan !== 'free_trial' && params.priceUsd > 0) {
        txPayload = {
          ownerId: params.uid,
          plan: params.plan,
          amountUsd: params.priceUsd,
          currency: 'USD',
          status: 'verified',
          paymentMethodLabel: params.paymentMethodLabel.slice(0, 80),
          autoRenewConsented: params.autoRenew,
          verificationMode: params.verificationMode,
          verificationSignature,
          paidAtIso: activatedAtIso,
          createdAt: FieldValue.serverTimestamp(),
        };
        await adminDb.collection('payment_transactions').doc(params.transactionId).set(txPayload);
      }

      await adminDb.collection('activities').add({
        ownerId: params.uid,
        category: 'system',
        action:
          params.verificationMode === 'admin_grant'
            ? `Admin updated plan to ${params.plan}`
            : `Activated ${params.plan === 'annual' ? 'Annual Plan' : 'Monthly Plan'} ($${params.priceUsd.toFixed(2)} USD)`,
        detail: params.note || `Receipt ${params.transactionId}`,
        createdAt: FieldValue.serverTimestamp(),
      });
    }

    return {
      subscription: {
        ...subPayload,
        createdAt: activatedAtIso,
        updatedAt: activatedAtIso,
      },
      transaction: txPayload
        ? { id: params.transactionId, ...txPayload, createdAt: activatedAtIso }
        : null,
      verificationSignature,
    };
  }

  async function sendExpoPushToUser(
    uid: string,
    msg: { title: string; body: string; data?: Record<string, unknown> },
  ): Promise<number> {
    if (!adminDb || !uid) return 0;
    try {
      const snap = await adminDb.collection('mobile_push_tokens').doc(uid).get();
      if (!snap.exists) return 0;
      const tokens = Array.isArray((snap.data() as { tokens?: unknown[] }).tokens)
        ? ((snap.data() as { tokens: string[] }).tokens).filter((t) =>
            typeof t === 'string' && (t.startsWith('ExponentPushToken[') || t.startsWith('ExpoPushToken[')),
          )
        : [];
      if (tokens.length === 0) return 0;
      const messages = tokens.map((to) => ({
        to,
        sound: 'default',
        title: msg.title,
        body: msg.body,
        data: msg.data || {},
        priority: 'high',
        channelId: 'keepup-reminders',
      }));
      const resp = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(messages),
      });
      if (!resp.ok) {
        console.warn('[kee-pup] Expo Push failed:', resp.status, await resp.text().catch(() => ''));
        return 0;
      }
      return tokens.length;
    } catch (err) {
      console.warn('[kee-pup] Expo Push error:', err);
      return 0;
    }
  }

  async function sendActivityEmailDetailed(params: {
    to: string;
    subject: string;
    heading: string;
    body: string;
  }): Promise<{ ok: boolean; from: string; error?: string }> {
    const apiKey = (process.env.RESEND_API_KEY || '').trim();
    const from = (process.env.RESEND_FROM_EMAIL || '').trim() || 'Kee Pup <onboarding@resend.dev>';
    if (!apiKey) {
      console.warn('[kee-pup] Resend skipped: RESEND_API_KEY is not configured.');
      return { ok: false, from, error: 'RESEND_API_KEY is missing in environment variables.' };
    }
    if (!params.to) return { ok: false, from, error: 'Recipient email is empty.' };
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [params.to],
          subject: params.subject,
          text: `${params.heading}\n\n${params.body}\n\n— Kee Pup by Sahelz Labs`,
          html: `<div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:20px;border:1px solid #e2e8f0;border-radius:12px"><h2 style="color:#0f766e;margin-top:0">${params.heading}</h2><p style="color:#334155;line-height:1.6">${params.body.replace(/\n/g, '<br/>')}</p><hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0"/><p style="color:#64748b;font-size:12px">Kee Pup · Sahelz Labs</p></div>`,
        }),
      });
      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        console.warn(`[kee-pup] Resend HTTP ${resp.status} to ${params.to}:`, errText);
        return { ok: false, from, error: errText || `Resend returned HTTP ${resp.status}` };
      }
      return { ok: true, from };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error sending email.';
      console.warn('[kee-pup] Resend fetch error:', msg);
      return { ok: false, from, error: msg };
    }
  }

  async function sendActivityEmail(params: {
    to: string;
    subject: string;
    heading: string;
    body: string;
  }): Promise<boolean> {
    const res = await sendActivityEmailDetailed(params);
    return res.ok;
  }

  async function processDueTrialChargesLoop() {
    if (!adminDb) return;
    const flwKey = (process.env.FLW_SECRET_KEY || '').trim();
    const nowMs = Date.now();
    try {
      const snap = await adminDb
        .collection('subscriptions')
        .where('plan', '==', 'free_trial')
        .where('status', '==', 'trialing')
        .get();
      const cfg = await getBillingConfig(adminDb);
      for (const d of snap.docs) {
        const sub = d.data() as Record<string, unknown>;
        const expMs = typeof sub.expiresAtIso === 'string' ? new Date(sub.expiresAtIso).getTime() : 0;
        if (!Number.isFinite(expMs)) continue;

        // 2-Day "Remember to Cancel" Trial Ending Reminder Email
        const msLeft = expMs - nowMs;
        if (msLeft > 0 && msLeft <= 2 * 86_400_000 && !sub.trialEndingEmailSent) {
          const uid = d.id;
          const tokenSnap = await adminDb.collection('billing_tokens').doc(uid).get();
          const tokenData = tokenSnap.exists ? (tokenSnap.data() as Record<string, unknown>) : null;
          const userEmail = typeof tokenData?.email === 'string' ? tokenData.email : '';
          const targetPlan = sub.trialAutoChargePlan === 'annual' ? 'annual' : 'monthly';
          const renewPrice = targetPlan === 'annual' ? cfg.annualPriceUsd : cfg.monthlyPriceUsd;
          if (userEmail) {
            await sendActivityEmail({
              to: userEmail,
              subject: 'Reminder: Your Kee Pup Pro Trial ends in 2 days',
              heading: 'Your 7-Day Pro Trial is ending soon',
              body: `Your Kee Pup Pro Trial ends on ${String(sub.expiresAtIso).slice(0, 10)}. If you keep auto-renew on, your card will be billed $${renewPrice.toFixed(2)} USD for the ${targetPlan} plan. Want to switch to Free? Cancel anytime in Settings → Subscription before then.`,
            });
          }
          await d.ref.set({ trialEndingEmailSent: true }, { merge: true });
          continue;
        }

        if (expMs > nowMs) continue;

        const uid = d.id;
        const targetPlan = sub.trialAutoChargePlan === 'annual' ? 'annual' : 'monthly';
        const tokenSnap = await adminDb.collection('billing_tokens').doc(uid).get();
        const tokenData = tokenSnap.exists ? (tokenSnap.data() as Record<string, unknown>) : null;
        const flwToken = typeof tokenData?.flwToken === 'string' ? tokenData.flwToken : '';
        const userEmail = typeof tokenData?.email === 'string' ? tokenData.email : '';

        if (sub.autoRenew && flwToken && flwKey) {
          const amountUsd = targetPlan === 'annual' ? cfg.annualPriceUsd : cfg.monthlyPriceUsd;
          const chargeResp = await fetch('https://api.flutterwave.com/v3/tokenized-charges', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${flwKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              token: flwToken,
              currency: 'USD',
              amount: amountUsd,
              email: userEmail || 'customer@keepup.app',
              tx_ref: `kp_auto_${targetPlan}_${uid}_${nowMs}`,
              narration: `Kee Pup ${targetPlan} auto-charge after trial`,
            }),
          });
          const chargeData = (await chargeResp.json().catch(() => ({}))) as {
            status?: string;
            data?: { id?: number; status?: string };
          };
          if (chargeResp.ok && chargeData.status === 'success' && chargeData.data?.status === 'successful') {
            await activateSubscriptionOnServer({
              uid,
              plan: targetPlan,
              status: 'active',
              priceUsd: amountUsd,
              durationDays: targetPlan === 'annual' ? 365 : 30,
              autoRenew: true,
              paymentMethodLabel: `Saved Card •••• ${String(sub.cardLast4 || '****')}`,
              transactionId: `flw_tok_${chargeData.data.id || nowMs}`,
              verificationMode: 'flutterwave_live',
              recordTransaction: true,
            });
            await sendActivityEmail({
              to: userEmail,
              subject: `Kee Pup ${targetPlan === 'annual' ? 'Annual' : 'Monthly'} Plan Activated`,
              heading: 'Your trial ended & your Pro plan is now active',
              body: `We charged $${amountUsd.toFixed(2)} USD to your saved card ending in ${String(sub.cardLast4 || '****')}. Thank you for choosing Kee Pup!`,
            });
            continue;
          }
        }

        // Otherwise downgrade to Free tier cleanly
        await d.ref.set(
          {
            plan: 'free',
            status: 'active',
            priceUsd: 0,
            billingCycle: 'free',
            autoRenew: false,
            paymentStatus: 'free_tier',
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );
        if (userEmail) {
          const freeMax = (await getBillingConfig(adminDb)).freeLimits?.maxContacts ?? 5;
          await sendActivityEmail({
            to: userEmail,
            subject: 'Your Kee Pup Trial Ended — Switched to Free Tier',
            heading: 'Your Pro trial has ended',
            body: `Your account is now on the Kee Pup Free plan (up to ${freeMax} contacts). You can upgrade anytime in Settings → Subscription.`,
          });
        }
      }
    } catch {
      // Non-fatal cron tick
    }
  }

  setInterval(() => {
    void processDueTrialChargesLoop();
  }, 30 * 60 * 1000);

  // =========================================================================
  // PUBLIC CONFIG & VISITOR ANALYTICS
  // =========================================================================
  app.get('/api/config/public', async (_req, res) => {
    const cfg = await getBillingConfig(adminDb);
    res.json({
      ...DEFAULT_BILLING_CONFIG,
      ...cfg,
      announcementBanner: cfg.maintenanceBanner || cfg.announcementBanner || '',
      announcementEnabled: Boolean((cfg.maintenanceBanner || cfg.announcementBanner || '').trim()),
    });
  });

  const analyticsBuckets = new Map<string, { count: number; resetAt: number }>();
  app.post('/api/analytics/track', async (req: AdminRequest, res) => {
    const ip = req.ip || 'unknown';
    const nowMs = Date.now();
    const bucket = analyticsBuckets.get(ip);
    if (!bucket || bucket.resetAt <= nowMs) {
      analyticsBuckets.set(ip, { count: 1, resetAt: nowMs + 60_000 });
    } else {
      bucket.count += 1;
      if (bucket.count > 60) {
        res.status(204).end();
        return;
      }
    }

    const pagePath =
      typeof req.body?.path === 'string' ? req.body.path.slice(0, 120) : '/';
    const sessionId =
      typeof req.body?.sessionId === 'string' ? req.body.sessionId.slice(0, 80) : '';
    const referrer =
      typeof req.body?.referrer === 'string' ? req.body.referrer.slice(0, 300) : '';

    // Never trust client-supplied uid without a verified Firebase Bearer token
    let uid = '';
    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ') && verifyFirebaseIdToken) {
      try {
        const verified = await verifyFirebaseIdToken(authHeader.slice(7).trim());
        uid = verified.uid;
      } catch {
        uid = '';
      }
    }

    const ua = String(req.headers['user-agent'] || '');
    const { deviceType, browser } = parseDeviceInfo(ua);
    const country = String(
      req.headers['cf-ipcountry'] || req.headers['x-vercel-ip-country'] || '',
    ).slice(0, 10);

    const nowIso = new Date().toISOString();
    const dayBucket = nowIso.slice(0, 10);
    const hourBucket = nowIso.slice(0, 13);

    const visitRecord = {
      path: pagePath,
      sessionId,
      referrer,
      uid,
      deviceType,
      browser,
      country,
      dayBucket,
      hourBucket,
      createdAtIso: nowIso,
    };

    try {
      if (adminDb) {
        await adminDb.collection('site_visits').add(visitRecord);
        if (uid) {
          const userRef = adminDb.collection('users').doc(uid);
          const userSnap = await userRef.get();
          if (userSnap.exists) {
            await userRef.update({ lastActiveAtIso: nowIso });
          }
        }
      } else {
        let visits: typeof visitRecord[] = [];
        try {
          if (fs.existsSync(VISITS_TMP_PATH)) {
            visits = JSON.parse(fs.readFileSync(VISITS_TMP_PATH, 'utf8')) as typeof visitRecord[];
          }
        } catch {
          visits = [];
        }
        visits.push(visitRecord);
        fs.writeFileSync(VISITS_TMP_PATH, JSON.stringify(visits.slice(-500), null, 2), 'utf8');
      }
    } catch {
      // Non-fatal analytics write
    }

    res.status(204).end();
  });

  // =========================================================================
  // FLUTTERWAVE (USD) SUBSCRIPTION & WEBHOOK ROUTES
  // =========================================================================
  app.post(
    '/api/subscription/create-flutterwave-session',
    requireFirebaseUser,
    async (req: AdminRequest, res) => {
      try {
        const flwKey = (process.env.FLW_SECRET_KEY || '').trim();
        if (!flwKey) {
          res.json({ flutterwaveConfigured: false });
          return;
        }

        const { plan, autoRenew = true, originUrl, mode = 'paid', mobileReturn = false } = req.body as {
          plan?: 'monthly' | 'annual';
          autoRenew?: boolean;
          originUrl?: string;
          mode?: 'paid' | 'trial';
          mobileReturn?: boolean;
        };
        if (plan !== 'monthly' && plan !== 'annual') {
          res.status(400).json({ error: 'Plan must be monthly or annual.' });
          return;
        }

        const cfg = await getBillingConfig(adminDb);
        const isTrialSetup = mode === 'trial';
        const amountUsd = isTrialSetup
          ? 0.5
          : plan === 'annual'
            ? cfg.annualPriceUsd
            : cfg.monthlyPriceUsd;
        const appOrigin = (
          originUrl ||
          process.env.APP_URL ||
          `http://localhost:${port}`
        ).replace(/\/$/, '');

        const uid = req.authUser!.uid;
        const txRef = `kp_${isTrialSetup ? 'trial' : plan}_${uid}_${Date.now()}`;

        const flwResp = await fetch('https://api.flutterwave.com/v3/payments', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${flwKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            tx_ref: txRef,
            amount: amountUsd,
            currency: 'USD',
            redirect_url: mobileReturn
              ? `${appOrigin}/api/subscription/mobile-return?flw_plan=${plan}&flw_mode=${isTrialSetup ? 'trial' : 'paid'}&auto_renew=${autoRenew ? '1' : '0'}`
              : `${appOrigin}/app?flw_plan=${plan}&flw_mode=${isTrialSetup ? 'trial' : 'paid'}&auto_renew=${autoRenew ? '1' : '0'}`,
            customer: {
              email: req.authUser!.email || 'customer@keepup.app',
              name: req.authUser!.email?.split('@')[0] || 'Kee Pup User',
            },
            meta: {
              uid,
              plan,
              mode: isTrialSetup ? 'trial' : 'paid',
              autoRenew: Boolean(autoRenew),
            },
            customizations: {
              title: isTrialSetup ? `Kee Pup ${cfg.trialDays}-Day Pro Trial` : 'Kee Pup Subscription',
              description: isTrialSetup
                ? `$0.50 card check to start ${cfg.trialDays}-day free trial (then $${(plan === 'annual' ? cfg.annualPriceUsd : cfg.monthlyPriceUsd).toFixed(2)}/${plan === 'annual' ? 'yr' : 'mo'})`
                : plan === 'annual'
                  ? `${cfg.annualLabel} Plan ($${amountUsd.toFixed(2)} USD / yr)`
                  : `${cfg.monthlyLabel} Plan ($${amountUsd.toFixed(2)} USD / mo)`,
            },
          }),
        });

        const data = (await flwResp.json()) as {
          status?: string;
          message?: string;
          data?: { link?: string };
        };
        if (!flwResp.ok || data.status !== 'success' || !data.data?.link) {
          res.status(400).json({
            error: data.message || 'Unable to start Flutterwave checkout.',
          });
          return;
        }

        res.json({
          flutterwaveConfigured: true,
          url: data.data.link,
          txRef,
        });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Unable to start Flutterwave checkout.',
        });
      }
    },
  );

  app.get('/api/subscription/mobile-return', (req, res) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(req.query)) {
      if (typeof v === 'string') params.set(k, v);
    }
    const deepLink = `keepup://payment-callback?${params.toString()}`;
    res.type('html').send(`<!doctype html>
<html>
<head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Returning to Kee Pup...</title></head>
<body style="margin:0;background:#040d11;color:#f1f5f9;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;text-align:center">
  <div style="max-width:360px;background:#091b22;border:1px solid rgba(20,184,166,0.35);border-radius:20px;padding:28px">
    <h2 style="margin:0 0 10px;color:#5eead4">Payment Complete</h2>
    <p style="font-size:14px;color:#cbd5e1;line-height:1.5;margin:0 0 20px">Returning to your Kee Pup Android app to verify &amp; activate Pro...</p>
    <a href="${deepLink}" style="display:inline-block;padding:13px 22px;background:#14b8a6;color:#fff;font-weight:700;text-decoration:none;border-radius:12px">Open Kee Pup App</a>
  </div>
  <script>setTimeout(function(){ window.location.replace(${JSON.stringify(deepLink)}); }, 300);</script>
</body>
</html>`);
  });

  app.post(
    '/api/subscription/verify-payment',
    requireFirebaseUser,
    async (req: AdminRequest, res) => {
      try {
        const uid = req.authUser!.uid;
        const {
          plan,
          autoRenew = true,
          flwTransactionId = '',
          flwTxRef = '',
          mode = 'paid',
        } = req.body as {
          plan?: 'monthly' | 'annual';
          autoRenew?: boolean;
          flwTransactionId?: string;
          flwTxRef?: string;
          mode?: 'paid' | 'trial';
        };

        if (plan !== 'monthly' && plan !== 'annual') {
          res.status(400).json({ error: 'Select either the Monthly or Annual plan.' });
          return;
        }

        const cfg = await getBillingConfig(adminDb);
        const isTrialSetup = mode === 'trial';
        const expectedPriceUsd = isTrialSetup
          ? 0.5
          : plan === 'annual'
            ? cfg.annualPriceUsd
            : cfg.monthlyPriceUsd;
        const durationDays = isTrialSetup ? cfg.trialDays : plan === 'annual' ? 365 : 30;
        const flwKey = (process.env.FLW_SECRET_KEY || '').trim();

        let paymentMethodLabel = 'Flutterwave Checkout';
        let transactionId = '';
        let verificationMode: 'flutterwave_live' | 'verified_checkout' = 'verified_checkout';

        if (flwTransactionId && flwKey) {
          const verifyResp = await fetch(
            `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(flwTransactionId)}/verify`,
            {
              headers: { Authorization: `Bearer ${flwKey}` },
            },
          );
          const verifyData = (await verifyResp.json()) as {
            status?: string;
            message?: string;
            data?: {
              id?: number;
              tx_ref?: string;
              status?: string;
              currency?: string;
              amount?: number;
              payment_type?: string;
              card?: { type?: string; last_4digits?: string; token?: string };
              meta?: { uid?: string; mode?: string };
            };
          };

          const tx = verifyData.data;
          if (!verifyResp.ok || verifyData.status !== 'success' || tx?.status !== 'successful') {
            res.status(402).json({ error: 'Flutterwave payment has not been confirmed yet.' });
            return;
          }
          if (!tx.meta?.uid || tx.meta.uid !== uid) {
            res.status(403).json({ error: 'Payment transaction does not belong to this account.' });
            return;
          }
          if (flwTxRef && tx.tx_ref && tx.tx_ref !== flwTxRef) {
            res.status(400).json({ error: 'Transaction reference mismatch.' });
            return;
          }
          if (tx.currency !== 'USD' || Number(tx.amount || 0) < expectedPriceUsd) {
            res.status(402).json({
              error: `Payment amount/currency (${tx.currency} ${tx.amount}) does not match $${expectedPriceUsd} USD.`,
            });
            return;
          }

          verificationMode = 'flutterwave_live';
          if (tx.card?.token) {
            (req as unknown as { _flwCardToken?: string })._flwCardToken = tx.card.token;
          }
          paymentMethodLabel = tx.card?.last_4digits
            ? `${tx.card.type || 'Card'} ending in ${tx.card.last_4digits}`
            : `Flutterwave (${tx.payment_type || 'USD'})`;
          transactionId = `flw_${String(tx.id || flwTransactionId).replace(/[^a-zA-Z0-9_-]/g, '')}`;

          // Idempotency guard: prevent replaying the same Flutterwave transaction ID
          if (adminDb) {
            const existingTxSnap = await adminDb
              .collection('payment_transactions')
              .doc(transactionId)
              .get();
            if (existingTxSnap.exists) {
              const existingTx = existingTxSnap.data() as Record<string, unknown>;
              if (existingTx.ownerId !== uid) {
                res.status(409).json({ error: 'Transaction has already been claimed.' });
                return;
              }
              const subSnap = await adminDb.collection('subscriptions').doc(uid).get();
              res.json({
                verified: true,
                plan,
                priceUsd: expectedPriceUsd,
                billingCycle: plan === 'annual' ? '1 year' : '1 month',
                durationDays,
                autoRenew: Boolean(autoRenew),
                paymentMethodLabel,
                transactionId,
                verificationMode,
                verificationSignature: String(existingTx.verificationSignature || ''),
                subscription: subSnap.exists ? subSnap.data() : undefined,
                transaction: { id: existingTxSnap.id, ...existingTx },
              });
              return;
            }
          }
        } else {
          if (isProduction) {
            res.status(503).json({
              error: 'Flutterwave payments are not configured on the server yet.',
            });
            return;
          }
          paymentMethodLabel = 'Dev Test Checkout (USD)';
          transactionId = `tx_dev_${crypto.randomUUID().replace(/-/g, '')}`;
        }

        if (isTrialSetup && adminDb) {
          const nowIso = new Date().toISOString();
          const trialExpIso = new Date(Date.now() + cfg.trialDays * 24 * 60 * 60 * 1000).toISOString();
          const cardLast4 = paymentMethodLabel.match(/\d{4}$/)?.[0] || '';
          const flwToken = typeof (req as unknown as { _flwCardToken?: string })._flwCardToken === 'string'
            ? (req as unknown as { _flwCardToken?: string })._flwCardToken
            : '';

          const trialSub = {
            uid,
            plan: 'free_trial',
            status: 'trialing',
            priceUsd: 0,
            billingCycle: 'trial',
            activatedAtIso: nowIso,
            expiresAtIso: trialExpIso,
            autoRenew: Boolean(autoRenew),
            autoRenewConsentAtIso: autoRenew ? nowIso : '',
            paymentStatus: 'trial_active',
            paymentMethodLabel,
            lastTransactionId: transactionId,
            verificationSignature: crypto
              .createHmac('sha256', subscriptionSigningKey)
              .update(`${uid}:free_trial:${transactionId}:${nowIso}`)
              .digest('hex'),
            renewalReminderDaysBefore: 2,
            dismissedNoticeForPeriod: '',
            trialAutoChargePlan: plan,
            cardLast4,
            updatedAt: FieldValue.serverTimestamp(),
          };
          await adminDb.collection('subscriptions').doc(uid).set(trialSub, { merge: true });
          if (flwToken) {
            await adminDb.collection('billing_tokens').doc(uid).set({
              uid,
              email: req.authUser!.email || '',
              flwToken,
              cardLast4,
              targetPlan: plan,
              updatedAtIso: nowIso,
            });
          }
          await sendActivityEmail({
            to: req.authUser!.email || '',
            subject: `Your ${cfg.trialDays}-Day Kee Pup Pro Trial Started`,
            heading: `${cfg.trialDays}-Day Pro Trial Activated`,
            body: `Your card ending in ${cardLast4 || '****'} was verified. Enjoy unlimited contacts, AI Agent, Camera Scan, Voice Briefings, and automated triggers for ${cfg.trialDays} days (until ${trialExpIso.slice(0, 10)}). Cancel anytime before then to switch to Free without further charges.`,
          });
          res.json({
            verified: true,
            verificationMode,
            plan: 'free_trial',
            priceUsd: 0,
            billingCycle: 'trial',
            activatedAtIso: nowIso,
            expiresAtIso: trialExpIso,
            autoRenew: Boolean(autoRenew),
            autoRenewConsentAtIso: autoRenew ? nowIso : '',
            paymentStatus: 'trial_active',
            paymentMethodLabel,
            transactionId,
            verificationSignature: trialSub.verificationSignature,
            subscription: trialSub,
          });
          return;
        }

        const result = await activateSubscriptionOnServer({
          uid,
          plan,
          status: 'active',
          priceUsd: expectedPriceUsd,
          durationDays,
          autoRenew: Boolean(autoRenew),
          paymentMethodLabel,
          transactionId,
          verificationMode,
          recordTransaction: true,
        });

        await sendActivityEmail({
          to: req.authUser!.email || '',
          subject: `Kee Pup ${plan === 'annual' ? 'Annual' : 'Monthly'} Plan Receipt ($${expectedPriceUsd.toFixed(2)} USD)`,
          heading: 'Payment Confirmed — Pro Plan Active',
          body: `Thank you! Your ${plan === 'annual' ? 'Annual' : 'Monthly'} plan ($${expectedPriceUsd.toFixed(2)} USD) is active until ${String(result.subscription.expiresAtIso).slice(0, 10)}. Receipt ID: ${transactionId}.`,
        });

        res.json({
          verified: true,
          verificationMode,
          plan,
          priceUsd: expectedPriceUsd,
          billingCycle: plan,
          activatedAtIso: result.subscription.activatedAtIso,
          expiresAtIso: result.subscription.expiresAtIso,
          autoRenew: Boolean(autoRenew),
          autoRenewConsentAtIso: result.subscription.autoRenewConsentAtIso,
          paymentStatus: 'paid',
          paymentMethodLabel,
          transactionId,
          verificationSignature: result.verificationSignature,
          subscription: result.subscription,
          transaction: result.transaction,
        });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Unable to verify Flutterwave payment.',
        });
      }
    },
  );

  app.post('/api/webhooks/flutterwave', async (req, res) => {
    const secretHash = (process.env.FLW_WEBHOOK_SECRET || '').trim();
    const signature = String(req.headers['verif-hash'] || '');
    if (!secretHash || signature !== secretHash) {
      res.status(401).json({ error: 'Invalid webhook signature.' });
      return;
    }

    try {
      const event = req.body as {
        event?: string;
        data?: { id?: number; tx_ref?: string; status?: string };
      };
      if (event.event === 'charge.completed' && event.data?.status === 'successful' && event.data?.id) {
        const flwKey = (process.env.FLW_SECRET_KEY || '').trim();
        if (flwKey) {
          const verifyResp = await fetch(
            `https://api.flutterwave.com/v3/transactions/${event.data.id}/verify`,
            { headers: { Authorization: `Bearer ${flwKey}` } },
          );
          const verifyData = (await verifyResp.json()) as {
            status?: string;
            data?: {
              id?: number;
              status?: string;
              currency?: string;
              amount?: number;
              payment_type?: string;
              meta?: { uid?: string; plan?: 'monthly' | 'annual'; autoRenew?: boolean };
            };
          };
          const tx = verifyData.data;
          if (
            verifyResp.ok &&
            verifyData.status === 'success' &&
            tx?.status === 'successful' &&
            tx.currency === 'USD' &&
            tx.meta?.uid &&
            (tx.meta.plan === 'monthly' || tx.meta.plan === 'annual')
          ) {
            const cfg = await getBillingConfig(adminDb);
            const expected = tx.meta.plan === 'annual' ? cfg.annualPriceUsd : cfg.monthlyPriceUsd;
            if (Number(tx.amount || 0) >= expected) {
              await activateSubscriptionOnServer({
                uid: tx.meta.uid,
                plan: tx.meta.plan,
                status: 'active',
                priceUsd: expected,
                durationDays: tx.meta.plan === 'annual' ? 365 : 30,
                autoRenew: tx.meta.autoRenew !== false,
                paymentMethodLabel: `Flutterwave Webhook (${tx.payment_type || 'USD'})`,
                transactionId: `flw_${tx.id}`,
                verificationMode: 'flutterwave_live',
                recordTransaction: true,
              });
            }
          }
        }
      }
      res.status(200).json({ received: true });
    } catch (err) {
      console.error('[kee-pup] Flutterwave webhook error:', err);
      res.status(500).json({ error: 'Webhook processing failed.' });
    }
  });

  // =========================================================================
  // SECURED ADMIN PANEL API (/api/admin/*)
  // =========================================================================
  app.get('/api/admin/me', requireAdmin, (req: AdminRequest, res) => {
    res.json({
      uid: req.adminUser!.uid,
      email: req.adminUser!.email,
      role: req.adminUser!.role,
      adminDbReady: Boolean(adminDb),
    });
  });

  app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
    if (!adminDb) {
      res.status(503).json({ error: 'FIREBASE_SERVICE_ACCOUNT_JSON is required for admin analytics.' });
      return;
    }
    try {
      const [
        usersSnap,
        subsSnap,
        txSnap,
        waitlistSnap,
        visitsSnap,
        personalSnap,
        businessSnap,
        occasionsSnap,
        auditSnap,
      ] = await Promise.all([
        adminDb.collection('users').get(),
        adminDb.collection('subscriptions').get(),
        adminDb.collection('payment_transactions').get(),
        adminDb.collection('android_waitlist').get(),
        adminDb.collection('site_visits').orderBy('createdAtIso', 'desc').limit(1500).get(),
        adminDb.collection('personal_contacts').count().get(),
        adminDb.collection('business_contacts').count().get(),
        adminDb.collection('occasions').count().get(),
        adminDb.collection('admin_audit_logs').orderBy('createdAtIso', 'desc').limit(15).get(),
      ]);

      const now = Date.now();
      const dayMs = 24 * 60 * 60 * 1000;
      let active24h = 0;
      let active7d = 0;
      let newUsers7d = 0;
      const modeCounts = { personal: 0, business: 0, both: 0, unset: 0 };

      usersSnap.forEach((docSnap) => {
        const d = docSnap.data() as {
          lastActiveAtIso?: string;
          categoryMode?: keyof typeof modeCounts;
          createdAt?: { toMillis?: () => number };
        };
        if (d.categoryMode && d.categoryMode in modeCounts) {
          modeCounts[d.categoryMode] += 1;
        }
        if (d.lastActiveAtIso) {
          const t = new Date(d.lastActiveAtIso).getTime();
          if (now - t <= dayMs) active24h += 1;
          if (now - t <= 7 * dayMs) active7d += 1;
        }
        const createdMs = d.createdAt?.toMillis?.() || 0;
        if (createdMs && now - createdMs <= 7 * dayMs) newUsers7d += 1;
      });

      const subCounts = { trialing: 0, active: 0, cancelled: 0, expired: 0 };
      const planCounts = { free_trial: 0, monthly: 0, annual: 0 };
      subsSnap.forEach((docSnap) => {
        const s = docSnap.data() as {
          status?: keyof typeof subCounts;
          plan?: keyof typeof planCounts;
        };
        if (s.status && s.status in subCounts) subCounts[s.status] += 1;
        if (s.plan && s.plan in planCounts) planCounts[s.plan] += 1;
      });

      let totalRevenueUsd = 0;
      let revenue30dUsd = 0;
      let verifiedTxCount = 0;
      txSnap.forEach((docSnap) => {
        const t = docSnap.data() as {
          status?: string;
          amountUsd?: number;
          paidAtIso?: string;
        };
        if (t.status === 'verified') {
          const amt = Number(t.amountUsd || 0);
          totalRevenueUsd += amt;
          verifiedTxCount += 1;
          if (t.paidAtIso && now - new Date(t.paidAtIso).getTime() <= 30 * dayMs) {
            revenue30dUsd += amt;
          }
        }
      });

      const todayStr = new Date().toISOString().slice(0, 10);
      const dailyMap = new Map<string, number>();
      const hourlyMap = new Map<string, number>();
      const pathMap = new Map<string, number>();
      const deviceMap = { mobile: 0, tablet: 0, desktop: 0 };
      const uniqueSessionsToday = new Set<string>();
      let visitsToday = 0;

      visitsSnap.forEach((docSnap) => {
        const v = docSnap.data() as {
          dayBucket?: string;
          hourBucket?: string;
          path?: string;
          deviceType?: keyof typeof deviceMap;
          sessionId?: string;
        };
        if (v.dayBucket) {
          dailyMap.set(v.dayBucket, (dailyMap.get(v.dayBucket) || 0) + 1);
          if (v.dayBucket === todayStr) {
            visitsToday += 1;
            if (v.sessionId) uniqueSessionsToday.add(v.sessionId);
          }
        }
        if (v.hourBucket) {
          hourlyMap.set(v.hourBucket, (hourlyMap.get(v.hourBucket) || 0) + 1);
        }
        if (v.path) {
          pathMap.set(v.path, (pathMap.get(v.path) || 0) + 1);
        }
        if (v.deviceType && v.deviceType in deviceMap) {
          deviceMap[v.deviceType] += 1;
        }
      });

      const dailyTraffic = Array.from(dailyMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-14)
        .map(([date, visits]) => ({ date, visits }));

      const hourlyTraffic = Array.from(hourlyMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-24)
        .map(([hour, visits]) => ({ hour: hour.slice(11) + ':00', visits }));

      const topPaths = Array.from(pathMap.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([pathName, count]) => ({ path: pathName, count }));

      const auditLogs = auditSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

      res.json({
        users: {
          total: usersSnap.size,
          active24h,
          active7d,
          new7d: newUsers7d,
          modes: modeCounts,
        },
        subscriptions: {
          statuses: subCounts,
          plans: planCounts,
        },
        finance: {
          totalRevenueUsd: Number(totalRevenueUsd.toFixed(2)),
          revenue30dUsd: Number(revenue30dUsd.toFixed(2)),
          verifiedTransactions: verifiedTxCount,
        },
        content: {
          personalContacts: personalSnap.data().count,
          businessContacts: businessSnap.data().count,
          occasions: occasionsSnap.data().count,
          waitlistCount: waitlistSnap.size,
        },
        traffic: {
          sampledTotal: visitsSnap.size,
          visitsToday,
          uniqueSessionsToday: uniqueSessionsToday.size,
          devices: deviceMap,
          dailyTraffic,
          hourlyTraffic,
          topPaths,
        },
        recentAuditLogs: auditLogs,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load admin overview.',
      });
    }
  });

  app.get('/api/admin/users', requireAdmin, async (_req, res) => {
    if (!adminDb || !adminApp) {
      res.status(503).json({ error: 'Firebase Admin is required.' });
      return;
    }
    try {
      const [usersSnap, subsSnap, authList] = await Promise.all([
        adminDb.collection('users').get(),
        adminDb.collection('subscriptions').get(),
        getAdminAuth(adminApp).listUsers(1000),
      ]);

      const subByUid = new Map<string, Record<string, unknown>>();
      subsSnap.forEach((d) => subByUid.set(d.id, d.data() as Record<string, unknown>));

      const authByUid = new Map<string, { disabled: boolean; emailVerified: boolean; lastSignInTime?: string }>();
      authList.users.forEach((u) => {
        authByUid.set(u.uid, {
          disabled: u.disabled,
          emailVerified: u.emailVerified,
          lastSignInTime: u.metadata.lastSignInTime,
        });
      });

      const rows = usersSnap.docs.map((docSnap) => {
        const u = docSnap.data() as Record<string, unknown> & {
          createdAt?: { toDate?: () => Date };
        };
        const uid = docSnap.id;
        const sub = subByUid.get(uid) || null;
        const authMeta = authByUid.get(uid);
        return {
          uid,
          email: u.email || '',
          displayName: u.displayName || 'Kee Pup User',
          photoURL: u.photoURL || '',
          categoryMode: u.categoryMode || 'unset',
          lastActiveAtIso: u.lastActiveAtIso || '',
          createdAtIso: u.createdAt?.toDate ? u.createdAt.toDate().toISOString() : '',
          disabled: authMeta?.disabled || false,
          emailVerified: authMeta?.emailVerified ?? true,
          lastSignInTime: authMeta?.lastSignInTime || '',
          subscription: sub
            ? {
                plan: sub.plan,
                status: sub.status,
                priceUsd: sub.priceUsd,
                expiresAtIso: sub.expiresAtIso,
                autoRenew: sub.autoRenew,
              }
            : null,
        };
      });

      res.json({ users: rows });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to list users.',
      });
    }
  });

  app.post('/api/admin/users', requireAdmin, requireSuperAdmin, async (req: AdminRequest, res) => {
    if (!adminDb || !adminApp) {
      res.status(503).json({ error: 'Firebase Admin is required.' });
      return;
    }
    const {
      email,
      password,
      displayName = 'Kee Pup User',
      categoryMode = 'both',
      plan = 'free_trial',
    } = req.body as {
      email?: string;
      password?: string;
      displayName?: string;
      categoryMode?: 'personal' | 'business' | 'both';
      plan?: 'free_trial' | 'monthly' | 'annual';
    };

    if (!email?.trim() || !password || password.length < 6) {
      res.status(400).json({ error: 'Valid email and password (min 6 characters) are required.' });
      return;
    }

    try {
      const created = await getAdminAuth(adminApp).createUser({
        email: email.trim().toLowerCase(),
        password,
        displayName: displayName.trim(),
        emailVerified: true,
      });

      await adminDb.collection('users').doc(created.uid).set({
        uid: created.uid,
        email: created.email || '',
        displayName: displayName.trim(),
        photoURL: '',
        categoryMode,
        voiceBriefingEnabled: true,
        voiceName: 'Kore',
        reminderDaysBefore: 2,
        autoSendEnabled: false,
        defaultPersonalChannel: 'whatsapp',
        defaultBusinessChannel: 'email',
        favoriteMessageIds: [],
        webhookUrl: '',
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      const cfg = await getBillingConfig(adminDb);
      const priceUsd =
        plan === 'annual' ? cfg.annualPriceUsd : plan === 'monthly' ? cfg.monthlyPriceUsd : 0;
      const days = plan === 'annual' ? 365 : plan === 'monthly' ? 30 : cfg.trialDays;

      await activateSubscriptionOnServer({
        uid: created.uid,
        plan,
        status: plan === 'free_trial' ? 'trialing' : 'active',
        priceUsd,
        durationDays: days,
        autoRenew: false,
        paymentMethodLabel: `Admin Created (${req.adminUser!.email})`,
        transactionId: `adm_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
        verificationMode: 'admin_grant',
        recordTransaction: false,
      });

      await logAdminAudit(
        req.adminUser!,
        'user.create',
        created.email || created.uid,
        `Created user with mode=${categoryMode}, plan=${plan}`,
      );

      res.json({ ok: true, uid: created.uid, email: created.email });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to create user.',
      });
    }
  });

  app.get('/api/admin/users/:uid', requireAdmin, async (req, res) => {
    if (!adminDb || !adminApp) {
      res.status(503).json({ error: 'Firebase Admin is required.' });
      return;
    }
    const uid = String(req.params.uid || '');
    try {
      const [
        userSnap,
        subSnap,
        authRec,
        personalSnap,
        businessSnap,
        occasionsSnap,
        triggersSnap,
        txSnap,
        actSnap,
        visitsSnap,
      ] = await Promise.all([
        adminDb.collection('users').doc(uid).get(),
        adminDb.collection('subscriptions').doc(uid).get(),
        getAdminAuth(adminApp).getUser(uid).catch(() => null),
        adminDb.collection('personal_contacts').where('ownerId', '==', uid).count().get(),
        adminDb.collection('business_contacts').where('ownerId', '==', uid).count().get(),
        adminDb.collection('occasions').where('ownerId', '==', uid).count().get(),
        adminDb.collection('scheduled_triggers').where('ownerId', '==', uid).count().get(),
        adminDb.collection('payment_transactions').where('ownerId', '==', uid).get(),
        adminDb.collection('activities').where('ownerId', '==', uid).limit(50).get(),
        adminDb.collection('site_visits').where('uid', '==', uid).limit(40).get(),
      ]);

      const activities = actSnap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown> & {
            createdAt?: { toDate?: () => Date };
          };
          return {
            id: d.id,
            category: data.category,
            action: data.action,
            detail: data.detail,
            createdAtIso: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : '',
          };
        })
        .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));

      const transactions = txSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
      const visits = visitsSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a: Record<string, unknown>, b: Record<string, unknown>) =>
          String(b.createdAtIso || '').localeCompare(String(a.createdAtIso || '')),
        );

      res.json({
        uid,
        profile: userSnap.exists ? userSnap.data() : null,
        subscription: subSnap.exists ? subSnap.data() : null,
        auth: authRec
          ? {
              email: authRec.email,
              disabled: authRec.disabled,
              emailVerified: authRec.emailVerified,
              creationTime: authRec.metadata.creationTime,
              lastSignInTime: authRec.metadata.lastSignInTime,
            }
          : null,
        counts: {
          personalContacts: personalSnap.data().count,
          businessContacts: businessSnap.data().count,
          occasions: occasionsSnap.data().count,
          triggers: triggersSnap.data().count,
        },
        transactions,
        activities,
        visits,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load user details.',
      });
    }
  });

  app.patch(
    '/api/admin/users/:uid/subscription',
    requireAdmin,
    async (req: AdminRequest, res) => {
      if (!adminDb) {
        res.status(503).json({ error: 'Firebase Admin is required.' });
        return;
      }
      const uid = String(req.params.uid || '');
      const {
        plan = 'annual',
        status = 'active',
        durationDays = 365,
        autoRenew = false,
        recordRevenue = false,
        customPriceUsd,
        note = '',
      } = req.body as {
        plan?: 'free_trial' | 'monthly' | 'annual';
        status?: 'trialing' | 'active' | 'cancelled' | 'expired';
        durationDays?: number;
        autoRenew?: boolean;
        recordRevenue?: boolean;
        customPriceUsd?: number;
        note?: string;
      };

      try {
        const cfg = await getBillingConfig(adminDb);
        const priceUsd =
          typeof customPriceUsd === 'number' && !Number.isNaN(customPriceUsd)
            ? customPriceUsd
            : plan === 'annual'
              ? cfg.annualPriceUsd
              : plan === 'monthly'
                ? cfg.monthlyPriceUsd
                : 0;

        const txId = `adm_${crypto.randomUUID().replace(/-/g, '').slice(0, 18)}`;
        const result = await activateSubscriptionOnServer({
          uid,
          plan,
          status,
          priceUsd,
          durationDays: Math.max(1, Math.min(3650, Number(durationDays || 30))),
          autoRenew: Boolean(autoRenew),
          paymentMethodLabel: `Admin Grant (${req.adminUser!.email})`,
          transactionId: txId,
          verificationMode: 'admin_grant',
          recordTransaction: Boolean(recordRevenue),
          note,
        });

        await logAdminAudit(
          req.adminUser!,
          'subscription.update',
          uid,
          `Set plan=${plan}, status=${status}, days=${durationDays}, price=$${priceUsd}`,
        );

        res.json({ ok: true, subscription: result.subscription });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Unable to update user subscription.',
        });
      }
    },
  );

  app.patch('/api/admin/users/:uid/status', requireAdmin, async (req: AdminRequest, res) => {
    if (!adminApp) {
      res.status(503).json({ error: 'Firebase Admin is required.' });
      return;
    }
    const uid = String(req.params.uid || '');
    const disabled = Boolean(req.body?.disabled);
    if (uid === req.adminUser!.uid && disabled) {
      res.status(400).json({ error: 'You cannot disable your own admin account.' });
      return;
    }
    try {
      await getAdminAuth(adminApp).updateUser(uid, { disabled });
      await logAdminAudit(
        req.adminUser!,
        disabled ? 'user.disable' : 'user.enable',
        uid,
        disabled ? 'Suspended user access' : 'Restored user access',
      );
      res.json({ ok: true, disabled });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to update user status.',
      });
    }
  });

  app.delete(
    '/api/admin/users/:uid',
    requireAdmin,
    requireSuperAdmin,
    async (req: AdminRequest, res) => {
      if (!adminDb || !adminApp) {
        res.status(503).json({ error: 'Firebase Admin is required.' });
        return;
      }
      const uid = String(req.params.uid || '');
      if (uid === req.adminUser!.uid) {
        res.status(400).json({ error: 'Use Settings -> Delete account to delete your own account.' });
        return;
      }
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
        deleteUserFromServerStores(uid);
        await getAdminAuth(adminApp).deleteUser(uid).catch(() => undefined);

        await logAdminAudit(
          req.adminUser!,
          'user.delete',
          uid,
          'Permanently deleted user account and all associated data',
        );
        res.json({ ok: true });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Unable to delete user.',
        });
      }
    },
  );

  app.get('/api/admin/payments', requireAdmin, async (_req, res) => {
    if (!adminDb) {
      res.status(503).json({ error: 'Firebase Admin is required.' });
      return;
    }
    try {
      const [txSnap, usersSnap] = await Promise.all([
        adminDb.collection('payment_transactions').get(),
        adminDb.collection('users').get(),
      ]);
      const emailByUid = new Map<string, string>();
      usersSnap.forEach((d) => {
        const u = d.data() as { email?: string };
        emailByUid.set(d.id, u.email || '');
      });

      const transactions = txSnap.docs
        .map((d) => {
          const t = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            ...t,
            userEmail: emailByUid.get(String(t.ownerId || '')) || '',
          };
        })
        .sort((a: Record<string, unknown>, b: Record<string, unknown>) =>
          String(b.paidAtIso || '').localeCompare(String(a.paidAtIso || '')),
        );

      res.json({ transactions });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to load payments.',
      });
    }
  });

  app.get('/api/admin/config', requireAdmin, async (_req, res) => {
    const cfg = await getBillingConfig(adminDb);
    res.json(cfg);
  });

  app.put('/api/admin/config', requireAdmin, requireSuperAdmin, async (req: AdminRequest, res) => {
    try {
      const current = await getBillingConfig(adminDb);
      const body = req.body as Partial<BillingConfig>;
      const next: BillingConfig = {
        ...current,
        currency: 'USD',
        trialDays: Math.max(1, Math.min(365, Number(body.trialDays ?? current.trialDays))),
        monthlyPriceUsd: Math.max(0.5, Number(body.monthlyPriceUsd ?? current.monthlyPriceUsd)),
        annualPriceUsd: Math.max(1, Number(body.annualPriceUsd ?? current.annualPriceUsd)),
        trialLabel: String(body.trialLabel ?? current.trialLabel).slice(0, 60),
        monthlyLabel: String(body.monthlyLabel ?? current.monthlyLabel).slice(0, 60),
        annualLabel: String(body.annualLabel ?? current.annualLabel).slice(0, 60),
        trialDescription: String(body.trialDescription ?? current.trialDescription).slice(0, 200),
        monthlyDescription: String(body.monthlyDescription ?? current.monthlyDescription).slice(0, 200),
        annualDescription: String(body.annualDescription ?? current.annualDescription).slice(0, 200),
        trialPoints: Array.isArray(body.trialPoints)
          ? body.trialPoints.map(String).slice(0, 8)
          : current.trialPoints,
        monthlyPoints: Array.isArray(body.monthlyPoints)
          ? body.monthlyPoints.map(String).slice(0, 8)
          : current.monthlyPoints,
        annualPoints: Array.isArray(body.annualPoints)
          ? body.annualPoints.map(String).slice(0, 8)
          : current.annualPoints,
        googlePlayUrl: String(body.googlePlayUrl ?? current.googlePlayUrl).slice(0, 300),
        androidApkUrl: String(body.androidApkUrl ?? current.androidApkUrl ?? '').slice(0, 500),
        androidApkVersion: String(body.androidApkVersion ?? current.androidApkVersion ?? 'v1.0.0').slice(0, 32),
        maintenanceBanner: String(body.maintenanceBanner ?? current.maintenanceBanner).slice(0, 300),
        announcementBanner: String(body.maintenanceBanner ?? current.maintenanceBanner).slice(0, 300),
        announcementEnabled: Boolean(String(body.maintenanceBanner ?? current.maintenanceBanner).trim()),
        heroBadge: String(body.heroBadge ?? current.heroBadge ?? DEFAULT_BILLING_CONFIG.heroBadge).slice(0, 100),
        heroHeadline: String(body.heroHeadline ?? current.heroHeadline ?? DEFAULT_BILLING_CONFIG.heroHeadline).slice(0, 140),
        heroSubtitle: String(body.heroSubtitle ?? current.heroSubtitle ?? DEFAULT_BILLING_CONFIG.heroSubtitle).slice(0, 360),
        heroImageUrl: String(body.heroImageUrl ?? current.heroImageUrl ?? DEFAULT_BILLING_CONFIG.heroImageUrl).slice(0, 500),
        featureHighlights: Array.isArray(body.featureHighlights)
          ? body.featureHighlights.map((s) => String(s).trim()).filter(Boolean).slice(0, 12)
          : (current.featureHighlights ?? DEFAULT_BILLING_CONFIG.featureHighlights),
        aiRateLimitPerMinute: Math.max(
          5,
          Math.min(500, Number(body.aiRateLimitPerMinute ?? current.aiRateLimitPerMinute)),
        ),
        freeLimits: {
          maxContacts: Math.max(
            1,
            Math.min(1000, Math.round(Number(body.freeLimits?.maxContacts ?? current.freeLimits?.maxContacts ?? 5))),
          ),
          maxAiCallsPerDay: Math.max(
            0,
            Math.min(500, Math.round(Number(body.freeLimits?.maxAiCallsPerDay ?? current.freeLimits?.maxAiCallsPerDay ?? 3))),
          ),
          maxTemplates: Math.max(
            1,
            Math.min(120, Math.round(Number(body.freeLimits?.maxTemplates ?? current.freeLimits?.maxTemplates ?? 12))),
          ),
          allowWhatsAppHandoff: Boolean(
            body.freeLimits?.allowWhatsAppHandoff ?? current.freeLimits?.allowWhatsAppHandoff ?? false,
          ),
          allowCsvExport: Boolean(
            body.freeLimits?.allowCsvExport ?? current.freeLimits?.allowCsvExport ?? false,
          ),
          allowAutoTriggers: Boolean(
            body.freeLimits?.allowAutoTriggers ?? current.freeLimits?.allowAutoTriggers ?? false,
          ),
          allowVoiceBriefing: Boolean(
            body.freeLimits?.allowVoiceBriefing ?? current.freeLimits?.allowVoiceBriefing ?? false,
          ),
          allowCameraScan: Boolean(
            body.freeLimits?.allowCameraScan ?? current.freeLimits?.allowCameraScan ?? false,
          ),
        },
        updatedAtIso: new Date().toISOString(),
        updatedBy: req.adminUser!.email,
      };
      await saveBillingConfig(adminDb, next);
      await logAdminAudit(
        req.adminUser!,
        'config.update',
        'app_config/billing',
        `Monthly=$${next.monthlyPriceUsd}, Annual=$${next.annualPriceUsd}, Trial=${next.trialDays}d`,
      );
      res.json(next);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to save config.',
      });
    }
  });

  app.get('/api/admin/admins', requireAdmin, async (_req, res) => {
    const bootstrap = Array.from(getBootstrapSuperAdmins()).map((email) => ({
      email,
      role: 'super_admin' as AdminRole,
      source: 'bootstrap',
      active: true,
      createdAtIso: '',
      addedBy: 'system',
    }));

    let dynamic: Array<Record<string, unknown>> = [];
    if (adminDb) {
      const snap = await adminDb.collection('admin_users').get();
      dynamic = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Record<string, unknown>),
          source: 'firestore',
        }) as Record<string, unknown>)
        .filter((a) => !getBootstrapSuperAdmins().has(String(a.email || '').toLowerCase()));
    }

    res.json({ admins: [...bootstrap, ...dynamic] });
  });

  app.post('/api/admin/admins', requireAdmin, requireSuperAdmin, async (req: AdminRequest, res) => {
    if (!adminDb) {
      res.status(503).json({ error: 'Firebase Admin is required.' });
      return;
    }
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const role: AdminRole =
      req.body?.role === 'super_admin' || req.body?.role === 'support' ? req.body.role : 'admin';

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      res.status(400).json({ error: 'Enter a valid admin email address.' });
      return;
    }

    await adminDb.collection('admin_users').doc(email).set({
      email,
      role,
      active: true,
      addedBy: req.adminUser!.email,
      createdAtIso: new Date().toISOString(),
    });
    await logAdminAudit(req.adminUser!, 'admin.add', email, `Granted role=${role}`);
    res.json({ ok: true, email, role });
  });

  app.delete(
    '/api/admin/admins/:email',
    requireAdmin,
    requireSuperAdmin,
    async (req: AdminRequest, res) => {
      if (!adminDb) {
        res.status(503).json({ error: 'Firebase Admin is required.' });
        return;
      }
      const email = decodeURIComponent(String(req.params.email || '')).trim().toLowerCase();
      if (getBootstrapSuperAdmins().has(email)) {
        res.status(400).json({ error: 'Bootstrap Super Admin cannot be removed.' });
        return;
      }
      await adminDb.collection('admin_users').doc(email).delete();
      await logAdminAudit(req.adminUser!, 'admin.remove', email, 'Revoked admin privileges');
      res.json({ ok: true });
    },
  );

  app.get('/api/admin/visitors', requireAdmin, async (_req, res) => {
    if (!adminDb) {
      res.status(503).json({ error: 'Firebase Admin is required.' });
      return;
    }
    const snap = await adminDb
      .collection('site_visits')
      .orderBy('createdAtIso', 'desc')
      .limit(200)
      .get();
    res.json({ visits: snap.docs.map((d) => ({ id: d.id, ...d.data() })) });
  });

  app.get('/api/admin/waitlist', requireAdmin, async (_req, res) => {
    if (!adminDb) {
      res.status(503).json({ error: 'Firebase Admin is required.' });
      return;
    }
    const snap = await adminDb
      .collection('android_waitlist')
      .orderBy('createdAtIso', 'desc')
      .limit(500)
      .get();
    res.json({ waitlist: snap.docs.map((d) => ({ id: d.id, ...d.data() })) });
  });

  app.get('/api/admin/audit-logs', requireAdmin, async (_req, res) => {
    if (!adminDb) {
      res.status(503).json({ error: 'Firebase Admin is required.' });
      return;
    }
    const snap = await adminDb
      .collection('admin_audit_logs')
      .orderBy('createdAtIso', 'desc')
      .limit(200)
      .get();
    res.json({ logs: snap.docs.map((d) => ({ id: d.id, ...d.data() })) });
  });

  // --- Promo & Gift Codes (Admin + User Redemption) ---
  app.get('/api/admin/promos', requireAdmin, async (_req, res) => {
    if (!adminDb) {
      res.status(503).json({ error: 'Firebase Admin is required.' });
      return;
    }
    const snap = await adminDb
      .collection('promo_codes')
      .orderBy('createdAtIso', 'desc')
      .limit(100)
      .get();
    res.json({ promos: snap.docs.map((d) => ({ id: d.id, ...d.data() })) });
  });

  app.post('/api/admin/promos', requireAdmin, requireSuperAdmin, async (req: AdminRequest, res) => {
    if (!adminDb) {
      res.status(503).json({ error: 'Firebase Admin is required.' });
      return;
    }
    const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
    const code = rawCode.replace(/[^A-Z0-9_-]/g, '');
    const bonusDays = Math.max(1, Math.min(365, Math.round(Number(req.body?.bonusDays) || 14)));
    const maxUses = Math.max(1, Math.min(100000, Math.round(Number(req.body?.maxUses) || 100)));
    const expiresAtIso =
      typeof req.body?.expiresAtIso === 'string' ? req.body.expiresAtIso.trim() : '';

    if (!code || code.length < 3 || code.length > 32) {
      res.status(400).json({ error: 'Promo code must be 3–32 alphanumeric characters.' });
      return;
    }

    const promo = {
      code,
      bonusDays,
      maxUses,
      usesCount: 0,
      active: true,
      expiresAtIso,
      createdBy: req.adminUser!.email,
      createdAtIso: new Date().toISOString(),
    };
    await adminDb.collection('promo_codes').doc(code).set(promo);
    await logAdminAudit(
      req.adminUser!,
      'promo.create',
      code,
      `+${bonusDays}d, maxUses=${maxUses}`,
    );
    res.json({ ok: true, promo });
  });

  app.delete(
    '/api/admin/promos/:code',
    requireAdmin,
    requireSuperAdmin,
    async (req: AdminRequest, res) => {
      if (!adminDb) {
        res.status(503).json({ error: 'Firebase Admin is required.' });
        return;
      }
      const code = decodeURIComponent(String(req.params.code || '')).trim().toUpperCase();
      if (!code) {
        res.status(400).json({ error: 'Promo code is required.' });
        return;
      }
      await adminDb.collection('promo_codes').doc(code).delete();
      await logAdminAudit(req.adminUser!, 'promo.delete', code, 'Deleted promo code');
      res.json({ ok: true });
    },
  );

  // User activity email notifications via Resend
  app.post('/api/notifications/activity-email', requireFirebaseUser, async (req: AdminRequest, res) => {
    const to = req.authUser?.email;
    if (!to) {
      res.status(400).json({ error: 'Verified email required.' });
      return;
    }
    const subject = typeof req.body?.subject === 'string' ? req.body.subject.slice(0, 140) : 'Kee Pup Activity';
    const heading = typeof req.body?.heading === 'string' ? req.body.heading.slice(0, 160) : subject;
    const body = typeof req.body?.body === 'string' ? req.body.body.slice(0, 2000) : '';
    const sent = await sendActivityEmail({ to, subject, heading, body });
    res.json({ ok: true, sent });
  });

  app.post('/api/subscription/redeem-promo', requireFirebaseUser, async (req: AdminRequest, res) => {
    try {
      if (!adminDb) {
        res.status(503).json({ error: 'Promo redemption requires server database connection.' });
        return;
      }
      const uid = req.authUser!.uid;
      const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
      const code = rawCode.replace(/[^A-Z0-9_-]/g, '');
      if (!code) {
        res.status(400).json({ error: 'Enter a valid promo or gift code.' });
        return;
      }

      const promoRef = adminDb.collection('promo_codes').doc(code);
      const promoSnap = await promoRef.get();
      if (!promoSnap.exists) {
        res.status(404).json({ error: 'Promo code not found.' });
        return;
      }
      const promo = promoSnap.data() as {
        code: string;
        bonusDays: number;
        maxUses: number;
        usesCount: number;
        active: boolean;
        expiresAtIso?: string;
      };
      if (!promo.active) {
        res.status(400).json({ error: 'This promo code is no longer active.' });
        return;
      }
      if (promo.expiresAtIso && new Date(promo.expiresAtIso).getTime() <= Date.now()) {
        res.status(400).json({ error: 'This promo code has expired.' });
        return;
      }
      if ((promo.usesCount || 0) >= (promo.maxUses || 1)) {
        res.status(400).json({ error: 'This promo code has reached its redemption limit.' });
        return;
      }

      const redemptionId = `${uid}_${code}`;
      const redemptionRef = adminDb.collection('promo_redemptions').doc(redemptionId);
      const redemptionSnap = await redemptionRef.get();
      if (redemptionSnap.exists) {
        res.status(409).json({ error: 'You have already redeemed this promo code.' });
        return;
      }

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const subRef = adminDb.collection('subscriptions').doc(uid);
      const subSnap = await subRef.get();
      const current = subSnap.exists ? (subSnap.data() as Record<string, unknown>) : {};
      const currentExpMs =
        typeof current.expiresAtIso === 'string' ? new Date(current.expiresAtIso).getTime() : 0;
      const baseMs = Number.isFinite(currentExpMs) && currentExpMs > nowMs ? currentExpMs : nowMs;
      const bonusDays = Math.max(1, Number(promo.bonusDays) || 14);
      const newExpiresAtIso = new Date(baseMs + bonusDays * 24 * 60 * 60 * 1000).toISOString();
      const currentPlan =
        current.plan === 'monthly' || current.plan === 'annual' ? current.plan : 'free_trial';

      await subRef.set(
        {
          uid,
          plan: currentPlan,
          status: currentPlan === 'free_trial' ? 'trialing' : 'active',
          expiresAtIso: newExpiresAtIso,
          paymentStatus: currentPlan === 'free_trial' ? 'trial_active' : 'paid',
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

      await redemptionRef.set({
        uid,
        email: req.authUser!.email || '',
        code,
        bonusDays,
        redeemedAtIso: nowIso,
      });
      await promoRef.update({ usesCount: FieldValue.increment(1) });
      await adminDb.collection('activities').add({
        ownerId: uid,
        category: 'system',
        action: 'Promo code redeemed',
        detail: `Redeemed ${code} for +${bonusDays} days (valid until ${newExpiresAtIso.slice(0, 10)})`,
        createdAt: FieldValue.serverTimestamp(),
      });

      if (req.authUser!.email) {
        await sendActivityEmail({
          to: req.authUser!.email,
          subject: `Kee Pup Promo Redeemed: +${bonusDays} Bonus Days`,
          heading: `Code ${code} applied!`,
          body: `We added +${bonusDays} bonus days to your Kee Pup plan. Your access is now valid until ${newExpiresAtIso.slice(0, 10)}.`,
        });
      }

      res.json({
        ok: true,
        code,
        bonusDays,
        expiresAtIso: newExpiresAtIso,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to redeem promo code.',
      });
    }
  });

  // --- Direct Android APK Upload & Download (Pre-Play Store Distribution) ---
  const APK_STORAGE_PATH = path.resolve(os.tmpdir(), 'keepup-android-latest.apk');

  app.post(
    '/api/admin/upload-apk',
    requireAdmin,
    requireSuperAdmin,
    express.raw({
      type: ['application/vnd.android.package-archive', 'application/octet-stream'],
      limit: '120mb',
    }),
    async (req: AdminRequest, res) => {
      try {
        const buf = req.body;
        if (!Buffer.isBuffer(buf) || buf.length < 1024) {
          res.status(400).json({ error: 'Upload a valid Android .apk binary file.' });
          return;
        }
        fs.writeFileSync(APK_STORAGE_PATH, buf);
        const version = String(req.headers['x-apk-version'] || 'v1.0.0').slice(0, 32);
        const current = await getBillingConfig(adminDb);
        const next: BillingConfig = {
          ...current,
          androidApkUrl: '/download/keepup.apk',
          androidApkVersion: version,
          updatedAtIso: new Date().toISOString(),
          updatedBy: req.adminUser!.email,
        };
        await saveBillingConfig(adminDb, next);
        await logAdminAudit(
          req.adminUser!,
          'apk.upload',
          '/download/keepup.apk',
          `Uploaded APK (${(buf.length / (1024 * 1024)).toFixed(1)} MB, ${version})`,
        );
        res.json({
          ok: true,
          androidApkUrl: next.androidApkUrl,
          androidApkVersion: next.androidApkVersion,
          sizeBytes: buf.length,
        });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Unable to save APK upload.',
        });
      }
    },
  );

  app.get('/download/keepup.apk', async (_req, res) => {
    if (fs.existsSync(APK_STORAGE_PATH)) {
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Disposition', 'attachment; filename="KeePup-Android.apk"');
      res.sendFile(APK_STORAGE_PATH);
      return;
    }
    const cfg = await getBillingConfig(adminDb);
    if (cfg.androidApkUrl && cfg.androidApkUrl !== '/download/keepup.apk') {
      res.redirect(cfg.androidApkUrl);
      return;
    }
    res.status(404).send('No Android APK has been uploaded yet.');
  });

  // =========================================================================
  // SUPPORT TICKETS (USER <-> ADMIN + IN-APP NOTIFICATIONS + EMAILS)
  // =========================================================================
  app.get('/api/support/tickets', requireFirebaseUser, async (req: AdminRequest, res) => {
    if (!adminDb) {
      res.json({ tickets: [], unreadReplies: 0 });
      return;
    }
    const uid = req.authUser!.uid;
    const snap = await adminDb
      .collection('support_tickets')
      .where('uid', '==', uid)
      .get();
    const tickets = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }))
      .sort((a, b) =>
        String((b as Record<string, unknown>).updatedAtIso || '').localeCompare(
          String((a as Record<string, unknown>).updatedAtIso || ''),
        ),
      );
    const unreadReplies = tickets.filter(
      (t) =>
        (t as Record<string, unknown>).status === 'replied' &&
        (t as Record<string, unknown>).userReadReply === false,
    ).length;
    res.json({ tickets, unreadReplies });
  });

  app.post('/api/support/tickets', requireFirebaseUser, async (req: AdminRequest, res) => {
    if (!adminDb) {
      res.status(503).json({ error: 'Support requires server database connection.' });
      return;
    }
    const uid = req.authUser!.uid;
    const email = req.authUser!.email || '';
    const subject =
      typeof req.body?.subject === 'string' ? req.body.subject.trim().slice(0, 140) : '';
    const message =
      typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 3000) : '';
    const displayName =
      typeof req.body?.displayName === 'string'
        ? req.body.displayName.trim().slice(0, 120)
        : email.split('@')[0] || 'Kee Pup User';

    if (!subject || !message) {
      res.status(400).json({ error: 'Please enter both a subject and a message.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const id = `sup_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const ticket = {
      id,
      uid,
      email,
      displayName,
      subject,
      message,
      status: 'open',
      adminReply: '',
      repliedBy: '',
      repliedAtIso: '',
      userReadReply: true,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };

    await adminDb.collection('support_tickets').doc(id).set(ticket);

    if (email) {
      await sendActivityEmail({
        to: email,
        subject: `Kee Pup Support Received: ${subject}`,
        heading: 'We received your support message',
        body: `Hi ${displayName},\n\nOur team received your message ("${subject}"). You will get an email and an in-app notification bell alert as soon as we reply.`,
      });
    }
    await sendActivityEmail({
      to: 'sahelzlabs@gmail.com',
      subject: `[Kee Pup Support] ${subject} (${email})`,
      heading: 'New Support Ticket',
      body: `From: ${displayName} (${email})\nTicket ID: ${id}\n\n${message}\n\nReply in /admin → Support.`,
    });

    res.json({ ok: true, ticket });
  });

  app.post('/api/support/tickets/:id/read', requireFirebaseUser, async (req: AdminRequest, res) => {
    if (!adminDb) {
      res.json({ ok: true });
      return;
    }
    const uid = req.authUser!.uid;
    const id = String(req.params.id || '');
    const ref = adminDb.collection('support_tickets').doc(id);
    const snap = await ref.get();
    if (snap.exists && (snap.data() as Record<string, unknown>).uid === uid) {
      await ref.update({ userReadReply: true });
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/support', requireAdmin, async (_req, res) => {
    if (!adminDb) {
      res.status(503).json({ error: 'Firebase Admin is required.' });
      return;
    }
    const snap = await adminDb
      .collection('support_tickets')
      .orderBy('updatedAtIso', 'desc')
      .limit(200)
      .get();
    res.json({ tickets: snap.docs.map((d) => ({ id: d.id, ...d.data() })) });
  });

  app.post('/api/admin/support/:id/reply', requireAdmin, async (req: AdminRequest, res) => {
    if (!adminDb) {
      res.status(503).json({ error: 'Firebase Admin is required.' });
      return;
    }
    const id = String(req.params.id || '');
    const reply =
      typeof req.body?.reply === 'string' ? req.body.reply.trim().slice(0, 3000) : '';
    if (!reply) {
      res.status(400).json({ error: 'Reply message cannot be empty.' });
      return;
    }

    const ref = adminDb.collection('support_tickets').doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      res.status(404).json({ error: 'Support ticket not found.' });
      return;
    }

    const ticket = snap.data() as Record<string, unknown>;
    const nowIso = new Date().toISOString();
    await ref.update({
      adminReply: reply,
      repliedBy: req.adminUser!.email,
      repliedAtIso: nowIso,
      status: 'replied',
      userReadReply: false,
      updatedAtIso: nowIso,
    });

    await logAdminAudit(
      req.adminUser!,
      'support.reply',
      id,
      `Replied to ${String(ticket.email || ticket.uid)}`,
    );

    const userEmail = typeof ticket.email === 'string' ? ticket.email : '';
    if (userEmail) {
      await sendActivityEmail({
        to: userEmail,
        subject: `Re: ${String(ticket.subject || 'Kee Pup Support')}`,
        heading: 'Kee Pup Support replied to your message',
        body: `${reply}\n\nOpen Kee Pup → Notification Bell or Settings → Support anytime to follow up.`,
      });
    }

    const ticketUid = typeof ticket.uid === 'string' ? ticket.uid : '';
    if (ticketUid) {
      await sendExpoPushToUser(ticketUid, {
        title: `Kee Pup Support Replied`,
        body: `${String(ticket.subject || 'Your ticket')}: ${reply.slice(0, 140)}`,
        data: { screen: 'settings', ticketId: id },
      });
    }

    res.json({ ok: true });
  });

  app.post('/api/mobile/push-token', requireFirebaseUser, async (req: AdminRequest, res) => {
    if (!adminDb) {
      res.json({ ok: false });
      return;
    }
    const uid = req.authUser!.uid;
    const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    if (!token || (!token.startsWith('ExponentPushToken[') && !token.startsWith('ExpoPushToken['))) {
      res.status(400).json({ error: 'Valid Expo push token is required.' });
      return;
    }
    const ref = adminDb.collection('mobile_push_tokens').doc(uid);
    const snap = await ref.get();
    const existing = snap.exists && Array.isArray((snap.data() as { tokens?: unknown[] }).tokens)
      ? ((snap.data() as { tokens: string[] }).tokens)
      : [];
    const nextTokens = Array.from(new Set([...existing, token])).slice(-8);
    await ref.set({ uid, tokens: nextTokens, updatedAtIso: new Date().toISOString() }, { merge: true });
    res.json({ ok: true, count: nextTokens.length });
  });

  app.post('/api/admin/test-email', requireAdmin, async (req: AdminRequest, res) => {
    const targetEmail =
      typeof req.body?.to === 'string' && req.body.to.trim()
        ? req.body.to.trim()
        : req.adminUser!.email;
    const result = await sendActivityEmailDetailed({
      to: targetEmail,
      subject: 'Kee Pup Resend Email Verification Test',
      heading: 'Resend Email Test Successful!',
      body: `This email confirms Kee Pup by Sahelz Labs can deliver automated lifecycle & reminder emails to ${targetEmail}.`,
    });
    res.status(result.ok ? 200 : 400).json(result);
  });

  return { sendExpoPushToUser };
}

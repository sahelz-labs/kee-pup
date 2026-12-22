import { auth } from '../firebase';

export type AdminRole = 'super_admin' | 'admin' | 'support';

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

export interface PublicBillingConfig {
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
  androidApkUrl?: string;
  androidApkVersion?: string;
  maintenanceBanner: string;
  announcementBanner?: string;
  announcementEnabled?: boolean;
  heroBadge?: string;
  heroHeadline?: string;
  heroSubtitle?: string;
  heroImageUrl?: string;
  featureHighlights?: string[];
  aiRateLimitPerMinute: number;
  freeLimits?: FreeTierLimits;
  updatedAtIso: string;
  updatedBy: string;
}

export async function fetchPublicBillingConfig(): Promise<PublicBillingConfig | null> {
  try {
    const res = await fetch('/api/config/public');
    if (!res.ok) return null;
    return (await res.json()) as PublicBillingConfig;
  } catch {
    return null;
  }
}

async function adminHeaders(): Promise<Record<string, string>> {
  const token = await auth.currentUser?.getIdToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function adminFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const headers = await adminHeaders();
  const res = await fetch(url, {
    ...init,
    headers: { ...headers, ...(init?.headers || {}) },
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export interface AdminOverviewData {
  users: {
    total: number;
    active24h: number;
    active7d: number;
    new7d: number;
    modes: Record<'personal' | 'business' | 'both' | 'unset', number>;
  };
  subscriptions: {
    statuses: Record<'trialing' | 'active' | 'cancelled' | 'expired', number>;
    plans: Record<'free_trial' | 'monthly' | 'annual', number>;
  };
  finance: {
    totalRevenueUsd: number;
    revenue30dUsd: number;
    verifiedTransactions: number;
  };
  content: {
    personalContacts: number;
    businessContacts: number;
    occasions: number;
    waitlistCount: number;
  };
  traffic: {
    sampledTotal: number;
    visitsToday: number;
    uniqueSessionsToday: number;
    devices: Record<'mobile' | 'tablet' | 'desktop', number>;
    dailyTraffic: { date: string; visits: number }[];
    hourlyTraffic: { hour: string; visits: number }[];
    topPaths: { path: string; count: number }[];
  };
  recentAuditLogs: Array<{
    id: string;
    actorEmail: string;
    action: string;
    target: string;
    detail: string;
    createdAtIso: string;
  }>;
}

export interface AdminUserRow {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  categoryMode: string;
  lastActiveAtIso: string;
  createdAtIso: string;
  disabled: boolean;
  emailVerified: boolean;
  lastSignInTime: string;
  subscription: {
    plan: string;
    status: string;
    priceUsd: number;
    expiresAtIso: string;
    autoRenew: boolean;
  } | null;
}

export interface AdminUserDetail {
  uid: string;
  profile: Record<string, unknown> | null;
  subscription: Record<string, unknown> | null;
  auth: {
    email?: string;
    disabled: boolean;
    emailVerified: boolean;
    creationTime?: string;
    lastSignInTime?: string;
  } | null;
  counts: {
    personalContacts: number;
    businessContacts: number;
    occasions: number;
    triggers: number;
  };
  transactions: Array<Record<string, unknown>>;
  activities: Array<{
    id: string;
    category: string;
    action: string;
    detail: string;
    createdAtIso: string;
  }>;
  visits: Array<{
    id: string;
    path: string;
    deviceType: string;
    browser: string;
    country: string;
    createdAtIso: string;
  }>;
}

export const adminApi = {
  getMe: () => adminFetch<{ uid: string; email: string; role: AdminRole; adminDbReady: boolean }>('/api/admin/me'),
  getOverview: () => adminFetch<AdminOverviewData>('/api/admin/overview'),
  getUsers: () => adminFetch<{ users: AdminUserRow[] }>('/api/admin/users'),
  createUser: (payload: {
    email: string;
    password: string;
    displayName: string;
    categoryMode: 'personal' | 'business' | 'both';
    plan: 'free_trial' | 'monthly' | 'annual';
  }) =>
    adminFetch<{ ok: boolean; uid: string; email: string }>('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getUserDetail: (uid: string) =>
    adminFetch<AdminUserDetail>(`/api/admin/users/${encodeURIComponent(uid)}`),
  updateUserSubscription: (
    uid: string,
    payload: {
      plan: 'free_trial' | 'monthly' | 'annual';
      status: 'trialing' | 'active' | 'cancelled' | 'expired';
      durationDays: number;
      autoRenew: boolean;
      recordRevenue: boolean;
      customPriceUsd?: number;
      note?: string;
    },
  ) =>
    adminFetch<{ ok: boolean; subscription: Record<string, unknown> }>(
      `/api/admin/users/${encodeURIComponent(uid)}/subscription`,
      { method: 'PATCH', body: JSON.stringify(payload) },
    ),
  setUserDisabled: (uid: string, disabled: boolean) =>
    adminFetch<{ ok: boolean; disabled: boolean }>(
      `/api/admin/users/${encodeURIComponent(uid)}/status`,
      { method: 'PATCH', body: JSON.stringify({ disabled }) },
    ),
  deleteUser: (uid: string) =>
    adminFetch<{ ok: boolean }>(`/api/admin/users/${encodeURIComponent(uid)}`, {
      method: 'DELETE',
    }),
  getPayments: () =>
    adminFetch<{ transactions: Array<Record<string, unknown>> }>('/api/admin/payments'),
  getConfig: () => adminFetch<PublicBillingConfig>('/api/admin/config'),
  updateConfig: (payload: Partial<PublicBillingConfig>) =>
    adminFetch<PublicBillingConfig>('/api/admin/config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getAdmins: () =>
    adminFetch<{
      admins: Array<{
        email: string;
        role: AdminRole;
        source: string;
        addedBy: string;
        createdAtIso: string;
      }>;
    }>('/api/admin/admins'),
  addAdmin: (email: string, role: AdminRole) =>
    adminFetch<{ ok: boolean; email: string; role: AdminRole }>('/api/admin/admins', {
      method: 'POST',
      body: JSON.stringify({ email, role }),
    }),
  removeAdmin: (email: string) =>
    adminFetch<{ ok: boolean }>(`/api/admin/admins/${encodeURIComponent(email)}`, {
      method: 'DELETE',
    }),
  getVisitors: () =>
    adminFetch<{ visits: Array<Record<string, unknown>> }>('/api/admin/visitors'),
  getWaitlist: () =>
    adminFetch<{ waitlist: Array<Record<string, unknown>> }>('/api/admin/waitlist'),
  getAuditLogs: () =>
    adminFetch<{ logs: Array<Record<string, unknown>> }>('/api/admin/audit-logs'),
  getPromos: () =>
    adminFetch<{
      promos: Array<{
        code: string;
        bonusDays: number;
        maxUses: number;
        usesCount: number;
        active: boolean;
        expiresAtIso: string;
        createdBy: string;
        createdAtIso: string;
      }>;
    }>('/api/admin/promos'),
  createPromo: (payload: { code: string; bonusDays: number; maxUses: number; expiresAtIso?: string }) =>
    adminFetch<{ ok: boolean }>('/api/admin/promos', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deletePromo: (code: string) =>
    adminFetch<{ ok: boolean }>(`/api/admin/promos/${encodeURIComponent(code)}`, {
      method: 'DELETE',
    }),
  uploadApk: async (file: File, version: string) => {
    const token = await auth.currentUser?.getIdToken();
    const res = await fetch('/api/admin/upload-apk', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/vnd.android.package-archive',
        'x-apk-version': version || 'v1.0.0',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: file,
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      androidApkUrl?: string;
      androidApkVersion?: string;
      error?: string;
    };
    if (!res.ok) throw new Error(data.error || `APK upload failed (${res.status})`);
    return data;
  },
  getSupportTickets: () =>
    adminFetch<{ tickets: SupportTicket[] }>('/api/admin/support'),
  replySupportTicket: (id: string, reply: string) =>
    adminFetch<{ ok: boolean }>(`/api/admin/support/${encodeURIComponent(id)}/reply`, {
      method: 'POST',
      body: JSON.stringify({ reply }),
    }),
  testEmail: (to?: string) =>
    adminFetch<{ ok: boolean; from: string; error?: string }>('/api/admin/test-email', {
      method: 'POST',
      body: JSON.stringify({ to }),
    }),
};

export interface SupportTicket {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  subject: string;
  message: string;
  status: 'open' | 'replied' | 'closed';
  adminReply: string;
  repliedBy: string;
  repliedAtIso: string;
  userReadReply: boolean;
  createdAtIso: string;
  updatedAtIso: string;
}

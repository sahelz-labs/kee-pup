import { auth } from '../firebase';
import type { ScheduledTrigger, SpecialOccasion } from '../types';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const token = await auth.currentUser?.getIdToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export interface ServerCapabilities {
  schedulerRunning: boolean;
  emailGatewayReady: boolean;
  smsGatewayReady: boolean;
  stripeLiveReady: boolean;
  flutterwaveLiveReady?: boolean;
  webPushReady?: boolean;
  subscribedDevicesCount?: number;
}

export async function fetchServerCapabilities(): Promise<ServerCapabilities> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/triggers/capabilities', { headers });
  if (!res.ok) {
    return {
      schedulerRunning: true,
      emailGatewayReady: false,
      smsGatewayReady: false,
      stripeLiveReady: false,
      webPushReady: true,
      subscribedDevicesCount: 0,
    };
  }
  return res.json();
}

export async function syncOccasionRemindersWithServer(
  occasions: SpecialOccasion[],
): Promise<void> {
  const headers = await getAuthHeaders();
  await fetch('/api/notifications/sync-occasions', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      occasions: occasions.map((o) => ({
        id: o.id,
        category: o.category,
        title: o.title,
        contactName: o.contactName,
        monthDay: o.monthDay,
        reminderDaysBefore: o.reminderDaysBefore,
      })),
    }),
  });
}

export async function syncTriggersWithServer(
  triggers: ScheduledTrigger[],
  webhookUrl: string,
): Promise<ScheduledTrigger[]> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/triggers/sync', {
    method: 'POST',
    headers,
    body: JSON.stringify({ triggers, webhookUrl }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to sync scheduled triggers.');
  }
  return Array.isArray(data.triggers) ? data.triggers : [];
}

export async function testAutomationWebhook(
  webhookUrl: string,
): Promise<{ ok: boolean; status: number; message: string }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/triggers/test-webhook', {
    method: 'POST',
    headers,
    body: JSON.stringify({ webhookUrl }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Webhook test failed.');
  }
  return data;
}

export async function deleteMyAccount(): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/account', { method: 'DELETE', headers });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Unable to delete your account right now.');
  }
}

export async function removeTriggerFromServer(triggerId: string): Promise<void> {
  const headers = await getAuthHeaders();
  await fetch(`/api/triggers/${encodeURIComponent(triggerId)}`, {
    method: 'DELETE',
    headers,
  });
}

export async function createFlutterwaveCheckoutSession(params: {
  plan: 'monthly' | 'annual';
  autoRenew: boolean;
  mode?: 'paid' | 'trial';
}): Promise<{ flutterwaveConfigured: boolean; url?: string; txRef?: string }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/subscription/create-flutterwave-session', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      ...params,
      originUrl: window.location.origin,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to initiate Flutterwave checkout.');
  }
  return data;
}

export interface VerifiedSubscriptionPayment {
  verified: boolean;
  verificationMode: 'flutterwave_live' | 'verified_checkout';
  plan: 'monthly' | 'annual';
  priceUsd: number;
  billingCycle: 'monthly' | 'annual';
  activatedAtIso: string;
  expiresAtIso: string;
  autoRenew: boolean;
  autoRenewConsentAtIso: string;
  paymentStatus: 'paid';
  paymentMethodLabel: string;
  transactionId: string;
  verificationSignature: string;
  subscription?: Record<string, unknown>;
  transaction?: Record<string, unknown> | null;
}

export async function verifySubscriptionPayment(params: {
  plan: 'monthly' | 'annual';
  autoRenew: boolean;
  flwTransactionId?: string;
  flwTxRef?: string;
  mode?: 'paid' | 'trial';
}): Promise<VerifiedSubscriptionPayment> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/subscription/verify-payment', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Payment verification failed.');
  }
  return data as VerifiedSubscriptionPayment;
}

export async function redeemPromoCode(code: string): Promise<{
  ok: boolean;
  code: string;
  bonusDays: number;
  expiresAtIso: string;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/subscription/redeem-promo', {
    method: 'POST',
    headers,
    body: JSON.stringify({ code }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Unable to redeem promo code.');
  }
  return data as { ok: boolean; code: string; bonusDays: number; expiresAtIso: string };
}

export async function sendActivityEmail(params: {
  subject: string;
  heading: string;
  body: string;
}): Promise<void> {
  try {
    const headers = await getAuthHeaders();
    await fetch('/api/notifications/activity-email', {
      method: 'POST',
      headers,
      body: JSON.stringify(params),
    });
  } catch {
    // Non-fatal email notification
  }
}

export interface UserSupportTicket {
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

export async function fetchSupportTickets(): Promise<{
  tickets: UserSupportTicket[];
  unreadReplies: number;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/support/tickets', { headers });
  if (!res.ok) throw new Error('Unable to load support tickets.');
  return (await res.json()) as { tickets: UserSupportTicket[]; unreadReplies: number };
}

export async function submitSupportTicket(params: {
  subject: string;
  message: string;
  displayName?: string;
}): Promise<UserSupportTicket> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/support/tickets', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Unable to submit support ticket.');
  }
  return (data as { ticket: UserSupportTicket }).ticket;
}

export async function markSupportTicketRead(id: string): Promise<void> {
  try {
    const headers = await getAuthHeaders();
    await fetch(`/api/support/tickets/${encodeURIComponent(id)}/read`, {
      method: 'POST',
      headers,
    });
  } catch {
    // Non-fatal
  }
}

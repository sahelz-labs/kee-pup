import AsyncStorage from '@react-native-async-storage/async-storage';
import * as WebBrowser from 'expo-web-browser';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { API_BASE_URL } from '../config';
import { auth, db } from '../firebase';
import type {
  BusinessContact,
  ContactCategory,
  PersonalContact,
  ScheduledTrigger,
  SpecialOccasion,
  UserProfile,
  UserSubscription,
} from '../types';

async function authHeaders(): Promise<Record<string, string>> {
  const token = await auth.currentUser?.getIdToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export async function apiGet<T>(path: string): Promise<T> {
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE_URL}${path}`, { headers });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function apiPatch<T>(path: string, body: unknown): Promise<T> {
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function apiDelete<T>(path: string): Promise<T> {
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE_URL}${path}`, { method: 'DELETE', headers });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function saveOfflineCache(uid: string, payload: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(`@keepup_cache_${uid}`, JSON.stringify(payload));
  } catch {
    // non-fatal
  }
}

export async function loadOfflineCache<T>(uid: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(`@keepup_cache_${uid}`);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function loadLocalAvatars(uid: string): Promise<Record<string, string>> {
  try {
    const raw = await AsyncStorage.getItem(`@keepup_avatars_${uid}`);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export async function saveLocalAvatar(uid: string, contactKey: string, uri: string): Promise<void> {
  try {
    const map = await loadLocalAvatars(uid);
    map[contactKey] = uri;
    await AsyncStorage.setItem(`@keepup_avatars_${uid}`, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export async function fetchPublicConfig() {
  try {
    const res = await fetch(`${API_BASE_URL}/api/config/public`);
    if (!res.ok) return null;
    const data = await res.json();
    await AsyncStorage.setItem('@keepup_public_config', JSON.stringify(data)).catch(() => undefined);
    return data;
  } catch {
    try {
      const cached = await AsyncStorage.getItem('@keepup_public_config');
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  }
}

export async function ensureUserProfile(
  uid: string,
  email: string,
  displayName: string,
  photoURL: string,
): Promise<UserProfile> {
  const ref = doc(db, 'users', uid);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    return snap.data() as UserProfile;
  }
  const initial: UserProfile = {
    uid,
    email,
    displayName: displayName || email.split('@')[0] || 'Friend',
    photoURL,
    categoryMode: 'unset',
    voiceBriefingEnabled: true,
    voiceName: 'Kore',
    reminderDaysBefore: 2,
    timezoneName: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    autoSendEnabled: false,
    defaultPersonalChannel: 'whatsapp',
    defaultBusinessChannel: 'email',
    favoriteMessageIds: [],
    webhookUrl: '',
  };
  await setDoc(ref, {
    ...initial,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return initial;
}

export async function ensureFreeTrial(uid: string): Promise<UserSubscription> {
  const ref = doc(db, 'subscriptions', uid);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    return snap.data() as UserSubscription;
  }
  const now = new Date();
  const farFuture = new Date(now.getTime() + 3650 * 24 * 60 * 60 * 1000);
  const freeSub: UserSubscription = {
    uid,
    plan: 'free',
    status: 'active',
    priceUsd: 0,
    billingCycle: 'free',
    expiresAtIso: farFuture.toISOString(),
    autoRenew: false,
  };
  await setDoc(ref, {
    ...freeSub,
    activatedAtIso: now.toISOString(),
    autoRenewConsentAtIso: '',
    paymentStatus: 'free_tier',
    paymentMethodLabel: 'Free Forever Plan',
    lastTransactionId: '',
    verificationSignature: '',
    renewalReminderDaysBefore: 5,
    dismissedNoticeForPeriod: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return freeSub;
}

export async function loadWorkspace(uid: string) {
  const [pSnap, bSnap, oSnap, sSnap, tSnap] = await Promise.all([
    getDocs(query(collection(db, 'personal_contacts'), where('ownerId', '==', uid))),
    getDocs(query(collection(db, 'business_contacts'), where('ownerId', '==', uid))),
    getDocs(query(collection(db, 'occasions'), where('ownerId', '==', uid))),
    getDoc(doc(db, 'subscriptions', uid)),
    getDocs(query(collection(db, 'scheduled_triggers'), where('ownerId', '==', uid))),
  ]);
  return {
    personalContacts: pSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PersonalContact, 'id'>) })),
    businessContacts: bSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BusinessContact, 'id'>) })),
    occasions: oSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SpecialOccasion, 'id'>) })),
    subscription: sSnap.exists() ? (sSnap.data() as UserSubscription) : null,
    scheduledTriggers: tSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ScheduledTrigger, 'id'>) })),
  };
}

export async function syncWorkspaceOnline(
  uid: string,
  email: string,
  displayName: string,
  photoURL: string,
): Promise<{
  profile: UserProfile;
  subscription: UserSubscription;
  personalContacts: PersonalContact[];
  businessContacts: BusinessContact[];
  occasions: SpecialOccasion[];
  scheduledTriggers: ScheduledTrigger[];
}> {
  const avatars = await loadLocalAvatars(uid);
  const attachAvatars = <T extends { id: string; avatarUri?: string }>(list: T[]): T[] =>
    list.map((c) => (avatars[c.id] ? { ...c, avatarUri: avatars[c.id] } : c));

  try {
    const [prof, sub, ws] = await Promise.all([
      ensureUserProfile(uid, email, displayName, photoURL),
      ensureFreeTrial(uid),
      loadWorkspace(uid),
    ]);
    return {
      profile: prof,
      subscription: ws.subscription || sub,
      personalContacts: attachAvatars(ws.personalContacts),
      businessContacts: attachAvatars(ws.businessContacts),
      occasions: ws.occasions,
      scheduledTriggers: ws.scheduledTriggers,
    };
  } catch {
    const remote = await apiGet<{
      profile: UserProfile;
      subscription: UserSubscription;
      personalContacts: PersonalContact[];
      businessContacts: BusinessContact[];
      occasions: SpecialOccasion[];
      scheduledTriggers?: ScheduledTrigger[];
    }>('/api/mobile/workspace');
    return {
      profile: remote.profile,
      subscription: remote.subscription,
      personalContacts: attachAvatars(remote.personalContacts || []),
      businessContacts: attachAvatars(remote.businessContacts || []),
      occasions: remote.occasions || [],
      scheduledTriggers: remote.scheduledTriggers || [],
    };
  }
}

export async function savePersonalContact(uid: string, input: Omit<PersonalContact, 'id' | 'ownerId'>) {
  const id = `pc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const monthDay = /^\d{2}-\d{2}$/.test(input.importantDate || '') ? input.importantDate : '01-01';
  const payload = {
    ownerId: uid,
    name: input.name.slice(0, 120),
    relationship: (input.relationship || 'Friend').slice(0, 80),
    importantDate: monthDay,
    importantDateLabel: (input.importantDateLabel || 'Birthday').slice(0, 60),
    importantDateYear: (input.importantDateYear || '').slice(0, 10),
    memories: (input.memories || '').slice(0, 1500),
    phone: (input.phone || '').slice(0, 40),
    email: (input.email || '').slice(0, 160),
    socialMedia: (input.socialMedia || '').slice(0, 200),
    giftIdeas: (input.giftIdeas || '').slice(0, 600),
    location: (input.location || '').slice(0, 120),
  };
  if (input.avatarUri) {
    await saveLocalAvatar(uid, id, input.avatarUri);
  }
  try {
    await setDoc(doc(db, 'personal_contacts', id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const occId = `occ_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    await setDoc(doc(db, 'occasions', occId), {
      ownerId: uid,
      category: 'personal',
      contactId: id,
      contactName: payload.name,
      title: `${payload.name}'s ${payload.importantDateLabel}`,
      occasionType: 'Birthday',
      monthDay,
      year: payload.importantDateYear,
      notes: payload.memories,
      reminderDaysBefore: 2,
      preferredChannel: 'whatsapp',
      autoSend: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id, ...payload, avatarUri: input.avatarUri } as PersonalContact;
  } catch {
    await apiPost('/api/mobile/contacts', {
      category: 'personal',
      name: payload.name,
      relationship: payload.relationship,
      importantDate: monthDay,
      importantDateLabel: payload.importantDateLabel,
      notes: payload.memories,
      phone: payload.phone,
      email: payload.email,
    });
    return { id, ...payload, avatarUri: input.avatarUri } as PersonalContact;
  }
}

export async function saveBusinessContact(uid: string, input: Omit<BusinessContact, 'id' | 'ownerId'>) {
  const id = `bc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const monthDay = /^\d{2}-\d{2}$/.test(input.importantDate || '') ? input.importantDate : '01-01';
  const payload = {
    ownerId: uid,
    name: input.name.slice(0, 120),
    businessName: (input.businessName || input.name).slice(0, 120),
    relationship: (input.relationship || 'Client').slice(0, 80),
    importantDate: monthDay,
    importantDateLabel: (input.importantDateLabel || 'Client Milestone').slice(0, 60),
    importantDateYear: (input.importantDateYear || '').slice(0, 10),
    businessNotes: (input.businessNotes || '').slice(0, 1500),
    phone: (input.phone || '').slice(0, 40),
    email: (input.email || '').slice(0, 160),
    channels: (input.channels || '').slice(0, 200),
    accountTier: (input.accountTier || 'Standard').slice(0, 60),
  };
  if (input.avatarUri) {
    await saveLocalAvatar(uid, id, input.avatarUri);
  }
  try {
    await setDoc(doc(db, 'business_contacts', id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const occId = `occ_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    await setDoc(doc(db, 'occasions', occId), {
      ownerId: uid,
      category: 'business',
      contactId: id,
      contactName: payload.name,
      title: `${payload.name} · ${payload.importantDateLabel}`,
      occasionType: 'Customer Milestone',
      monthDay,
      year: payload.importantDateYear,
      notes: payload.businessNotes,
      reminderDaysBefore: 2,
      preferredChannel: 'email',
      autoSend: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id, ...payload, avatarUri: input.avatarUri } as BusinessContact;
  } catch {
    await apiPost('/api/mobile/contacts', {
      category: 'business',
      name: payload.name,
      businessName: payload.businessName,
      relationship: payload.relationship,
      importantDate: monthDay,
      importantDateLabel: payload.importantDateLabel,
      notes: payload.businessNotes,
      phone: payload.phone,
      email: payload.email,
    });
    return { id, ...payload, avatarUri: input.avatarUri } as BusinessContact;
  }
}

export async function updateContactMobile(
  uid: string,
  category: ContactCategory,
  id: string,
  updates: Record<string, string>,
) {
  const { avatarUri, ...firestoreFields } = updates;
  if (avatarUri) {
    await saveLocalAvatar(uid, id, avatarUri);
  }
  if (Object.keys(firestoreFields).length === 0) return;
  const col = category === 'personal' ? 'personal_contacts' : 'business_contacts';
  try {
    await updateDoc(doc(db, col, id), {
      ...firestoreFields,
      updatedAt: serverTimestamp(),
    });
  } catch {
    await apiPatch(`/api/mobile/contacts/${category}/${encodeURIComponent(id)}`, firestoreFields);
  }
}

export async function removeContact(category: ContactCategory, id: string) {
  const col = category === 'personal' ? 'personal_contacts' : 'business_contacts';
  try {
    await deleteDoc(doc(db, col, id));
  } catch {
    await apiDelete(`/api/mobile/contacts/${category}/${encodeURIComponent(id)}`);
  }
}

export async function createScheduledTriggerMobile(
  payload: Omit<ScheduledTrigger, 'id' | 'ownerId' | 'deliveryMethod' | 'deliveryNote'>,
) {
  return apiPost<{ ok: boolean; id: string; trigger: ScheduledTrigger }>('/api/mobile/triggers', payload);
}

export async function deleteScheduledTriggerMobile(id: string) {
  return apiDelete<{ ok: boolean }>(`/api/mobile/triggers/${encodeURIComponent(id)}`);
}

export async function startMobileFlutterwaveCheckout(params: {
  plan: 'monthly' | 'annual';
  mode: 'paid' | 'trial';
  autoRenew?: boolean;
}): Promise<{ upgraded: boolean; message: string }> {
  const session = await apiPost<{
    flutterwaveConfigured?: boolean;
    url?: string;
    txRef?: string;
  }>('/api/subscription/create-flutterwave-session', {
    plan: params.plan,
    mode: params.mode,
    autoRenew: params.autoRenew ?? true,
    originUrl: API_BASE_URL,
    mobileReturn: true,
  });

  if (!session.flutterwaveConfigured || !session.url) {
    throw new Error('Flutterwave checkout is not configured on the server yet.');
  }

  const result = await WebBrowser.openAuthSessionAsync(session.url, 'keepup://payment-callback');
  if (result.type !== 'success' || !result.url) {
    return { upgraded: false, message: 'Checkout closed before completion.' };
  }

  const queryStart = result.url.indexOf('?');
  const qs = queryStart >= 0 ? result.url.slice(queryStart + 1) : '';
  const urlParams = new URLSearchParams(qs);
  const status = urlParams.get('status') || '';
  const flwTransactionId = urlParams.get('transaction_id') || '';
  const flwTxRef = urlParams.get('tx_ref') || session.txRef || '';

  if (status !== 'successful' && status !== 'completed') {
    return {
      upgraded: false,
      message: `Payment was not completed (status: ${status || 'cancelled'}).`,
    };
  }

  const verified = await apiPost<{
    status?: string;
    plan?: string;
    subscription?: UserSubscription;
  }>('/api/subscription/verify-payment', {
    plan: params.plan,
    mode: params.mode,
    autoRenew: params.autoRenew ?? true,
    flwTransactionId,
    flwTxRef,
  });

  if (verified.subscription && auth.currentUser) {
    await setDoc(
      doc(db, 'subscriptions', auth.currentUser.uid),
      { ...verified.subscription, updatedAt: serverTimestamp() },
      { merge: true },
    ).catch(() => undefined);
  }

  return {
    upgraded: true,
    message:
      params.mode === 'trial'
        ? 'Your 7-Day Pro Trial is now active!'
        : `Upgraded to Pro ${params.plan === 'annual' ? 'Annual' : 'Monthly'}!`,
  };
}

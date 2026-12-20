import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { API_BASE_URL } from '../config';
import { auth, db } from '../firebase';
import type {
  BusinessContact,
  ContactCategory,
  PersonalContact,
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
    paymentMethodLabel: 'Free Tier (Up to 10 Contacts)',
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
  const [pSnap, bSnap, oSnap, sSnap] = await Promise.all([
    getDocs(query(collection(db, 'personal_contacts'), where('ownerId', '==', uid))),
    getDocs(query(collection(db, 'business_contacts'), where('ownerId', '==', uid))),
    getDocs(query(collection(db, 'special_occasions'), where('ownerId', '==', uid))),
    getDoc(doc(db, 'subscriptions', uid)),
  ]);
  return {
    personalContacts: pSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PersonalContact, 'id'>) })),
    businessContacts: bSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BusinessContact, 'id'>) })),
    occasions: oSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SpecialOccasion, 'id'>) })),
    subscription: sSnap.exists() ? (sSnap.data() as UserSubscription) : null,
  };
}

export async function savePersonalContact(uid: string, input: Omit<PersonalContact, 'id' | 'ownerId'>) {
  const id = `pc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const contact: PersonalContact = { id, ownerId: uid, ...input };
  await setDoc(doc(db, 'personal_contacts', id), {
    ...contact,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  const occId = `occ_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  await setDoc(doc(db, 'special_occasions', occId), {
    id: occId,
    ownerId: uid,
    category: 'personal',
    contactId: id,
    contactName: input.name,
    title: `${input.name}'s ${input.importantDateLabel || 'Birthday'}`,
    occasionType: 'Birthday',
    monthDay: input.importantDate || '01-01',
    year: input.importantDateYear || '',
    reminderDaysBefore: 2,
    preferredChannel: 'whatsapp',
    autoSend: false,
    status: 'upcoming',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return contact;
}

export async function saveBusinessContact(uid: string, input: Omit<BusinessContact, 'id' | 'ownerId'>) {
  const id = `bc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const contact: BusinessContact = { id, ownerId: uid, ...input };
  await setDoc(doc(db, 'business_contacts', id), {
    ...contact,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  const occId = `occ_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  await setDoc(doc(db, 'special_occasions', occId), {
    id: occId,
    ownerId: uid,
    category: 'business',
    contactId: id,
    contactName: input.name,
    title: `${input.name} · ${input.importantDateLabel || 'Client Milestone'}`,
    occasionType: 'Customer Milestone',
    monthDay: input.importantDate || '01-01',
    year: input.importantDateYear || '',
    reminderDaysBefore: 2,
    preferredChannel: 'email',
    autoSend: false,
    status: 'upcoming',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return contact;
}

export async function removeContact(category: ContactCategory, id: string) {
  const col = category === 'personal' ? 'personal_contacts' : 'business_contacts';
  await deleteDoc(doc(db, col, id));
}

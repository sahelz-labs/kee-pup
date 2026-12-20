import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  ActivityLog,
  BusinessContact,
  CategoryMode,
  ChannelType,
  ContactCategory,
  DeliveryMode,
  MessageStatus,
  OccasionMessage,
  OccasionType,
  PaymentTransaction,
  PersonalContact,
  ScheduledTrigger,
  SpecialOccasion,
  TriggerStatus,
  UserProfile,
  UserSubscription,
  VoiceName,
} from '../types';
import { getNextOccurrenceIso, isValidMonthDay } from '../utils/dates';

function clampStr(val: string | undefined | null, max: number): string {
  return (val ?? '').trim().slice(0, max);
}

function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

const VALID_OCCASION_TYPES: OccasionType[] = [
  'Birthday',
  'Wedding',
  'Anniversary',
  'Graduation',
  'Promotion',
  'Customer Milestone',
  'Other',
];

function sanitizeOccasionType(val: string | undefined): OccasionType {
  if (val && VALID_OCCASION_TYPES.includes(val as OccasionType)) {
    return val as OccasionType;
  }
  return 'Birthday';
}

export async function getOrCreateUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists() && snap.data()?.uid && snap.data()?.createdAt) {
      const existingData = snap.data() as Partial<UserProfile>;
      const backfill: Record<string, unknown> = {};
      if (!Array.isArray(existingData.favoriteMessageIds)) {
        backfill.favoriteMessageIds = [];
      }
      if (typeof existingData.webhookUrl !== 'string') {
        backfill.webhookUrl = '';
      }
      if (Object.keys(backfill).length > 0) {
        await updateDoc(ref, {
          ...backfill,
          updatedAt: serverTimestamp(),
        });
        return {
          ...(existingData as UserProfile),
          favoriteMessageIds: Array.isArray(existingData.favoriteMessageIds)
            ? existingData.favoriteMessageIds
            : [],
          webhookUrl: typeof existingData.webhookUrl === 'string' ? existingData.webhookUrl : '',
        };
      }
      return existingData as UserProfile;
    }

    const profilePayload = {
      uid: user.uid,
      email: clampStr(user.email, 254),
      displayName: clampStr(user.displayName || 'Kee Pup User', 120),
      photoURL: clampStr(user.photoURL, 500),
      categoryMode: 'unset' as CategoryMode,
      voiceBriefingEnabled: true,
      voiceName: 'Kore' as VoiceName,
      reminderDaysBefore: 2,
      autoSendEnabled: false,
      defaultPersonalChannel: 'whatsapp' as ChannelType,
      defaultBusinessChannel: 'email' as ChannelType,
      favoriteMessageIds: [] as string[],
      webhookUrl: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, profilePayload);
    const createdSnap = await getDoc(ref);
    return createdSnap.data() as UserProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function getOrCreateUserSubscription(uid: string): Promise<UserSubscription> {
  const path = `subscriptions/${uid}`;
  const ref = doc(db, 'subscriptions', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists() && snap.data()?.uid && snap.data()?.createdAt) {
      const data = snap.data() as UserSubscription;
      // Check if trial or non-renewing paid subscription expired
      const expMs = new Date(data.expiresAtIso).getTime();
      if (
        data.plan !== 'free' &&
        !Number.isNaN(expMs) &&
        Date.now() > expMs &&
        data.status !== 'expired' &&
        (!data.autoRenew || data.plan === 'free_trial')
      ) {
        await updateDoc(ref, {
          status: 'expired',
          paymentStatus: 'expired',
          updatedAt: serverTimestamp(),
        });
        return { ...data, status: 'expired', paymentStatus: 'expired' };
      }
      return data;
    }

    const now = new Date();
    const farFuture = new Date(now.getTime() + 3650 * 24 * 60 * 60 * 1000);
    const initialFree = {
      uid,
      plan: 'free' as const,
      status: 'active' as const,
      priceUsd: 0,
      billingCycle: 'free' as const,
      activatedAtIso: now.toISOString(),
      expiresAtIso: farFuture.toISOString(),
      autoRenew: false,
      autoRenewConsentAtIso: '',
      paymentStatus: 'free_tier' as const,
      paymentMethodLabel: 'Free Tier (Up to 10 Contacts)',
      lastTransactionId: '',
      verificationSignature: '',
      renewalReminderDaysBefore: 5,
      dismissedNoticeForPeriod: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, initialFree);
    const created = await getDoc(ref);
    return created.data() as UserSubscription;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function activatePaidSubscription(
  uid: string,
  verified: {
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
    verificationMode: 'flutterwave_live' | 'stripe_live' | 'verified_checkout' | 'admin_grant';
  },
): Promise<{ subscription: UserSubscription; transaction: PaymentTransaction }> {
  const subPath = `subscriptions/${uid}`;
  const txId = clampStr(verified.transactionId, 128);
  try {
    await updateDoc(doc(db, 'subscriptions', uid), {
      plan: verified.plan,
      status: 'active',
      priceUsd: verified.priceUsd,
      billingCycle: verified.billingCycle,
      activatedAtIso: clampStr(verified.activatedAtIso, 40),
      expiresAtIso: clampStr(verified.expiresAtIso, 40),
      autoRenew: Boolean(verified.autoRenew),
      autoRenewConsentAtIso: clampStr(verified.autoRenewConsentAtIso, 40),
      paymentStatus: 'paid',
      paymentMethodLabel: clampStr(verified.paymentMethodLabel, 80),
      lastTransactionId: txId,
      verificationSignature: clampStr(verified.verificationSignature, 160),
      dismissedNoticeForPeriod: '',
      updatedAt: serverTimestamp(),
    });

    const txPayload = {
      ownerId: uid,
      plan: verified.plan,
      amountUsd: verified.priceUsd,
      currency: 'USD',
      status: 'verified' as const,
      paymentMethodLabel: clampStr(verified.paymentMethodLabel, 80),
      autoRenewConsented: Boolean(verified.autoRenew),
      verificationMode: verified.verificationMode,
      verificationSignature: clampStr(verified.verificationSignature, 160),
      paidAtIso: clampStr(verified.activatedAtIso, 40),
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'payment_transactions', txId), txPayload);

    await logActivity(
      uid,
      'system',
      `Activated ${verified.plan === 'annual' ? 'Annual Plan ($12.00/yr)' : 'Monthly Plan ($1.50/mo)'}`,
      `Receipt ${txId}`,
    );

    const updatedSub = (await getDoc(doc(db, 'subscriptions', uid))).data() as UserSubscription;
    return {
      subscription: updatedSub,
      transaction: { id: txId, ...txPayload },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, subPath);
  }
}

export async function updateSubscriptionSettings(
  uid: string,
  updates: Partial<{
    status: 'active' | 'cancelled' | 'expired';
    autoRenew: boolean;
    autoRenewConsentAtIso: string;
    paymentStatus: 'paid' | 'cancelled' | 'expired' | 'trial_active';
    renewalReminderDaysBefore: number;
    dismissedNoticeForPeriod: string;
  }>,
): Promise<UserSubscription> {
  const path = `subscriptions/${uid}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.status !== undefined) clean.status = updates.status;
    if (updates.autoRenew !== undefined) clean.autoRenew = Boolean(updates.autoRenew);
    if (updates.autoRenewConsentAtIso !== undefined) {
      clean.autoRenewConsentAtIso = clampStr(updates.autoRenewConsentAtIso, 40);
    }
    if (updates.paymentStatus !== undefined) clean.paymentStatus = updates.paymentStatus;
    if (updates.renewalReminderDaysBefore !== undefined) {
      clean.renewalReminderDaysBefore = Math.max(
        1,
        Math.min(14, Math.round(updates.renewalReminderDaysBefore)),
      );
    }
    if (updates.dismissedNoticeForPeriod !== undefined) {
      clean.dismissedNoticeForPeriod = clampStr(updates.dismissedNoticeForPeriod, 80);
    }
    await updateDoc(doc(db, 'subscriptions', uid), clean);
    const snap = await getDoc(doc(db, 'subscriptions', uid));
    return snap.data() as UserSubscription;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<{
    categoryMode: CategoryMode;
    voiceBriefingEnabled: boolean;
    voiceName: VoiceName;
    reminderDaysBefore: number;
    autoSendEnabled: boolean;
    defaultPersonalChannel: ChannelType;
    defaultBusinessChannel: ChannelType;
    favoriteMessageIds: string[];
    webhookUrl: string;
  }>,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.categoryMode !== undefined) clean.categoryMode = updates.categoryMode;
    if (updates.voiceBriefingEnabled !== undefined) {
      clean.voiceBriefingEnabled = Boolean(updates.voiceBriefingEnabled);
    }
    if (updates.voiceName !== undefined) clean.voiceName = updates.voiceName;
    if (updates.reminderDaysBefore !== undefined) {
      clean.reminderDaysBefore = Math.max(0, Math.min(30, Math.round(updates.reminderDaysBefore)));
    }
    if (updates.autoSendEnabled !== undefined) {
      clean.autoSendEnabled = Boolean(updates.autoSendEnabled);
    }
    if (updates.defaultPersonalChannel !== undefined) {
      clean.defaultPersonalChannel = updates.defaultPersonalChannel;
    }
    if (updates.defaultBusinessChannel !== undefined) {
      clean.defaultBusinessChannel = updates.defaultBusinessChannel;
    }
    if (updates.favoriteMessageIds !== undefined) {
      clean.favoriteMessageIds = updates.favoriteMessageIds
        .map((id) => clampStr(id, 40))
        .filter(Boolean)
        .slice(0, 100);
    }
    if (updates.webhookUrl !== undefined) {
      clean.webhookUrl = clampStr(updates.webhookUrl, 500);
    }
    await updateDoc(doc(db, 'users', uid), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function loadAllUserData(uid: string): Promise<{
  personalContacts: PersonalContact[];
  businessContacts: BusinessContact[];
  occasions: SpecialOccasion[];
  messages: OccasionMessage[];
  scheduledTriggers: ScheduledTrigger[];
  transactions: PaymentTransaction[];
  activities: ActivityLog[];
}> {
  try {
    const [pSnap, bSnap, oSnap, mSnap, tSnap, txSnap, aSnap] = await Promise.all([
      getDocs(query(collection(db, 'personal_contacts'), where('ownerId', '==', uid), limit(100))),
      getDocs(query(collection(db, 'business_contacts'), where('ownerId', '==', uid), limit(100))),
      getDocs(query(collection(db, 'occasions'), where('ownerId', '==', uid), limit(150))),
      getDocs(query(collection(db, 'messages'), where('ownerId', '==', uid), limit(150))),
      getDocs(query(collection(db, 'scheduled_triggers'), where('ownerId', '==', uid), limit(150))),
      getDocs(query(collection(db, 'payment_transactions'), where('ownerId', '==', uid), limit(30))),
      getDocs(query(collection(db, 'activities'), where('ownerId', '==', uid), limit(30))),
    ]);

    return {
      personalContacts: pSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as PersonalContact),
      businessContacts: bSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as BusinessContact),
      occasions: oSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as SpecialOccasion),
      messages: mSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as OccasionMessage),
      scheduledTriggers: tSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as ScheduledTrigger),
      transactions: txSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as PaymentTransaction),
      activities: aSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as ActivityLog),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'user_workspace');
  }
}

export async function logActivity(
  uid: string,
  category: ContactCategory | 'system',
  action: string,
  detail: string,
): Promise<ActivityLog> {
  const id = generateId('act');
  const path = `activities/${id}`;
  try {
    const payload = {
      ownerId: uid,
      category,
      action: clampStr(action, 160) || 'Updated record',
      detail: clampStr(detail, 300),
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'activities', id), payload);
    return { id, ...payload, createdAt: new Date() };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function createScheduledTrigger(
  uid: string,
  input: {
    category: ContactCategory | 'custom';
    contactId: string;
    contactName: string;
    recipientEmail: string;
    recipientPhone: string;
    recipientSocial: string;
    channel: ChannelType;
    subject: string;
    body: string;
    libraryMessageId?: string;
    scheduledAtIso: string;
    scheduledUtcMs: number;
    timezoneName: string;
    isActive: boolean;
    repeatAnnually?: boolean;
  },
): Promise<ScheduledTrigger> {
  const id = generateId('trg');
  const path = `scheduled_triggers/${id}`;
  const isActive = Boolean(input.isActive);
  const status: TriggerStatus = isActive ? 'scheduled' : 'paused';
  const payload = {
    ownerId: uid,
    category: input.category,
    contactId: clampStr(input.contactId, 128),
    contactName: clampStr(input.contactName, 120) || 'Recipient',
    recipientEmail: clampStr(input.recipientEmail, 160),
    recipientPhone: clampStr(input.recipientPhone, 40),
    recipientSocial: clampStr(input.recipientSocial, 200),
    channel: input.channel,
    subject: clampStr(input.subject, 160),
    body: clampStr(input.body, 3000) || 'Thinking of you today!',
    libraryMessageId: clampStr(input.libraryMessageId, 60),
    scheduledAtIso: clampStr(input.scheduledAtIso, 40),
    scheduledUtcMs: Number(input.scheduledUtcMs),
    timezoneName: clampStr(input.timezoneName, 80) || 'UTC',
    isActive,
    repeatAnnually: Boolean(input.repeatAnnually),
    status,
    deliveryMethod: 'Server Auto-Trigger',
    deliveryNote: isActive
      ? 'Armed on background scheduler for exact date/time trigger.'
      : 'Paused — activate to arm background delivery.',
    lastAttemptAtIso: '',
    deliveredAtIso: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'scheduled_triggers', id), payload);
    await logActivity(
      uid,
      input.category === 'custom' ? 'system' : input.category,
      `Scheduled message for ${payload.contactName}`,
      `${payload.channel.toUpperCase()} · ${payload.scheduledAtIso.replace('T', ' ')}`,
    );
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateScheduledTrigger(
  triggerId: string,
  updates: Partial<{
    category: ContactCategory | 'custom';
    contactId: string;
    contactName: string;
    recipientEmail: string;
    recipientPhone: string;
    recipientSocial: string;
    channel: ChannelType;
    subject: string;
    body: string;
    libraryMessageId: string;
    scheduledAtIso: string;
    scheduledUtcMs: number;
    timezoneName: string;
    isActive: boolean;
    repeatAnnually?: boolean;
    status: TriggerStatus;
    deliveryMethod: string;
    deliveryNote: string;
    lastAttemptAtIso: string;
    deliveredAtIso: string;
  }>,
): Promise<void> {
  const path = `scheduled_triggers/${triggerId}`;
  try {
    const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.category !== undefined) clean.category = updates.category;
    if (updates.contactId !== undefined) clean.contactId = clampStr(updates.contactId, 128);
    if (updates.contactName !== undefined) clean.contactName = clampStr(updates.contactName, 120);
    if (updates.recipientEmail !== undefined) clean.recipientEmail = clampStr(updates.recipientEmail, 160);
    if (updates.recipientPhone !== undefined) clean.recipientPhone = clampStr(updates.recipientPhone, 40);
    if (updates.recipientSocial !== undefined) clean.recipientSocial = clampStr(updates.recipientSocial, 200);
    if (updates.channel !== undefined) clean.channel = updates.channel;
    if (updates.subject !== undefined) clean.subject = clampStr(updates.subject, 160);
    if (updates.body !== undefined) clean.body = clampStr(updates.body, 3000);
    if (updates.libraryMessageId !== undefined) clean.libraryMessageId = clampStr(updates.libraryMessageId, 60);
    if (updates.scheduledAtIso !== undefined) clean.scheduledAtIso = clampStr(updates.scheduledAtIso, 40);
    if (updates.scheduledUtcMs !== undefined) clean.scheduledUtcMs = Number(updates.scheduledUtcMs);
    if (updates.timezoneName !== undefined) clean.timezoneName = clampStr(updates.timezoneName, 80);
    if (updates.isActive !== undefined) clean.isActive = Boolean(updates.isActive);
    if (updates.status !== undefined) clean.status = updates.status;
    if (updates.deliveryMethod !== undefined) clean.deliveryMethod = clampStr(updates.deliveryMethod, 60);
    if (updates.deliveryNote !== undefined) clean.deliveryNote = clampStr(updates.deliveryNote, 400);
    if (updates.lastAttemptAtIso !== undefined) clean.lastAttemptAtIso = clampStr(updates.lastAttemptAtIso, 40);
    if (updates.deliveredAtIso !== undefined) clean.deliveredAtIso = clampStr(updates.deliveredAtIso, 40);

    await updateDoc(doc(db, 'scheduled_triggers', triggerId), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteScheduledTrigger(triggerId: string): Promise<void> {
  const path = `scheduled_triggers/${triggerId}`;
  try {
    await deleteDoc(doc(db, 'scheduled_triggers', triggerId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function createPersonalContactWithOccasion(
  uid: string,
  input: {
    name: string;
    relationship: string;
    importantDate: string;
    importantDateLabel?: string;
    importantDateYear?: string;
    occasionType?: OccasionType;
    memories?: string;
    phone?: string;
    email?: string;
    socialMedia?: string;
    giftIdeas?: string;
    location?: string;
    reminderDaysBefore?: number;
    preferredChannel?: ChannelType;
    autoSend?: boolean;
  },
): Promise<{ contact: PersonalContact; occasion: SpecialOccasion }> {
  const contactId = generateId('per');
  const occasionId = generateId('occ');
  const monthDay = isValidMonthDay(input.importantDate) ? input.importantDate : '01-01';
  const occasionType = sanitizeOccasionType(input.occasionType || input.importantDateLabel);
  const label = clampStr(input.importantDateLabel || occasionType, 60) || 'Birthday';
  const name = clampStr(input.name, 120) || 'Unnamed Contact';

  const contactPayload = {
    ownerId: uid,
    name,
    relationship: clampStr(input.relationship, 80) || 'Friend',
    importantDate: monthDay,
    importantDateLabel: label,
    importantDateYear: clampStr(input.importantDateYear, 10),
    memories: clampStr(input.memories, 1500),
    phone: clampStr(input.phone, 40),
    email: clampStr(input.email, 160),
    socialMedia: clampStr(input.socialMedia, 200),
    giftIdeas: clampStr(input.giftIdeas, 600),
    location: clampStr(input.location, 120),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'personal_contacts', contactId), contactPayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `personal_contacts/${contactId}`);
  }

  const occasionPayload = {
    ownerId: uid,
    category: 'personal' as const,
    contactId,
    contactName: name,
    title: clampStr(`${name}'s ${label}`, 120),
    occasionType,
    monthDay,
    year: clampStr(input.importantDateYear, 10),
    notes: clampStr(input.memories, 1000),
    reminderDaysBefore: Math.max(0, Math.min(30, input.reminderDaysBefore ?? 2)),
    autoSend: Boolean(input.autoSend),
    preferredChannel: input.preferredChannel || 'whatsapp',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'occasions', occasionId), occasionPayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `occasions/${occasionId}`);
  }

  await logActivity(uid, 'personal', `Added ${name} to Personal`, `${label} on ${monthDay}`);

  return {
    contact: { id: contactId, ...contactPayload },
    occasion: { id: occasionId, ...occasionPayload },
  };
}

export async function createBusinessContactWithOccasion(
  uid: string,
  input: {
    name: string;
    businessName?: string;
    relationship: string;
    importantDate: string;
    importantDateLabel?: string;
    importantDateYear?: string;
    occasionType?: OccasionType;
    businessNotes?: string;
    phone?: string;
    email?: string;
    channels?: string;
    accountTier?: string;
    reminderDaysBefore?: number;
    preferredChannel?: ChannelType;
    autoSend?: boolean;
  },
): Promise<{ contact: BusinessContact; occasion: SpecialOccasion }> {
  const contactId = generateId('biz');
  const occasionId = generateId('occ');
  const monthDay = isValidMonthDay(input.importantDate) ? input.importantDate : '01-01';
  const occasionType = sanitizeOccasionType(input.occasionType || input.importantDateLabel);
  const label = clampStr(input.importantDateLabel || occasionType, 60) || 'Birthday';
  const name = clampStr(input.name, 120) || 'Unnamed Client';

  const contactPayload = {
    ownerId: uid,
    name,
    businessName: clampStr(input.businessName, 120),
    relationship: clampStr(input.relationship, 80) || 'Client',
    importantDate: monthDay,
    importantDateLabel: label,
    importantDateYear: clampStr(input.importantDateYear, 10),
    businessNotes: clampStr(input.businessNotes, 1500),
    phone: clampStr(input.phone, 40),
    email: clampStr(input.email, 160),
    channels: clampStr(input.channels, 200),
    accountTier: clampStr(input.accountTier || 'Active', 60),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'business_contacts', contactId), contactPayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `business_contacts/${contactId}`);
  }

  const occasionPayload = {
    ownerId: uid,
    category: 'business' as const,
    contactId,
    contactName: name,
    title: clampStr(`${name} — ${label}`, 120),
    occasionType,
    monthDay,
    year: clampStr(input.importantDateYear, 10),
    notes: clampStr(input.businessNotes, 1000),
    reminderDaysBefore: Math.max(0, Math.min(30, input.reminderDaysBefore ?? 2)),
    autoSend: Boolean(input.autoSend),
    preferredChannel: input.preferredChannel || 'email',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'occasions', occasionId), occasionPayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `occasions/${occasionId}`);
  }

  await logActivity(uid, 'business', `Added ${name} to Business`, `${label} on ${monthDay}`);

  return {
    contact: { id: contactId, ...contactPayload },
    occasion: { id: occasionId, ...occasionPayload },
  };
}

export async function updatePersonalContact(
  contact: PersonalContact,
): Promise<void> {
  const path = `personal_contacts/${contact.id}`;
  try {
    await updateDoc(doc(db, 'personal_contacts', contact.id), {
      name: clampStr(contact.name, 120) || 'Unnamed',
      relationship: clampStr(contact.relationship, 80) || 'Friend',
      importantDate: isValidMonthDay(contact.importantDate) ? contact.importantDate : '01-01',
      importantDateLabel: clampStr(contact.importantDateLabel, 60) || 'Birthday',
      importantDateYear: clampStr(contact.importantDateYear, 10),
      memories: clampStr(contact.memories, 1500),
      phone: clampStr(contact.phone, 40),
      email: clampStr(contact.email, 160),
      socialMedia: clampStr(contact.socialMedia, 200),
      giftIdeas: clampStr(contact.giftIdeas, 600),
      location: clampStr(contact.location, 120),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateBusinessContact(
  contact: BusinessContact,
): Promise<void> {
  const path = `business_contacts/${contact.id}`;
  try {
    await updateDoc(doc(db, 'business_contacts', contact.id), {
      name: clampStr(contact.name, 120) || 'Unnamed',
      businessName: clampStr(contact.businessName, 120),
      relationship: clampStr(contact.relationship, 80) || 'Client',
      importantDate: isValidMonthDay(contact.importantDate) ? contact.importantDate : '01-01',
      importantDateLabel: clampStr(contact.importantDateLabel, 60) || 'Birthday',
      importantDateYear: clampStr(contact.importantDateYear, 10),
      businessNotes: clampStr(contact.businessNotes, 1500),
      phone: clampStr(contact.phone, 40),
      email: clampStr(contact.email, 160),
      channels: clampStr(contact.channels, 200),
      accountTier: clampStr(contact.accountTier, 60),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteContactAndOccasions(
  category: ContactCategory,
  contactId: string,
  linkedOccasionIds: string[],
): Promise<void> {
  const col = category === 'personal' ? 'personal_contacts' : 'business_contacts';
  try {
    await deleteDoc(doc(db, col, contactId));
    for (const occId of linkedOccasionIds) {
      await deleteDoc(doc(db, 'occasions', occId));
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${col}/${contactId}`);
  }
}

export async function createSpecialOccasion(
  uid: string,
  input: {
    category: ContactCategory;
    contactId: string;
    contactName: string;
    title: string;
    occasionType: OccasionType;
    monthDay: string;
    year?: string;
    notes?: string;
    reminderDaysBefore?: number;
    autoSend?: boolean;
    preferredChannel?: ChannelType;
  },
): Promise<SpecialOccasion> {
  const id = generateId('occ');
  const path = `occasions/${id}`;
  const monthDay = isValidMonthDay(input.monthDay) ? input.monthDay : '01-01';
  const payload = {
    ownerId: uid,
    category: input.category,
    contactId: input.contactId,
    contactName: clampStr(input.contactName, 120),
    title: clampStr(input.title, 120),
    occasionType: sanitizeOccasionType(input.occasionType),
    monthDay,
    year: clampStr(input.year, 10),
    notes: clampStr(input.notes, 1000),
    reminderDaysBefore: Math.max(0, Math.min(30, input.reminderDaysBefore ?? 2)),
    autoSend: Boolean(input.autoSend),
    preferredChannel: input.preferredChannel || (input.category === 'personal' ? 'whatsapp' : 'email'),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'occasions', id), payload);
    await logActivity(uid, input.category, `Added occasion: ${payload.title}`, `${monthDay}`);
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateSpecialOccasion(occasion: SpecialOccasion): Promise<void> {
  const path = `occasions/${occasion.id}`;
  try {
    await updateDoc(doc(db, 'occasions', occasion.id), {
      contactName: clampStr(occasion.contactName, 120) || 'Unnamed',
      title: clampStr(occasion.title, 120) || 'Special Occasion',
      occasionType: sanitizeOccasionType(occasion.occasionType),
      monthDay: isValidMonthDay(occasion.monthDay) ? occasion.monthDay : '01-01',
      year: clampStr(occasion.year, 10),
      notes: clampStr(occasion.notes, 1000),
      reminderDaysBefore: Math.max(0, Math.min(30, Math.round(occasion.reminderDaysBefore ?? 2))),
      autoSend: Boolean(occasion.autoSend),
      preferredChannel: occasion.preferredChannel || 'email',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteSpecialOccasion(occasionId: string): Promise<void> {
  const path = `occasions/${occasionId}`;
  try {
    await deleteDoc(doc(db, 'occasions', occasionId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveOccasionMessage(
  uid: string,
  input: {
    existingId?: string;
    category: ContactCategory;
    contactId: string;
    contactName: string;
    occasionId: string;
    occasionTitle: string;
    occasionMonthDay: string;
    channel: ChannelType;
    subject: string;
    body: string;
    tone: string;
    status: MessageStatus;
    deliveryMode: DeliveryMode;
  },
): Promise<OccasionMessage> {
  if (input.existingId) {
    const path = `messages/${input.existingId}`;
    const scheduledFor = getNextOccurrenceIso(input.occasionMonthDay);
    try {
      await updateDoc(doc(db, 'messages', input.existingId), {
        channel: input.channel,
        subject: clampStr(input.subject, 160),
        body: clampStr(input.body, 3000) || 'Thinking of you on your special day!',
        tone: clampStr(input.tone, 60) || 'Warm',
        status: input.status,
        scheduledFor,
        deliveryMode: input.deliveryMode,
        updatedAt: serverTimestamp(),
      });
      await logActivity(
        uid,
        input.category,
        `${input.status === 'sent' ? 'Sent' : input.status === 'scheduled' ? 'Scheduled' : 'Saved'} message for ${input.contactName}`,
        input.occasionTitle,
      );
      return {
        id: input.existingId,
        ownerId: uid,
        category: input.category,
        contactId: input.contactId,
        contactName: input.contactName,
        occasionId: input.occasionId,
        occasionTitle: input.occasionTitle,
        channel: input.channel,
        subject: clampStr(input.subject, 160),
        body: clampStr(input.body, 3000),
        tone: clampStr(input.tone, 60),
        status: input.status,
        scheduledFor,
        deliveryMode: input.deliveryMode,
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }

  const id = generateId('msg');
  const path = `messages/${id}`;
  const scheduledFor = getNextOccurrenceIso(input.occasionMonthDay);
  const payload = {
    ownerId: uid,
    category: input.category,
    contactId: input.contactId,
    contactName: clampStr(input.contactName, 120),
    occasionId: input.occasionId,
    occasionTitle: clampStr(input.occasionTitle, 120),
    channel: input.channel,
    subject: clampStr(input.subject, 160),
    body: clampStr(input.body, 3000) || 'Thinking of you on your special day!',
    tone: clampStr(input.tone, 60) || 'Warm',
    status: input.status,
    scheduledFor,
    deliveryMode: input.deliveryMode,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'messages', id), payload);
    await logActivity(
      uid,
      input.category,
      `${input.status === 'sent' ? 'Sent' : input.status === 'scheduled' ? 'Scheduled' : 'Drafted'} message for ${input.contactName}`,
      input.occasionTitle,
    );
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

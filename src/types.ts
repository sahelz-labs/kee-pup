export type CategoryMode = 'personal' | 'business' | 'both' | 'unset';
export type ContactCategory = 'personal' | 'business';
export type ChannelType = 'email' | 'sms' | 'whatsapp' | 'social';
export type VoiceName = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
export type OccasionType =
  | 'Birthday'
  | 'Wedding'
  | 'Anniversary'
  | 'Graduation'
  | 'Promotion'
  | 'Customer Milestone'
  | 'Other';
export type MessageStatus = 'draft' | 'approved' | 'scheduled' | 'sent';
export type DeliveryMode = 'manual_approval' | 'auto_send';
export type NavSection =
  | 'dashboard'
  | 'contacts'
  | 'agent'
  | 'occasions'
  | 'messages'
  | 'settings';

export type MessageLibraryCategory =
  | 'Romantic Messages'
  | 'Love and Affection Messages'
  | 'Birthday Messages'
  | 'Wedding and Marriage Messages'
  | 'Anniversary Messages'
  | 'Sadness, Comfort and Encouragement Messages'
  | 'Congratulations Messages'
  | 'Promotion and Career Achievement Messages'
  | 'New Baby and Childbirth Congratulations'
  | 'Housewarming Messages'
  | 'Appreciation and Thank-You Messages'
  | 'Messages for Special Occasions';

export type MessageTone =
  | 'Romantic'
  | 'Affectionate'
  | 'Emotional'
  | 'Sweet'
  | 'Friendly'
  | 'Funny'
  | 'Thoughtful'
  | 'Encouraging'
  | 'Supportive'
  | 'Congratulatory'
  | 'Professional'
  | 'Warm'
  | 'Appreciative';

export interface LibraryMessage {
  id: string;
  title: string;
  category: MessageLibraryCategory;
  audience: 'personal' | 'business' | 'both';
  tone: MessageTone;
  content: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  categoryMode: CategoryMode;
  voiceBriefingEnabled: boolean;
  voiceName: VoiceName;
  reminderDaysBefore: number;
  timezoneName?: string;
  autoSendEnabled: boolean;
  defaultPersonalChannel: ChannelType;
  defaultBusinessChannel: ChannelType;
  favoriteMessageIds: string[];
  webhookUrl: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PersonalContact {
  id: string;
  ownerId: string;
  name: string;
  relationship: string;
  importantDate: string; // MM-DD
  importantDateLabel: string;
  importantDateYear: string;
  memories: string;
  phone: string;
  email: string;
  socialMedia: string;
  giftIdeas: string;
  location: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BusinessContact {
  id: string;
  ownerId: string;
  name: string;
  businessName: string;
  relationship: string;
  importantDate: string; // MM-DD
  importantDateLabel: string;
  importantDateYear: string;
  businessNotes: string;
  phone: string;
  email: string;
  channels: string;
  accountTier: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SpecialOccasion {
  id: string;
  ownerId: string;
  category: ContactCategory;
  contactId: string;
  contactName: string;
  title: string;
  occasionType: OccasionType;
  monthDay: string; // MM-DD
  year: string;
  notes: string;
  reminderDaysBefore: number;
  timezoneName?: string;
  autoSend: boolean;
  preferredChannel: ChannelType;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OccasionMessage {
  id: string;
  ownerId: string;
  category: ContactCategory;
  contactId: string;
  contactName: string;
  occasionId: string;
  occasionTitle: string;
  channel: ChannelType;
  subject: string;
  body: string;
  tone: string;
  status: MessageStatus;
  scheduledFor: string;
  deliveryMode: DeliveryMode;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type TriggerStatus =
  | 'scheduled'
  | 'paused'
  | 'triggered'
  | 'delivered'
  | 'failed'
  | 'cancelled';

export interface ScheduledTrigger {
  id: string;
  ownerId: string;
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
  scheduledAtIso: string; // YYYY-MM-DDTHH:mm
  scheduledUtcMs: number;
  timezoneName: string;
  repeatAnnually?: boolean;
  isActive: boolean;
  status: TriggerStatus;
  deliveryMethod: string;
  deliveryNote: string;
  lastAttemptAtIso: string;
  deliveredAtIso: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SubscriptionPlanId = 'free' | 'free_trial' | 'monthly' | 'annual';
export type SubscriptionStatus = 'trialing' | 'active' | 'cancelled' | 'expired';
export type PaymentStatus = 'free_tier' | 'trial_active' | 'paid' | 'pending' | 'cancelled' | 'expired';

export interface UserSubscription {
  uid: string;
  plan: SubscriptionPlanId;
  status: SubscriptionStatus;
  priceUsd: number;
  billingCycle: 'free' | 'trial' | 'monthly' | 'annual';
  trialAutoChargePlan?: 'monthly' | 'annual';
  cardLast4?: string;
  activatedAtIso: string;
  expiresAtIso: string;
  autoRenew: boolean;
  autoRenewConsentAtIso: string;
  paymentStatus: PaymentStatus;
  paymentMethodLabel: string;
  lastTransactionId: string;
  verificationSignature: string;
  renewalReminderDaysBefore: number;
  dismissedNoticeForPeriod: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentTransaction {
  id: string;
  ownerId: string;
  plan: 'monthly' | 'annual';
  amountUsd: number;
  currency: string;
  status: 'verified' | 'failed';
  paymentMethodLabel: string;
  autoRenewConsented: boolean;
  verificationMode: 'flutterwave_live' | 'stripe_live' | 'verified_checkout' | 'admin_grant';
  verificationSignature: string;
  paidAtIso: string;
  createdAt?: unknown;
}

export interface ActivityLog {
  id: string;
  ownerId: string;
  category: ContactCategory | 'system';
  action: string;
  detail: string;
  createdAt?: unknown;
}

export interface AgentExtractedData {
  name: string;
  businessName: string;
  relationship: string;
  importantDate: string;
  occasionType: OccasionType;
  importantDateLabel: string;
  importantDateYear: string;
  notesOrMemories: string;
  phone: string;
  email: string;
  socialOrChannels: string;
  giftIdeasOrTier: string;
  location: string;
}

export interface AgentMatchedRecord {
  id: string;
  category: ContactCategory;
  name: string;
  relationship: string;
  importantDate: string;
  summary: string;
}

export interface AgentRecommendedLibraryMessage {
  templateId: string;
  templateTitle: string;
  category: MessageLibraryCategory;
  personalizedSubject: string;
  personalizedBody: string;
  recipientName: string;
  recipientCategory: ContactCategory;
  recipientId: string;
}

export interface ScannedContactCandidate extends AgentExtractedData {
  category: ContactCategory;
  missingFields: string[];
}

export interface AgentChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  actionType?: 'add' | 'update' | 'retrieve' | 'recommend_message' | 'scan_list' | 'chat';
  targetContactId?: string;
  extracted?: AgentExtractedData;
  category?: ContactCategory;
  readyToSave?: boolean;
  missingFields?: string[];
  savedContactId?: string;
  updatedApplied?: boolean;
  matchedRecords?: AgentMatchedRecord[];
  recommendedMessage?: AgentRecommendedLibraryMessage;
  scannedContacts?: ScannedContactCandidate[];
  scannedImagePreview?: string;
  savedScannedCount?: number;
}

export interface RelationshipInsight {
  category: ContactCategory;
  contactName: string;
  title: string;
  suggestion: string;
}

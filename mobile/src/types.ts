export type CategoryMode = 'personal' | 'business' | 'both' | 'unset';
export type ContactCategory = 'personal' | 'business';
export type ChannelType = 'email' | 'sms' | 'whatsapp' | 'social';
export type VoiceName = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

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
  scheduledAtIso: string;
  scheduledUtcMs: number;
  timezoneName: string;
  isActive: boolean;
  repeatAnnually?: boolean;
  status: 'scheduled' | 'paused' | 'triggered' | 'delivered' | 'failed' | 'cancelled';
  deliveryMethod: string;
  deliveryNote: string;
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
  avatarUri?: string;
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
  avatarUri?: string;
}

export interface SpecialOccasion {
  id: string;
  ownerId: string;
  category: ContactCategory;
  contactId: string;
  contactName: string;
  title: string;
  occasionType: string;
  monthDay: string;
  year: string;
  notes?: string;
  reminderDaysBefore: number;
  preferredChannel: ChannelType;
  autoSend: boolean;
  status?: 'upcoming' | 'reminded' | 'sent';
}

export interface UserSubscription {
  uid: string;
  plan: 'free' | 'free_trial' | 'monthly' | 'annual';
  status: 'trialing' | 'active' | 'cancelled' | 'expired';
  priceUsd: number;
  billingCycle: string;
  expiresAtIso: string;
  autoRenew: boolean;
}

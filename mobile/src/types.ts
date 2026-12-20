export type CategoryMode = 'personal' | 'business' | 'both' | 'unset';
export type ContactCategory = 'personal' | 'business';
export type ChannelType = 'email' | 'sms' | 'whatsapp' | 'social';
export type VoiceName = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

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
  reminderDaysBefore: number;
  preferredChannel: ChannelType;
  autoSend: boolean;
  status: 'upcoming' | 'reminded' | 'sent';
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

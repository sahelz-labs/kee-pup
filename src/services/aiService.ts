import type {
  AgentExtractedData,
  AgentMatchedRecord,
  AgentRecommendedLibraryMessage,
  BusinessContact,
  CategoryMode,
  ChannelType,
  ContactCategory,
  PersonalContact,
  RelationshipInsight,
  ScannedContactCandidate,
  SpecialOccasion,
  VoiceName,
} from '../types';
import { SPECIAL_MESSAGES_LIBRARY } from '../data/specialMessages';
import { auth } from '../firebase';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const token = await auth.currentUser?.getIdToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export interface AgentParseResponse {
  reply: string;
  actionType: 'add' | 'update' | 'retrieve' | 'recommend_message' | 'chat';
  targetContactId?: string;
  category: ContactCategory;
  readyToSave: boolean;
  missingFields: string[];
  extracted: AgentExtractedData;
  matchedRecords?: AgentMatchedRecord[];
  recommendedMessage?: AgentRecommendedLibraryMessage;
}

export async function scanContactsFromImage(params: {
  imageBase64: string;
  mimeType: string;
  allowedMode: CategoryMode;
  userHint?: string;
}): Promise<{ reply: string; contacts: ScannedContactCandidate[] }> {
  const res = await fetch('/api/ai/scan-contacts-image', {
    method: 'POST',
    headers: await getAuthHeaders(),
    body: JSON.stringify({
      ...params,
      allowedMode: params.allowedMode === 'unset' ? 'both' : params.allowedMode,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to scan contacts from photo.');
  }
  return {
    reply: String(data.reply || ''),
    contacts: Array.isArray(data.contacts) ? data.contacts : [],
  };
}

export async function parseWithAgent(
  messages: { role: 'user' | 'assistant'; text: string }[],
  allowedMode: CategoryMode,
  context?: {
    personalContacts: PersonalContact[];
    businessContacts: BusinessContact[];
    occasions: SpecialOccasion[];
  },
): Promise<AgentParseResponse> {
  const res = await fetch('/api/ai/agent-parse', {
    method: 'POST',
    headers: await getAuthHeaders(),
    body: JSON.stringify({
      messages,
      allowedMode: allowedMode === 'unset' ? 'both' : allowedMode,
      todayIso: new Date().toISOString().slice(0, 10),
      personalContacts: (context?.personalContacts || []).map((c) => ({
        id: c.id,
        name: c.name,
        relationship: c.relationship,
        importantDate: c.importantDate,
        importantDateLabel: c.importantDateLabel,
        memories: c.memories,
        phone: c.phone,
        email: c.email,
        socialMedia: c.socialMedia,
      })),
      businessContacts: (context?.businessContacts || []).map((c) => ({
        id: c.id,
        name: c.name,
        businessName: c.businessName,
        relationship: c.relationship,
        importantDate: c.importantDate,
        importantDateLabel: c.importantDateLabel,
        businessNotes: c.businessNotes,
        phone: c.phone,
        email: c.email,
        channels: c.channels,
      })),
      occasions: (context?.occasions || []).map((o) => ({
        id: o.id,
        category: o.category,
        contactId: o.contactId,
        contactName: o.contactName,
        title: o.title,
        occasionType: o.occasionType,
        monthDay: o.monthDay,
        notes: o.notes,
      })),
      librarySummary: SPECIAL_MESSAGES_LIBRARY.map((m) => ({
        id: m.id,
        title: m.title,
        category: m.category,
        audience: m.audience,
        tone: m.tone,
        content: m.content,
      })),
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Unable to reach Kee Pup AI Agent.');
  }
  return data as AgentParseResponse;
}

export async function personalizeLibraryMessage(params: {
  templateTitle?: string;
  templateCategory: string;
  templateContent?: string;
  operation: 'personalize' | 'rewrite' | 'shorten' | 'expand' | 'change_tone' | 'generate_new';
  desiredTone?: string;
  customInstruction?: string;
  recipient?: {
    category: ContactCategory;
    name: string;
    businessName?: string;
    relationship?: string;
    notes?: string;
  };
}): Promise<{ subject: string; body: string; toneUsed: string }> {
  const res = await fetch('/api/ai/personalize-library-message', {
    method: 'POST',
    headers: await getAuthHeaders(),
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to customize message.');
  }
  return data;
}

export async function recommendLibraryMessages(params: {
  recipient: {
    category: ContactCategory;
    name: string;
    businessName?: string;
    relationship?: string;
    notes?: string;
  };
  occasionType: string;
  occasionNotes?: string;
}): Promise<
  {
    templateId: string;
    reason: string;
    personalizedSubject: string;
    personalizedBody: string;
  }[]
> {
  const res = await fetch('/api/ai/recommend-library-messages', {
    method: 'POST',
    headers: await getAuthHeaders(),
    body: JSON.stringify({
      ...params,
      libraryIndex: SPECIAL_MESSAGES_LIBRARY.map((m) => ({
        id: m.id,
        title: m.title,
        category: m.category,
        audience: m.audience,
        tone: m.tone,
        content: m.content,
      })),
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to recommend messages.');
  }
  return Array.isArray(data.recommendations) ? data.recommendations : [];
}

export async function transcribeVoiceNote(
  audioBase64: string,
  mimeType: string,
): Promise<string> {
  const res = await fetch('/api/ai/transcribe', {
    method: 'POST',
    headers: await getAuthHeaders(),
    body: JSON.stringify({ audioBase64, mimeType }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Voice transcription failed.');
  }
  return String(data.transcript || '');
}

export async function generatePersonalizedMessage(params: {
  category: ContactCategory;
  contact: Record<string, string>;
  occasion: { title: string; occasionType: string; monthDay: string };
  channel: ChannelType;
  tonePreference?: string;
  customGuidance?: string;
}): Promise<{ subject: string; body: string; toneUsed: string }> {
  const res = await fetch('/api/ai/generate-message', {
    method: 'POST',
    headers: await getAuthHeaders(),
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to generate personalized message.');
  }
  return data;
}

export async function fetchVoiceBriefing(params: {
  userName: string;
  partOfDay: 'morning' | 'afternoon' | 'evening';
  occasionsSummary: {
    contactName: string;
    title: string;
    category: ContactCategory;
    daysUntil: number;
  }[];
  voiceName: VoiceName;
}): Promise<{
  script: string;
  audioBase64: string | null;
  mimeType: string | null;
  ttsWarning?: string;
}> {
  const res = await fetch('/api/ai/voice-briefing', {
    method: 'POST',
    headers: await getAuthHeaders(),
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to generate voice briefing.');
  }
  return data;
}

export async function fetchRelationshipInsights(params: {
  personalContacts: { name: string; relationship: string; memories: string }[];
  businessContacts: {
    name: string;
    businessName: string;
    relationship: string;
    businessNotes: string;
  }[];
  upcomingOccasions: { title: string; category: string; daysUntil: number }[];
}): Promise<RelationshipInsight[]> {
  const res = await fetch('/api/ai/relationship-insights', {
    method: 'POST',
    headers: await getAuthHeaders(),
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to load relationship insights.');
  }
  return Array.isArray(data.insights) ? data.insights : [];
}

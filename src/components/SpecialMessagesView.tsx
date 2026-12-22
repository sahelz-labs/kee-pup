import React, { useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Check,
  Clock,
  Copy,
  Lock,
  Mail,
  MessageSquare,
  Search,
  Send,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import {
  MESSAGE_LIBRARY_CATEGORIES,
  SPECIAL_MESSAGES_LIBRARY,
} from '../data/specialMessages';
import type {
  BusinessContact,
  CategoryMode,
  ChannelType,
  ContactCategory,
  DeliveryMode,
  LibraryMessage,
  MessageLibraryCategory,
  MessageTone,
  PersonalContact,
  ScheduledTrigger,
  SpecialOccasion,
} from '../types';
import {
  personalizeLibraryMessage,
  recommendLibraryMessages,
} from '../services/aiService';
import type { ServerCapabilities } from '../services/automationService';
import { ScheduledTriggersView } from './ScheduledTriggersView';

interface SpecialMessagesViewProps {
  categoryMode: CategoryMode;
  personalContacts: PersonalContact[];
  businessContacts: BusinessContact[];
  occasions: SpecialOccasion[];
  favoriteMessageIds: string[];
  defaultAutoSend: boolean;
  defaultPersonalChannel: ChannelType;
  defaultBusinessChannel: ChannelType;
  scheduledTriggers: ScheduledTrigger[];
  webhookUrl: string;
  capabilities: ServerCapabilities;
  activeSubTab?: 'library' | 'triggers';
  onChangeSubTab?: (tab: 'library' | 'triggers') => void;
  onToggleFavorite: (messageId: string) => Promise<void>;
  onSaveScheduledMessage: (payload: {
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
    status: 'draft' | 'approved' | 'scheduled' | 'sent';
    deliveryMode: DeliveryMode;
  }) => Promise<void>;
  onSaveWebhook: (url: string) => Promise<void>;
  onCreateTrigger: (input: {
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
  }) => Promise<void>;
  onUpdateTrigger: (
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
      status: ScheduledTrigger['status'];
      deliveryNote: string;
    }>,
  ) => Promise<void>;
  onDeleteTrigger: (triggerId: string) => Promise<void>;
  onSyncTriggersNow: () => Promise<void>;
  onDevicesCountChange?: (count: number) => void;
  isProUser?: boolean;
  maxFreeTemplates?: number;
  onUpgradePrompt?: () => void;
}

const TONE_OPTIONS: ('All' | MessageTone)[] = [
  'All',
  'Romantic',
  'Affectionate',
  'Emotional',
  'Sweet',
  'Friendly',
  'Funny',
  'Thoughtful',
  'Encouraging',
  'Supportive',
  'Congratulatory',
  'Professional',
  'Warm',
  'Appreciative',
];

export const SpecialMessagesView: React.FC<SpecialMessagesViewProps> = ({
  categoryMode,
  personalContacts,
  businessContacts,
  occasions,
  favoriteMessageIds,
  defaultAutoSend,
  defaultPersonalChannel,
  defaultBusinessChannel,
  scheduledTriggers,
  webhookUrl,
  capabilities,
  activeSubTab,
  onChangeSubTab,
  onToggleFavorite,
  onSaveScheduledMessage,
  onSaveWebhook,
  onCreateTrigger,
  onUpdateTrigger,
  onDeleteTrigger,
  onSyncTriggersNow,
  onDevicesCountChange,
  isProUser = false,
  maxFreeTemplates = 12,
  onUpgradePrompt,
}) => {
  const [internalSubTab, setInternalSubTab] = useState<'library' | 'triggers'>('library');
  const subTab = activeSubTab ?? internalSubTab;
  const setSubTab = (tab: 'library' | 'triggers') => {
    setInternalSubTab(tab);
    onChangeSubTab?.(tab);
  };

  const [preselectedTriggerTemplate, setPreselectedTriggerTemplate] =
    useState<LibraryMessage | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<
    'All' | 'Favourites' | MessageLibraryCategory
  >('All');
  const [selectedTone, setSelectedTone] = useState<'All' | MessageTone>('All');
  const [search, setSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // AI Recommendation Assistant bar
  const [recContactKey, setRecContactKey] = useState<string>('');
  const [recOccasionType, setRecOccasionType] = useState<string>('Birthday Messages');
  const [recommending, setRecommending] = useState(false);
  const [recommendations, setRecommendations] = useState<
    {
      templateId: string;
      reason: string;
      personalizedSubject: string;
      personalizedBody: string;
    }[]
  >([]);
  const [recError, setRecError] = useState<string | null>(null);

  // Edit / Personalize / Send Modal
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioTemplate, setStudioTemplate] = useState<LibraryMessage | null>(null);
  const [studioRecipientKey, setStudioRecipientKey] = useState<string>('');
  const [studioChannel, setStudioChannel] = useState<ChannelType>('whatsapp');
  const [studioTone, setStudioTone] = useState<string>('Warm & Thoughtful');
  const [studioSubject, setStudioSubject] = useState('');
  const [studioBody, setStudioBody] = useState('');
  const [studioInstruction, setStudioInstruction] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [savingMsg, setSavingMsg] = useState(false);
  const [studioError, setStudioError] = useState<string | null>(null);
  const [studioSuccess, setStudioSuccess] = useState<string | null>(null);

  const allContacts: {
    key: string;
    category: ContactCategory;
    id: string;
    name: string;
    businessName?: string;
    relationship: string;
    notes: string;
    email: string;
    phone: string;
  }[] = [
    ...(categoryMode !== 'business'
      ? personalContacts.map((c) => ({
          key: `personal:${c.id}`,
          category: 'personal' as const,
          id: c.id,
          name: c.name,
          relationship: c.relationship,
          notes: c.memories,
          email: c.email,
          phone: c.phone,
        }))
      : []),
    ...(categoryMode !== 'personal'
      ? businessContacts.map((c) => ({
          key: `business:${c.id}`,
          category: 'business' as const,
          id: c.id,
          name: c.name,
          businessName: c.businessName,
          relationship: c.relationship,
          notes: c.businessNotes,
          email: c.email,
          phone: c.phone,
        }))
      : []),
  ];

  const q = search.trim().toLowerCase();

  // Compute the set of unlocked template IDs (up to maxFreeTemplates round-robin across all 12 categories)
  const unlockedIds = React.useMemo(() => {
    if (isProUser) return new Set(SPECIAL_MESSAGES_LIBRARY.map((m) => m.id));
    const cap = Math.max(1, maxFreeTemplates);
    const chosen = new Set<string>();
    const byCat = MESSAGE_LIBRARY_CATEGORIES.map((c) =>
      SPECIAL_MESSAGES_LIBRARY.filter((m) => m.category === c.category),
    );
    let round = 0;
    while (chosen.size < cap) {
      let addedInRound = false;
      for (const bucket of byCat) {
        if (round < bucket.length && chosen.size < cap) {
          chosen.add(bucket[round].id);
          addedInRound = true;
        }
      }
      if (!addedInRound) break;
      round += 1;
    }
    return chosen;
  }, [isProUser, maxFreeTemplates]);

  const filteredMessages = SPECIAL_MESSAGES_LIBRARY.filter((m) => {
    if (selectedCategory === 'Favourites') {
      if (!favoriteMessageIds.includes(m.id)) return false;
    } else if (selectedCategory !== 'All' && m.category !== selectedCategory) {
      return false;
    }
    if (selectedTone !== 'All' && m.tone !== selectedTone) return false;
    if (!q) return true;
    return (
      m.title.toLowerCase().includes(q) ||
      m.content.toLowerCase().includes(q) ||
      m.category.toLowerCase().includes(q) ||
      m.tone.toLowerCase().includes(q)
    );
  });

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const openStudioWithMessage = (
    msg: LibraryMessage | null,
    overrideSubject?: string,
    overrideBody?: string,
    overrideRecipientKey?: string,
  ) => {
    setStudioTemplate(msg);
    const chosenKey = overrideRecipientKey || allContacts[0]?.key || '';
    setStudioRecipientKey(chosenKey);
    const rec = allContacts.find((c) => c.key === chosenKey);
    setStudioChannel(rec?.category === 'business' ? 'email' : 'whatsapp');
    setStudioTone(msg?.tone || 'Warm & Thoughtful');
    setStudioSubject(overrideSubject ?? msg?.title ?? 'Special Wishes');
    setStudioBody(overrideBody ?? msg?.content ?? '');
    setStudioInstruction('');
    setStudioError(null);
    setStudioSuccess(null);
    setStudioOpen(true);
  };

  const openSchedulerWithMessage = (msg: LibraryMessage | null, overrideSubject?: string, overrideBody?: string) => {
    if (msg && !overrideBody) {
      setPreselectedTriggerTemplate(msg);
    } else {
      setPreselectedTriggerTemplate({
        id: msg?.id || 'custom',
        title: overrideSubject || msg?.title || 'Scheduled Message',
        category: msg?.category || 'Messages for Special Occasions',
        audience: msg?.audience || 'both',
        tone: msg?.tone || 'Warm',
        content: overrideBody || msg?.content || '',
      });
    }
    setStudioOpen(false);
    setSubTab('triggers');
  };

  const handleAiCustomize = async (
    operation: 'personalize' | 'rewrite' | 'shorten' | 'expand' | 'change_tone' | 'generate_new',
  ) => {
    setAiBusy(true);
    setStudioError(null);
    try {
      const rec = allContacts.find((c) => c.key === studioRecipientKey);
      const res = await personalizeLibraryMessage({
        templateTitle: studioTemplate?.title,
        templateCategory: studioTemplate?.category || 'Birthday Messages',
        templateContent: studioBody || studioTemplate?.content,
        operation,
        desiredTone: studioTone,
        customInstruction: studioInstruction,
        recipient: rec
          ? {
              category: rec.category,
              name: rec.name,
              businessName: rec.businessName,
              relationship: rec.relationship,
              notes: rec.notes,
            }
          : undefined,
      });
      setStudioSubject(res.subject);
      setStudioBody(res.body);
      setStudioTone(res.toneUsed);
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Unable to customize message.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleRecommendForContact = async () => {
    const chosen = allContacts.find((c) => c.key === (recContactKey || allContacts[0]?.key));
    if (!chosen) return;
    setRecommending(true);
    setRecError(null);
    try {
      const recs = await recommendLibraryMessages({
        recipient: {
          category: chosen.category,
          name: chosen.name,
          businessName: chosen.businessName,
          relationship: chosen.relationship,
          notes: chosen.notes,
        },
        occasionType: recOccasionType,
        occasionNotes: chosen.notes,
      });
      setRecommendations(recs);
    } catch (err) {
      setRecError(err instanceof Error ? err.message : 'Unable to recommend messages.');
    } finally {
      setRecommending(false);
    }
  };

  const handleSaveOrSendStudio = async (status: 'scheduled' | 'sent') => {
    const rec = allContacts.find((c) => c.key === studioRecipientKey);
    if (!rec) {
      setStudioError('Add a Personal or Business contact first to save or schedule for a recipient.');
      return;
    }
    const matchingOccasion = occasions.find(
      (o) => o.contactId === rec.id && o.category === rec.category,
    );
    if (!matchingOccasion) {
      setStudioError(
        `No special occasion row linked to ${rec.name} yet. Use Schedule Auto-Trigger for exact date/time delivery or add an occasion first.`,
      );
      return;
    }
    setSavingMsg(true);
    setStudioError(null);
    try {
      await onSaveScheduledMessage({
        category: rec.category,
        contactId: rec.id,
        contactName: rec.name,
        occasionId: matchingOccasion.id,
        occasionTitle: matchingOccasion.title,
        occasionMonthDay: matchingOccasion.monthDay,
        channel: studioChannel,
        subject: studioSubject || matchingOccasion.title,
        body: studioBody,
        tone: studioTone,
        status,
        deliveryMode: defaultAutoSend ? 'auto_send' : 'manual_approval',
      });
      setStudioSuccess(
        status === 'sent'
          ? `Marked as sent to ${rec.name}.`
          : `Scheduled for ${matchingOccasion.title}.`,
      );
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Failed to save message.');
    } finally {
      setSavingMsg(false);
    }
  };

  const selectedStudioContact = allContacts.find((c) => c.key === studioRecipientKey);
  const activeArmedCount = scheduledTriggers.filter(
    (t) => t.isActive && t.status === 'scheduled',
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Special Messages &amp; Auto-Triggers
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            120 ready-made messages across 12 categories, plus automated date-and-time scheduling
            that triggers delivery in the background.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
            <button
              type="button"
              onClick={() => setSubTab('library')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                subTab === 'library'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Library ({SPECIAL_MESSAGES_LIBRARY.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('triggers')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer tabular-nums ${
                subTab === 'triggers'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Scheduled &amp; Auto-Triggers ({activeArmedCount})</span>
            </button>
          </div>

          {subTab === 'library' && (
            <button
              type="button"
              onClick={() => openStudioWithMessage(null, 'Custom Celebration Wish', '')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-teal-700 text-white text-xs font-semibold rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>Generate AI Message</span>
            </button>
          )}
        </div>
      </div>

      {subTab === 'triggers' ? (
        <ScheduledTriggersView
          categoryMode={categoryMode}
          personalContacts={personalContacts}
          businessContacts={businessContacts}
          triggers={scheduledTriggers}
          webhookUrl={webhookUrl}
          capabilities={capabilities}
          defaultPersonalChannel={defaultPersonalChannel}
          defaultBusinessChannel={defaultBusinessChannel}
          preselectedTemplate={preselectedTriggerTemplate}
          onClearPreselectedTemplate={() => setPreselectedTriggerTemplate(null)}
          onSaveWebhook={onSaveWebhook}
          onCreateTrigger={onCreateTrigger}
          onUpdateTrigger={onUpdateTrigger}
          onDeleteTrigger={onDeleteTrigger}
          onSyncNow={onSyncTriggersNow}
          onDevicesCountChange={onDevicesCountChange}
        />
      ) : (
        <>
          {/* AI Recommendation Bar */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  AI Message Recommender &amp; Personalizer
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pick a recipient from your Personal or Business table to get top matches from all
                  120 library templates tailored with their saved memories or notes.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={recContactKey || allContacts[0]?.key || ''}
                  onChange={(e) => setRecContactKey(e.target.value)}
                  disabled={allContacts.length === 0}
                  className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-800"
                >
                  {allContacts.length === 0 ? (
                    <option value="">Add a contact first</option>
                  ) : (
                    allContacts.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.name} ({c.category === 'personal' ? 'Personal' : 'Business'})
                      </option>
                    ))
                  )}
                </select>

                <select
                  value={recOccasionType}
                  onChange={(e) => setRecOccasionType(e.target.value)}
                  className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-800"
                >
                  {MESSAGE_LIBRARY_CATEGORIES.map((c) => (
                    <option key={c.category} value={c.category}>
                      {c.category}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  disabled={recommending || allContacts.length === 0}
                  onClick={handleRecommendForContact}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>{recommending ? 'Matching...' : 'Recommend & Personalize'}</span>
                </button>
              </div>
            </div>

            {recError && <p className="text-xs text-red-600">{recError}</p>}

            {recommendations.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-slate-200">
                {recommendations.map((rec, i) => {
                  const orig = SPECIAL_MESSAGES_LIBRARY.find((m) => m.id === rec.templateId);
                  const targetKey = recContactKey || allContacts[0]?.key || '';
                  return (
                    <div
                      key={`${rec.templateId}_${i}`}
                      className="p-4 rounded-lg bg-slate-50 border border-slate-200 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <p className="text-xs text-teal-700 font-semibold">
                          {orig?.title || rec.templateId}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">{rec.reason}</p>
                        <p className="mt-2.5 text-xs text-slate-800 leading-relaxed">
                          {rec.personalizedBody}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
                        <button
                          type="button"
                          onClick={() => void handleCopy(`rec_${i}`, rec.personalizedBody)}
                          className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-100 cursor-pointer"
                        >
                          {copiedId === `rec_${i}` ? 'Copied' : 'Copy'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openStudioWithMessage(
                              orig || null,
                              rec.personalizedSubject,
                              rec.personalizedBody,
                              targetKey,
                            )
                          }
                          className="px-2.5 py-1 text-xs font-semibold text-white bg-teal-700 rounded hover:bg-teal-800 cursor-pointer"
                        >
                          Edit &amp; Send
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openSchedulerWithMessage(
                              orig || null,
                              rec.personalizedSubject,
                              rec.personalizedBody,
                            )
                          }
                          className="px-2.5 py-1 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded hover:bg-teal-100 cursor-pointer"
                        >
                          Auto-Trigger
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Category Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-200/70 rounded-xl">
            <button
              type="button"
              onClick={() => setSelectedCategory('All')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                selectedCategory === 'All'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All ({SPECIAL_MESSAGES_LIBRARY.length})
            </button>
            {MESSAGE_LIBRARY_CATEGORIES.map((cat) => (
              <button
                key={cat.category}
                type="button"
                onClick={() => setSelectedCategory(cat.category)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  selectedCategory === cat.category
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat.category} ({cat.expectedCount})
              </button>
            ))}
            <button
              type="button"
              onClick={() => setSelectedCategory('Favourites')}
              className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                selectedCategory === 'Favourites'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Bookmark className="w-3 h-3" />
              <span>Favourites ({favoriteMessageIds.length})</span>
            </button>
          </div>

          {/* Search & Tone Filter */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search all 120 message titles, wishes, keywords..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-600">Tone:</label>
              <select
                value={selectedTone}
                onChange={(e) => setSelectedTone(e.target.value as 'All' | MessageTone)}
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-800"
              >
                {TONE_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t === 'All' ? 'All Tones' : t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!isProUser && (
            <div className="bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-500/30 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-teal-900 dark:text-teal-200">
                <Lock className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                <span>
                  <strong>Free Tier:</strong> {unlockedIds.size} of {SPECIAL_MESSAGES_LIBRARY.length} templates unlocked (1 per category). Upgrade to unlock all 120!
                </span>
              </div>
              {onUpgradePrompt && (
                <button
                  type="button"
                  onClick={onUpgradePrompt}
                  className="px-3 py-1.5 rounded-lg bg-teal-700 text-white font-semibold hover:bg-teal-800 whitespace-nowrap cursor-pointer"
                >
                  Unlock All 120
                </button>
              )}
            </div>
          )}

          {/* Message Cards Grid */}
          {filteredMessages.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
              {selectedCategory === 'Favourites'
                ? 'No favourite messages saved yet. Click Save on any message below to bookmark it here.'
                : 'No messages match your search or tone filter.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredMessages.map((msg) => {
                const isFav = favoriteMessageIds.includes(msg.id);
                const isCopied = copiedId === msg.id;
                const isLocked = !unlockedIds.has(msg.id);
                return (
                  <article
                    key={msg.id}
                    className={`bg-white border rounded-xl p-5 flex flex-col justify-between gap-4 ${
                      isLocked ? 'border-slate-200/70 opacity-90' : 'border-slate-200'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs text-slate-500">
                            {msg.category} · {msg.tone} ·{' '}
                            <span className="capitalize">{msg.audience}</span>
                          </p>
                          <h3 className="font-display text-base font-semibold text-slate-900 mt-1 flex items-center gap-1.5">
                            {isLocked && <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
                            <span>{msg.title}</span>
                          </h3>
                        </div>
                        {!isLocked && (
                          <button
                            type="button"
                            onClick={() => void onToggleFavorite(msg.id)}
                            title={isFav ? 'Remove from favourites' : 'Save to favourites'}
                            className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                              isFav
                                ? 'bg-amber-50 border-amber-300 text-amber-700'
                                : 'bg-white border-slate-200 text-slate-400 hover:text-slate-700'
                            }`}
                          >
                            <Bookmark className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {isLocked ? (
                        <p className="mt-3 text-xs text-slate-500 italic">
                          Pro Template Locked — upgrade to Pro or start your Free Trial to read, customize, and auto-send this message.
                        </p>
                      ) : (
                        <p className="mt-3 text-sm text-slate-700 leading-relaxed">{msg.content}</p>
                      )}
                    </div>

                    {isLocked ? (
                      <div className="pt-3 border-t border-slate-100 flex items-center justify-end">
                        <button
                          type="button"
                          onClick={onUpgradePrompt}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>Upgrade to Unlock</span>
                        </button>
                      </div>
                    ) : (
                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopy(msg.id, msg.content)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                      >
                        {isCopied ? (
                          <Check className="w-3.5 h-3.5 text-green-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{isCopied ? 'Copied' : 'Copy'}</span>
                      </button>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openSchedulerWithMessage(msg)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:border-teal-700 hover:text-teal-800 cursor-pointer"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          <span>Auto-Trigger</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openStudioWithMessage(msg)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 cursor-pointer"
                        >
                          <Wand2 className="w-3.5 h-3.5" />
                          <span>Edit / AI</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openStudioWithMessage(msg)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Send</span>
                        </button>
                      </div>
                    </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Personalize / AI Edit / Send Studio Modal */}
      {studioOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500">
                  {studioTemplate
                    ? `${studioTemplate.category} · ${studioTemplate.title}`
                    : 'AI Custom Message Studio'}
                </p>
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Personalize, Edit &amp; Send
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setStudioOpen(false)}
                className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Recipient from Contacts Table
                  </label>
                  <select
                    value={studioRecipientKey}
                    onChange={(e) => {
                      setStudioRecipientKey(e.target.value);
                      const r = allContacts.find((c) => c.key === e.target.value);
                      if (r) setStudioChannel(r.category === 'business' ? 'email' : 'whatsapp');
                    }}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  >
                    {allContacts.length === 0 ? (
                      <option value="">General (no contact selected)</option>
                    ) : (
                      allContacts.map((c) => (
                        <option key={c.key} value={c.key}>
                          {c.name} · {c.relationship} (
                          {c.category === 'personal' ? 'Personal' : 'Business'})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Target Tone
                  </label>
                  <select
                    value={studioTone}
                    onChange={(e) => setStudioTone(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  >
                    {[
                      'Sweet & Heartfelt',
                      'Emotional & Nostalgic',
                      'Friendly & Warm',
                      'Playful & Funny',
                      'Romantic & Tender',
                      'Supportive & Comforting',
                      'Professional & Appreciative',
                      'Warm Customer-Oriented',
                    ].map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Optional AI Instruction
                </label>
                <input
                  type="text"
                  value={studioInstruction}
                  onChange={(e) => setStudioInstruction(e.target.value)}
                  placeholder="e.g. Mention their love for jazz or thank them for 3 orders this quarter"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>

              {/* AI Transform Actions */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={() => void handleAiCustomize('personalize')}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                >
                  {aiBusy ? 'Working...' : 'Personalize for Recipient'}
                </button>
                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={() => void handleAiCustomize('rewrite')}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 disabled:opacity-50 cursor-pointer"
                >
                  Rewrite
                </button>
                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={() => void handleAiCustomize('shorten')}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 disabled:opacity-50 cursor-pointer"
                >
                  Shorten
                </button>
                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={() => void handleAiCustomize('expand')}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 disabled:opacity-50 cursor-pointer"
                >
                  Expand
                </button>
                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={() => void handleAiCustomize('change_tone')}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 disabled:opacity-50 cursor-pointer"
                >
                  Apply Tone
                </button>
                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={() => void handleAiCustomize('generate_new')}
                  className="px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 rounded-lg hover:bg-teal-100 disabled:opacity-50 cursor-pointer"
                >
                  Generate Brand-New
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Subject / Header
                </label>
                <input
                  type="text"
                  value={studioSubject}
                  onChange={(e) => setStudioSubject(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Message Content
                </label>
                <textarea
                  rows={5}
                  value={studioBody}
                  onChange={(e) => setStudioBody(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg leading-relaxed"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Send Channel
                </label>
                <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-lg">
                  {(['email', 'sms', 'whatsapp', 'social'] as ChannelType[]).map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => setStudioChannel(ch)}
                      className={`py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer ${
                        studioChannel === ch
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600'
                      }`}
                    >
                      {ch === 'sms' ? 'SMS' : ch}
                    </button>
                  ))}
                </div>
              </div>

              {studioError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {studioError}
                </div>
              )}
              {studioSuccess && (
                <div className="p-3 rounded-lg bg-green-50 border border-green-200 text-xs text-green-700">
                  {studioSuccess}
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopy('studio', studioBody)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedId === 'studio' ? 'Copied' : 'Copy'}</span>
                </button>
                {selectedStudioContact?.email && studioBody && (
                  <a
                    href={`mailto:${encodeURIComponent(selectedStudioContact.email)}?subject=${encodeURIComponent(studioSubject)}&body=${encodeURIComponent(studioBody)}`}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Email App</span>
                  </a>
                )}
                {selectedStudioContact?.phone && studioBody && (
                  <a
                    href={`sms:${encodeURIComponent(selectedStudioContact.phone)}?body=${encodeURIComponent(studioBody)}`}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>SMS App</span>
                  </a>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!studioBody.trim()}
                  onClick={() => openSchedulerWithMessage(studioTemplate, studioSubject, studioBody)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 disabled:opacity-50 cursor-pointer"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Exact Date &amp; Time Trigger</span>
                </button>
                <button
                  type="button"
                  disabled={savingMsg || !studioBody.trim()}
                  onClick={() => void handleSaveOrSendStudio('scheduled')}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                >
                  Schedule for Occasion
                </button>
                <button
                  type="button"
                  disabled={savingMsg || !studioBody.trim()}
                  onClick={() => void handleSaveOrSendStudio('sent')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Mark Sent</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Edit2,
  Link2,
  Mail,
  MessageSquare,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Trash2,
  Wand2,
  XCircle,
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
  LibraryMessage,
  MessageLibraryCategory,
  PersonalContact,
  ScheduledTrigger,
} from '../types';
import { personalizeLibraryMessage } from '../services/aiService';
import {
  testAutomationWebhook,
  type ServerCapabilities,
} from '../services/automationService';
import { OutOfAppNotificationsCard } from './OutOfAppNotificationsCard';

interface ScheduledTriggersViewProps {
  categoryMode: CategoryMode;
  personalContacts: PersonalContact[];
  businessContacts: BusinessContact[];
  triggers: ScheduledTrigger[];
  webhookUrl: string;
  capabilities: ServerCapabilities;
  defaultPersonalChannel: ChannelType;
  defaultBusinessChannel: ChannelType;
  preselectedTemplate?: LibraryMessage | null;
  onClearPreselectedTemplate?: () => void;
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
    repeatAnnually?: boolean;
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
      repeatAnnually?: boolean;
      status: ScheduledTrigger['status'];
      deliveryNote: string;
    }>,
  ) => Promise<void>;
  onDeleteTrigger: (triggerId: string) => Promise<void>;
  onSyncNow: () => Promise<void>;
  onDevicesCountChange?: (count: number) => void;
}

function getDefaultDateAndTime(): { date: string; time: string } {
  const future = new Date(Date.now() + 60 * 60 * 1000);
  const yyyy = future.getFullYear();
  const mm = String(future.getMonth() + 1).padStart(2, '0');
  const dd = String(future.getDate()).padStart(2, '0');
  const hh = String(future.getHours()).padStart(2, '0');
  const min = String(future.getMinutes()).padStart(2, '0');
  return { date: `${yyyy}-${mm}-${dd}`, time: `${hh}:${min}` };
}

function formatTriggerTime(isoLocal: string, utcMs: number): string {
  const d = utcMs ? new Date(utcMs) : new Date(isoLocal);
  if (Number.isNaN(d.getTime())) return isoLocal.replace('T', ' ');
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(d);
}

export const ScheduledTriggersView: React.FC<ScheduledTriggersViewProps> = ({
  categoryMode,
  personalContacts,
  businessContacts,
  triggers,
  webhookUrl,
  capabilities,
  defaultPersonalChannel,
  defaultBusinessChannel,
  preselectedTemplate,
  onClearPreselectedTemplate,
  onSaveWebhook,
  onCreateTrigger,
  onUpdateTrigger,
  onDeleteTrigger,
  onSyncNow,
  onDevicesCountChange,
}) => {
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
    social: string;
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
          social: c.socialMedia,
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
          social: c.channels,
        }))
      : []),
  ];

  const defaults = getDefaultDateAndTime();
  const [formOpen, setFormOpen] = useState(Boolean(preselectedTemplate));
  const [editingId, setEditingId] = useState<string | null>(null);

  const [recipientMode, setRecipientMode] = useState<'saved' | 'custom'>(
    allContacts.length > 0 ? 'saved' : 'custom',
  );
  const [selectedContactKey, setSelectedContactKey] = useState<string>(allContacts[0]?.key || '');
  const [customName, setCustomName] = useState('');
  const [customEmail, setCustomEmail] = useState('');
  const [customPhone, setCustomPhone] = useState('');
  const [customSocial, setCustomSocial] = useState('');

  const [libraryCategoryFilter, setLibraryCategoryFilter] = useState<
    'All' | MessageLibraryCategory
  >(preselectedTemplate?.category || 'All');
  const [selectedLibraryId, setSelectedLibraryId] = useState<string>(preselectedTemplate?.id || '');
  const [subject, setSubject] = useState(preselectedTemplate?.title || '');
  const [body, setBody] = useState(preselectedTemplate?.content || '');
  const [channel, setChannel] = useState<ChannelType>(
    allContacts[0]?.category === 'business'
      ? defaultBusinessChannel || 'email'
      : defaultPersonalChannel || 'email',
  );
  const [scheduleDate, setScheduleDate] = useState(defaults.date);
  const [scheduleTime, setScheduleTime] = useState(defaults.time);
  const [isActive, setIsActive] = useState(true);
  const [repeatAnnually, setRepeatAnnually] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [aiPersonalizing, setAiPersonalizing] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmationMsg, setConfirmationMsg] = useState<string | null>(null);

  const [filterStatus, setFilterStatus] = useState<'all' | 'upcoming' | 'paused' | 'completed'>(
    'all',
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  // Webhook state
  const [webhookInput, setWebhookInput] = useState(webhookUrl);
  const [savingWebhook, setSavingWebhook] = useState(false);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [webhookStatus, setWebhookStatus] = useState<string | null>(null);

  useEffect(() => {
    setWebhookInput(webhookUrl);
  }, [webhookUrl]);

  useEffect(() => {
    if (preselectedTemplate) {
      setFormOpen(true);
      setEditingId(null);
      setLibraryCategoryFilter(preselectedTemplate.category);
      setSelectedLibraryId(preselectedTemplate.id);
      setSubject(preselectedTemplate.title);
      setBody(preselectedTemplate.content);
      setFormError(null);
    }
  }, [preselectedTemplate]);

  const timezoneName =
    typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
      : 'UTC';

  const resetForm = () => {
    const dt = getDefaultDateAndTime();
    setEditingId(null);
    setRecipientMode(allContacts.length > 0 ? 'saved' : 'custom');
    setSelectedContactKey(allContacts[0]?.key || '');
    setCustomName('');
    setCustomEmail('');
    setCustomPhone('');
    setCustomSocial('');
    setLibraryCategoryFilter('All');
    setSelectedLibraryId('');
    setSubject('');
    setBody('');
    setChannel(
      allContacts[0]?.category === 'business'
        ? defaultBusinessChannel || 'email'
        : defaultPersonalChannel || 'email',
    );
    setScheduleDate(dt.date);
    setScheduleTime(dt.time);
    setIsActive(true);
    setFormError(null);
    onClearPreselectedTemplate?.();
  };

  const handleSelectContactKey = (key: string) => {
    setSelectedContactKey(key);
    const contact = allContacts.find((c) => c.key === key);
    if (contact) {
      setChannel(
        contact.category === 'business'
          ? defaultBusinessChannel || 'email'
          : defaultPersonalChannel || 'whatsapp',
      );
    }
  };

  const handlePickLibraryMessage = (msgId: string) => {
    setSelectedLibraryId(msgId);
    const found = SPECIAL_MESSAGES_LIBRARY.find((m) => m.id === msgId);
    if (found) {
      setSubject(found.title);
      setBody(found.content);
    }
  };

  const handleAiPersonalize = async () => {
    const contact =
      recipientMode === 'saved'
        ? allContacts.find((c) => c.key === selectedContactKey)
        : undefined;
    if (!body.trim() && !selectedLibraryId) {
      setFormError('Select a library message or type a starter message first so AI can tailor it.');
      return;
    }
    setAiPersonalizing(true);
    setFormError(null);
    try {
      const tmpl = SPECIAL_MESSAGES_LIBRARY.find((m) => m.id === selectedLibraryId);
      const res = await personalizeLibraryMessage({
        templateTitle: subject || tmpl?.title,
        templateCategory: tmpl?.category || 'Messages for Special Occasions',
        templateContent: body || tmpl?.content,
        operation: 'personalize',
        recipient: contact
          ? {
              category: contact.category,
              name: contact.name,
              businessName: contact.businessName,
              relationship: contact.relationship,
              notes: contact.notes,
            }
          : customName.trim()
            ? {
                category: 'personal',
                name: customName.trim(),
                relationship: 'Recipient',
              }
            : undefined,
      });
      setSubject(res.subject);
      setBody(res.body);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to personalize message.');
    } finally {
      setAiPersonalizing(false);
    }
  };

  const handleStartEdit = (trg: ScheduledTrigger) => {
    setEditingId(trg.id);
    if (trg.category !== 'custom' && trg.contactId) {
      const match = allContacts.find(
        (c) => c.category === trg.category && c.id === trg.contactId,
      );
      if (match) {
        setRecipientMode('saved');
        setSelectedContactKey(match.key);
      } else {
        setRecipientMode('custom');
        setCustomName(trg.contactName);
        setCustomEmail(trg.recipientEmail);
        setCustomPhone(trg.recipientPhone);
        setCustomSocial(trg.recipientSocial);
      }
    } else {
      setRecipientMode('custom');
      setCustomName(trg.contactName);
      setCustomEmail(trg.recipientEmail);
      setCustomPhone(trg.recipientPhone);
      setCustomSocial(trg.recipientSocial);
    }
    setSelectedLibraryId(trg.libraryMessageId || '');
    setSubject(trg.subject);
    setBody(trg.body);
    setChannel(trg.channel);
    setRepeatAnnually(Boolean(trg.repeatAnnually));
    const [d, t] = (trg.scheduledAtIso || '').split('T');
    if (d && t) {
      setScheduleDate(d);
      setScheduleTime(t.slice(0, 5));
    }
    setIsActive(trg.isActive);
    setFormError(null);
    setConfirmationMsg(null);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setConfirmationMsg(null);

    let category: ContactCategory | 'custom' = 'custom';
    let contactId = '';
    let contactName = customName.trim();
    let recipientEmail = customEmail.trim();
    let recipientPhone = customPhone.trim();
    let recipientSocial = customSocial.trim();

    if (recipientMode === 'saved') {
      const contact = allContacts.find((c) => c.key === selectedContactKey);
      if (!contact) {
        setFormError('Please select a contact or switch to Custom Recipient.');
        return;
      }
      category = contact.category;
      contactId = contact.id;
      contactName = contact.name;
      recipientEmail = contact.email;
      recipientPhone = contact.phone;
      recipientSocial = contact.social;
    } else if (!contactName) {
      setFormError('Enter a recipient name.');
      return;
    }

    if (!body.trim()) {
      setFormError('Choose a template or enter a message body before scheduling.');
      return;
    }
    if (!scheduleDate || !scheduleTime) {
      setFormError('Select both a delivery date and time.');
      return;
    }

    const scheduledAtIso = `${scheduleDate}T${scheduleTime}`;
    const parsedUtc = new Date(scheduledAtIso).getTime();
    if (Number.isNaN(parsedUtc)) {
      setFormError('Invalid date or time format.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingId) {
        await onUpdateTrigger(editingId, {
          category,
          contactId,
          contactName,
          recipientEmail,
          recipientPhone,
          recipientSocial,
          channel,
          subject: subject.trim() || `Message for ${contactName}`,
          body: body.trim(),
          libraryMessageId: selectedLibraryId,
          scheduledAtIso,
          scheduledUtcMs: parsedUtc,
          timezoneName,
          isActive,
          repeatAnnually,
          status: isActive ? 'scheduled' : 'paused',
          deliveryNote: isActive
            ? 'Updated & armed on background scheduler.'
            : 'Updated & paused — toggle active to arm.',
        });
        setConfirmationMsg(
          `Scheduled message updated for ${contactName} on ${formatTriggerTime(scheduledAtIso, parsedUtc)} (${isActive ? 'Active' : 'Paused'}).`,
        );
      } else {
        await onCreateTrigger({
          category,
          contactId,
          contactName,
          recipientEmail,
          recipientPhone,
          recipientSocial,
          channel,
          subject: subject.trim() || `Message for ${contactName}`,
          body: body.trim(),
          libraryMessageId: selectedLibraryId,
          scheduledAtIso,
          scheduledUtcMs: parsedUtc,
          timezoneName,
          isActive,
          repeatAnnually,
        });
        setConfirmationMsg(
          `Message successfully scheduled for ${contactName} on ${formatTriggerTime(scheduledAtIso, parsedUtc)} (${isActive ? 'Auto-Trigger Armed' : 'Saved as Paused'}).`,
        );
      }
      resetForm();
      setFormOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save scheduled message.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (trg: ScheduledTrigger) => {
    const nextActive = !trg.isActive;
    await onUpdateTrigger(trg.id, {
      isActive: nextActive,
      status: nextActive ? 'scheduled' : 'paused',
      deliveryNote: nextActive
        ? 'Re-armed on background scheduler.'
        : 'Paused by user — will not fire until reactivated.',
    });
    setConfirmationMsg(
      nextActive
        ? `Activated auto-trigger for ${trg.contactName}.`
        : `Paused auto-trigger for ${trg.contactName}.`,
    );
  };

  const handleCancelTrigger = async (trg: ScheduledTrigger) => {
    await onUpdateTrigger(trg.id, {
      isActive: false,
      status: 'cancelled',
      deliveryNote: 'Cancelled before scheduled delivery.',
    });
    setConfirmationMsg(`Cancelled scheduled message for ${trg.contactName}.`);
  };

  const handleSaveWebhook = async () => {
    setSavingWebhook(true);
    setWebhookStatus(null);
    try {
      await onSaveWebhook(webhookInput.trim());
      setWebhookStatus(
        webhookInput.trim()
          ? 'Automation webhook saved and linked to background triggers.'
          : 'Automation webhook cleared.',
      );
    } catch (err) {
      setWebhookStatus(err instanceof Error ? err.message : 'Unable to save webhook.');
    } finally {
      setSavingWebhook(false);
    }
  };

  const handleTestWebhook = async () => {
    if (!webhookInput.trim()) {
      setWebhookStatus('Enter an https:// webhook URL first.');
      return;
    }
    setTestingWebhook(true);
    setWebhookStatus(null);
    try {
      const res = await testAutomationWebhook(webhookInput.trim());
      setWebhookStatus(res.message);
    } catch (err) {
      setWebhookStatus(err instanceof Error ? err.message : 'Webhook test failed.');
    } finally {
      setTestingWebhook(false);
    }
  };

  const handleManualSync = async () => {
    setSyncing(true);
    try {
      await onSyncNow();
    } finally {
      setSyncing(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const filteredLibrary =
    libraryCategoryFilter === 'All'
      ? SPECIAL_MESSAGES_LIBRARY
      : SPECIAL_MESSAGES_LIBRARY.filter((m) => m.category === libraryCategoryFilter);

  const sortedTriggers = [...triggers].sort((a, b) => a.scheduledUtcMs - b.scheduledUtcMs);
  const filteredTriggers = sortedTriggers.filter((t) => {
    if (filterStatus === 'upcoming') return t.status === 'scheduled' && t.isActive;
    if (filterStatus === 'paused') return t.status === 'paused' || (!t.isActive && t.status === 'scheduled');
    if (filterStatus === 'completed') {
      return t.status === 'delivered' || t.status === 'triggered' || t.status === 'failed' || t.status === 'cancelled';
    }
    return true;
  });

  const armedCount = triggers.filter((t) => t.isActive && t.status === 'scheduled').length;

  return (
    <div className="space-y-6">
      {/* Action Header & Summary */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-teal-700">
            <Clock className="w-4 h-4" />
            <span>Background Auto-Trigger Scheduler · {armedCount} Armed</span>
          </div>
          <h2 className="font-display text-lg font-bold text-slate-900 mt-1">
            Automated Scheduled Messages
          </h2>
          <p className="text-xs text-slate-600 mt-0.5 max-w-2xl">
            Schedule exact dates and times for any Personal contact, Business client, or custom
            recipient. Active triggers fire automatically on the server even when you close the app.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleManualSync()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>Check Trigger Status</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (formOpen && !editingId) {
                setFormOpen(false);
              } else {
                resetForm();
                setFormOpen(true);
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-700 text-white text-xs font-semibold rounded-lg hover:bg-teal-800 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{formOpen && !editingId ? 'Hide Scheduler' : 'Schedule New Message'}</span>
          </button>
        </div>
      </div>

      {confirmationMsg && (
        <div className="p-4 rounded-xl bg-green-50 border border-green-200 flex items-center justify-between gap-3 text-xs text-green-800">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-green-700 shrink-0" />
            <span className="font-medium">{confirmationMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setConfirmationMsg(null)}
            className="text-green-700 hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Create / Edit Trigger Form */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                {editingId ? 'Edit Scheduled Auto-Trigger' : 'Schedule an Automated Message'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Pick a recipient, choose a template or write custom text, and set exact delivery time.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setFormOpen(false);
              }}
              className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              Cancel
            </button>
          </div>

          {/* Step 1: Recipient */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <label className="text-xs font-semibold text-slate-800">1. Select Recipient</label>
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setRecipientMode('saved')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                    recipientMode === 'saved' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Saved Contact ({allContacts.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRecipientMode('custom')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                    recipientMode === 'custom' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Custom Recipient
                </button>
              </div>
            </div>

            {recipientMode === 'saved' ? (
              <select
                value={selectedContactKey}
                onChange={(e) => handleSelectContactKey(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-800"
              >
                {allContacts.length === 0 ? (
                  <option value="">No saved contacts — switch to Custom Recipient</option>
                ) : (
                  allContacts.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.name} · {c.relationship} ({c.category === 'personal' ? 'Personal' : 'Business'})
                      {c.email ? ` · ${c.email}` : c.phone ? ` · ${c.phone}` : ''}
                    </option>
                  ))
                )}
              </select>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="Recipient name *"
                  className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
                <input
                  type="email"
                  value={customEmail}
                  onChange={(e) => setCustomEmail(e.target.value)}
                  placeholder="Email address"
                  className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
                <input
                  type="tel"
                  value={customPhone}
                  onChange={(e) => setCustomPhone(e.target.value)}
                  placeholder="Phone (+1...)"
                  className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
                <input
                  type="text"
                  value={customSocial}
                  onChange={(e) => setCustomSocial(e.target.value)}
                  placeholder="WhatsApp / Social handle"
                  className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
            )}
          </div>

          {/* Step 2: Message Content */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-800">
                2. Choose Library Template (120) or Write Custom Message
              </label>
              <button
                type="button"
                disabled={aiPersonalizing}
                onClick={() => void handleAiPersonalize()}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-800 cursor-pointer disabled:opacity-50"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>{aiPersonalizing ? 'Personalizing...' : 'Personalize with AI'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={libraryCategoryFilter}
                onChange={(e) =>
                  setLibraryCategoryFilter(e.target.value as 'All' | MessageLibraryCategory)
                }
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              >
                <option value="All">All 12 Categories ({SPECIAL_MESSAGES_LIBRARY.length})</option>
                {MESSAGE_LIBRARY_CATEGORIES.map((c) => (
                  <option key={c.category} value={c.category}>
                    {c.category} ({c.expectedCount})
                  </option>
                ))}
              </select>

              <select
                value={selectedLibraryId}
                onChange={(e) => handlePickLibraryMessage(e.target.value)}
                className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              >
                <option value="">Select a template to insert...</option>
                {filteredLibrary.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title} ({m.tone})
                  </option>
                ))}
              </select>
            </div>

            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Message subject / greeting title"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />

            <textarea
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write your custom message or pick one from the 120-message library above..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg leading-relaxed"
            />
          </div>

          {/* Step 3: Schedule & Channel */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Delivery Date</label>
              <input
                type="date"
                value={scheduleDate}
                onChange={(e) => setScheduleDate(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Delivery Time ({timezoneName})
              </label>
              <input
                type="time"
                value={scheduleTime}
                onChange={(e) => setScheduleTime(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Channel</label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as ChannelType)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg capitalize"
              >
                <option value="email">Email</option>
                <option value="sms">SMS</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="social">Social Media</option>
              </select>
            </div>

            <div className="flex items-end">
              <label className="flex items-center gap-2.5 p-2.5 w-full border border-slate-200 rounded-lg bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 accent-teal-700 cursor-pointer"
                />
                <span className="text-xs font-medium text-slate-800">
                  Activate Auto-Trigger
                </span>
              </label>
            </div>
            <div className="sm:col-span-2">
              <label className="flex items-center gap-2.5 p-2.5 w-full border border-slate-200 rounded-lg bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={repeatAnnually}
                  onChange={(e) => setRepeatAnnually(e.target.checked)}
                  className="w-4 h-4 accent-teal-700 cursor-pointer"
                />
                <span className="text-xs font-medium text-slate-800">
                  Repeat every year automatically (ideal for Birthdays &amp; Anniversaries)
                </span>
              </label>
            </div>
          </div>

          {formError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {formError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                resetForm();
                setFormOpen(false);
              }}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>
                {submitting
                  ? 'Saving...'
                  : editingId
                    ? 'Save Schedule Changes'
                    : 'Schedule Automated Message'}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* Upcoming & Historical Scheduled Messages */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="font-display text-base font-semibold text-slate-900">
            Scheduled Messages Queue ({triggers.length})
          </h3>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                ['all', 'All'],
                ['upcoming', 'Active'],
                ['paused', 'Paused'],
                ['completed', 'Triggered / History'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilterStatus(key)}
                className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  filterStatus === key
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {filteredTriggers.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-sm font-medium text-slate-800">
              No scheduled messages in this view
            </p>
            <p className="text-xs text-slate-500">
              Click Schedule New Message above or click Schedule Auto-Trigger on any template in the
              120-message library.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {filteredTriggers.map((trg) => {
              const statusLabel =
                trg.status === 'scheduled' && trg.isActive
                  ? 'Active · Armed'
                  : trg.status === 'paused' || (!trg.isActive && trg.status === 'scheduled')
                    ? 'Paused'
                    : trg.status === 'triggered'
                      ? 'Triggered · Ready'
                      : trg.status === 'delivered'
                        ? 'Delivered'
                        : trg.status === 'failed'
                          ? 'Failed'
                          : 'Cancelled';

              const statusColor =
                trg.status === 'delivered'
                  ? 'text-green-700'
                  : trg.status === 'scheduled' && trg.isActive
                    ? 'text-teal-700'
                    : trg.status === 'triggered'
                      ? 'text-amber-700'
                      : trg.status === 'failed'
                        ? 'text-red-700'
                        : 'text-slate-500';

              const canToggleOrEdit =
                trg.status !== 'delivered' && trg.status !== 'cancelled';

              return (
                <div
                  key={trg.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/60"
                >
                  <div className="min-w-0 space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className={`font-semibold ${statusColor}`}>{statusLabel}</span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-medium text-slate-900">{trg.contactName}</span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="uppercase text-slate-500">{trg.channel}</span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-slate-700 tabular-nums">
                        {formatTriggerTime(trg.scheduledAtIso, trg.scheduledUtcMs)}
                      </span>
                    </div>

                    <p className="text-sm font-semibold text-slate-900">{trg.subject}</p>
                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {trg.body}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {trg.deliveryMethod ? `${trg.deliveryMethod}: ` : ''}
                      {trg.deliveryNote}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {canToggleOrEdit && (
                      <button
                        type="button"
                        onClick={() => void handleToggleActive(trg)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                          trg.isActive
                            ? 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                            : 'bg-teal-50 border-teal-200 text-teal-800 hover:bg-teal-100'
                        }`}
                      >
                        {trg.isActive ? (
                          <>
                            <Pause className="w-3.5 h-3.5" />
                            <span>Deactivate</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5" />
                            <span>Activate</span>
                          </>
                        )}
                      </button>
                    )}

                    {canToggleOrEdit && (
                      <button
                        type="button"
                        onClick={() => handleStartEdit(trg)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                    )}

                    {trg.recipientEmail && (
                      <a
                        href={`mailto:${encodeURIComponent(trg.recipientEmail)}?subject=${encodeURIComponent(trg.subject)}&body=${encodeURIComponent(trg.body)}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Email</span>
                      </a>
                    )}

                    {trg.recipientPhone && (
                      <a
                        href={`sms:${encodeURIComponent(trg.recipientPhone)}?body=${encodeURIComponent(trg.body)}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>SMS</span>
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleCopy(trg.id, trg.body)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                    >
                      {copiedId === trg.id ? (
                        <Check className="w-3.5 h-3.5 text-green-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedId === trg.id ? 'Copied' : 'Copy'}</span>
                    </button>

                    {canToggleOrEdit && (
                      <button
                        type="button"
                        onClick={() => void handleCancelTrigger(trg)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:text-red-700 hover:border-red-200 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Cancel</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void onDeleteTrigger(trg.id)}
                      title="Delete scheduled trigger"
                      className="p-1.5 text-slate-400 hover:text-red-700 rounded-lg border border-transparent hover:border-red-200 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Out-of-App Push Notifications */}
      <OutOfAppNotificationsCard
        subscribedDevicesCount={capabilities.subscribedDevicesCount}
        onDevicesCountChange={onDevicesCountChange}
      />

      {/* Webhook & Delivery Limitations */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Link2 className="w-4 h-4 text-teal-700" />
                <span>Automation Webhook Bridge</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Connect Zapier, Make, n8n, or your own HTTPS endpoint to forward scheduled
                WhatsApp, Email, SMS, or Social payloads automatically at trigger time.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700">
              HTTPS Automation Webhook URL (optional)
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                type="url"
                value={webhookInput}
                onChange={(e) => setWebhookInput(e.target.value)}
                placeholder="https://hooks.zapier.com/hooks/catch/..."
                className="flex-1 min-w-[200px] px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
              <button
                type="button"
                disabled={testingWebhook}
                onClick={() => void handleTestWebhook()}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer disabled:opacity-50"
              >
                {testingWebhook ? 'Testing...' : 'Test'}
              </button>
              <button
                type="button"
                disabled={savingWebhook}
                onClick={() => void handleSaveWebhook()}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer disabled:opacity-50"
              >
                {savingWebhook ? 'Saving...' : 'Save Webhook'}
              </button>
            </div>
            {webhookStatus && <p className="text-xs text-teal-700">{webhookStatus}</p>}
          </div>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-slate-900 flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4 text-slate-700" />
            <span>Delivery Status &amp; Platform Limitations</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <div className="p-2.5 bg-white border border-slate-200 rounded-lg">
              <p className="text-slate-500">Background Engine</p>
              <p className="font-semibold text-green-700 mt-0.5">
                {capabilities.schedulerRunning ? 'Running 24/7' : 'Standby'}
              </p>
            </div>
            <div className="p-2.5 bg-white border border-slate-200 rounded-lg">
              <p className="text-slate-500">Direct Email API</p>
              <p
                className={`font-semibold mt-0.5 ${
                  capabilities.emailGatewayReady ? 'text-green-700' : 'text-amber-700'
                }`}
              >
                {capabilities.emailGatewayReady ? 'Connected' : 'Webhook / Manual'}
              </p>
            </div>
            <div className="p-2.5 bg-white border border-slate-200 rounded-lg">
              <p className="text-slate-500">Direct SMS API</p>
              <p
                className={`font-semibold mt-0.5 ${
                  capabilities.smsGatewayReady ? 'text-green-700' : 'text-amber-700'
                }`}
              >
                {capabilities.smsGatewayReady ? 'Connected' : 'Webhook / Manual'}
              </p>
            </div>
          </div>
          <ul className="text-xs text-slate-600 space-y-1.5 leading-relaxed list-disc pl-4">
            <li>
              <strong>Automatic server timing:</strong> Armed triggers execute on the Kee Pup
              server at the exact scheduled time even if your browser tab is closed.
            </li>
            <li>
              <strong>Email &amp; SMS delivery:</strong> Direct unattended sends require server
              Email (Resend) or SMS (Twilio) credentials, or an active HTTPS Automation Webhook.
            </li>
            <li>
              <strong>WhatsApp &amp; Social channels:</strong> Third-party messaging apps do not allow
              unattended browser sends without an external webhook bridge; when due without a
              webhook, triggers mark as <em>Triggered · Ready</em> for instant 1-click launch or copy.
            </li>
          </ul>
        </div>
      </section>
    </div>
  );
};

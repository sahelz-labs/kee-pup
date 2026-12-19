import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Mail,
  MessageSquare,
  RefreshCw,
  Send,
  Wand2,
  X,
} from 'lucide-react';
import type {
  BusinessContact,
  ChannelType,
  ContactCategory,
  DeliveryMode,
  OccasionMessage,
  PersonalContact,
  SpecialOccasion,
} from '../types';
import { SPECIAL_MESSAGES_LIBRARY } from '../data/specialMessages';
import {
  generatePersonalizedMessage,
  recommendLibraryMessages,
} from '../services/aiService';
import { formatMonthDayFull, getNextOccurrenceIso } from '../utils/dates';

interface MessageComposerModalProps {
  open: boolean;
  onClose: () => void;
  occasion: SpecialOccasion | null;
  personalContact?: PersonalContact;
  businessContact?: BusinessContact;
  existingMessage?: OccasionMessage;
  defaultAutoSend: boolean;
  onSaveMessage: (payload: {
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
    status: 'draft' | 'approved' | 'scheduled' | 'sent';
    deliveryMode: DeliveryMode;
  }) => Promise<void>;
}

export const MessageComposerModal: React.FC<MessageComposerModalProps> = ({
  open,
  onClose,
  occasion,
  personalContact,
  businessContact,
  existingMessage,
  defaultAutoSend,
  onSaveMessage,
}) => {
  const [channel, setChannel] = useState<ChannelType>('email');
  const [tonePreference, setTonePreference] = useState<string>('');
  const [customGuidance, setCustomGuidance] = useState<string>('');
  const [selectedLibraryId, setSelectedLibraryId] = useState<string>('');
  const [subject, setSubject] = useState<string>('');
  const [body, setBody] = useState<string>('');
  const [toneUsed, setToneUsed] = useState<string>('');
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('manual_approval');
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !occasion) return;
    setError(null);
    setCopied(false);
    setCustomGuidance('');
    setSelectedLibraryId('');
    if (existingMessage) {
      setChannel(existingMessage.channel);
      setSubject(existingMessage.subject);
      setBody(existingMessage.body);
      setToneUsed(existingMessage.tone);
      setDeliveryMode(existingMessage.deliveryMode);
      setTonePreference('');
    } else {
      setChannel(
        occasion.preferredChannel || (occasion.category === 'personal' ? 'whatsapp' : 'email'),
      );
      setSubject('');
      setBody('');
      setToneUsed(occasion.category === 'personal' ? 'Sweet & Thoughtful' : 'Warm & Professional');
      setDeliveryMode(occasion.autoSend || defaultAutoSend ? 'auto_send' : 'manual_approval');
      setTonePreference(
        occasion.category === 'personal'
          ? 'Sweet, warm, and heartfelt'
          : 'Warm, respectful, and customer-oriented',
      );
    }
  }, [open, occasion, existingMessage, defaultAutoSend]);

  if (!open || !occasion) return null;

  const isPersonal = occasion.category === 'personal';
  const contactEmail = isPersonal ? personalContact?.email : businessContact?.email;
  const contactPhone = isPersonal ? personalContact?.phone : businessContact?.phone;

  const toneOptions = isPersonal
    ? [
        'Sweet, warm, and heartfelt',
        'Playful and affectionate',
        'Deeply emotional and nostalgic',
        'Romantic and tender',
      ]
    : [
        'Warm, respectful, and customer-oriented',
        'Polished executive appreciation',
        'Friendly milestone celebration',
        'Concise and gracious',
      ];

  const handleApplyLibraryTemplate = (templateId: string) => {
    setSelectedLibraryId(templateId);
    const found = SPECIAL_MESSAGES_LIBRARY.find((m) => m.id === templateId);
    if (found) {
      setSubject(found.title);
      setBody(found.content);
      setToneUsed(found.tone);
    }
  };

  const handleRecommendTemplate = async () => {
    setGenerating(true);
    setError(null);
    try {
      const recs = await recommendLibraryMessages({
        recipient: {
          category: occasion.category,
          name: (isPersonal ? personalContact?.name : businessContact?.name) || occasion.contactName,
          businessName: businessContact?.businessName,
          relationship:
            (isPersonal ? personalContact?.relationship : businessContact?.relationship) || '',
          notes:
            (isPersonal ? personalContact?.memories : businessContact?.businessNotes) ||
            occasion.notes,
        },
        occasionType: occasion.occasionType,
        occasionNotes: occasion.notes,
      });
      if (recs[0]) {
        setSelectedLibraryId(recs[0].templateId);
        setSubject(recs[0].personalizedSubject);
        setBody(recs[0].personalizedBody);
        setToneUsed(isPersonal ? 'Personalized Heartfelt' : 'Personalized Executive');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to recommend template.');
    } finally {
      setGenerating(false);
    }
  };

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    try {
      const contactData: Record<string, string> = isPersonal
        ? {
            name: personalContact?.name || occasion.contactName,
            relationship: personalContact?.relationship || 'Friend',
            memories: personalContact?.memories || occasion.notes || '',
            giftIdeas: personalContact?.giftIdeas || '',
          }
        : {
            name: businessContact?.name || occasion.contactName,
            businessName: businessContact?.businessName || '',
            relationship: businessContact?.relationship || 'Client',
            businessNotes: businessContact?.businessNotes || occasion.notes || '',
          };

      const res = await generatePersonalizedMessage({
        category: occasion.category,
        contact: contactData,
        occasion: {
          title: occasion.title,
          occasionType: occasion.occasionType,
          monthDay: occasion.monthDay,
        },
        channel,
        tonePreference,
        customGuidance,
      });
      setSubject(res.subject);
      setBody(res.body);
      setToneUsed(res.toneUsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate message.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSave = async (status: 'draft' | 'approved' | 'scheduled' | 'sent') => {
    if (!body.trim()) {
      setError('Generate, pick a template, or write a message before saving.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSaveMessage({
        existingId: existingMessage?.status === 'sent' ? undefined : existingMessage?.id,
        category: occasion.category,
        contactId: occasion.contactId,
        contactName: occasion.contactName,
        occasionId: occasion.id,
        occasionTitle: occasion.title,
        occasionMonthDay: occasion.monthDay,
        channel,
        subject: subject || occasion.title,
        body,
        tone: toneUsed || (isPersonal ? 'Heartfelt' : 'Professional'),
        status,
        deliveryMode,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save message.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async () => {
    const fullText = subject ? `${subject}\n\n${body}` : body;
    await navigator.clipboard.writeText(fullText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const isAlreadySent = existingMessage?.status === 'sent';
  const nextDateIso = getNextOccurrenceIso(occasion.monthDay);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl w-full max-w-2xl max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        <div className="sm:hidden flex justify-center pt-2.5 pb-1">
          <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500">
              {isPersonal ? 'Personal' : 'Business'} · {occasion.occasionType} ·{' '}
              {formatMonthDayFull(occasion.monthDay)}
            </p>
            <h2 className="font-display text-lg font-semibold text-slate-900 mt-0.5">
              {occasion.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close message composer"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
            <p className="font-semibold text-slate-900">
              {isPersonal ? 'Personal Memories & Context' : 'Business Notes & Preferences'}
            </p>
            <p className="leading-relaxed text-slate-600">
              {isPersonal
                ? personalContact?.memories || occasion.notes || 'No personal memories saved yet.'
                : businessContact?.businessNotes ||
                  occasion.notes ||
                  'No customer preferences saved yet.'}
            </p>
          </div>

          {/* Special Messages Library Template Picker */}
          {!isAlreadySent && (
            <div className="p-3.5 rounded-lg border border-slate-200 bg-white space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-medium text-slate-800 flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-teal-700" />
                  <span>Use Special Messages Library Template (120)</span>
                </label>
                <button
                  type="button"
                  disabled={generating}
                  onClick={handleRecommendTemplate}
                  className="text-xs font-semibold text-teal-700 hover:text-teal-800 cursor-pointer disabled:opacity-50"
                >
                  AI Pick &amp; Personalize Best Template
                </button>
              </div>
              <select
                value={selectedLibraryId}
                onChange={(e) => handleApplyLibraryTemplate(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              >
                <option value="">Select a template from Special Messages...</option>
                {SPECIAL_MESSAGES_LIBRARY.map((m) => (
                  <option key={m.id} value={m.id}>
                    [{m.category}] {m.title} ({m.tone})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Delivery Channel
              </label>
              <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-lg">
                {(['email', 'sms', 'whatsapp', 'social'] as ChannelType[]).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    disabled={isAlreadySent}
                    onClick={() => setChannel(ch)}
                    className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors capitalize whitespace-nowrap cursor-pointer ${
                      channel === ch
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {ch === 'sms' ? 'SMS' : ch}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Message Tone
              </label>
              <select
                value={tonePreference}
                disabled={isAlreadySent}
                onChange={(e) => setTonePreference(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700"
              >
                {toneOptions.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Optional Guidance for AI (optional)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                disabled={isAlreadySent}
                value={customGuidance}
                onChange={(e) => setCustomGuidance(e.target.value)}
                placeholder={
                  isPersonal
                    ? 'e.g. Mention our secondary school days and wish them joy'
                    : 'e.g. Thank them for their Q4 partnership'
                }
                className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
              <button
                type="button"
                disabled={generating || isAlreadySent}
                onClick={handleGenerate}
                className="inline-flex items-center gap-2 px-4 py-2 bg-teal-700 text-white text-xs font-semibold rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
              >
                {body ? <RefreshCw className="w-3.5 h-3.5" /> : <Wand2 className="w-3.5 h-3.5" />}
                <span>{generating ? 'Drafting...' : body ? 'Regenerate' : 'Generate Fresh'}</span>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-slate-700">Subject / Header</label>
                {toneUsed && <span className="text-xs text-slate-500">Tone: {toneUsed}</span>}
              </div>
              <input
                type="text"
                disabled={isAlreadySent}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Subject line or greeting header"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Personalized Message
              </label>
              <textarea
                rows={6}
                disabled={isAlreadySent}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Pick a library template, click AI Pick & Personalize, or Generate Fresh..."
                className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700 leading-relaxed"
              />
            </div>
          </div>

          <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-slate-900">
                Scheduled Delivery ({nextDateIso})
              </p>
              <p className="text-xs text-slate-500">
                Choose whether Kee Pup queues for manual approval or auto-send on the occasion.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
              <button
                type="button"
                disabled={isAlreadySent}
                onClick={() => setDeliveryMode('manual_approval')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  deliveryMode === 'manual_approval'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                Manual Approval
              </button>
              <button
                type="button"
                disabled={isAlreadySent}
                onClick={() => setDeliveryMode('auto_send')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  deliveryMode === 'auto_send'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                Auto-Send
              </button>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!body}
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-green-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
            {contactEmail && body && (
              <a
                href={`mailto:${encodeURIComponent(contactEmail)}?subject=${encodeURIComponent(subject || occasion.title)}&body=${encodeURIComponent(body)}`}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Open Email</span>
              </a>
            )}
            {contactPhone && body && (
              <a
                href={`sms:${encodeURIComponent(contactPhone)}?body=${encodeURIComponent(body)}`}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Open SMS</span>
              </a>
            )}
          </div>

          {!isAlreadySent ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={saving || !body.trim()}
                onClick={() => handleSave('draft')}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors disabled:opacity-50 cursor-pointer"
              >
                Save Draft
              </button>
              <button
                type="button"
                disabled={saving || !body.trim()}
                onClick={() => handleSave('scheduled')}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors disabled:opacity-50 cursor-pointer"
              >
                Approve &amp; Schedule
              </button>
              <button
                type="button"
                disabled={saving || !body.trim()}
                onClick={() => handleSave('sent')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Mark Sent</span>
              </button>
            </div>
          ) : (
            <span className="text-xs font-medium text-green-700">
              Sent and locked on {existingMessage?.scheduledFor}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

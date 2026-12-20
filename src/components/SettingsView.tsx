import React, { useEffect, useState } from 'react';
import { Check, LifeBuoy, LogOut, MessageSquare, Send } from 'lucide-react';
import type {
  CategoryMode,
  ChannelType,
  PaymentTransaction,
  UserProfile,
  UserSubscription,
  VoiceName,
} from '../types';
import type {
  ServerCapabilities,
  VerifiedSubscriptionPayment,
} from '../services/automationService';
import { SubscriptionSection } from './SubscriptionSection';
import { OutOfAppNotificationsCard } from './OutOfAppNotificationsCard';
import { markSupportTicketRead, submitSupportTicket, type UserSupportTicket } from '../services/automationService';

interface SettingsViewProps {
  profile: UserProfile;
  subscription: UserSubscription | null;
  transactions: PaymentTransaction[];
  capabilities: ServerCapabilities;
  focusSubscription?: boolean;
  onClearFocusSubscription?: () => void;
  onUpdateSettings: (updates: Partial<UserProfile>) => Promise<void>;
  onActivatePaidPlan: (verified: VerifiedSubscriptionPayment) => Promise<void>;
  onUpdateSubscription: (
    updates: Partial<{
      status: 'active' | 'cancelled' | 'expired';
      autoRenew: boolean;
      autoRenewConsentAtIso: string;
      paymentStatus: 'paid' | 'cancelled' | 'expired' | 'trial_active';
      renewalReminderDaysBefore: number;
      dismissedNoticeForPeriod: string;
    }>,
  ) => Promise<void>;
  onSignOut: () => Promise<void>;
  onDeleteAccount: () => Promise<void>;
  onDevicesCountChange?: (count: number) => void;
  onReplayWalkthrough?: () => void;
  supportTickets?: UserSupportTicket[];
  onSupportTicketsUpdated?: () => Promise<void> | void;
  focusSupport?: boolean;
  onClearFocusSupport?: () => void;
}

const VOICES: { id: VoiceName; label: string }[] = [
  { id: 'Kore', label: 'Kore (Warm & Clear)' },
  { id: 'Puck', label: 'Puck (Upbeat & Friendly)' },
  { id: 'Charon', label: 'Charon (Calm & Executive)' },
  { id: 'Fenrir', label: 'Fenrir (Grounded & Steady)' },
  { id: 'Zephyr', label: 'Zephyr (Bright & Crisp)' },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  profile,
  subscription,
  transactions,
  capabilities,
  focusSubscription,
  onClearFocusSubscription,
  onUpdateSettings,
  onActivatePaidPlan,
  onUpdateSubscription,
  onSignOut,
  onDeleteAccount,
  onDevicesCountChange,
  onReplayWalkthrough,
  supportTickets = [],
  onSupportTicketsUpdated,
  focusSupport,
  onClearFocusSupport,
}) => {
  const [categoryMode, setCategoryMode] = useState<CategoryMode>(profile.categoryMode);
  const [voiceBriefingEnabled, setVoiceBriefingEnabled] = useState(profile.voiceBriefingEnabled);
  const [voiceName, setVoiceName] = useState<VoiceName>(profile.voiceName || 'Kore');
  const [reminderDaysBefore, setReminderDaysBefore] = useState(profile.reminderDaysBefore ?? 2);
  const [timezoneName, setTimezoneName] = useState(
    profile.timezoneName || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  );
  const [autoSendEnabled, setAutoSendEnabled] = useState(profile.autoSendEnabled);
  const [defaultPersonalChannel, setDefaultPersonalChannel] = useState<ChannelType>(
    profile.defaultPersonalChannel || 'whatsapp',
  );
  const [defaultBusinessChannel, setDefaultBusinessChannel] = useState<ChannelType>(
    profile.defaultBusinessChannel || 'email',
  );
  const [webhookUrl, setWebhookUrl] = useState(profile.webhookUrl || '');
  const [supportSubject, setSupportSubject] = useState('');
  const [supportMessage, setSupportMessage] = useState('');
  const [supportSending, setSupportSending] = useState(false);
  const [supportNotice, setSupportNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const supportSectionRef = React.useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (focusSupport && supportSectionRef.current) {
      supportSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      onClearFocusSupport?.();
    }
  }, [focusSupport, onClearFocusSupport]);

  const handleSubmitSupport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supportSubject.trim() || !supportMessage.trim()) return;
    setSupportSending(true);
    setSupportNotice(null);
    try {
      await submitSupportTicket({
        subject: supportSubject.trim(),
        message: supportMessage.trim(),
        displayName: profile.displayName || '',
      });
      setSupportSubject('');
      setSupportMessage('');
      setSupportNotice({
        type: 'ok',
        text: 'Your message has been sent to Sahelz Labs Support. You will get an email and notification bell alert when we reply.',
      });
      await onSupportTicketsUpdated?.();
    } catch (err) {
      setSupportNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to send support message right now.',
      });
    } finally {
      setSupportSending(false);
    }
  };
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleDeleteAccount = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      await onDeleteAccount();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Unable to delete your account.');
      setDeleting(false);
    }
  };

  useEffect(() => {
    if (focusSubscription) {
      const el = document.getElementById('subscription-section');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      onClearFocusSubscription?.();
    }
  }, [focusSubscription, onClearFocusSubscription]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      await onUpdateSettings({
        categoryMode,
        voiceBriefingEnabled,
        voiceName,
        reminderDaysBefore,
        timezoneName,
        autoSendEnabled,
        defaultPersonalChannel,
        defaultBusinessChannel,
        webhookUrl: webhookUrl.trim(),
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Settings</h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage your Google account, active relationship categories, two-day voice reminders,
          automated messaging channels, and subscription plan.
        </p>
      </div>

      {/* Account Information */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {profile.photoURL ? (
            <img
              src={profile.photoURL}
              alt={profile.displayName}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-full object-cover border border-slate-200"
            />
          ) : (
            <div className="w-12 h-12 rounded-full bg-teal-700 text-white flex items-center justify-center font-display font-bold">
              {profile.displayName.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div>
            <p className="text-sm font-semibold text-slate-900">{profile.displayName}</p>
            <p className="text-xs text-slate-500">{profile.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 w-fit cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </section>

      {/* Subscription & Pricing Section */}
      {subscription && (
        <SubscriptionSection
          subscription={subscription}
          transactions={transactions}
          capabilities={capabilities}
          onActivatePaidPlan={onActivatePaidPlan}
          onUpdateSubscription={onUpdateSubscription}
        />
      )}

      {/* Out-of-App Push Notifications & Device Install */}
      <OutOfAppNotificationsCard
        subscribedDevicesCount={capabilities.subscribedDevicesCount}
        onDevicesCountChange={onDevicesCountChange}
      />

      <form onSubmit={handleSave} className="space-y-6 pt-2 border-t border-slate-200">
        {/* Category Mode */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Relationship Workspace Mode
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Personal and Business contacts are always stored in isolated collections.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {(
              [
                ['personal', 'Personal User', 'Friends & Family'],
                ['business', 'Business Owner', 'Customers & Clients'],
                ['both', 'Both Workspaces', 'Strictly Separated'],
              ] as const
            ).map(([id, title, sub]) => (
              <button
                key={id}
                type="button"
                onClick={() => setCategoryMode(id)}
                className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer ${
                  categoryMode === id
                    ? 'border-teal-700 bg-teal-50/40'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <p className="text-xs font-semibold text-slate-900">{title}</p>
                <p className="text-xs text-slate-500 mt-0.5">{sub}</p>
              </button>
            ))}
          </div>
        </section>

        {/* Reminders & Voice Assistant */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Voice Assistant &amp; Reminder Preferences
          </h2>

          <div className="flex items-center justify-between gap-4 py-2">
            <div>
              <p className="text-sm font-medium text-slate-900">
                Verbal welcome briefing on app open
              </p>
              <p className="text-xs text-slate-500">
                Kee Pup reads out your nearest upcoming birthdays and client dates automatically.
              </p>
            </div>
            <input
              type="checkbox"
              checked={voiceBriefingEnabled}
              onChange={(e) => setVoiceBriefingEnabled(e.target.checked)}
              className="w-4 h-4 accent-teal-700 cursor-pointer"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Assistant Voice
              </label>
              <select
                value={voiceName}
                onChange={(e) => setVoiceName(e.target.value as VoiceName)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              >
                {VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Reminder Lead Time (Days Before)
              </label>
              <select
                value={reminderDaysBefore}
                onChange={(e) => setReminderDaysBefore(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg tabular-nums"
              >
                <option value={1}>1 day before</option>
                <option value={2}>2 days before (Recommended)</option>
                <option value={3}>3 days before</option>
                <option value={5}>5 days before</option>
                <option value={7}>7 days before</option>
              </select>
            </div>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Preferred Timezone
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Used for scheduling wishes and daily reminders accurately when you travel.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              value={timezoneName}
              onChange={(e) => setTimezoneName(e.target.value)}
              className="flex-1 min-w-[200px] px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
            >
              {[
                Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
                'UTC',
                'America/New_York',
                'America/Chicago',
                'America/Los_Angeles',
                'Europe/London',
                'Europe/Paris',
                'Africa/Lagos',
                'Africa/Nairobi',
                'Asia/Dubai',
                'Asia/Tokyo',
                'Australia/Sydney',
              ]
                .filter((v, i, a) => v && a.indexOf(v) === i)
                .map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
            </select>
            <button
              type="button"
              onClick={() =>
                setTimezoneName(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')
              }
              className="px-3 py-2 text-xs font-medium text-teal-700 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 cursor-pointer"
            >
              Detect Device
            </button>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Interactive App Tour
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Step-by-step walkthrough of Dashboard, Contacts, AI Agent, Occasions &amp; Triggers.
              </p>
            </div>
            {onReplayWalkthrough && (
              <button
                type="button"
                onClick={onReplayWalkthrough}
                className="px-4 py-2 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 cursor-pointer"
              >
                Replay Walkthrough
              </button>
            )}
          </div>
        </section>

        {/* Messaging & Integrations */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Automated Messaging &amp; Channels
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Configure default delivery channels, approval mode, and optional HTTPS automation
              webhook for Email, SMS, WhatsApp, and Social Media.
            </p>
          </div>

          <div className="flex items-center justify-between gap-4 py-2">
            <div>
              <p className="text-sm font-medium text-slate-900">
                Default to Auto-Send on occasion date
              </p>
              <p className="text-xs text-slate-500">
                When disabled, messages require your manual approval before delivery.
              </p>
            </div>
            <input
              type="checkbox"
              checked={autoSendEnabled}
              onChange={(e) => setAutoSendEnabled(e.target.checked)}
              className="w-4 h-4 accent-teal-700 cursor-pointer"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Default Personal Channel
              </label>
              <select
                value={defaultPersonalChannel}
                onChange={(e) => setDefaultPersonalChannel(e.target.value as ChannelType)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg capitalize"
              >
                <option value="whatsapp">WhatsApp</option>
                <option value="sms">SMS</option>
                <option value="email">Email</option>
                <option value="social">Social Media</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Default Business Channel
              </label>
              <select
                value={defaultBusinessChannel}
                onChange={(e) => setDefaultBusinessChannel(e.target.value as ChannelType)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg capitalize"
              >
                <option value="email">Email</option>
                <option value="sms">SMS</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="social">LinkedIn / Social</option>
              </select>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              HTTPS Automation Webhook URL (optional)
            </label>
            <input
              type="url"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="https://hooks.zapier.com/hooks/catch/..."
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </div>
        </section>

        <div className="flex items-center justify-end gap-3">
          {savedNotice && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-green-700">
              <Check className="w-4 h-4" />
              <span>Preferences saved</span>
            </span>
          )}
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 bg-teal-700 text-white text-xs font-semibold rounded-lg hover:bg-teal-800 transition-colors disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </form>

      <section
        ref={supportSectionRef}
        id="support-center"
        className="bg-white dark:bg-[#09181d] border border-slate-200 dark:border-teal-500/20 rounded-2xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-600 dark:text-teal-300 shrink-0">
              <LifeBuoy className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Contact Sahelz Labs Support
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Need help with billing, reminders, or your account? Replies arrive here, in your Notification Bell, and by email.
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmitSupport} className="space-y-3">
          <input
            type="text"
            value={supportSubject}
            onChange={(e) => setSupportSubject(e.target.value)}
            placeholder="Subject (e.g., Billing question, Contact sync help)"
            maxLength={120}
            className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-teal-500/25 bg-slate-50 dark:bg-[#061014] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-500"
          />
          <textarea
            value={supportMessage}
            onChange={(e) => setSupportMessage(e.target.value)}
            placeholder="Describe how we can help..."
            rows={3}
            maxLength={2000}
            className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-teal-500/25 bg-slate-50 dark:bg-[#061014] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-500"
          />
          {supportNotice && (
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs font-medium border ${
                supportNotice.type === 'ok'
                  ? 'bg-teal-500/10 border-teal-500/30 text-teal-700 dark:text-teal-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
              }`}
            >
              {supportNotice.text}
            </div>
          )}
          <button
            type="submit"
            disabled={supportSending || !supportSubject.trim() || !supportMessage.trim()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl bg-teal-700 dark:bg-teal-500 hover:bg-teal-800 dark:hover:bg-teal-400 text-white dark:text-slate-950 disabled:opacity-50 cursor-pointer transition-all"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{supportSending ? 'Sending...' : 'Send to Support'}</span>
          </button>
        </form>

        {supportTickets.length > 0 && (
          <div className="pt-3 border-t border-slate-200/80 dark:border-teal-500/15 space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Your Support Conversations
            </p>
            {supportTickets.map((t) => (
              <div
                key={t.id}
                className="rounded-xl border border-slate-200/80 dark:border-teal-500/20 bg-slate-50/80 dark:bg-[#061014] p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <MessageSquare className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                    <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {t.subject}
                    </span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                      t.status === 'replied'
                        ? 'bg-teal-500/15 text-teal-600 dark:text-teal-300 border border-teal-500/30'
                        : 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30'
                    }`}
                  >
                    {t.status === 'replied' && !t.userReadReply ? 'New Reply' : t.status}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t.message}
                </p>
                {t.adminReply && (
                  <div className="rounded-lg bg-teal-500/10 border border-teal-500/25 p-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                        Sahelz Labs Support Reply
                      </span>
                      {!t.userReadReply && (
                        <button
                          type="button"
                          onClick={async () => {
                            await markSupportTicketRead(t.id);
                            await onSupportTicketsUpdated?.();
                          }}
                          className="text-[10px] font-semibold text-teal-600 dark:text-teal-300 underline cursor-pointer"
                        >
                          Mark as read
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-slate-800 dark:text-slate-100 whitespace-pre-wrap">
                      {t.adminReply}
                    </p>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="bg-white border border-red-200 rounded-xl p-6">
        <h2 className="text-sm font-semibold text-red-700">Delete account</h2>
        <p className="mt-1 text-xs text-slate-600 leading-relaxed">
          Permanently deletes your profile, contacts, occasions, messages, scheduled triggers and
          subscription records. This cannot be undone.
        </p>
        {deleteError && (
          <p className="mt-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
            {deleteError}
          </p>
        )}
        {!confirmingDelete ? (
          <button
            type="button"
            onClick={() => setConfirmingDelete(true)}
            className="mt-4 px-4 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
          >
            Delete my account
          </button>
        ) : (
          <div className="mt-4 flex items-center gap-3">
            <button
              type="button"
              disabled={deleting}
              onClick={handleDeleteAccount}
              className="px-4 py-2 text-xs font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 disabled:opacity-60 cursor-pointer"
            >
              {deleting ? 'Deleting...' : 'Yes, permanently delete everything'}
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => setConfirmingDelete(false)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-5 text-xs text-slate-500">
        <a href="/onboarding?force=true" className="text-teal-700 font-medium hover:underline">
          Re-run Setup Wizard
        </a>
        <a href="/privacy" target="_blank" rel="noreferrer" className="hover:text-slate-900">
          Privacy Policy
        </a>
        <a href="/terms" target="_blank" rel="noreferrer" className="hover:text-slate-900">
          Terms of Service
        </a>
      </div>
    </div>
  );
};

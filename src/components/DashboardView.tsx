import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  CalendarDays,
  ChevronRight,
  Clock,
  CreditCard,
  Mic,
  Pause,
  Play,
  RefreshCw,
  Sparkles,
  Users,
  Volume2,
  Wand2,
} from 'lucide-react';
import type {
  ActivityLog,
  BusinessContact,
  NavSection,
  OccasionMessage,
  PersonalContact,
  RelationshipInsight,
  ScheduledTrigger,
  SpecialOccasion,
  UserProfile,
  UserSubscription,
} from '../types';
import { fetchRelationshipInsights, fetchVoiceBriefing } from '../services/aiService';
import {
  formatCountdownLabel,
  formatMonthDay,
  formatTimestamp,
  getDaysUntil,
  getPartOfDay,
} from '../utils/dates';
import { getDaysRemaining } from './SubscriptionSection';

interface DashboardViewProps {
  profile: UserProfile;
  personalContacts: PersonalContact[];
  businessContacts: BusinessContact[];
  occasions: SpecialOccasion[];
  messages: OccasionMessage[];
  scheduledTriggers: ScheduledTrigger[];
  subscription: UserSubscription | null;
  activities: ActivityLog[];
  hasAutoPlayedBriefing: boolean;
  onMarkAutoPlayedBriefing: () => void;
  onNavigate: (section: NavSection) => void;
  onOpenAutoTriggers: () => void;
  onOpenSubscription: () => void;
  onToggleTriggerActive: (trigger: ScheduledTrigger) => Promise<void>;
  onOpenComposer: (occasion: SpecialOccasion, existingMessage?: OccasionMessage) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  profile,
  personalContacts,
  businessContacts,
  occasions,
  messages,
  scheduledTriggers,
  subscription,
  activities,
  hasAutoPlayedBriefing,
  onMarkAutoPlayedBriefing,
  onNavigate,
  onOpenAutoTriggers,
  onOpenSubscription,
  onToggleTriggerActive,
  onOpenComposer,
}) => {
  const [briefingScript, setBriefingScript] = useState<string>('');
  const [audioDataUrl, setAudioDataUrl] = useState<string | null>(null);
  const [loadingBriefing, setLoadingBriefing] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [ttsNotice, setTtsNotice] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [insights, setInsights] = useState<RelationshipInsight[]>([]);
  const [loadingInsights, setLoadingInsights] = useState(false);
  const [insightsError, setInsightsError] = useState<string | null>(null);

  const visibleOccasions = occasions
    .filter((o) => {
      if (profile.categoryMode === 'personal') return o.category === 'personal';
      if (profile.categoryMode === 'business') return o.category === 'business';
      return true;
    })
    .map((o) => ({ ...o, daysUntil: getDaysUntil(o.monthDay) }))
    .sort((a, b) => a.daysUntil - b.daysUntil);

  const reminderWindow = profile.reminderDaysBefore ?? 2;
  const twoDayReminders = visibleOccasions.filter((o) => o.daysUntil <= reminderWindow);
  const upcomingTwoWeeks = visibleOccasions.filter((o) => o.daysUntil <= 14);
  const scheduledOrSentCount = messages.filter(
    (m) => m.status === 'scheduled' || m.status === 'approved' || m.status === 'sent',
  ).length;

  const totalContactsCount =
    (profile.categoryMode !== 'business' ? personalContacts.length : 0) +
    (profile.categoryMode !== 'personal' ? businessContacts.length : 0);

  const loadVoiceBriefing = async (autoPlayAfterFetch: boolean) => {
    setLoadingBriefing(true);
    setTtsNotice(null);
    setAutoplayBlocked(false);
    try {
      const summary = upcomingTwoWeeks.slice(0, 6).map((o) => ({
        contactName: o.contactName,
        title: o.title,
        category: o.category,
        daysUntil: o.daysUntil,
      }));
      const res = await fetchVoiceBriefing({
        userName: profile.displayName,
        partOfDay: getPartOfDay(),
        occasionsSummary: summary,
        voiceName: profile.voiceName || 'Kore',
      });
      setBriefingScript(res.script);
      if (res.ttsWarning) {
        setTtsNotice(res.ttsWarning);
      }
      if (res.audioBase64 && res.mimeType) {
        const url = `data:${res.mimeType};base64,${res.audioBase64}`;
        setAudioDataUrl(url);
        if (autoPlayAfterFetch) {
          const audio = new Audio(url);
          audioRef.current = audio;
          audio.onended = () => setIsPlaying(false);
          try {
            await audio.play();
            setIsPlaying(true);
          } catch {
            setAutoplayBlocked(true);
            setIsPlaying(false);
          }
        }
      } else {
        setAudioDataUrl(null);
      }
    } catch (err) {
      setTtsNotice(err instanceof Error ? err.message : 'Voice briefing unavailable.');
    } finally {
      setLoadingBriefing(false);
    }
  };

  useEffect(() => {
    if (!hasAutoPlayedBriefing) {
      onMarkAutoPlayedBriefing();
      if (profile.voiceBriefingEnabled) {
        void loadVoiceBriefing(true);
      } else {
        void loadVoiceBriefing(false);
      }
    }
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const togglePlayBriefing = async () => {
    if (isPlaying && audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
      return;
    }

    if (audioDataUrl) {
      const audio = new Audio(audioDataUrl);
      audioRef.current = audio;
      audio.onended = () => setIsPlaying(false);
      try {
        await audio.play();
        setIsPlaying(true);
        setAutoplayBlocked(false);
      } catch {
        setAutoplayBlocked(true);
      }
      return;
    }

    if (briefingScript && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(briefingScript);
      utter.onend = () => setIsPlaying(false);
      window.speechSynthesis.speak(utter);
      setIsPlaying(true);
    } else {
      await loadVoiceBriefing(true);
    }
  };

  const handleLoadInsights = async () => {
    setLoadingInsights(true);
    setInsightsError(null);
    try {
      const res = await fetchRelationshipInsights({
        personalContacts:
          profile.categoryMode === 'business'
            ? []
            : personalContacts.map((c) => ({
                name: c.name,
                relationship: c.relationship,
                memories: c.memories,
              })),
        businessContacts:
          profile.categoryMode === 'personal'
            ? []
            : businessContacts.map((c) => ({
                name: c.name,
                businessName: c.businessName,
                relationship: c.relationship,
                businessNotes: c.businessNotes,
              })),
        upcomingOccasions: upcomingTwoWeeks.map((o) => ({
          title: o.title,
          category: o.category,
          daysUntil: o.daysUntil,
        })),
      });
      setInsights(res);
    } catch (err) {
      setInsightsError(err instanceof Error ? err.message : 'Unable to generate insights.');
    } finally {
      setLoadingInsights(false);
    }
  };

  const partOfDay = getPartOfDay();
  const subDaysLeft = subscription ? getDaysRemaining(subscription.expiresAtIso) : 30;
  const subNoticeSoon =
    subscription &&
    (subscription.status === 'expired' ||
      subDaysLeft <= (subscription.renewalReminderDaysBefore || 5));

  const armedTriggers = [...scheduledTriggers]
    .filter((t) => t.status === 'scheduled' || t.status === 'paused' || t.status === 'triggered')
    .sort((a, b) => a.scheduledUtcMs - b.scheduledUtcMs);

  const activeArmedCount = armedTriggers.filter((t) => t.isActive).length;

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Hero Greeting + Voice Assistant Card */}
      <section className="aurora-hero relative overflow-hidden rounded-2xl border border-teal-200/80 dark:border-teal-500/25 p-5 sm:p-7 shadow-sm">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 w-56 h-56 rounded-full bg-teal-400/15 dark:bg-teal-400/10 blur-2xl"
        />
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-100/80 dark:bg-teal-500/15 border border-teal-300/60 dark:border-teal-400/25 text-teal-800 dark:text-teal-300 text-[11px] font-semibold">
              <Volume2 className="w-3.5 h-3.5" />
              <span>Voice Briefing · {profile.voiceName}</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              Good {partOfDay},{' '}
              <span className="text-teal-700 dark:text-teal-400">
                {profile.displayName.split(' ')[0]}
              </span>
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {loadingBriefing
                ? 'Preparing your spoken briefing of upcoming birthdays and client milestones...'
                : briefingScript ||
                  `You have ${upcomingTwoWeeks.length} upcoming occasion${upcomingTwoWeeks.length === 1 ? '' : 's'} in the next 14 days and ${twoDayReminders.length} due within ${reminderWindow} days.`}
            </p>
            {autoplayBlocked && (
              <p className="text-xs text-amber-700 dark:text-amber-400">
                Tap Play Briefing to hear your spoken summary.
              </p>
            )}
            {ttsNotice && <p className="text-xs text-slate-500 dark:text-slate-400">{ttsNotice}</p>}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={loadingBriefing}
              onClick={togglePlayBriefing}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-teal-700 dark:bg-teal-500 hover:bg-teal-800 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-xs font-semibold rounded-xl shadow-[0_0_24px_-6px_rgba(20,184,166,0.6)] transition-all active:scale-[0.98] whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{isPlaying ? 'Pause' : 'Play Briefing'}</span>
            </button>

            <button
              type="button"
              disabled={loadingBriefing}
              onClick={() => loadVoiceBriefing(true)}
              aria-label="Refresh voice briefing"
              className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-teal-500/20 text-slate-700 dark:text-slate-200 text-xs font-medium rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('agent')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-slate-900 dark:bg-teal-950/80 border border-transparent dark:border-teal-500/30 text-white dark:text-teal-200 text-xs font-semibold rounded-xl hover:bg-slate-800 dark:hover:bg-teal-900/70 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>AI &amp; Scan</span>
            </button>
          </div>
        </div>
      </section>

      {/* Compact Subscription Strip (only prominent when trial/notice matters, otherwise subtle) */}
      {subscription && (
        <button
          type="button"
          onClick={onOpenSubscription}
          className={`w-full text-left rounded-2xl border px-4 sm:px-5 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
            subNoticeSoon
              ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-teal-600/50'
          }`}
        >
          <div className="flex items-center gap-3 text-xs min-w-0">
            {subNoticeSoon ? (
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            ) : (
              <CreditCard className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
            )}
            <div className="truncate">
              <span className="font-semibold">
                {subscription.plan === 'annual'
                  ? 'Pro Annual'
                  : subscription.plan === 'monthly'
                    ? 'Pro Monthly'
                    : subscription.plan === 'free_trial'
                      ? 'Pro Trial'
                      : 'Free Plan'}
              </span>
              <span className="text-slate-400 mx-1.5">·</span>
              <span className="text-slate-600 dark:text-slate-300 tabular-nums">
                {subDaysLeft > 0
                  ? `${subDaysLeft} day${subDaysLeft === 1 ? '' : 's'} left`
                  : 'Expired'}
              </span>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-400 shrink-0">
            <span>{subscription.plan === 'free_trial' ? 'Plans' : 'Manage'}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </span>
        </button>
      )}

      {/* Tappable KPI Grid (2x2 on mobile, 4 cols on desktop) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => onNavigate('occasions')}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-600/50 rounded-2xl p-4 sm:p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Due in {reminderWindow}d</span>
            <Bell className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="mt-2 font-display text-2xl sm:text-3xl font-bold tabular-nums">
            {twoDayReminders.length}
          </p>
          <p className="mt-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
            {twoDayReminders.length > 0 ? 'Needs your wish' : 'All caught up'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('occasions')}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-600/50 rounded-2xl p-4 sm:p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Next 14 Days</span>
            <CalendarDays className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
          </div>
          <p className="mt-2 font-display text-2xl sm:text-3xl font-bold tabular-nums">
            {upcomingTwoWeeks.length}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">Upcoming dates</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('contacts')}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-600/50 rounded-2xl p-4 sm:p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Relationships</span>
            <Users className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
          </div>
          <p className="mt-2 font-display text-2xl sm:text-3xl font-bold tabular-nums">
            {totalContactsCount}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
            {profile.categoryMode === 'both'
              ? `${personalContacts.length} Personal · ${businessContacts.length} Business`
              : profile.categoryMode === 'personal'
                ? 'Personal'
                : 'Business'}
          </p>
        </button>

        <button
          type="button"
          onClick={onOpenAutoTriggers}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-600/50 rounded-2xl p-4 sm:p-5 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Armed Wishes</span>
            <Clock className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
          </div>
          <p className="mt-2 font-display text-2xl sm:text-3xl font-bold tabular-nums">
            {scheduledOrSentCount + activeArmedCount}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Scheduled &amp; sent
          </p>
        </button>
      </section>

      {/* Priority Reminders */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <h3 className="font-display text-base font-semibold">
              {reminderWindow}-Day Priority Reminders
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('occasions')}
            className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
          >
            Calendar →
          </button>
        </div>

        {twoDayReminders.length === 0 ? (
          <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-slate-600 dark:text-slate-300">
            <p>
              No occasions due in the next {reminderWindow} days. Tell the AI Agent a date or snap
              a photo of your contact list anytime.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('agent')}
              className="px-4 py-2 text-xs font-semibold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open AI Agent
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {twoDayReminders.map((occ) => {
              const existingMsg = messages.find((m) => m.occasionId === occ.id);
              const urgencyColor =
                occ.daysUntil === 0
                  ? 'text-red-700 dark:text-red-400'
                  : 'text-amber-700 dark:text-amber-400';
              return (
                <div
                  key={occ.id}
                  className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className={`font-semibold ${urgencyColor}`}>
                        {formatCountdownLabel(occ.daysUntil)}
                      </span>
                      <span>·</span>
                      <span className="capitalize">{occ.category}</span>
                      <span>·</span>
                      <span className="tabular-nums">{formatMonthDay(occ.monthDay)}</span>
                      {existingMsg && (
                        <>
                          <span>·</span>
                          <span className="text-teal-700 dark:text-teal-400 font-medium capitalize">
                            {existingMsg.status}
                          </span>
                        </>
                      )}
                    </div>
                    <p className="mt-1 text-sm font-semibold">{occ.title}</p>
                    {occ.notes && (
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                        {occ.notes}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenComposer(occ, existingMsg)}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    <span>{existingMsg ? 'Review Message' : 'Craft Wish'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Main Split: Upcoming Radar + Auto-Triggers / Insights / Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
        <div className="lg:col-span-7 space-y-5">
          {/* Next Up on Your Radar */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <h3 className="font-display text-base font-semibold">Next Up on Your Radar</h3>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {visibleOccasions.length} total
              </span>
            </div>

            {visibleOccasions.length === 0 ? (
              <div className="p-7 text-center">
                <p className="text-sm font-semibold">No special occasions yet</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Add a friend, family member, or client to start tracking dates.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('contacts')}
                  className="mt-4 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-xl cursor-pointer"
                >
                  Add First Contact
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {visibleOccasions.slice(0, 6).map((occ) => {
                  const existingMsg = messages.find((m) => m.occasionId === occ.id);
                  return (
                    <div
                      key={occ.id}
                      className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{occ.title}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                          {occ.category === 'personal' ? 'Personal' : 'Business'} · {occ.occasionType} ·{' '}
                          {formatMonthDay(occ.monthDay)} · {formatCountdownLabel(occ.daysUntil)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenComposer(occ, existingMsg)}
                        className="px-3 py-1.5 text-xs font-semibold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 rounded-xl hover:bg-teal-100 dark:hover:bg-teal-900/60 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {existingMsg ? `Edit` : 'Draft'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Scheduled Auto-Triggers */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <h3 className="font-display text-base font-semibold">Scheduled Auto-Triggers</h3>
              </div>
              <button
                type="button"
                onClick={onOpenAutoTriggers}
                className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
              >
                Manage →
              </button>
            </div>

            {armedTriggers.length === 0 ? (
              <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
                <p>No timed auto-triggers armed yet. Pick from 120 templates in the Library.</p>
                <button
                  type="button"
                  onClick={onOpenAutoTriggers}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 rounded-xl whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Schedule Message</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {armedTriggers.slice(0, 4).map((trg) => (
                  <div
                    key={trg.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        <span
                          className={`font-semibold ${
                            trg.status === 'triggered'
                              ? 'text-amber-700 dark:text-amber-400'
                              : trg.isActive
                                ? 'text-teal-700 dark:text-teal-400'
                                : 'text-slate-500'
                          }`}
                        >
                          {trg.status === 'triggered'
                            ? 'Ready'
                            : trg.isActive
                              ? 'Armed'
                              : 'Paused'}
                        </span>
                        <span className="mx-1.5">·</span>
                        <span className="uppercase">{trg.channel}</span>
                        <span className="mx-1.5">·</span>
                        <span className="tabular-nums">
                          {new Intl.DateTimeFormat('en-US', {
                            month: 'short',
                            day: 'numeric',
                            hour: 'numeric',
                            minute: '2-digit',
                          }).format(new Date(trg.scheduledUtcMs || trg.scheduledAtIso))}
                        </span>
                      </p>
                      <p className="text-sm font-medium truncate mt-0.5">
                        {trg.contactName} — {trg.subject}
                      </p>
                    </div>

                    {trg.status !== 'triggered' && (
                      <button
                        type="button"
                        onClick={() => void onToggleTriggerActive(trg)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl cursor-pointer shrink-0"
                      >
                        {trg.isActive ? (
                          <>
                            <Pause className="w-3 h-3" />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3 h-3" />
                            <span>Arm</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="lg:col-span-5 space-y-5">
          {/* AI Relationship Insights */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                <h3 className="font-display text-base font-semibold">AI Follow-Up Ideas</h3>
              </div>
              <button
                type="button"
                disabled={loadingInsights || totalContactsCount === 0}
                onClick={handleLoadInsights}
                className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline disabled:opacity-50 cursor-pointer"
              >
                {loadingInsights ? 'Analyzing...' : insights.length ? 'Refresh' : 'Generate'}
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Actionable outreach ideas tailored to your saved contacts.
            </p>

            {insightsError && (
              <p className="mt-3 text-xs text-red-600 dark:text-red-400">{insightsError}</p>
            )}

            {insights.length > 0 ? (
              <div className="mt-4 space-y-2.5">
                {insights.map((ins, i) => (
                  <div
                    key={i}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800"
                  >
                    <p className="text-[11px] text-teal-700 dark:text-teal-400 font-semibold capitalize">
                      {ins.category} · {ins.contactName}
                    </p>
                    <p className="mt-0.5 text-xs font-semibold">{ins.title}</p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {ins.suggestion}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                {totalContactsCount === 0
                  ? 'Add a contact to unlock AI follow-up ideas.'
                  : 'Tap Generate for tailored prompts based on your contacts.'}
              </p>
            )}
          </section>

          {/* Recent Activity */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-base font-semibold">Recent Activity</h3>
            </div>
            {activities.length === 0 ? (
              <p className="p-5 text-xs text-slate-500 dark:text-slate-400">
                Your recent additions and scheduled wishes will appear here.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {activities.slice(0, 5).map((act) => (
                  <div key={act.id} className="px-5 py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">{act.action}</p>
                      {act.detail && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {act.detail}
                        </p>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                      {formatTimestamp(act.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};

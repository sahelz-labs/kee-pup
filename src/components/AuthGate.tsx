import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  BellRing,
  Briefcase,
  CalendarDays,
  Check,
  Heart,
  Layers,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  UserPlus,
  Volume2,
} from 'lucide-react';
import type {
  CategoryMode,
  ChannelType,
  ContactCategory,
  OccasionType,
  VoiceName,
} from '../types';
import {
  enableOutOfAppPushNotifications,
  getPushDeviceStatus,
} from '../services/pushService';

const COMPANION_MARK_SRC = '/src/assets/images/keepup_companion_mark_1796756545469.jpg';

function useDynamicTheme() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('keepup_landing_theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
    } catch {
      // Ignore storage errors
    }
    const hour = new Date().getHours();
    return hour < 6 || hour >= 19;
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    return () => {
      document.documentElement.classList.remove('dark');
    };
  }, [isDark]);

  const toggle = () => {
    setIsDark((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('keepup_landing_theme', next ? 'dark' : 'light');
      } catch {
        // Ignore
      }
      return next;
    });
  };

  return { isDark, toggle };
}

interface SignInScreenProps {
  onGoogleSignIn: () => Promise<void>;
  signingIn: boolean;
  authError: string | null;
}

export const SignInScreen: React.FC<SignInScreenProps> = ({
  onGoogleSignIn,
  signingIn,
  authError,
}) => {
  const [markImgFailed, setMarkImgFailed] = useState(false);
  const { isDark, toggle } = useDynamicTheme();

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col justify-between p-4 sm:p-6 transition-colors duration-300">
      <div className="w-full max-w-md mx-auto flex items-center justify-between">
        <a
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Kee Pup</span>
        </a>
        <button
          type="button"
          onClick={toggle}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-teal-600/50 transition-colors cursor-pointer"
        >
          {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-teal-700" />}
        </button>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="w-full max-w-md mx-auto my-auto py-8"
      >
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-7 sm:p-8 shadow-sm">
          <div className="flex items-center gap-3">
            {!markImgFailed ? (
              <img
                src={COMPANION_MARK_SRC}
                alt="Kee Pup emblem"
                referrerPolicy="no-referrer"
                onError={() => setMarkImgFailed(true)}
                className="w-11 h-11 rounded-xl object-cover border border-slate-200 dark:border-slate-800"
              />
            ) : (
              <div className="w-11 h-11 rounded-xl bg-teal-700 text-white flex items-center justify-center font-display font-bold text-sm">
                KP
              </div>
            )}
            <div>
              <span className="font-display text-lg font-bold tracking-tight block">
                Kee Pup
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Personal &amp; Business Relationship Workspace
              </span>
            </div>
          </div>

          <h1 className="mt-6 font-display text-2xl font-bold">
            Sign in to continue
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Use your Google account to unlock your private workspace, AI assistant, and 30-day
            free trial.
          </p>

          <button
            type="button"
            onClick={onGoogleSignIn}
            disabled={signingIn}
            className="mt-6 w-full inline-flex items-center justify-center gap-2.5 px-5 py-3.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-xl transition-all active:scale-[0.99] disabled:opacity-60 cursor-pointer"
          >
            <span>{signingIn ? 'Connecting to Google...' : 'Continue with Google'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          {authError && (
            <div className="mt-4 p-3.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 leading-relaxed">
              {authError}
            </div>
          )}

          <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
              <span>Private per-user database · Personal &amp; Business isolation</span>
            </div>
            <p className="text-[11px] pl-6">
              By continuing, you agree to our{' '}
              <a href="/terms" className="underline hover:text-slate-800 dark:hover:text-slate-200">
                Terms
              </a>{' '}
              and{' '}
              <a href="/privacy" className="underline hover:text-slate-800 dark:hover:text-slate-200">
                Privacy Policy
              </a>
              .
            </p>
          </div>
        </div>
      </motion.div>

      <div className="text-center text-[11px] text-slate-400 dark:text-slate-500">
        Kee Pup · Web &amp; Android Sync
      </div>
    </div>
  );
};

export interface OnboardingResult {
  categoryMode: Exclude<CategoryMode, 'unset'>;
  reminderDaysBefore: number;
  voiceBriefingEnabled: boolean;
  voiceName: VoiceName;
  defaultPersonalChannel: ChannelType;
  defaultBusinessChannel: ChannelType;
  firstContact?: {
    category: ContactCategory;
    name: string;
    businessName: string;
    relationship: string;
    importantDate: string;
    occasionType: OccasionType;
  };
}

interface CategoryOnboardingProps {
  userName: string;
  onCompleteOnboarding: (result: OnboardingResult) => Promise<void>;
  saving: boolean;
}

const VOICE_OPTIONS: { id: VoiceName; label: string; vibe: string }[] = [
  { id: 'Kore', label: 'Kore', vibe: 'Warm & Clear' },
  { id: 'Puck', label: 'Puck', vibe: 'Upbeat & Friendly' },
  { id: 'Charon', label: 'Charon', vibe: 'Calm & Executive' },
  { id: 'Fenrir', label: 'Fenrir', vibe: 'Grounded & Steady' },
  { id: 'Zephyr', label: 'Zephyr', vibe: 'Bright & Crisp' },
];

const CHANNEL_OPTIONS: { id: ChannelType; label: string }[] = [
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'sms', label: 'SMS' },
  { id: 'email', label: 'Email' },
  { id: 'social', label: 'Social' },
];

export const CategoryOnboarding: React.FC<CategoryOnboardingProps> = ({
  userName,
  onCompleteOnboarding,
  saving,
}) => {
  const { isDark, toggle } = useDynamicTheme();
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Workspace mode
  const [categoryMode, setCategoryMode] = useState<Exclude<CategoryMode, 'unset'>>('both');

  // Step 2: Reminders, Channels, Voice, Push
  const [reminderDaysBefore, setReminderDaysBefore] = useState<number>(2);
  const [defaultPersonalChannel, setDefaultPersonalChannel] = useState<ChannelType>('whatsapp');
  const [defaultBusinessChannel, setDefaultBusinessChannel] = useState<ChannelType>('email');
  const [voiceBriefingEnabled, setVoiceBriefingEnabled] = useState<boolean>(true);
  const [voiceName, setVoiceName] = useState<VoiceName>('Kore');
  const [pushSupported, setPushSupported] = useState<boolean>(false);
  const [pushEnabled, setPushEnabled] = useState<boolean>(false);
  const [pushBusy, setPushBusy] = useState<boolean>(false);
  const [pushHint, setPushHint] = useState<string | null>(null);

  // Step 3: Optional first contact
  const [firstCategory, setFirstCategory] = useState<ContactCategory>('personal');
  const [firstName, setFirstName] = useState('');
  const [firstBusinessName, setFirstBusinessName] = useState('');
  const [firstRelationship, setFirstRelationship] = useState('Friend');
  const [firstMonth, setFirstMonth] = useState('12');
  const [firstDay, setFirstDay] = useState('25');
  const [firstOccasionType, setFirstOccasionType] = useState<OccasionType>('Birthday');
  const [onboardingError, setOnboardingError] = useState<string | null>(null);

  useEffect(() => {
    void getPushDeviceStatus().then((status) => {
      setPushSupported(status.supported);
      setPushEnabled(status.subscribedOnThisDevice);
    });
  }, []);

  useEffect(() => {
    if (categoryMode === 'business') {
      setFirstCategory('business');
      setFirstRelationship('Client');
    } else if (categoryMode === 'personal') {
      setFirstCategory('personal');
      setFirstRelationship('Friend');
    }
  }, [categoryMode]);

  const handleEnablePush = async () => {
    setPushBusy(true);
    setPushHint(null);
    try {
      await enableOutOfAppPushNotifications();
      setPushEnabled(true);
      setPushHint('Push reminders enabled on this device.');
    } catch (err) {
      setPushHint(err instanceof Error ? err.message : 'Push permission skipped.');
    } finally {
      setPushBusy(false);
    }
  };

  const handleFinish = async (includeFirstContact: boolean) => {
    setOnboardingError(null);
    try {
      const cleanName = firstName.trim();
      const monthDay = `${firstMonth.padStart(2, '0')}-${firstDay.padStart(2, '0')}`;
      await onCompleteOnboarding({
        categoryMode,
        reminderDaysBefore,
        voiceBriefingEnabled,
        voiceName,
        defaultPersonalChannel,
        defaultBusinessChannel,
        firstContact:
          includeFirstContact && cleanName
            ? {
                category: firstCategory,
                name: cleanName,
                businessName: firstBusinessName.trim(),
                relationship:
                  firstRelationship.trim() ||
                  (firstCategory === 'personal' ? 'Friend' : 'Client'),
                importantDate: monthDay,
                occasionType: firstOccasionType,
              }
            : undefined,
      });
    } catch (err) {
      setOnboardingError(
        err instanceof Error ? err.message : 'Unable to save setup. Please try again.',
      );
    }
  };

  const workspaceOptions: {
    id: Exclude<CategoryMode, 'unset'>;
    title: string;
    subtitle: string;
    detail: string;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'personal',
      title: 'Personal',
      subtitle: 'Friends & Family',
      detail: 'Birthdays, anniversaries, gift ideas, shared memories, and warm personal notes.',
      icon: <Heart className="w-5 h-5 text-teal-700 dark:text-teal-400" />,
    },
    {
      id: 'business',
      title: 'Business',
      subtitle: 'Customers & Clients',
      detail: 'Client milestones, account notes, and polished customer-oriented outreach.',
      icon: <Briefcase className="w-5 h-5 text-teal-700 dark:text-teal-400" />,
    },
    {
      id: 'both',
      title: 'Both Workspaces',
      subtitle: 'Strictly Separated',
      detail: 'Keep loved ones and business clients in completely separate tables under one roof.',
      icon: <Layers className="w-5 h-5 text-teal-700 dark:text-teal-400" />,
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col justify-center p-4 sm:p-6 transition-colors duration-300">
      <div className="max-w-3xl w-full mx-auto">
        {/* Top Progress Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <span className="font-display font-bold text-base">Kee Pup Setup</span>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300 font-semibold">
              Step {step} of 3
            </span>
          </div>
          <button
            type="button"
            onClick={toggle}
            aria-label="Toggle color theme"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-teal-700" />}
          </button>
        </div>

        {/* Progress Bar */}
        <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden mb-5">
          <div
            className="h-full bg-teal-700 dark:bg-teal-500 transition-all duration-300 rounded-full"
            style={{ width: `${(step / 3) * 100}%` }}
          />
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 lg:p-10 shadow-sm">
          <AnimatePresence mode="wait">
            {step === 1 && (
              <motion.div
                key="step-1"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={{ duration: 0.22 }}
              >
                <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                  Welcome, {userName}
                </p>
                <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold">
                  How will you use Kee Pup?
                </h1>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Personal and Business contacts are stored in separate tables and never mix. You
                  can change this anytime in Settings.
                </p>

                <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
                  {workspaceOptions.map((opt) => {
                    const active = categoryMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setCategoryMode(opt.id)}
                        className={`text-left p-5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                          active
                            ? 'border-teal-700 dark:border-teal-500 bg-teal-50/50 dark:bg-teal-950/40 shadow-xs'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/50 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                              {opt.icon}
                            </div>
                            {active && (
                              <span className="w-5 h-5 rounded-full bg-teal-700 text-white flex items-center justify-center">
                                <Check className="w-3.5 h-3.5" />
                              </span>
                            )}
                          </div>
                          <h2 className="mt-4 font-display text-base font-semibold">{opt.title}</h2>
                          <p className="text-xs font-medium text-teal-700 dark:text-teal-400 mt-0.5">
                            {opt.subtitle}
                          </p>
                          <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            {opt.detail}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-8 pt-5 border-t border-slate-200 dark:border-slate-800 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                  >
                    <span>Continue</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div
                key="step-2"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={{ duration: 0.22 }}
                className="space-y-6"
              >
                <div>
                  <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                    Reminders &amp; Assistant
                  </p>
                  <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold">
                    Tune how Kee Pup keeps you ahead
                  </h1>
                </div>

                {/* Reminder Lead Time */}
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <CalendarDays className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                    <span>Remind me ahead of special dates</span>
                  </label>
                  <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {[1, 2, 3, 7].map((days) => (
                      <button
                        key={days}
                        type="button"
                        onClick={() => setReminderDaysBefore(days)}
                        className={`py-2.5 px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                          reminderDaysBefore === days
                            ? 'border-teal-700 dark:border-teal-500 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300'
                            : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {days === 1 ? '1 day before' : `${days} days before`}
                        {days === 2 && ' · Ideal'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Default Channels */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {categoryMode !== 'business' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
                        Default Personal Channel
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {CHANNEL_OPTIONS.map((ch) => (
                          <button
                            key={ch.id}
                            type="button"
                            onClick={() => setDefaultPersonalChannel(ch.id)}
                            className={`py-2 px-3 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                              defaultPersonalChannel === ch.id
                                ? 'border-teal-700 dark:border-teal-500 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300'
                                : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {ch.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {categoryMode !== 'personal' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
                        Default Business Channel
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {CHANNEL_OPTIONS.map((ch) => (
                          <button
                            key={ch.id}
                            type="button"
                            onClick={() => setDefaultBusinessChannel(ch.id)}
                            className={`py-2 px-3 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                              defaultBusinessChannel === ch.id
                                ? 'border-teal-700 dark:border-teal-500 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300'
                                : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {ch.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Voice Briefing + Push */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                        <Volume2 className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                        Daily Voice Briefing
                      </span>
                      <button
                        type="button"
                        onClick={() => setVoiceBriefingEnabled((v) => !v)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                          voiceBriefingEnabled
                            ? 'bg-teal-700 text-white'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {voiceBriefingEnabled ? 'On' : 'Off'}
                      </button>
                    </div>
                    {voiceBriefingEnabled && (
                      <select
                        value={voiceName}
                        onChange={(e) => setVoiceName(e.target.value as VoiceName)}
                        className="mt-3 w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      >
                        {VOICE_OPTIONS.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label} — {v.vibe}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex flex-col justify-between">
                    <div>
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                        <BellRing className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                        Out-of-App Notifications
                      </span>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        Get birthday &amp; milestone alerts even when Kee Pup is closed.
                      </p>
                    </div>
                    {pushSupported ? (
                      <button
                        type="button"
                        disabled={pushBusy || pushEnabled}
                        onClick={handleEnablePush}
                        className="mt-3 w-full py-2 px-3 rounded-lg text-xs font-semibold border border-teal-700/40 dark:border-teal-500/40 text-teal-800 dark:text-teal-300 bg-white dark:bg-slate-900 hover:bg-teal-50 dark:hover:bg-teal-950/50 disabled:opacity-60 cursor-pointer"
                      >
                        {pushEnabled
                          ? 'Push Enabled ✓'
                          : pushBusy
                            ? 'Enabling...'
                            : 'Enable Push Alerts'}
                      </button>
                    ) : (
                      <p className="mt-3 text-[11px] text-slate-400">
                        You can enable push anytime in Settings.
                      </p>
                    )}
                    {pushHint && (
                      <p className="mt-1.5 text-[11px] text-teal-700 dark:text-teal-400">
                        {pushHint}
                      </p>
                    )}
                  </div>
                </div>

                <div className="pt-5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                  >
                    <span>Continue</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            )}

            {step === 3 && (
              <motion.div
                key="step-3"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={{ duration: 0.22 }}
                className="space-y-5"
              >
                <div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400">
                    <Sparkles className="w-3.5 h-3.5" />
                    Quick Start (Optional)
                  </span>
                  <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold">
                    Add your first person or client
                  </h1>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                    Save one important date right now so your dashboard is ready—or skip and use the
                    AI Agent or Camera Scanner inside.
                  </p>
                </div>

                {categoryMode === 'both' && (
                  <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        setFirstCategory('personal');
                        setFirstRelationship('Friend');
                      }}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        firstCategory === 'personal'
                          ? 'bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-300 shadow-xs'
                          : 'text-slate-500'
                      }`}
                    >
                      Personal
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFirstCategory('business');
                        setFirstRelationship('Client');
                      }}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        firstCategory === 'business'
                          ? 'bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-300 shadow-xs'
                          : 'text-slate-500'
                      }`}
                    >
                      Business
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder={firstCategory === 'personal' ? 'e.g. Maya Lin' : 'e.g. Daniel Okafor'}
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                  </div>

                  {firstCategory === 'business' ? (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Company / Business Name
                      </label>
                      <input
                        type="text"
                        value={firstBusinessName}
                        onChange={(e) => setFirstBusinessName(e.target.value)}
                        placeholder="e.g. Apex Studio"
                        className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Relationship
                      </label>
                      <input
                        type="text"
                        value={firstRelationship}
                        onChange={(e) => setFirstRelationship(e.target.value)}
                        placeholder="Friend, Sister, Partner..."
                        className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Occasion Type
                    </label>
                    <select
                      value={firstOccasionType}
                      onChange={(e) => setFirstOccasionType(e.target.value as OccasionType)}
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    >
                      <option value="Birthday">Birthday</option>
                      <option value="Anniversary">Anniversary</option>
                      <option value="Wedding">Wedding</option>
                      <option value="Customer Milestone">Customer Milestone</option>
                      <option value="Promotion">Promotion</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Important Date (Month / Day)
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={firstMonth}
                        onChange={(e) => setFirstMonth(e.target.value)}
                        className="px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      >
                        {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map(
                          (m) => (
                            <option key={m} value={m}>
                              Month {m}
                            </option>
                          ),
                        )}
                      </select>
                      <select
                        value={firstDay}
                        onChange={(e) => setFirstDay(e.target.value)}
                        className="px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                      >
                        {Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0')).map(
                          (d) => (
                            <option key={d} value={d}>
                              Day {d}
                            </option>
                          ),
                        )}
                      </select>
                    </div>
                  </div>
                </div>

                {onboardingError && (
                  <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                    {onboardingError}
                  </div>
                )}

                <div className="pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back</span>
                  </button>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleFinish(false)}
                      className="px-4 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                    >
                      Skip for now
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleFinish(Boolean(firstName.trim()))}
                      className="inline-flex items-center gap-2 px-6 py-3 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-xl transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      {firstName.trim() ? (
                        <UserPlus className="w-4 h-4" />
                      ) : (
                        <ArrowRight className="w-4 h-4" />
                      )}
                      <span>
                        {saving
                          ? 'Setting up...'
                          : firstName.trim()
                            ? 'Save & Enter Kee Pup'
                            : 'Enter Kee Pup'}
                      </span>
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};

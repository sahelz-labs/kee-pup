import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  LayoutDashboard,
  MessageSquareText,
  Settings,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type { NavSection } from '../types';

interface WalkthroughStep {
  section: NavSection;
  title: string;
  subtitle: string;
  description: string;
  tip: string;
  icon: React.ReactNode;
}

const STEPS: WalkthroughStep[] = [
  {
    section: 'dashboard',
    title: 'Welcome to Your Dashboard',
    subtitle: 'Step 1 of 6 · Daily Overview',
    description:
      'See upcoming birthdays, client milestones, and your Daily Voice Briefing in one place. Priority 2-day reminders appear automatically at the top.',
    tip: 'Pro users can play spoken daily briefings in 5 AI voices.',
    icon: <LayoutDashboard className="w-5 h-5 text-teal-600 dark:text-teal-400" />,
  },
  {
    section: 'contacts',
    title: 'Separate Personal & Business Tables',
    subtitle: 'Step 2 of 6 · People & Contacts',
    description:
      'Keep friends & family strictly separate from customers & clients. Add contacts manually, import CSV/.vcf spreadsheets, or export anytime.',
    tip: 'Free includes up to your admin-configured free contact quota; Pro unlocks unlimited contacts.',
    icon: <Users className="w-5 h-5 text-teal-600 dark:text-teal-400" />,
  },
  {
    section: 'agent',
    title: 'AI Agent & Camera List Scanner',
    subtitle: 'Step 3 of 6 · Smart Capture',
    description:
      'Type naturally, record a voice note, or snap a photo of a handwritten notebook or business card—Kee Pup extracts names, dates, and notes automatically.',
    tip: 'Included in the 7-day Pro Trial & paid plans.',
    icon: <Sparkles className="w-5 h-5 text-teal-600 dark:text-teal-400" />,
  },
  {
    section: 'occasions',
    title: 'Special Occasions Radar',
    subtitle: 'Step 4 of 6 · Calendar & Reminders',
    description:
      'Track every birthday, anniversary, and client renewal. Click any occasion to draft a heartfelt or executive message in seconds.',
    tip: 'Enable Push Notifications in Settings to get alerted even when closed.',
    icon: <CalendarDays className="w-5 h-5 text-teal-600 dark:text-teal-400" />,
  },
  {
    section: 'messages',
    title: '120 Templates & Annual Auto-Triggers',
    subtitle: 'Step 5 of 6 · Special Messages',
    description:
      'Browse 120 curated templates or schedule wishes to auto-send via Resend Email or HTTPS Webhooks—with an option to repeat every year automatically.',
    tip: 'Toggle "Repeat every year" on birthdays & anniversaries!',
    icon: <MessageSquareText className="w-5 h-5 text-teal-600 dark:text-teal-400" />,
  },
  {
    section: 'settings',
    title: 'Settings, Timezone & Pro Trial',
    subtitle: 'Step 6 of 6 · You Are Ready',
    description:
      'Set your preferred timezone, connect push notifications, redeem promo codes, or start your card-verified Pro Trial anytime.',
    tip: 'You can replay this interactive walkthrough anytime from Settings.',
    icon: <Settings className="w-5 h-5 text-teal-600 dark:text-teal-400" />,
  },
];

interface InteractiveWalkthroughProps {
  open: boolean;
  onNavigate: (section: NavSection) => void;
  onClose: () => void;
}

export const InteractiveWalkthrough: React.FC<InteractiveWalkthroughProps> = ({
  open,
  onNavigate,
  onClose,
}) => {
  const [stepIdx, setStepIdx] = useState(0);

  if (!open) return null;

  const step = STEPS[stepIdx];
  const isLast = stepIdx === STEPS.length - 1;

  const goTo = (nextIdx: number) => {
    setStepIdx(nextIdx);
    onNavigate(STEPS[nextIdx].section);
  };

  return (
    <div className="fixed inset-x-0 bottom-20 md:bottom-6 z-50 px-4 flex justify-center pointer-events-none">
      <div className="pointer-events-auto w-full max-w-md rounded-2xl border border-teal-500/40 bg-white/95 dark:bg-[#071920]/95 backdrop-blur-xl shadow-2xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center shrink-0">
              {step.icon}
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                {step.subtitle}
              </p>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {step.title}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close walkthrough"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          {step.description}
        </p>

        <div className="px-3 py-2 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/70 dark:border-teal-500/30 text-[11px] text-teal-900 dark:text-teal-200">
          <strong>Tip:</strong> {step.tip}
        </div>

        {/* Step dots */}
        <div className="flex items-center justify-center gap-1.5">
          {STEPS.map((s, idx) => (
            <button
              key={s.section}
              type="button"
              onClick={() => goTo(idx)}
              aria-label={`Go to ${s.title}`}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                idx === stepIdx
                  ? 'w-6 bg-teal-600 dark:bg-teal-400'
                  : 'w-2 bg-slate-300 dark:bg-slate-700'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            Skip Tour
          </button>

          <div className="flex items-center gap-2">
            {stepIdx > 0 && (
              <button
                type="button"
                onClick={() => goTo(stepIdx - 1)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isLast) {
                  onClose();
                } else {
                  goTo(stepIdx + 1);
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
            >
              {isLast ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Finish Tour</span>
                </>
              ) : (
                <>
                  <span>Next</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

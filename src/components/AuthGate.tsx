import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Briefcase, Check, Heart, Layers, ShieldCheck } from 'lucide-react';
import type { CategoryMode } from '../types';

const COMPANION_MARK_SRC = '/src/assets/images/keepup_companion_mark_1796756545469.jpg';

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

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md">
        <a
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 mb-5 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Kee Pup home</span>
        </a>

        <div className="bg-white border border-slate-200 rounded-2xl p-7 sm:p-8 shadow-sm">
          <div className="flex items-center gap-3">
            {!markImgFailed ? (
              <img
                src={COMPANION_MARK_SRC}
                alt="Kee Pup emblem"
                referrerPolicy="no-referrer"
                onError={() => setMarkImgFailed(true)}
                className="w-10 h-10 rounded-xl object-cover border border-slate-200"
              />
            ) : (
              <div className="w-10 h-10 rounded-xl bg-teal-700 text-white flex items-center justify-center font-display font-bold text-sm">
                KP
              </div>
            )}
            <div>
              <span className="font-display text-lg font-bold tracking-tight text-slate-900 block">
                Kee Pup
              </span>
              <span className="text-xs text-slate-500">Relationship Workspace</span>
            </div>
          </div>

          <h1 className="mt-6 font-display text-2xl font-bold text-slate-900">
            Sign in to your workspace
          </h1>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Continue with Google to access your contacts, upcoming occasions, and 30-day free
            trial.
          </p>

          <button
            type="button"
            onClick={onGoogleSignIn}
            disabled={signingIn}
            className="mt-6 w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 bg-teal-700 text-white text-sm font-semibold rounded-xl hover:bg-teal-800 transition-colors disabled:opacity-60 cursor-pointer"
          >
            <span>{signingIn ? 'Connecting to Google...' : 'Continue with Google'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          {authError && (
            <div className="mt-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed">
              {authError}
            </div>
          )}

          <div className="mt-6 pt-5 border-t border-slate-200 flex items-center gap-2 text-xs text-slate-500">
            <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
            <span>Private per-user database · Personal &amp; Business isolation</span>
          </div>
        </div>
      </div>
    </div>
  );
};

interface CategoryOnboardingProps {
  userName: string;
  onSelectCategory: (mode: Exclude<CategoryMode, 'unset'>) => Promise<void>;
  saving: boolean;
}

export const CategoryOnboarding: React.FC<CategoryOnboardingProps> = ({
  userName,
  onSelectCategory,
  saving,
}) => {
  const [selected, setSelected] = useState<Exclude<CategoryMode, 'unset'>>('both');

  const options: {
    id: Exclude<CategoryMode, 'unset'>;
    title: string;
    subtitle: string;
    detail: string;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'personal',
      title: 'Personal User',
      subtitle: 'Friends and Family',
      detail:
        'Track birthdays, weddings, anniversaries, shared memories, gift ideas, and warm heartfelt messages.',
      icon: <Heart className="w-5 h-5 text-teal-700" />,
    },
    {
      id: 'business',
      title: 'Business Owner',
      subtitle: 'Customers and Clients',
      detail:
        'Manage client birthdays, customer milestones, account preferences, and polished customer-oriented outreach.',
      icon: <Briefcase className="w-5 h-5 text-teal-700" />,
    },
    {
      id: 'both',
      title: 'Both Personal & Business',
      subtitle: 'Strictly Separated Workspaces',
      detail:
        'Keep your friends and family completely isolated from your business clients while managing every date in one app.',
      icon: <Layers className="w-5 h-5 text-teal-700" />,
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="max-w-3xl w-full bg-white border border-slate-200 rounded-xl p-8 lg:p-10">
        <p className="text-xs font-medium text-teal-700">Welcome, {userName}</p>
        <h1 className="mt-2 font-display text-2xl lg:text-3xl font-bold text-slate-900">
          How will you use Kee Pup?
        </h1>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          Choose the relationship workspace you want to set up. Personal and Business records are
          always kept in separate databases and never mixed. You can adjust this anytime in
          Settings.
        </p>

        <div className="mt-7 grid grid-cols-1 md:grid-cols-3 gap-4">
          {options.map((opt) => {
            const active = selected === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelected(opt.id)}
                className={`text-left p-5 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between ${
                  active
                    ? 'border-teal-700 bg-teal-50/40'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center">
                      {opt.icon}
                    </div>
                    {active && (
                      <span className="w-5 h-5 rounded-full bg-teal-700 text-white flex items-center justify-center">
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                  <h2 className="mt-4 font-display text-base font-semibold text-slate-900">
                    {opt.title}
                  </h2>
                  <p className="text-xs font-medium text-teal-700 mt-0.5">{opt.subtitle}</p>
                  <p className="mt-2.5 text-xs text-slate-600 leading-relaxed">{opt.detail}</p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="mt-8 pt-6 border-t border-slate-200 flex items-center justify-end">
          <button
            type="button"
            disabled={saving}
            onClick={() => onSelectCategory(selected)}
            className="inline-flex items-center gap-2 px-6 py-2.5 bg-teal-700 text-white text-sm font-semibold rounded-lg hover:bg-teal-800 transition-colors disabled:opacity-60 cursor-pointer"
          >
            <span>{saving ? 'Setting up workspace...' : 'Enter Kee Pup'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

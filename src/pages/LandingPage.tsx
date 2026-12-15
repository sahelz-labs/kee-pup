import React, { useState } from 'react';
import {
  ArrowRight,
  Bell,
  BookOpen,
  Briefcase,
  Camera,
  Check,
  Heart,
  Mic,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Volume2,
} from 'lucide-react';

const HERO_DESK_SRC = '/src/assets/images/keepup_editorial_desk_1796756544867.jpg';
const COMPANION_MARK_SRC = '/src/assets/images/keepup_companion_mark_1796756545469.jpg';

// Set this to the real Google Play listing URL once the Android app is published.
const GOOGLE_PLAY_URL = '';

const FEATURES = [
  {
    icon: <Heart className="w-5 h-5 text-teal-700" />,
    title: 'Personal & Business, never mixed',
    body: 'Friends and family live in one workspace, customers and clients in another. Messages adapt their tone to each.',
  },
  {
    icon: <Bell className="w-5 h-5 text-teal-700" />,
    title: 'Reminders that reach you',
    body: 'Get push notifications before every birthday, anniversary and client milestone, even when the app is closed.',
  },
  {
    icon: <Sparkles className="w-5 h-5 text-teal-700" />,
    title: 'AI-written messages',
    body: 'Personalize from a library of 120 templates or generate something new using the memories you saved.',
  },
  {
    icon: <Camera className="w-5 h-5 text-teal-700" />,
    title: 'Scan a list with your camera',
    body: 'Snap a notebook page or customer roster and Kee Pup extracts every name, date and phone number.',
  },
  {
    icon: <Mic className="w-5 h-5 text-teal-700" />,
    title: 'Speak or type',
    body: 'Record a quick voice note and the assistant files it into the right contact and occasion.',
  },
  {
    icon: <Volume2 className="w-5 h-5 text-teal-700" />,
    title: 'Daily voice briefing',
    body: 'A short spoken summary of who you should reach out to today, in the voice you choose.',
  },
];

const PLANS = [
  {
    name: 'Free Trial',
    price: '$0',
    cadence: '30 days',
    points: ['Everything unlocked', 'No card required'],
    highlight: false,
  },
  {
    name: 'Monthly',
    price: '$1.50',
    cadence: 'per month',
    points: ['Unlimited contacts', 'AI messages & scanning', 'Out-of-app reminders'],
    highlight: false,
  },
  {
    name: 'Annual',
    price: '$12',
    cadence: 'per year',
    points: ['Everything in Monthly', 'Save 33%', 'Best value'],
    highlight: true,
  },
];

const LandingPage: React.FC = () => {
  const [markFailed, setMarkFailed] = useState(false);
  const [heroFailed, setHeroFailed] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="w-full max-w-6xl mx-auto px-6 py-5 flex items-center justify-between gap-6">
        <a href="/" className="flex items-center gap-3 shrink-0">
          {!markFailed ? (
            <img
              src={COMPANION_MARK_SRC}
              alt="Kee Pup"
              onError={() => setMarkFailed(true)}
              className="w-9 h-9 rounded-lg object-cover border border-slate-200"
            />
          ) : (
            <div className="w-9 h-9 rounded-lg bg-teal-700 text-white flex items-center justify-center font-display font-bold text-sm">
              KP
            </div>
          )}
          <span className="font-display text-xl font-bold tracking-tight">Kee Pup</span>
        </a>
        <nav className="hidden sm:flex items-center gap-6 text-sm text-slate-600">
          <a href="#features" className="hover:text-slate-900">Features</a>
          <a href="#pricing" className="hover:text-slate-900">Pricing</a>
        </nav>
        <a
          href="/app"
          className="px-4 py-2 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
        >
          Open Web App
        </a>
      </header>

      <main>
        <section className="w-full max-w-6xl mx-auto px-6 py-10 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6">
            <p className="text-xs font-medium tracking-wide text-teal-700">
              Personal &amp; Business Relationship Assistant
            </p>
            <h1 className="mt-3 font-display text-4xl lg:text-5xl font-bold tracking-tight leading-[1.12]">
              Never miss a milestone for the people who matter most.
            </h1>
            <p className="mt-5 text-base text-slate-600 leading-relaxed max-w-xl">
              Kee Pup remembers birthdays, anniversaries and customer milestones, reminds you ahead
              of time, and helps you write a message that sounds like you.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              <a
                href="/app"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-teal-700 text-white text-sm font-semibold rounded-lg hover:bg-teal-800 transition-colors"
              >
                <span>Start free for 30 days</span>
                <ArrowRight className="w-4 h-4" />
              </a>
              {GOOGLE_PLAY_URL ? (
                <a
                  href={GOOGLE_PLAY_URL}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 border border-slate-300 bg-white text-sm font-semibold rounded-lg hover:border-slate-400 transition-colors"
                >
                  <Smartphone className="w-4 h-4" />
                  <span>Get it on Google Play</span>
                </a>
              ) : (
                <span className="inline-flex items-center justify-center gap-2 px-6 py-3.5 border border-dashed border-slate-300 bg-white text-sm font-semibold text-slate-500 rounded-lg">
                  <Smartphone className="w-4 h-4" />
                  <span>Android app coming soon</span>
                </span>
              )}
            </div>
            <div className="mt-5 flex items-center gap-2 text-xs text-slate-500">
              <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
              <span>Private workspace. Sign in with Google. No card needed to start.</span>
            </div>
          </div>
          <div className="lg:col-span-6">
            <div className="min-h-[320px] rounded-xl overflow-hidden border border-slate-200 bg-white">
              {!heroFailed ? (
                <img
                  src={HERO_DESK_SRC}
                  alt="Handwritten greeting card and relationship journal on a warm oak desk"
                  onError={() => setHeroFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="min-h-[320px] bg-slate-100 flex flex-col items-center justify-center p-10 text-center">
                  <Heart className="w-10 h-10 text-teal-700 mb-3" />
                  <p className="font-display text-lg font-semibold">Thoughtful reminders, zero clutter</p>
                </div>
              )}
            </div>
          </div>
        </section>

        <section id="features" className="w-full max-w-6xl mx-auto px-6 py-12 border-t border-slate-200">
          <h2 className="font-display text-2xl lg:text-3xl font-bold">Built for the way you keep in touch</h2>
          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {FEATURES.map((f) => (
              <div key={f.title} className="bg-white border border-slate-200 rounded-xl p-5">
                <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center">{f.icon}</div>
                <h3 className="mt-4 font-display text-base font-semibold">{f.title}</h3>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="w-full max-w-6xl mx-auto px-6 py-12 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <Heart className="w-5 h-5 text-teal-700" />
            <h3 className="mt-3 font-display text-lg font-semibold">For friends and family</h3>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              Save shared memories and gift ideas, then send something warm that feels personal, not copy-pasted.
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <Briefcase className="w-5 h-5 text-teal-700" />
            <h3 className="mt-3 font-display text-lg font-semibold">For customers and clients</h3>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              Track account notes and milestones, and reach out with polished messages that build loyalty.
            </p>
          </div>
        </section>

        <section id="pricing" className="w-full max-w-6xl mx-auto px-6 py-12 border-t border-slate-200">
          <h2 className="font-display text-2xl lg:text-3xl font-bold">Simple pricing</h2>
          <p className="mt-2 text-sm text-slate-600">Start free. Upgrade only if Kee Pup earns its place.</p>
          <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-5">
            {PLANS.map((plan) => (
              <div
                key={plan.name}
                className={`rounded-xl p-6 border bg-white ${
                  plan.highlight ? 'border-teal-700' : 'border-slate-200'
                }`}
              >
                <p className="text-sm font-semibold text-slate-700">{plan.name}</p>
                <p className="mt-2 font-display text-3xl font-bold">
                  {plan.price}
                  <span className="ml-1.5 text-sm font-medium text-slate-500">{plan.cadence}</span>
                </p>
                <ul className="mt-4 space-y-2">
                  {plan.points.map((p) => (
                    <li key={p} className="flex items-start gap-2 text-sm text-slate-600">
                      <Check className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
                      <span>{p}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="mt-8">
            <a
              href="/app"
              className="inline-flex items-center gap-2 px-6 py-3 bg-teal-700 text-white text-sm font-semibold rounded-lg hover:bg-teal-800 transition-colors"
            >
              <BookOpen className="w-4 h-4" />
              <span>Try Kee Pup free</span>
            </a>
          </div>
        </section>
      </main>

      <footer className="w-full max-w-6xl mx-auto px-6 py-6 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
        <span>&copy; {new Date().getFullYear()} Kee Pup</span>
        <div className="flex items-center gap-5">
          <a href="/privacy" className="hover:text-slate-900">Privacy Policy</a>
          <a href="/terms" className="hover:text-slate-900">Terms of Service</a>
          <a href="/app" className="hover:text-slate-900">Web App</a>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;

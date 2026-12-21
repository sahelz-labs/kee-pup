import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Bell,
  BookOpen,
  Briefcase,
  CalendarDays,
  Camera,
  Check,
  ChevronDown,
  Clock,
  Heart,
  Menu,
  MessageSquareText,
  Mic,
  Moon,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import { trackPageView } from '../services/analyticsService';
import { fetchPublicBillingConfig, type PublicBillingConfig } from '../services/adminService';

const DEFAULT_HERO_STOCK_PHOTO =
  'https://images.unsplash.com/photo-1511632765486-a01980e01a18?auto=format&fit=crop&w=1400&q=80';
const COMPANION_MARK_SRC = '/keepup-logo.jpg';

// Set this to your live Google Play listing URL once published.
const GOOGLE_PLAY_URL = '';

type ThemePreference = 'auto' | 'light' | 'dark';

function isDaytimeNow(): boolean {
  const hour = new Date().getHours();
  return hour >= 6 && hour < 19;
}

const FEATURES = [
  {
    icon: <Heart className="w-5 h-5" />,
    title: 'Personal & Business Isolation',
    body: 'Friends and family live in one private table; customers and clients in another. Never mix tones or contacts.',
    tag: 'Zero overlap',
  },
  {
    icon: <Bell className="w-5 h-5" />,
    title: 'Out-of-App Push Reminders',
    body: 'Get notified days ahead for birthdays, anniversaries, and client renewals—even when your browser or app is closed.',
    tag: '2-day lead time',
  },
  {
    icon: <Sparkles className="w-5 h-5" />,
    title: 'AI Message Personalizer',
    body: 'Pick from 120 curated templates or let AI craft a warm, human note from the memories and preferences you saved.',
    tag: '120 templates',
  },
  {
    icon: <Camera className="w-5 h-5" />,
    title: 'Camera List Scanner',
    body: 'Snap a photo of a handwritten notebook, event roster, or client directory and extract every contact in seconds.',
    tag: 'Vision AI',
  },
  {
    icon: <Mic className="w-5 h-5" />,
    title: 'Voice Notes & Chat Agent',
    body: 'Speak or type naturally. The assistant classifies Personal vs. Business, asks for missing dates, and updates your tables.',
    tag: 'Hands-free',
  },
  {
    icon: <Volume2 className="w-5 h-5" />,
    title: 'Daily Spoken Briefing',
    body: 'Hear a quick morning or evening summary of who needs a thoughtful reach-out today, in your choice of 5 voices.',
    tag: '5 AI voices',
  },
];

const WORKSPACE_MODES = {
  personal: {
    label: 'Personal Mode',
    audience: 'Friends, Partner & Family',
    contactName: 'Maya Lin',
    relation: 'Best Friend · Birthday Dec 22',
    memory: 'Loves matcha lattes, ceramic mugs, and handwritten notes from your Kyoto trip.',
    channel: 'WhatsApp · Scheduled 9:00 AM',
    subject: 'Happy Birthday, Maya!',
    preview:
      'Happy Birthday, Maya! Still smiling about those rainy Kyoto mornings and our hunt for the best matcha in town. Wishing you a year full of calm mornings and great coffee—let’s celebrate soon!',
    tone: 'Warm & Heartfelt',
  },
  business: {
    label: 'Business Mode',
    audience: 'Customers, Clients & Partners',
    contactName: 'Daniel Okafor',
    relation: 'Apex Studio · 2-Year Client Milestone',
    memory: 'Prefers concise morning emails; launched their Q4 product line last month.',
    channel: 'Email · Auto-Trigger Armed',
    subject: 'Two years of building together — thank you, Daniel',
    preview:
      'Hi Daniel, congrats to you and the Apex Studio team on your two-year milestone with us. Thank you for your continued trust—wishing your Q4 launch strong momentum ahead.',
    tone: 'Polished & Appreciative',
  },
} as const;

const PLANS = [
  {
    name: 'Free & 7-Day Pro Trial',
    price: '$0',
    cadence: 'Forever Free',
    description: 'Stay Free up to 5 contacts, or add a card for a 7-day Pro Trial.',
    points: [
      'Free: Up to 5 contacts & manual Calendar wishes',
      'Pro Trial (Card): AI Agent, Camera Scan & Voice',
      'Automated email, webhook & annual triggers',
      'Cancel before day 7 to stay on Free forever',
    ],
    cta: 'Start Free or 7-Day Trial',
    highlight: false,
  },
  {
    name: 'Monthly',
    price: '$1.50',
    cadence: '/ month',
    description: 'Flexible month-to-month access after your trial.',
    points: [
      'Unlimited contacts & special occasions',
      'Scheduled auto-triggers & webhooks',
      'Out-of-app Web & Android push alerts',
      'Cancel anytime in Settings',
    ],
    cta: 'Get started free',
    highlight: false,
  },
  {
    name: 'Annual',
    price: '$12',
    cadence: '/ year',
    description: 'Best value for staying consistent all year round.',
    points: [
      'Everything in Monthly',
      'Save 33% compared to monthly billing',
      'Priority sync across Web & Android',
      'Supports ongoing AI & push infrastructure',
    ],
    cta: 'Start free, save 33%',
    highlight: true,
    badge: 'Save 33%',
  },
];

const FAQS = [
  {
    q: 'If I start on the Web App today, will my data appear on Android?',
    a: 'Yes. Both the Web App and the upcoming Android App share your exact same Google account and real-time Firebase workspace. Every contact, occasion, and scheduled trigger syncs automatically.',
  },
  {
    q: 'Are my personal contacts and business clients kept separate?',
    a: 'Strictly. Personal Contacts and Business Contacts are stored in separate collections with distinct fields and AI tone rules, so a client never receives a casual personal message (or vice versa).',
  },
  {
    q: 'How does the automated day/night theme work?',
    a: 'By default, Kee Pup adapts to your local clock—crisp Light mode during the day (06:00–18:59) and calm Dark mode at night (19:00–05:59). You can override it anytime with the header toggle.',
  },
  {
    q: 'How does the Free Tier vs. Pro Trial work?',
    a: 'You can start on our Free Forever tier with no card required. When you want unlimited contacts, AI Camera Scanning, Voice Briefings, and automated triggers, you can start the Pro Trial (card verified upfront via Flutterwave with an automatic reminder email before billing — cancel anytime).',
  },
];

const LandingPage: React.FC = () => {
  const [themePref, setThemePref] = useState<ThemePreference>(() => {
    try {
      const saved = localStorage.getItem('keepup_landing_theme');
      if (saved === 'light' || saved === 'dark' || saved === 'auto') return saved;
    } catch {
      // Ignore storage errors
    }
    return 'auto';
  });
  const [isDaytime, setIsDaytime] = useState<boolean>(isDaytimeNow);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeDemoMode, setActiveDemoMode] = useState<'personal' | 'business'>('personal');
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const [markFailed, setMarkFailed] = useState(false);
  const [heroFailed, setHeroFailed] = useState(false);
  const [liveConfig, setLiveConfig] = useState<PublicBillingConfig | null>(null);

  // Android waitlist modal state
  const [waitlistOpen, setWaitlistOpen] = useState(false);
  const [waitlistEmail, setWaitlistEmail] = useState('');
  const [waitlistBusy, setWaitlistBusy] = useState(false);
  const [waitlistResult, setWaitlistResult] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const isDark = themePref === 'dark' || (themePref === 'auto' && !isDaytime);

  // Re-evaluate daytime every minute so Auto mode transitions smoothly
  useEffect(() => {
    const id = setInterval(() => setIsDaytime(isDaytimeNow()), 60_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    trackPageView('/');
    void fetchPublicBillingConfig().then((cfg) => {
      if (cfg) setLiveConfig(cfg);
    });
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);
    try {
      localStorage.setItem('keepup_landing_theme', themePref);
    } catch {
      // Ignore storage errors
    }
    return () => {
      root.classList.remove('dark');
    };
  }, [isDark, themePref]);

  const handleToggleTheme = () => {
    setThemePref((prev) => {
      if (prev === 'auto') return isDaytime ? 'dark' : 'light';
      if (prev === 'light') return 'dark';
      return 'light';
    });
  };

  const handleResetAutoTheme = () => {
    setThemePref('auto');
  };

  const handleWaitlistSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWaitlistBusy(true);
    setWaitlistResult(null);
    try {
      const res = await fetch('/api/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: waitlistEmail.trim(), platform: 'android' }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not join waitlist right now.');
      }
      setWaitlistResult({
        type: 'ok',
        text: data.message || 'You are on the list! We will email you at launch.',
      });
      setWaitlistEmail('');
    } catch (err) {
      setWaitlistResult({
        type: 'err',
        text: err instanceof Error ? err.message : 'Something went wrong. Please try again.',
      });
    } finally {
      setWaitlistBusy(false);
    }
  };

  const demo = WORKSPACE_MODES[activeDemoMode];
  const effectiveGooglePlayUrl = liveConfig?.googlePlayUrl?.trim() || GOOGLE_PLAY_URL;
  const effectiveApkUrl = liveConfig?.androidApkUrl?.trim() || '';
  const effectiveApkVersion = liveConfig?.androidApkVersion?.trim() || 'v1.0.0';
  const effectivePlans = liveConfig
    ? [
        {
          name: `Free & ${liveConfig.trialDays}-Day Pro Trial`,
          price: '$0',
          cadence: 'Forever Free',
          description: liveConfig.trialDescription || PLANS[0].description,
          points: liveConfig.trialPoints?.length ? liveConfig.trialPoints : PLANS[0].points,
          cta: `Start Free or ${liveConfig.trialDays}-Day Trial`,
          highlight: false,
        },
        {
          name: liveConfig.monthlyLabel || 'Monthly',
          price: `$${liveConfig.monthlyPriceUsd.toFixed(2)}`,
          cadence: '/ month',
          description: liveConfig.monthlyDescription || PLANS[1].description,
          points: liveConfig.monthlyPoints?.length ? liveConfig.monthlyPoints : PLANS[1].points,
          cta: 'Get started free',
          highlight: false,
        },
        {
          name: liveConfig.annualLabel || 'Annual',
          price: `$${liveConfig.annualPriceUsd.toFixed(2)}`,
          cadence: '/ year',
          description: liveConfig.annualDescription || PLANS[2].description,
          points: liveConfig.annualPoints?.length ? liveConfig.annualPoints : PLANS[2].points,
          cta: 'Start free & save',
          highlight: true,
          badge:
            liveConfig.monthlyPriceUsd > 0
              ? `Save ${Math.max(0, Math.round((1 - liveConfig.annualPriceUsd / (liveConfig.monthlyPriceUsd * 12)) * 100))}%`
              : 'Best Value',
        },
      ]
    : PLANS;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 transition-colors duration-300 overflow-x-hidden">
      {liveConfig?.maintenanceBanner && (
        <div className="w-full bg-teal-700 text-white text-xs font-medium text-center px-4 py-2">
          {liveConfig.maintenanceBanner}
        </div>
      )}
      {/* Sticky Glass Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/85 dark:bg-slate-950/85 backdrop-blur-md transition-colors duration-300">
        <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <a href="/" className="flex items-center gap-2.5 shrink-0">
            {!markFailed ? (
              <img
                src={COMPANION_MARK_SRC}
                alt="Kee Pup"
                onError={() => setMarkFailed(true)}
                className="w-9 h-9 rounded-xl object-cover border border-slate-200 dark:border-slate-800"
              />
            ) : (
              <div className="w-9 h-9 rounded-xl bg-teal-700 text-white flex items-center justify-center font-display font-bold text-sm">
                KP
              </div>
            )}
            <span className="font-display text-xl font-bold tracking-tight">Kee Pup</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#features" className="hover:text-teal-700 dark:hover:text-teal-400 transition-colors">
              Features
            </a>
            <a href="#modes" className="hover:text-teal-700 dark:hover:text-teal-400 transition-colors">
              Personal vs. Business
            </a>
            <a href="#android" className="hover:text-teal-700 dark:hover:text-teal-400 transition-colors">
              Web &amp; Android
            </a>
            <a href="#pricing" className="hover:text-teal-700 dark:hover:text-teal-400 transition-colors">
              Pricing
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={
                themePref === 'auto'
                  ? `Auto (${isDark ? 'Night' : 'Day'}) — tap to switch`
                  : `Manual ${themePref} mode — tap to switch`
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-teal-600/50 transition-colors cursor-pointer text-xs font-medium"
            >
              {isDark ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-teal-700" />
              )}
              <span className="hidden sm:inline">
                {themePref === 'auto' ? (isDark ? 'Night' : 'Day') : isDark ? 'Dark' : 'Light'}
              </span>
            </button>

            {themePref !== 'auto' && (
              <button
                type="button"
                onClick={handleResetAutoTheme}
                title="Return to automatic day/night switching"
                className="hidden sm:inline-flex px-2 py-2 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer"
              >
                Auto
              </button>
            )}

            <a
              href="/app"
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
            >
              <span>Open Web App</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle menu"
              className="md:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="md:hidden overflow-hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            >
              <div className="px-4 py-4 flex flex-col gap-3 text-sm font-medium">
                <a
                  href="#features"
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-1.5 text-slate-700 dark:text-slate-200"
                >
                  Features
                </a>
                <a
                  href="#modes"
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-1.5 text-slate-700 dark:text-slate-200"
                >
                  Personal vs. Business
                </a>
                <a
                  href="#android"
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-1.5 text-slate-700 dark:text-slate-200"
                >
                  Web &amp; Android
                </a>
                <a
                  href="#pricing"
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-1.5 text-slate-700 dark:text-slate-200"
                >
                  Pricing
                </a>
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-col gap-2">
                  <a
                    href="/app"
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-teal-700 text-white font-semibold rounded-lg"
                  >
                    <span>Open Web App</span>
                    <ArrowRight className="w-4 h-4" />
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setWaitlistOpen(true);
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200"
                  >
                    <Smartphone className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                    <span>Get notified for Android</span>
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <main>
        {/* Hero Section */}
        <section className="relative w-full max-w-6xl mx-auto px-4 sm:px-6 pt-10 pb-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
            className="lg:col-span-6"
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/70 text-teal-800 dark:text-teal-300 text-xs font-semibold">
              <Zap className="w-3.5 h-3.5" />
              <span>{liveConfig?.heroBadge || 'Web & Native Android App · By Sahelz Labs'}</span>
            </div>

            <h1 className="mt-4 font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.1]">
              {liveConfig?.heroHeadline || 'Remember. Reach. Stay Close.'}
            </h1>

            <p className="mt-4 sm:mt-5 text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              {liveConfig?.heroSubtitle ||
                'Kee Pup keeps your friends and family completely separate from your business clients, reminds you before every big date (even offline on Android), and writes thoughtful AI wishes that sound like you.'}
            </p>

            {liveConfig?.featureHighlights && liveConfig.featureHighlights.length > 0 && (
              <div className="mt-5 flex flex-wrap gap-2">
                {liveConfig.featureHighlights.slice(0, 6).map((feat) => (
                  <span
                    key={feat}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-teal-500/20 text-[11px] font-medium text-slate-700 dark:text-slate-200"
                  >
                    <Check className="w-3 h-3 text-teal-600 dark:text-teal-400 shrink-0" />
                    {feat}
                  </span>
                ))}
              </div>
            )}

            <div className="mt-7 flex flex-col sm:flex-row gap-3">
              <a
                href="/app"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-xl shadow-sm transition-all active:scale-[0.99]"
              >
                <span>Get Started Free</span>
                <ArrowRight className="w-4 h-4" />
              </a>

              {effectiveGooglePlayUrl ? (
                <a
                  href={effectiveGooglePlayUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold rounded-xl hover:border-teal-600/60 transition-colors"
                >
                  <Smartphone className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                  <span>Get it on Google Play</span>
                </a>
              ) : effectiveApkUrl ? (
                <a
                  href={effectiveApkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  download
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 border border-teal-600/40 dark:border-teal-500/40 bg-white dark:bg-slate-900 text-sm font-semibold rounded-xl hover:border-teal-600 transition-colors"
                >
                  <Smartphone className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                  <span>Download Android App (.apk · {effectiveApkVersion})</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setWaitlistResult(null);
                    setWaitlistOpen(true);
                  }}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold rounded-xl hover:border-teal-600 dark:hover:border-teal-500 transition-colors cursor-pointer"
                >
                  <Smartphone className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                  <span>Get notified for Android</span>
                </button>
              )}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                Private per-user workspace
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                Free forever tier · {liveConfig?.trialDays ?? 7}-day Pro Trial
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                Syncs Web &amp; Android
              </span>
            </div>
          </motion.div>

          {/* Hero Visual + Floating Live Reminder Card */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.08, ease: 'easeOut' }}
            className="lg:col-span-6 relative"
          >
            <div className="rounded-3xl overflow-hidden border border-teal-500/25 bg-[#061419] text-slate-100 shadow-2xl">
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#08222a]">
                {!heroFailed ? (
                  <img
                    src={liveConfig?.heroImageUrl || DEFAULT_HERO_STOCK_PHOTO}
                    alt="Friends and loved ones celebrating a milestone together"
                    onError={() => setHeroFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center">
                    <img src="/keepup-logo.jpg" alt="Kee Pup" className="w-16 h-16 rounded-2xl mb-3" />
                    <p className="font-display text-lg font-bold text-white">Remember. Reach. Stay Close.</p>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#061419] via-[#061419]/30 to-transparent" />
                <div className="absolute top-4 left-4 right-4 flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-950/75 backdrop-blur-md border border-white/15">
                    <img src="/keepup-logo.jpg" alt="Kee Pup" className="w-5 h-5 rounded-md object-cover" />
                    <span className="text-[11px] font-bold text-white">Kee Pup · Web &amp; Android</span>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-teal-500/90 text-slate-950 text-[10px] font-extrabold uppercase tracking-wider">
                    Live Sync
                  </span>
                </div>
              </div>

              <div className="p-5 sm:p-6 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5 space-y-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-teal-300">
                      Personal
                    </p>
                    <p className="text-sm font-bold text-white">Maya’s Birthday</p>
                    <p className="text-[11px] text-slate-400">In 2 days · WhatsApp ready</p>
                  </div>
                  <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5 space-y-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                      Business
                    </p>
                    <p className="text-sm font-bold text-white">Apex Studio</p>
                    <p className="text-[11px] text-slate-400">In 5 days · Email armed</p>
                  </div>
                </div>

                <div className="pt-1 flex items-center justify-between gap-3 text-xs">
                  <span className="text-slate-400">
                    Offline Android Alerts · AI Camera Scan · Voice Briefings
                  </span>
                  <a
                    href="/app"
                    className="font-semibold text-teal-300 hover:text-teal-200 whitespace-nowrap shrink-0"
                  >
                    Open App →
                  </a>
                </div>
              </div>
            </div>
          </motion.div>
        </section>

        {/* Interactive Personal vs Business Switcher */}
        <section
          id="modes"
          className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-12 lg:py-16 border-t border-slate-200 dark:border-slate-800"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="max-w-xl">
              <p className="text-xs font-semibold tracking-wide uppercase text-teal-700 dark:text-teal-400">
                Two Worlds, Strictly Separated
              </p>
              <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold">
                One workspace that adapts to who you’re writing to
              </h2>
              <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300">
                Switch between Personal and Business below to preview how Kee Pup isolates your
                records and tunes every AI draft.
              </p>
            </div>

            <div className="inline-flex p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setActiveDemoMode('personal')}
                className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  activeDemoMode === 'personal'
                    ? 'bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Heart className="w-3.5 h-3.5" />
                <span>Personal</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveDemoMode('business')}
                className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  activeDemoMode === 'business'
                    ? 'bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Briefcase className="w-3.5 h-3.5" />
                <span>Business</span>
              </button>
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={activeDemoMode}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22 }}
              className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-5"
            >
              <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="px-2.5 py-1 rounded-md bg-teal-50 dark:bg-teal-950/70 text-teal-800 dark:text-teal-300 text-xs font-semibold">
                      {demo.label}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">{demo.audience}</span>
                  </div>
                  <h3 className="mt-5 font-display text-xl font-bold">{demo.contactName}</h3>
                  <p className="text-xs font-medium text-teal-700 dark:text-teal-400 mt-0.5">
                    {demo.relation}
                  </p>
                  <div className="mt-4 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Saved Context
                    </p>
                    <p className="mt-1 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      {demo.memory}
                    </p>
                  </div>
                </div>
                <p className="mt-4 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                  {demo.channel}
                </p>
              </div>

              <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                      <MessageSquareText className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                      AI-Drafted Message
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-medium">
                      Tone: {demo.tone}
                    </span>
                  </div>
                  <p className="mt-4 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Subject: <span className="text-slate-900 dark:text-slate-100">{demo.subject}</span>
                  </p>
                  <p className="mt-3 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-relaxed p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
                    “{demo.preview}”
                  </p>
                </div>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Edit, shorten, expand, or schedule in 1 tap
                  </span>
                  <a
                    href="/app"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                  >
                    <span>Try with your own contacts</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </section>

        {/* Bento Features Grid */}
        <section
          id="features"
          className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-12 lg:py-16 border-t border-slate-200 dark:border-slate-800"
        >
          <div className="max-w-xl">
            <p className="text-xs font-semibold tracking-wide uppercase text-teal-700 dark:text-teal-400">
              Everything Built In
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold">
              Built for the way you actually keep in touch
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {FEATURES.map((f, idx) => (
              <motion.div
                key={f.title}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.35, delay: idx * 0.04 }}
                className="group bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-600/50 dark:hover:border-teal-500/50 rounded-2xl p-6 transition-colors"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-400 flex items-center justify-center">
                    {f.icon}
                  </div>
                  <span className="text-[11px] font-mono font-medium text-slate-500 dark:text-slate-400 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                    {f.tag}
                  </span>
                </div>
                <h3 className="mt-4 font-display text-base font-semibold">{f.title}</h3>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {f.body}
                </p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Web App + Android Sync Section */}
        <section
          id="android"
          className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-12 lg:py-16 border-t border-slate-200 dark:border-slate-800"
        >
          <div className="rounded-2xl bg-slate-900 dark:bg-slate-900 text-white border border-slate-800 p-6 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-900/70 border border-teal-700/60 text-teal-300 text-xs font-semibold">
                <Smartphone className="w-3.5 h-3.5" />
                <span>Web App Today · Android App Next</span>
              </span>
              <h2 className="mt-4 font-display text-2xl sm:text-3xl font-bold leading-tight">
                Start on the Web App now. Pick up seamlessly on Android.
              </h2>
              <p className="mt-3 text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
                Your contacts, occasions, and scheduled messages live in one encrypted cloud
                workspace. Install Kee Pup as a web app today, and get notified the moment our
                native Android app lands on Google Play.
              </p>

              <div className="mt-6 flex flex-col sm:flex-row gap-3">
                <a
                  href="/app"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-teal-600 hover:bg-teal-500 text-white text-sm font-semibold rounded-xl transition-colors"
                >
                  <span>Launch Web App</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setWaitlistResult(null);
                    setWaitlistOpen(true);
                  }}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  <Bell className="w-4 h-4 text-teal-400" />
                  <span>Notify me on Android launch</span>
                </button>
              </div>
            </div>

            {/* Clean Mobile Preview Frame */}
            <div className="lg:col-span-5 flex justify-center">
              <div className="w-full max-w-[280px] rounded-[28px] border-4 border-slate-700 bg-slate-950 p-4 shadow-xl">
                <div className="w-14 h-1.5 rounded-full bg-slate-800 mx-auto mb-4" />
                <div className="flex items-center justify-between text-xs text-slate-400 mb-3">
                  <span className="font-display font-bold text-white">Kee Pup</span>
                  <span className="px-2 py-0.5 rounded bg-teal-900/60 text-teal-300 text-[10px]">
                    Synced
                  </span>
                </div>
                <div className="space-y-2.5">
                  <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                    <p className="text-[11px] text-teal-400 font-semibold">Today · Voice Briefing</p>
                    <p className="mt-1 text-xs text-slate-200">
                      “Good morning! You have 2 birthdays coming up in the next 48 hours.”
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-white">Mom’s Birthday</p>
                      <p className="text-[11px] text-slate-400">In 2 days · Personal</p>
                    </div>
                    <span className="px-2 py-1 rounded-lg bg-teal-700 text-[11px] font-semibold text-white">
                      Draft
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-white">Apex Studio</p>
                      <p className="text-[11px] text-slate-400">In 5 days · Business</p>
                    </div>
                    <span className="px-2 py-1 rounded-lg bg-slate-800 text-[11px] font-medium text-slate-300">
                      Armed
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing Section */}
        <section
          id="pricing"
          className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-12 lg:py-16 border-t border-slate-200 dark:border-slate-800"
        >
          <div className="max-w-xl">
            <p className="text-xs font-semibold tracking-wide uppercase text-teal-700 dark:text-teal-400">
              Simple Pricing
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold">
              Start Free Forever — or Try Pro for {liveConfig?.trialDays ?? 7} Days
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300">
              Upgrade only if Kee Pup earns its place in your routine.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-5">
            {effectivePlans.map((plan) => (
              <div
                key={plan.name}
                className={`relative rounded-2xl p-6 border bg-white dark:bg-slate-900 flex flex-col justify-between transition-colors ${
                  plan.highlight
                    ? 'border-teal-700 dark:border-teal-500 shadow-md'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                      {plan.name}
                    </p>
                    {plan.badge && (
                      <span className="px-2.5 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300 text-[11px] font-semibold">
                        {plan.badge}
                      </span>
                    )}
                  </div>
                  <p className="mt-3 font-display text-3xl font-bold tabular-nums">
                    {plan.price}
                    <span className="ml-1.5 text-sm font-medium text-slate-500 dark:text-slate-400">
                      {plan.cadence}
                    </span>
                  </p>
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                    {plan.description}
                  </p>
                  <ul className="mt-5 space-y-2.5">
                    {plan.points.map((p: string) => (
                      <li
                        key={p}
                        className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300"
                      >
                        <Check className="w-4 h-4 text-teal-700 dark:text-teal-400 mt-0.5 shrink-0" />
                        <span>{p}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <a
                  href="/app"
                  className={`mt-6 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                    plan.highlight
                      ? 'bg-teal-700 hover:bg-teal-800 text-white'
                      : 'border border-slate-200 dark:border-slate-700 hover:border-teal-600 text-slate-800 dark:text-slate-100'
                  }`}
                >
                  <BookOpen className="w-4 h-4" />
                  <span>{plan.cta}</span>
                </a>
              </div>
            ))}
          </div>
        </section>

        {/* FAQ Accordion */}
        <section className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-12 border-t border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-2xl font-bold text-center">Questions &amp; Answers</h2>
          <div className="mt-7 space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div
                  key={item.q}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left text-sm font-semibold text-slate-900 dark:text-slate-100 cursor-pointer"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden"
                      >
                        <p className="px-5 pb-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                          {item.a}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
        <span>
          &copy; {new Date().getFullYear()} Kee Pup · A{' '}
          <a
            href="https://sahelzlabs.com"
            target="_blank"
            rel="noreferrer"
            className="underline hover:text-slate-900 dark:hover:text-slate-100"
          >
            Sahelz Labs
          </a>{' '}
          product
        </span>
        <div className="flex items-center gap-5">
          <a href="/privacy" className="hover:text-slate-900 dark:hover:text-slate-100">
            Privacy Policy
          </a>
          <a href="/terms" className="hover:text-slate-900 dark:hover:text-slate-100">
            Terms of Service
          </a>
          <a href="/app" className="hover:text-slate-900 dark:hover:text-slate-100 font-medium">
            Web App
          </a>
        </div>
      </footer>

      {/* Android Early-Access Waitlist Modal */}
      <AnimatePresence>
        {waitlistOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setWaitlistOpen(false)}
          >
            <motion.div
              initial={{ y: 24, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 24, opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-2xl p-6 shadow-xl"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400">
                    <Smartphone className="w-3.5 h-3.5" />
                    Android Early Access
                  </span>
                  <h3 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                    Get notified when Android launches
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setWaitlistOpen(false)}
                  aria-label="Close modal"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Enter your email and we’ll send you the Google Play link as soon as Kee Pup for
                Android goes live.
              </p>

              <form onSubmit={handleWaitlistSubmit} className="mt-4 space-y-3">
                <input
                  type="email"
                  required
                  value={waitlistEmail}
                  onChange={(e) => setWaitlistEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-700"
                />

                {waitlistResult && (
                  <div
                    className={`text-xs rounded-xl p-3 border ${
                      waitlistResult.type === 'ok'
                        ? 'bg-teal-50 dark:bg-teal-950/60 border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-300'
                        : 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
                    }`}
                  >
                    {waitlistResult.text}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={waitlistBusy}
                  className="w-full py-2.5 px-4 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-xl transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {waitlistBusy ? 'Saving...' : 'Notify me at launch'}
                </button>
              </form>

              <p className="mt-4 text-[11px] text-slate-500 dark:text-slate-400 text-center">
                Can’t wait?{' '}
                <a href="/app" className="text-teal-700 dark:text-teal-400 font-semibold underline">
                  Start on the Web App now
                </a>
                —everything syncs automatically.
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default LandingPage;

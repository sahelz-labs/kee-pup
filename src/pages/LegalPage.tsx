import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, FileText, Moon, ShieldCheck, Sun } from 'lucide-react';

const CONTACT_EMAIL = 'sahelzlabs@gmail.com';
const COMPANY_NAME = 'Sahelz Labs';
const COMPANY_URL = 'https://sahelzlabs.com';
const LAST_UPDATED = 'December 2026';
const COMPANION_MARK_SRC = '/src/assets/images/keepup_companion_mark_1796756545469.jpg';

interface LegalPageProps {
  kind: 'privacy' | 'terms';
}

function useDynamicTheme() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('keepup_landing_theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
    } catch {
      // Ignore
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

const Section: React.FC<{ id: string; num: string; title: string; children: React.ReactNode }> = ({
  id,
  num,
  title,
  children,
}) => (
  <section
    id={id}
    className="scroll-mt-24 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7"
  >
    <div className="flex items-center gap-2.5">
      <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300">
        {num}
      </span>
      <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
        {title}
      </h2>
    </div>
    <div className="mt-3 space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
      {children}
    </div>
  </section>
);

const PrivacyContent: React.FC = () => (
  <div className="space-y-4">
    <Section id="overview" num="01" title="Who operates Kee Pup">
      <p>
        Kee Pup is built and operated by{' '}
        <a
          href={COMPANY_URL}
          target="_blank"
          rel="noreferrer"
          className="font-semibold text-teal-700 dark:text-teal-400 underline"
        >
          {COMPANY_NAME}
        </a>
        . This Privacy Policy explains what information we collect when you use the Kee Pup web
        application or Android app, how we use it, and the controls you have over your data.
      </p>
    </Section>

    <Section id="collect" num="02" title="Information we collect">
      <p>
        <strong className="text-slate-900 dark:text-slate-100">Account details:</strong> your
        name, email address, and profile photo provided through Google Sign-In or email/password
        registration.
      </p>
      <p>
        <strong className="text-slate-900 dark:text-slate-100">Workspace content:</strong> contacts
        (strictly separated into Personal and Business tables), important dates, memories, business
        notes, drafted or scheduled messages, and notification preferences.
      </p>
      <p>
        <strong className="text-slate-900 dark:text-slate-100">Phone Contacts &amp; Imports (optional):</strong>{' '}
        on Android, if you choose “Import Phone Contacts”, we read selected names, phone numbers,
        emails, and birthdays from your device strictly to add them to your workspace. On web, you
        may also upload CSV or vCard (.vcf) files.
      </p>
      <p>
        <strong className="text-slate-900 dark:text-slate-100">Optional camera &amp; voice inputs:</strong>{' '}
        photos of contact lists and voice notes you choose to scan or record, processed solely to
        extract contacts, transcribe notes, or generate voice briefings.
      </p>
      <p>
        <strong className="text-slate-900 dark:text-slate-100">Push tokens &amp; usage telemetry:</strong>{' '}
        a push subscription token for devices where you enable reminders, plus basic session and
        page-visit telemetry (visited path, device/browser type, approximate country, and session ID)
        used for reliability and security.
      </p>
      <p>
        <strong className="text-slate-900 dark:text-slate-100">Transactional emails:</strong> we
        use Resend to send account activity emails (new contact confirmations, trial &amp; billing
        receipts, and any scheduled email wishes you configure).
      </p>
      <p>
        <strong className="text-slate-900 dark:text-slate-100">Billing metadata:</strong> web
        payments and card-verified trials are processed by Flutterwave (including tokenized card
        references for auto-renewal) and Android payments by Google Play. {COMPANY_NAME} never
        stores full payment card numbers or CVCs.
      </p>
    </Section>

    <Section id="use" num="03" title="How we use your information">
      <p>
        We use your data strictly to deliver Kee Pup’s features: storing your relationship tables,
        sending upcoming occasion reminders and scheduled triggers, personalizing AI message
        drafts, managing your subscription, and protecting account security. We do not sell your
        personal data or use your contacts for advertising.
      </p>
    </Section>

    <Section id="ai" num="04" title="AI processing & third-party providers">
      <p>
        When you trigger an AI action (chat agent, message personalization, voice briefing, voice
        transcription, or contact list scanning), only the relevant prompt, image, or audio is sent
        to OpenAI’s API to generate your result.
      </p>
      <p>
        Kee Pup relies on trusted infrastructure providers: Google Firebase (authentication and
        database), OpenAI (AI), Flutterwave and Google Play (billing), and, when configured,
        Resend (email delivery) and Twilio (SMS delivery).
      </p>
    </Section>

    <Section id="rights" num="05" title="Your controls & account deletion">
      <p>
        You can edit or delete any contact, occasion, message, or scheduled trigger at any time. You
        can also permanently delete your entire account and all associated Firestore records directly
        from <strong className="text-slate-900 dark:text-slate-100">Settings → Delete account</strong>.
      </p>
    </Section>

    <Section id="contact" num="06" title="Contact Sahelz Labs">
      <p>
        Questions or privacy requests? Reach {COMPANY_NAME} at{' '}
        <a className="text-teal-700 dark:text-teal-400 font-semibold underline" href={`mailto:${CONTACT_EMAIL}`}>
          {CONTACT_EMAIL}
        </a>{' '}
        or visit{' '}
        <a
          href={COMPANY_URL}
          target="_blank"
          rel="noreferrer"
          className="text-teal-700 dark:text-teal-400 font-semibold underline"
        >
          sahelzlabs.com
        </a>
        .
      </p>
    </Section>
  </div>
);

const TermsContent: React.FC = () => (
  <div className="space-y-4">
    <Section id="acceptance" num="01" title="Agreement to these terms">
      <p>
        Kee Pup is a software product of{' '}
        <a
          href={COMPANY_URL}
          target="_blank"
          rel="noreferrer"
          className="font-semibold text-teal-700 dark:text-teal-400 underline"
        >
          {COMPANY_NAME}
        </a>
        . By accessing or using Kee Pup on the web or Android, you agree to these Terms of Service.
      </p>
    </Section>

    <Section id="responsibilities" num="02" title="Your responsibilities">
      <p>
        You are responsible for the accuracy of the contacts and dates you store, and for ensuring
        you have permission to contact recipients via email, SMS, WhatsApp, or social channels. Do
        not use Kee Pup for spam, harassment, or unlawful outreach.
      </p>
    </Section>

    <Section id="billing" num="03" title="Trials, subscriptions & cancellation">
      <p>
        New accounts start on our Free tier with limited contacts and daily AI calls. Starting a
        7-day Pro Trial (or the currently published trial period) requires adding a valid payment
        card via Flutterwave (including a $0.50 verification check); if you do not cancel before the
        trial ends, your selected Monthly or Annual plan is charged automatically. You can cancel
        anytime in Settings and keep access until the end of your current billing cycle.
      </p>
    </Section>

    <Section id="ai-terms" num="04" title="AI-generated drafts">
      <p>
        AI-suggested messages and scanned contact entries may occasionally contain inaccuracies.
        Always review generated content and extracted dates before sending or saving.
      </p>
    </Section>

    <Section id="availability" num="05" title="Service availability & termination">
      <p>
        Kee Pup is provided on an “as-is” and “as-available” basis. Push notifications and external
        message deliveries depend on third-party networks and device settings. You may delete your
        account anytime in Settings; {COMPANY_NAME} may suspend accounts that abuse the platform.
      </p>
    </Section>

    <Section id="contact-terms" num="06" title="Contact">
      <p>
        Support &amp; legal inquiries:{' '}
        <a className="text-teal-700 dark:text-teal-400 font-semibold underline" href={`mailto:${CONTACT_EMAIL}`}>
          {CONTACT_EMAIL}
        </a>{' '}
        ·{' '}
        <a
          href={COMPANY_URL}
          target="_blank"
          rel="noreferrer"
          className="text-teal-700 dark:text-teal-400 font-semibold underline"
        >
          sahelzlabs.com
        </a>
      </p>
    </Section>
  </div>
);

const LegalPage: React.FC<LegalPageProps> = ({ kind }) => {
  const { isDark, toggle } = useDynamicTheme();
  const [markFailed, setMarkFailed] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-300">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/85 dark:bg-slate-950/85 backdrop-blur-md">
        <div className="w-full max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <a href="/" className="flex items-center gap-2.5 shrink-0">
            {!markFailed ? (
              <img
                src={COMPANION_MARK_SRC}
                alt="Kee Pup"
                onError={() => setMarkFailed(true)}
                className="w-8 h-8 rounded-lg object-cover border border-slate-200 dark:border-slate-800"
              />
            ) : (
              <div className="w-8 h-8 rounded-lg bg-teal-700 text-white flex items-center justify-center font-display font-bold text-xs">
                KP
              </div>
            )}
            <span className="font-display text-lg font-bold tracking-tight">Kee Pup</span>
          </a>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggle}
              aria-label="Toggle color theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-teal-700" />}
            </button>
            <a
              href="/app"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg transition-colors"
            >
              <span>Open Web App</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </header>

      <main className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <a
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to home</span>
        </a>

        <div className="mt-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400">
              {kind === 'privacy' ? (
                <ShieldCheck className="w-4 h-4" />
              ) : (
                <FileText className="w-4 h-4" />
              )}
              <span>{COMPANY_NAME} · Kee Pup Legal</span>
            </div>
            <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold">
              {kind === 'privacy' ? 'Privacy Policy' : 'Terms of Service'}
            </h1>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Last updated: {LAST_UPDATED} · Operated by{' '}
              <a
                href={COMPANY_URL}
                target="_blank"
                rel="noreferrer"
                className="underline hover:text-slate-900 dark:hover:text-slate-200"
              >
                {COMPANY_NAME}
              </a>
            </p>
          </div>

          <div className="inline-flex p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 self-start">
            <a
              href="/privacy"
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                kind === 'privacy'
                  ? 'bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Privacy Policy
            </a>
            <a
              href="/terms"
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                kind === 'terms'
                  ? 'bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Terms of Service
            </a>
          </div>
        </div>

        <div className="mt-8">{kind === 'privacy' ? <PrivacyContent /> : <TermsContent />}</div>
      </main>

      <footer className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
        <span>
          &copy; {new Date().getFullYear()} {COMPANY_NAME} · Kee Pup
        </span>
        <div className="flex items-center gap-5">
          <a href={COMPANY_URL} target="_blank" rel="noreferrer" className="hover:text-slate-900 dark:hover:text-slate-200">
            sahelzlabs.com
          </a>
          <a href="/privacy" className="hover:text-slate-900 dark:hover:text-slate-200">
            Privacy
          </a>
          <a href="/terms" className="hover:text-slate-900 dark:hover:text-slate-200">
            Terms
          </a>
        </div>
      </footer>
    </div>
  );
};

export default LegalPage;

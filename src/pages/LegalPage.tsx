import React from 'react';

// TODO: replace with your real support address before publishing.
const CONTACT_EMAIL = 'sahelzlabs@gmail.com';
const LAST_UPDATED = 'December 2026';

interface LegalPageProps {
  kind: 'privacy' | 'terms';
}

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="mt-8">
    <h2 className="font-display text-lg font-semibold text-slate-900">{title}</h2>
    <div className="mt-2 space-y-3 text-sm text-slate-600 leading-relaxed">{children}</div>
  </section>
);

const PrivacyContent: React.FC = () => (
  <>
    <p className="mt-3 text-sm text-slate-600 leading-relaxed">
      Kee Pup helps you remember important dates for the people in your life and write messages for
      them. This policy explains what we collect and how it is used.
    </p>
    <Section title="Information we collect">
      <p>
        <strong>Account:</strong> your name, email address and profile photo from Google Sign-In.
      </p>
      <p>
        <strong>Content you add:</strong> contacts, important dates, notes and memories, messages
        you draft or schedule, and your settings. This may include phone numbers and email addresses
        of other people that you choose to save.
      </p>
      <p>
        <strong>Optional inputs:</strong> photos of contact lists and voice notes you choose to
        scan or record, used only to extract text and contacts.
      </p>
      <p>
        <strong>Notifications:</strong> a push subscription token for each device where you enable
        reminders.
      </p>
      <p>
        <strong>Billing:</strong> payments are handled by Flutterwave (web) or Google Play (Android). We
        do not store full card numbers.
      </p>
    </Section>
    <Section title="How we use it">
      <p>
        To provide reminders and scheduled messages, to generate AI-written drafts, to manage your
        subscription, and to keep the service secure.
      </p>
    </Section>
    <Section title="AI processing">
      <p>
        When you use AI features, the relevant text, images or audio are sent to Google&apos;s
        Gemini API to produce a response. We do not use your content to advertise to you.
      </p>
    </Section>
    <Section title="Service providers">
      <p>
        We use Google Firebase (authentication and database), Google Gemini (AI), Flutterwave and
        Google Play (payments), and, if you enable them, Resend (email) and Twilio (SMS).
      </p>
    </Section>
    <Section title="Your choices and deleting your data">
      <p>
        You can edit or delete any contact, occasion or message at any time. You can permanently
        delete your account and all associated data from Settings in the app.
      </p>
    </Section>
    <Section title="Contact">
      <p>
        Questions about this policy: <a className="text-teal-700 underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
      </p>
    </Section>
  </>
);

const TermsContent: React.FC = () => (
  <>
    <p className="mt-3 text-sm text-slate-600 leading-relaxed">
      By using Kee Pup you agree to these terms.
    </p>
    <Section title="Using the service">
      <p>
        You are responsible for the content you save and for having the right to store the contact
        details of other people. Do not use Kee Pup to send spam, harassment or unlawful messages.
      </p>
    </Section>
    <Section title="Subscriptions">
      <p>
        New accounts receive a 30-day free trial. Paid plans (Monthly and Annual) renew
        automatically unless cancelled. You can cancel at any time and keep access until the end of
        the paid period.
      </p>
    </Section>
    <Section title="AI-generated content">
      <p>
        Drafts are generated automatically and may contain mistakes. Review every message before
        you send it.
      </p>
    </Section>
    <Section title="Availability">
      <p>
        The service is provided as-is without warranty. Reminders and scheduled deliveries depend on
        third-party services and device settings and are not guaranteed.
      </p>
    </Section>
    <Section title="Termination">
      <p>You may delete your account at any time. We may suspend accounts that abuse the service.</p>
    </Section>
    <Section title="Contact">
      <p>
        <a className="text-teal-700 underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
      </p>
    </Section>
  </>
);

const LegalPage: React.FC<LegalPageProps> = ({ kind }) => (
  <div className="min-h-screen bg-slate-50">
    <header className="w-full max-w-3xl mx-auto px-6 py-5 flex items-center justify-between">
      <a href="/" className="font-display text-xl font-bold tracking-tight text-slate-900">
        Kee Pup
      </a>
      <a href="/app" className="text-sm text-teal-700 font-medium">
        Open Web App
      </a>
    </header>
    <main className="w-full max-w-3xl mx-auto px-6 pb-16">
      <h1 className="font-display text-3xl font-bold text-slate-900">
        {kind === 'privacy' ? 'Privacy Policy' : 'Terms of Service'}
      </h1>
      <p className="mt-1 text-xs text-slate-500">Last updated: {LAST_UPDATED}</p>
      {kind === 'privacy' ? <PrivacyContent /> : <TermsContent />}
    </main>
  </div>
);

export default LegalPage;

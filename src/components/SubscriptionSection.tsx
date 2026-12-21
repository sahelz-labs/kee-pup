import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CreditCard,
  Lock,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { PaymentTransaction, UserSubscription } from '../types';
import {
  createFlutterwaveCheckoutSession,
  redeemPromoCode,
  type ServerCapabilities,
  type VerifiedSubscriptionPayment,
} from '../services/automationService';
import { fetchPublicBillingConfig, type PublicBillingConfig } from '../services/adminService';

interface SubscriptionSectionProps {
  subscription: UserSubscription;
  transactions: PaymentTransaction[];
  capabilities: ServerCapabilities;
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
}

function formatReadableDate(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(d);
}

export function getDaysRemaining(expiresAtIso: string): number {
  const exp = new Date(expiresAtIso).getTime();
  if (Number.isNaN(exp)) return 0;
  return Math.ceil((exp - Date.now()) / (24 * 60 * 60 * 1000));
}

export const SubscriptionSection: React.FC<SubscriptionSectionProps> = ({
  subscription,
  transactions,
  capabilities,
  onActivatePaidPlan,
  onUpdateSubscription,
}) => {
  const [checkoutPlan, setCheckoutPlan] = useState<'monthly' | 'annual' | null>(null);
  const [checkoutMode, setCheckoutMode] = useState<'paid' | 'trial'>('paid');
  const [liveConfig, setLiveConfig] = useState<PublicBillingConfig | null>(null);
  const [consentAutoRenew, setConsentAutoRenew] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [updatingPref, setUpdatingPref] = useState(false);
  const [promoCode, setPromoCode] = useState('');
  const [redeemingPromo, setRedeemingPromo] = useState(false);
  const [promoFeedback, setPromoFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  const handleRedeemPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoCode.trim()) return;
    setRedeemingPromo(true);
    setPromoFeedback(null);
    try {
      const res = await redeemPromoCode(promoCode.trim());
      setPromoCode('');
      setPromoFeedback({
        type: 'ok',
        text: `Code ${res.code} redeemed! +${res.bonusDays} bonus days added (valid until ${formatReadableDate(res.expiresAtIso)}).`,
      });
      setTimeout(() => window.location.reload(), 1200);
    } catch (err) {
      setPromoFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not redeem promo code.',
      });
    } finally {
      setRedeemingPromo(false);
    }
  };

  useEffect(() => {
    void fetchPublicBillingConfig().then((cfg) => {
      if (cfg) setLiveConfig(cfg);
    });
  }, []);

  const trialDays = liveConfig?.trialDays ?? 7;
  const maxFreeContacts = liveConfig?.freeLimits?.maxContacts ?? 5;
  const maxFreeAiPerDay = liveConfig?.freeLimits?.maxAiCallsPerDay ?? 3;
  const maxFreeTemplates = liveConfig?.freeLimits?.maxTemplates ?? 10;
  const monthlyPrice = liveConfig?.monthlyPriceUsd ?? 1.5;
  const annualPrice = liveConfig?.annualPriceUsd ?? 12.0;

  const daysRemaining = getDaysRemaining(subscription.expiresAtIso);
  const isExpired = subscription.status === 'expired' || daysRemaining <= 0;
  const noticeWindow = subscription.renewalReminderDaysBefore || 5;
  const periodKey = `${subscription.plan}_${subscription.expiresAtIso.slice(0, 10)}`;
  const showUpcomingNotice =
    subscription.dismissedNoticeForPeriod !== periodKey &&
    (isExpired || daysRemaining <= noticeWindow);

  const openCheckout = (plan: 'monthly' | 'annual', mode: 'paid' | 'trial' = 'paid') => {
    setCheckoutPlan(plan);
    setCheckoutMode(mode);
    setConsentAutoRenew(true);
    setCheckoutError(null);
  };

  const handleFlutterwaveCheckout = async () => {
    if (!checkoutPlan) return;
    setProcessing(true);
    setCheckoutError(null);
    try {
      const session = await createFlutterwaveCheckoutSession({
        plan: checkoutPlan,
        autoRenew: consentAutoRenew,
        mode: checkoutMode,
      });
      if (session.flutterwaveConfigured && session.url) {
        window.location.href = session.url;
        return;
      }
      setCheckoutError(
        'Flutterwave USD checkout is not configured yet. Please ask the administrator to set FLW_SECRET_KEY.',
      );
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : 'Unable to start Flutterwave checkout.',
      );
    } finally {
      setProcessing(false);
    }
  };

  const handleToggleAutoRenew = async () => {
    if (subscription.plan === 'free_trial') return;
    setUpdatingPref(true);
    setStatusMessage(null);
    try {
      const nextAutoRenew = !subscription.autoRenew;
      await onUpdateSubscription({
        autoRenew: nextAutoRenew,
        autoRenewConsentAtIso: nextAutoRenew ? new Date().toISOString() : '',
        ...(nextAutoRenew && subscription.status === 'cancelled' ? { status: 'active' } : {}),
      });
      setStatusMessage(
        nextAutoRenew
          ? 'Automatic renewal enabled with consent recorded.'
          : 'Automatic renewal turned off. Your access remains active until expiration.',
      );
    } finally {
      setUpdatingPref(false);
    }
  };

  const handleCancelSubscription = async () => {
    setUpdatingPref(true);
    setStatusMessage(null);
    try {
      await onUpdateSubscription({
        status: 'cancelled',
        autoRenew: false,
        paymentStatus: 'cancelled',
      });
      setStatusMessage(
        `Subscription cancelled. Auto-renewal is off and access remains until ${formatReadableDate(
          subscription.expiresAtIso,
        )}.`,
      );
    } finally {
      setUpdatingPref(false);
    }
  };

  const monthlyUsd = liveConfig?.monthlyPriceUsd ?? 1.5;
  const annualUsd = liveConfig?.annualPriceUsd ?? 12;

  const planDisplayName =
    subscription.plan === 'annual'
      ? `Annual Plan ($${annualUsd.toFixed(2)} / 1 year)`
      : subscription.plan === 'monthly'
        ? `Monthly Plan ($${monthlyUsd.toFixed(2)} / 1 month)`
        : subscription.plan === 'free_trial'
          ? `${trialDays}-Day Pro Trial ($0)`
          : 'Free Forever Plan ($0)';

  const sortedTransactions = [...transactions].sort((a, b) =>
    b.paidAtIso.localeCompare(a.paidAtIso),
  );

  return (
    <div id="subscription-section" className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900">
          Subscription &amp; Billing
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Stay on our Free tier forever, start a {trialDays}-day Pro Trial (card verified upfront),
          or upgrade to Monthly (${monthlyUsd.toFixed(2)}/mo) or Annual (${annualUsd.toFixed(2)}/yr).
        </p>
      </div>

      {/* Expiration & Renewal Notification Alert */}
      {showUpcomingNotice && (
        <div
          className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            isExpired
              ? 'bg-red-50 border-red-200 text-red-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <div className="text-xs space-y-1">
              <p className="font-semibold">
                {isExpired
                  ? `Your ${planDisplayName} expired on ${formatReadableDate(subscription.expiresAtIso)}`
                  : subscription.plan === 'free_trial'
                    ? `Free Trial expires in ${daysRemaining} day${daysRemaining === 1 ? '' : 's'} (${formatReadableDate(subscription.expiresAtIso)})`
                    : subscription.autoRenew
                      ? `Upcoming auto-renewal in ${daysRemaining} day${daysRemaining === 1 ? '' : 's'} (${formatReadableDate(subscription.expiresAtIso)})`
                      : `Subscription expires in ${daysRemaining} day${daysRemaining === 1 ? '' : 's'} (${formatReadableDate(subscription.expiresAtIso)})`}
              </p>
              <p className="opacity-85">
                {subscription.plan === 'free_trial'
                  ? 'Upgrade to the $12.00 Annual Plan (saves $6/yr over Monthly) before your trial ends to keep uninterrupted scheduling.'
                  : subscription.autoRenew
                    ? `Your saved payment method (${subscription.paymentMethodLabel}) will renew for $${subscription.priceUsd.toFixed(2)}.`
                    : 'Auto-renewal is off. Choose a plan below to renew before access lapses.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {subscription.plan === 'free_trial' && (
              <button
                type="button"
                onClick={() => openCheckout('annual')}
                className="px-3.5 py-1.5 bg-teal-700 text-white text-xs font-semibold rounded-lg hover:bg-teal-800 cursor-pointer"
              >
                Upgrade to Annual ($12)
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                void onUpdateSubscription({ dismissedNoticeForPeriod: periodKey })
              }
              className="px-3 py-1.5 text-xs font-medium bg-white/80 border border-current/20 rounded-lg hover:bg-white cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {statusMessage && (
        <div className="p-4 rounded-xl bg-green-50 border border-green-200 flex items-center justify-between gap-3 text-xs text-green-800">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span className="font-medium">{statusMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Current Subscription Management Card */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <p className="text-xs text-slate-500 uppercase tracking-wide font-semibold">
              Current Subscription
            </p>
            <h3 className="font-display text-lg font-bold text-slate-900 mt-0.5">
              {planDisplayName}
            </h3>
          </div>
          <div className="text-left sm:text-right">
            <span
              className={`inline-block text-xs font-semibold capitalize ${
                subscription.status === 'active' || subscription.status === 'trialing'
                  ? 'text-green-700'
                  : subscription.status === 'cancelled'
                    ? 'text-amber-700'
                    : 'text-red-700'
              }`}
            >
              Status: {subscription.status === 'trialing' ? 'Free Trial Active' : subscription.status}
            </span>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {daysRemaining > 0
                ? `${daysRemaining} day${daysRemaining === 1 ? '' : 's'} remaining`
                : 'Period ended'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <p className="text-slate-500">Activated On</p>
            <p className="font-semibold text-slate-900 mt-1 tabular-nums">
              {formatReadableDate(subscription.activatedAtIso)}
            </p>
          </div>

          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <p className="text-slate-500">
              {subscription.autoRenew ? 'Next Renewal Date' : 'Expires On'}
            </p>
            <p className="font-semibold text-slate-900 mt-1 tabular-nums">
              {formatReadableDate(subscription.expiresAtIso)}
            </p>
          </div>

          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <p className="text-slate-500">Payment Status</p>
            <p className="font-semibold text-slate-900 mt-1 capitalize">
              {subscription.paymentStatus.replace('_', ' ')}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 truncate">
              {subscription.paymentMethodLabel}
            </p>
          </div>

          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
            <p className="text-slate-500">Auto-Renewal</p>
            <p className="font-semibold text-slate-900 mt-1">
              {subscription.plan === 'free_trial'
                ? 'Off (Trial ends automatically)'
                : subscription.autoRenew
                  ? 'Enabled (Consented)'
                  : 'Off'}
            </p>
            {subscription.autoRenewConsentAtIso && subscription.autoRenew && (
              <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                Consented {formatReadableDate(subscription.autoRenewConsentAtIso)}
              </p>
            )}
          </div>
        </div>

        {/* Management Controls */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-2 text-xs">
            <label className="text-slate-600">Renewal Reminder Notice:</label>
            <select
              value={subscription.renewalReminderDaysBefore || 5}
              onChange={(e) =>
                void onUpdateSubscription({ renewalReminderDaysBefore: Number(e.target.value) })
              }
              className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 tabular-nums"
            >
              <option value={1}>1 day before</option>
              <option value={3}>3 days before</option>
              <option value={5}>5 days before</option>
              <option value={7}>7 days before</option>
              <option value={14}>14 days before</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {subscription.plan !== 'free_trial' && (
              <>
                <button
                  type="button"
                  disabled={updatingPref}
                  onClick={() => void handleToggleAutoRenew()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>
                    {subscription.autoRenew ? 'Turn Off Auto-Renew' : 'Enable Auto-Renew'}
                  </span>
                </button>
                {subscription.status !== 'cancelled' && (
                  <button
                    type="button"
                    disabled={updatingPref}
                    onClick={() => void handleCancelSubscription()}
                    className="px-3.5 py-2 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer disabled:opacity-50"
                  >
                    Cancel Subscription
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </section>

      {/* Promo / Gift Code Redemption */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Have a Referral or Gift Code?
            </h3>
            <p className="text-xs text-slate-500">
              Redeem an official Kee Pup promo code to extend your trial or active plan.
            </p>
          </div>
          <form onSubmit={handleRedeemPromo} className="flex items-center gap-2">
            <input
              type="text"
              value={promoCode}
              onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
              placeholder="ENTER CODE (E.G. LAUNCH14)"
              className="px-3 py-2 text-xs font-mono uppercase border border-slate-200 rounded-lg w-48"
            />
            <button
              type="submit"
              disabled={redeemingPromo || !promoCode.trim()}
              className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg disabled:opacity-50 cursor-pointer"
            >
              {redeemingPromo ? 'Applying...' : 'Redeem'}
            </button>
          </form>
        </div>
        {promoFeedback && (
          <div
            className={`p-3 rounded-lg text-xs border ${
              promoFeedback.type === 'ok'
                ? 'bg-teal-50 border-teal-200 text-teal-800'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            {promoFeedback.text}
          </div>
        )}
      </section>

      {/* Pricing Plans Comparison Grid */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Free Forever & Card-Verified Pro Trial */}
        <div
          className={`bg-white rounded-xl p-6 border flex flex-col justify-between gap-5 ${
            subscription.plan === 'free' || subscription.plan === 'free_trial'
              ? 'border-slate-900'
              : 'border-slate-200'
          }`}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-slate-900">
                Free &amp; {trialDays}-Day Pro Trial
              </h3>
              {(subscription.plan === 'free' || subscription.plan === 'free_trial') && (
                <span className="text-[11px] font-semibold text-teal-700">Current Plan</span>
              )}
            </div>
            <div>
              <span className="font-display text-3xl font-bold text-slate-900 tabular-nums">
                $0
              </span>
              <span className="text-xs text-slate-500 ml-1.5">
                Forever Free · or {trialDays}-day Pro trial w/ card
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Stay on Free forever (up to {maxFreeContacts} contacts), or add your card to unlock
              unlimited AI &amp; automation free for {trialDays} days.
            </p>
            <ul className="space-y-2 text-xs text-slate-700 pt-2 border-t border-slate-100">
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                <span>
                  Free: {maxFreeContacts} contacts, {maxFreeAiPerDay} AI calls/day &amp;{' '}
                  {maxFreeTemplates} templates
                </span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                <span>Pro Trial ({trialDays}d): AI Agent, Camera Scan &amp; Voice</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                <span>Cancel before day {trialDays} to stay on Free</span>
              </li>
            </ul>
          </div>

          <div className="pt-2">
            {subscription.plan === 'free' ? (
              <button
                type="button"
                onClick={() => openCheckout('monthly', 'trial')}
                className="w-full py-2.5 px-4 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-300 rounded-lg hover:bg-teal-100 cursor-pointer"
              >
                Start {trialDays}-Day Pro Trial (Add Card)
              </button>
            ) : (
              <div className="w-full py-2.5 text-center text-xs font-semibold text-slate-600 bg-slate-100 rounded-lg">
                {subscription.plan === 'free_trial'
                  ? isExpired
                    ? `${trialDays}-Day Trial Ended`
                    : `Trial Active · ${daysRemaining} days left`
                  : 'Free Tier Included'}
              </div>
            )}
          </div>
        </div>

        {/* Monthly Plan */}
        <div
          className={`bg-white rounded-xl p-6 border flex flex-col justify-between gap-5 ${
            subscription.plan === 'monthly' && subscription.status === 'active'
              ? 'border-slate-900'
              : 'border-slate-200'
          }`}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-slate-900">Monthly Plan</h3>
              {subscription.plan === 'monthly' && subscription.status === 'active' && (
                <span className="text-[11px] font-semibold text-teal-700">Current Plan</span>
              )}
            </div>
            <div>
              <span className="font-display text-3xl font-bold text-slate-900 tabular-nums">
                ${monthlyPrice.toFixed(2)}
              </span>
              <span className="text-xs text-slate-500 ml-1.5">/ 1 month</span>
            </div>
            <p className="text-xs text-slate-500 tabular-nums">
              Equals ${(monthlyPrice * 12).toFixed(2)} per year across 12 monthly payments.
            </p>
            <ul className="space-y-2 text-xs text-slate-700 pt-2 border-t border-slate-100">
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                <span>Uninterrupted AI Agent &amp; Voice Briefings</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                <span>Unlimited 24/7 background auto-triggers</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                <span>Cancel or switch to Annual anytime</span>
              </li>
            </ul>
          </div>

          <button
            type="button"
            onClick={() => openCheckout('monthly')}
            className="w-full py-2.5 px-4 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            {subscription.plan === 'monthly' && subscription.status === 'active'
              ? `Renew Monthly ($${monthlyPrice.toFixed(2)})`
              : `Choose Monthly ($${monthlyPrice.toFixed(2)} / mo)`}
          </button>
        </div>

        {/* Annual Plan — Visually Recommended Most Economical Option */}
        <div className="bg-teal-50/40 rounded-xl p-6 border-2 border-teal-700 flex flex-col justify-between gap-5 relative">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-slate-900">
                {liveConfig?.annualLabel || 'Annual Plan'}
              </h3>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-teal-700 text-white text-[11px] font-semibold">
                <Sparkles className="w-3 h-3" />
                <span>
                  Most Economical · Save{' '}
                  {monthlyPrice > 0
                    ? `${Math.max(0, Math.round((1 - annualPrice / (monthlyPrice * 12)) * 100))}%`
                    : '33%'}
                </span>
              </span>
            </div>

            <div>
              <span className="font-display text-3xl font-bold text-slate-900 tabular-nums">
                ${annualPrice.toFixed(2)}
              </span>
              <span className="text-xs text-slate-600 ml-1.5">/ 1 year</span>
            </div>

            <div className="p-2.5 rounded-lg bg-white border border-teal-200 text-xs text-teal-900 tabular-nums">
              <p className="font-semibold">
                Only ${(annualPrice / 12).toFixed(2)}/month effective — Save $
                {Math.max(0, monthlyPrice * 12 - annualPrice).toFixed(2)}/year
              </p>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Compared to 12 months at ${monthlyPrice.toFixed(2)}/mo ($
                {(monthlyPrice * 12).toFixed(2)}/yr)
              </p>
            </div>

            <ul className="space-y-2 text-xs text-slate-800 pt-1">
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                <span>Full year of Kee Pup AI &amp; Contact Tables</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                <span>24/7 server auto-triggers &amp; webhook delivery</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                <span>Lowest annual rate + renewal reminders</span>
              </li>
            </ul>
          </div>

          <button
            type="button"
            onClick={() => openCheckout('annual')}
            className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
          >
            {subscription.plan === 'annual' && subscription.status === 'active'
              ? `Renew Annual ($${annualPrice.toFixed(2)} / yr)`
              : `Get Best Value · Annual ($${annualPrice.toFixed(2)} / yr)`}
          </button>
        </div>
      </section>

      {/* Transaction Receipts Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Receipt className="w-4 h-4 text-teal-700" />
            <span>Verified Payment History &amp; Receipts</span>
          </h3>
          <span className="text-xs text-slate-500 tabular-nums">
            {sortedTransactions.length} receipt{sortedTransactions.length === 1 ? '' : 's'}
          </span>
        </div>

        {sortedTransactions.length === 0 ? (
          <p className="p-6 text-xs text-slate-500">
            No paid transactions yet. You are currently on {planDisplayName}.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-2.5 px-4 font-semibold">Date</th>
                  <th className="py-2.5 px-4 font-semibold">Plan</th>
                  <th className="py-2.5 px-4 font-semibold">Amount</th>
                  <th className="py-2.5 px-4 font-semibold">Payment Method</th>
                  <th className="py-2.5 px-4 font-semibold">Auto-Renew Consent</th>
                  <th className="py-2.5 px-4 font-semibold">Receipt ID</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {sortedTransactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-2.5 px-4 tabular-nums text-slate-700">
                      {formatReadableDate(tx.paidAtIso)}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-900 capitalize">
                      {tx.plan === 'annual' ? 'Annual Plan (1 yr)' : 'Monthly Plan (1 mo)'}
                    </td>
                    <td className="py-2.5 px-4 tabular-nums font-semibold text-slate-900">
                      ${tx.amountUsd.toFixed(2)} {tx.currency}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{tx.paymentMethodLabel}</td>
                    <td className="py-2.5 px-4 text-slate-600">
                      {tx.autoRenewConsented ? 'Consented' : 'One-time'}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500">{tx.id}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Checkout & Verification Modal */}
      {checkoutPlan && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md max-h-[92vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <p className="text-xs text-teal-700 font-semibold">
                  {checkoutPlan === 'annual'
                    ? 'Most Economical Plan · Best Value'
                    : 'Flexible Monthly Billing'}
                </p>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  {checkoutMode === 'trial'
                    ? `Start ${trialDays}-Day Pro Trial ($0.50 card check)`
                    : checkoutPlan === 'annual'
                      ? `Upgrade to Annual ($${annualPrice.toFixed(2)} / 1 year)`
                      : `Subscribe Monthly ($${monthlyPrice.toFixed(2)} / 1 month)`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutPlan(null)}
                className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                <div>
                  <p className="font-semibold text-slate-900">
                    {checkoutPlan === 'annual'
                      ? liveConfig?.annualLabel || 'Kee Pup Annual Plan'
                      : liveConfig?.monthlyLabel || 'Kee Pup Monthly Plan'}
                  </p>
                  <p className="text-slate-500 mt-0.5 tabular-nums">
                    Starts today · Valid for{' '}
                    {checkoutPlan === 'annual' ? '12 months (365 days)' : '1 month (30 days)'}
                  </p>
                </div>
                <p className="font-display text-2xl font-bold text-slate-900 tabular-nums">
                  ${checkoutMode === 'trial' ? '0.50' : checkoutPlan === 'annual' ? annualPrice.toFixed(2) : monthlyPrice.toFixed(2)}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-teal-50/70 border border-teal-200 text-xs text-teal-900 space-y-1">
                <p className="font-semibold flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-teal-700" />
                  <span>Powered by Flutterwave Secure Checkout (USD)</span>
                </p>
                <p className="text-[11px] text-teal-800 leading-relaxed">
                  You will complete payment securely on Flutterwave using Card, Bank, or Mobile
                  Money in USD. Kee Pup never collects or stores your card details.
                </p>
              </div>

              {/* Explicit Auto-Renewal Consent */}
              <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentAutoRenew}
                  onChange={(e) => setConsentAutoRenew(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-teal-700 cursor-pointer"
                />
                <span className="text-xs text-slate-700 leading-relaxed">
                  <strong>Auto-Renewal Preference:</strong> Remember my preference to renew{' '}
                  {checkoutPlan === 'annual'
                    ? `Annual Plan ($${annualPrice.toFixed(2)}/yr)`
                    : `Monthly Plan ($${monthlyPrice.toFixed(2)}/mo)`}{' '}
                  at the end of each billing cycle.
                </span>
              </label>

              {checkoutError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {checkoutError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCheckoutPlan(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => void handleFlutterwaveCheckout()}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>
                    {processing
                      ? 'Connecting to Flutterwave...'
                      : checkoutMode === 'trial'
                        ? `Verify Card ($0.50) & Start ${trialDays}-Day Trial`
                        : checkoutPlan === 'annual'
                          ? `Pay $${annualPrice.toFixed(2)} via Flutterwave`
                          : `Pay $${monthlyPrice.toFixed(2)} via Flutterwave`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

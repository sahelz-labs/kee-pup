import React, { useEffect, useState } from 'react';
import { BellOff, BellRing, Check, Send, Smartphone } from 'lucide-react';
import {
  disableOutOfAppPushNotifications,
  enableOutOfAppPushNotifications,
  getPushDeviceStatus,
  sendTestOutOfAppPush,
  type PushDeviceStatus,
} from '../services/pushService';
import { PWAInstallButton } from './PWAInstallButton';

interface OutOfAppNotificationsCardProps {
  subscribedDevicesCount?: number;
  onDevicesCountChange?: (count: number) => void;
}

export const OutOfAppNotificationsCard: React.FC<OutOfAppNotificationsCardProps> = ({
  subscribedDevicesCount = 0,
  onDevicesCountChange,
}) => {
  const [status, setStatus] = useState<PushDeviceStatus>({
    supported: true,
    permission: 'default',
    subscribedOnThisDevice: false,
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const refreshStatus = async () => {
    setLoading(true);
    try {
      const s = await getPushDeviceStatus();
      setStatus(s);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshStatus();
  }, []);

  const handleEnable = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await enableOutOfAppPushNotifications();
      onDevicesCountChange?.(res.subscribedDevicesCount);
      await refreshStatus();
      setFeedback({
        type: 'ok',
        text: 'Out-of-app push notifications enabled on this device. Reminders and scheduled alerts will now arrive even when Kee Pup is closed.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to enable out-of-app notifications.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await disableOutOfAppPushNotifications();
      onDevicesCountChange?.(res.subscribedDevicesCount);
      await refreshStatus();
      setFeedback({
        type: 'ok',
        text: 'Out-of-app push notifications turned off for this device.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to unsubscribe this device.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSendTest = async () => {
    setTesting(true);
    setFeedback(null);
    try {
      const res = await sendTestOutOfAppPush();
      setFeedback({ type: 'ok', text: res.message });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to send test push notification.',
      });
    } finally {
      setTesting(false);
    }
  };

  const deviceActive = status.subscribedOnThisDevice && status.permission === 'granted';

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-teal-700">
            {deviceActive ? (
              <BellRing className="w-4 h-4 text-green-700" />
            ) : (
              <BellOff className="w-4 h-4 text-amber-600" />
            )}
            <span>
              {loading
                ? 'Checking device push support...'
                : deviceActive
                  ? 'Active — Delivers When App Is Closed'
                  : 'Not Enabled on This Device'}
            </span>
          </div>
          <h2 className="font-display text-base font-semibold text-slate-900 mt-1">
            Out-of-App Push Notifications (Desktop &amp; Mobile)
          </h2>
          <p className="text-xs text-slate-600 mt-0.5 leading-relaxed max-w-2xl">
            Receive system-level notifications for upcoming birthdays, client milestones, and
            scheduled auto-triggers even when you close Kee Pup or switch apps.
          </p>
        </div>

        <PWAInstallButton compact />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
          <p className="text-slate-500">Browser Permission</p>
          <p className="font-semibold text-slate-900 mt-0.5 capitalize">{status.permission}</p>
        </div>
        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
          <p className="text-slate-500">This Device</p>
          <p className={`font-semibold mt-0.5 ${deviceActive ? 'text-green-700' : 'text-slate-700'}`}>
            {deviceActive ? 'Subscribed (Web Push)' : 'Not subscribed'}
          </p>
        </div>
        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
          <p className="text-slate-500">Active Devices on Account</p>
          <p className="font-semibold text-slate-900 mt-0.5 tabular-nums">
            {Math.max(subscribedDevicesCount, deviceActive ? 1 : 0)}
          </p>
        </div>
      </div>

      {!status.supported && (
        <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2">
          <Smartphone className="w-4 h-4 mt-0.5 shrink-0" />
          <span>
            Out-of-app Web Push requires Chrome, Edge, or Firefox over HTTPS (or use our native
            Android app for built-in offline local &amp; push notifications).
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        {!deviceActive ? (
          <button
            type="button"
            disabled={busy || loading || !status.supported}
            onClick={() => void handleEnable()}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-700 text-white text-xs font-semibold rounded-lg hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
          >
            <BellRing className="w-3.5 h-3.5" />
            <span>{busy ? 'Enabling...' : 'Enable Out-of-App Push'}</span>
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={testing}
              onClick={() => void handleSendTest()}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{testing ? 'Sending Push...' : 'Send Test Push Notification'}</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleDisable()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              <BellOff className="w-3.5 h-3.5" />
              <span>{busy ? 'Updating...' : 'Disable on This Device'}</span>
            </button>
          </>
        )}
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
            feedback.type === 'ok'
              ? 'bg-green-50 border-green-200 text-green-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.type === 'ok' && <Check className="w-4 h-4 shrink-0 mt-0.5" />}
          <span>{feedback.text}</span>
        </div>
      )}
    </section>
  );
};

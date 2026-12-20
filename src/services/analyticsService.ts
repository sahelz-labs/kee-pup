import { auth } from '../firebase';

const SESSION_KEY = 'keepup_analytics_sid';

function getSessionId(): string {
  try {
    let sid = sessionStorage.getItem(SESSION_KEY);
    if (!sid) {
      sid = `s_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem(SESSION_KEY, sid);
    }
    return sid;
  } catch {
    return '';
  }
}

export function trackPageView(path: string, _uid?: string): void {
  if (typeof window === 'undefined') return;
  void (async () => {
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => undefined);
      const payload = JSON.stringify({
        path,
        sessionId: getSessionId(),
        referrer: document.referrer || '',
      });
      await fetch('/api/analytics/track', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: payload,
        keepalive: true,
      });
    } catch {
      // Non-fatal
    }
  })();
}

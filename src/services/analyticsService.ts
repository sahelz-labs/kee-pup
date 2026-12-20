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

export function trackPageView(path: string, uid?: string): void {
  if (typeof window === 'undefined') return;
  try {
    const payload = JSON.stringify({
      path,
      uid: uid || '',
      sessionId: getSessionId(),
      referrer: document.referrer || '',
    });
    void fetch('/api/analytics/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Non-fatal
  }
}

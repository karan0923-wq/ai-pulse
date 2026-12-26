export const UPDATE_ALERTS_ENABLED_KEY = 'ai_pulse_update_alerts_enabled';
export const LAST_SEEN_UPDATE_ID_KEY = 'ai_pulse_last_seen_update_id';
export const UPDATE_ALERTS_DISMISSED_AT_KEY = 'ai_pulse_update_alerts_dismissed_at';
const DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

export function markUpdateOptInDismissed(): void {
  try {
    localStorage.setItem(UPDATE_ALERTS_DISMISSED_AT_KEY, String(Date.now()));
  } catch {
    // Ignore storage limits
  }
}

export function shouldShowUpdateOptInModal(): boolean {
  if (!isNotificationApiSupported()) return false;
  if (Notification.permission !== 'default') return false;
  if (loadUpdateAlertsEnabled()) return false;
  try {
    const dismissedAt = Number(localStorage.getItem(UPDATE_ALERTS_DISMISSED_AT_KEY) || '0');
    if (dismissedAt > 0 && Date.now() - dismissedAt < DISMISS_COOLDOWN_MS) return false;
  } catch {
    // Ignore storage limits
  }
  return true;
}

export function loadUpdateAlertsEnabled(): boolean {
  try {
    return localStorage.getItem(UPDATE_ALERTS_ENABLED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveUpdateAlertsEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(UPDATE_ALERTS_ENABLED_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage limits
  }
}

export function loadLastSeenUpdateId(): string | null {
  try {
    const val = localStorage.getItem(LAST_SEEN_UPDATE_ID_KEY);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

export function saveLastSeenUpdateId(id: string): void {
  if (!id) return;
  try {
    localStorage.setItem(LAST_SEEN_UPDATE_ID_KEY, id);
  } catch {
    // Ignore storage limits
  }
}

export function isNotificationApiSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export async function requestUpdateNotificationPermission(): Promise<
  'granted' | 'denied' | 'unsupported'
> {
  if (!isNotificationApiSupported()) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  try {
    const result = await Notification.requestPermission();
    return result === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

export async function showNativeUpdateNotification(
  title: string,
  body: string,
  tag?: string
): Promise<void> {
  if (!isNotificationApiSupported() || Notification.permission !== 'granted') return;

  const options: NotificationOptions = {
    body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: tag || 'ai-pulse-update',
    data: { url: '/?tab=updates' },
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return;
      }
    }
    new Notification(title, options);
  } catch {
    // Silently ignore if OS/browser blocks background notification display
  }
}

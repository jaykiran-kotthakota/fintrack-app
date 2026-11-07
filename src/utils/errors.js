// Turns errors into "what failed, why, what to do" sentences (suite spec §5).
const CANCELLED = 'Google sign-in was cancelled.';
const OFFLINE = "you're offline. Check your connection and try again.";

const BY_CODE = {
  'auth/popup-closed-by-user': CANCELLED,
  'auth/cancelled-popup-request': CANCELLED,
  'auth/user-cancelled': CANCELLED,
  SIGN_IN_CANCELLED: CANCELLED,
  12501: CANCELLED,
  'auth/popup-blocked': 'Your browser blocked the Google sign-in window. Allow pop-ups for this site and sign in again.',
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes before signing in again.',
  'auth/user-disabled': 'This account has been disabled. Contact support to restore it.',
  'auth/invalid-credential': "Google didn't accept the sign-in. Sign in again.",
  'auth/account-exists-with-different-credential': 'This email already uses another sign-in method. Sign in with that method first.',
  PLAY_SERVICES_NOT_AVAILABLE: 'Google Play services are missing or out of date. Update them from the Play Store.',
  'permission-denied': "You don't have permission to change this data. Sign out and back in.",
  unauthenticated: 'Your session expired. Sign in again to continue.',
  'resource-exhausted': 'The server is busy right now. Wait a minute and retry.',
  'sms-permission-denied': 'SMS access is off. Turn it on in Settings → Apps → RupeeTrail → Permissions.',
  'notification-permission-denied': 'Notifications are off. Turn them on in Settings → Apps → RupeeTrail → Notifications.',
};

const isNetwork = (code, msg) =>
  code === 'auth/network-request-failed' || /network request failed|failed to fetch|network error|offline/i.test(msg);

/** describeError(err, 'Saving') → a full sentence for the user. */
export function describeError(err, context = 'That') {
  const code = err?.code != null ? String(err.code) : '';
  const msg = typeof err === 'string' ? err : err?.message || '';
  if (BY_CODE[code]) return BY_CODE[code];
  if (code === 'unavailable' || code === 'deadline-exceeded') {
    return `${context} didn't reach the server — you're offline. It'll sync automatically when you reconnect.`;
  }
  if (isNetwork(code, msg)) return `${context} failed — ${OFFLINE}`;
  return `${context} failed: ${msg || 'unknown error'}`;
}

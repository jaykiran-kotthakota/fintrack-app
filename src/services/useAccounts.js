import { useEffect, useState } from 'react';
import { listAccounts } from './accounts';
import { getDetectedAccounts } from './smsScan';
import { auth } from './firebase';

// Accounts (and SMS-detected suggestions) reloaded whenever the screen gains focus.
export function useAccounts(navigation) {
  const [accounts, setAccounts] = useState([]);
  const [detected, setDetected] = useState([]);
  const [loaded, setLoaded] = useState(false);

  const load = async () => {
    try {
      const [list, seen] = await Promise.all([
        listAccounts(),
        getDetectedAccounts(auth.currentUser?.uid).catch(() => []),
      ]);
      setAccounts(list);
      const known = new Set(list.map((a) => a.last4).filter(Boolean));
      setDetected(seen.filter((d) => !known.has(d.last4)));
    } catch (err) {
      console.log('Accounts load failed', err?.message);
    } finally {
      setLoaded(true);
    }
  };

  useEffect(() => navigation.addListener('focus', load), [navigation]);

  return { accounts, detected, loaded, reload: load };
}

/** "from SMS · 2h ago" or "set by you" */
export function updatedLabel(acc, now = Date.now()) {
  if (acc.reportedSource !== 'sms' || !acc.reportedAt) return 'set by you';
  const mins = Math.max(0, Math.round((now - new Date(acc.reportedAt).getTime()) / 60000));
  const ago = mins < 1 ? 'just now' : mins < 60 ? `${mins}m ago` : mins < 1440 ? `${Math.round(mins / 60)}h ago` : `${Math.round(mins / 1440)}d ago`;
  return `from SMS · ${ago}`;
}

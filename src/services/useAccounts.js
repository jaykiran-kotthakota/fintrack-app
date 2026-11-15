import { useEffect, useState } from 'react';
import { listAccounts } from './accounts';
import { getDetectedAccounts } from './smsScan';
import { auth } from './firebase';

// Accounts (and SMS/transaction-detected suggestions) reloaded whenever the screen gains focus.
export function useAccounts(navigation, transactions = []) {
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
      const knownLast4 = new Set(list.map((a) => a.last4).filter(Boolean));
      const knownNames = new Set(list.map((a) => a.name?.toLowerCase().trim()).filter(Boolean));

      // Also gather banks seen in transactions
      const fromTxs = [];
      if (Array.isArray(transactions) && transactions.length > 0) {
        transactions.forEach((t) => {
          if (!t.bank || t.bank === 'Manual') return;
          const bankName = t.bank;
          const last4 = t.last4 || '';
          if (last4 && knownLast4.has(last4)) return;
          if (!last4 && knownNames.has(bankName.toLowerCase().trim())) return;
          if (!fromTxs.some((d) => d.bankName === bankName && d.last4 === last4)) {
            fromTxs.push({ bankName, last4 });
          }
        });
      }

      const merged = [...seen, ...fromTxs];
      const unique = [];
      const seenSet = new Set();
      for (const d of merged) {
        if (!d.bankName) continue;
        if (d.last4 && knownLast4.has(d.last4)) continue;
        if (!d.last4 && knownNames.has(d.bankName?.toLowerCase().trim())) continue;
        const key = `${d.bankName}:${d.last4 || ''}`;
        if (!seenSet.has(key)) {
          seenSet.add(key);
          unique.push(d);
        }
      }
      setDetected(unique);
    } catch (err) {
      console.log('Accounts load failed', err?.message);
    } finally {
      setLoaded(true);
    }
  };

  useEffect(() => {
    load();
    const unsub = navigation?.addListener?.('focus', load);
    return unsub;
  }, [navigation, transactions?.length]);

  return { accounts, detected, loaded, reload: load };
}

/** "from SMS · 2h ago" or "set by you" */
export function updatedLabel(acc, now = Date.now()) {
  if (acc.reportedSource !== 'sms' || !acc.reportedAt) return 'set by you';
  const mins = Math.max(0, Math.round((now - new Date(acc.reportedAt).getTime()) / 60000));
  const ago = mins < 1 ? 'just now' : mins < 60 ? `${mins}m ago` : mins < 1440 ? `${Math.round(mins / 60)}h ago` : `${Math.round(mins / 1440)}d ago`;
  return `from SMS · ${ago}`;
}

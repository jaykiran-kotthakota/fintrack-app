import { useEffect, useState } from 'react';
import { auth, fetchTransactions, getSyncStatus, dedupeTransactionsOnce } from './firebase';
import { scheduleWeeklyDigest } from './notifications';

// Loads transactions whenever the screen gains focus.
export function useTransactions(navigation) {
  const [transactions, setTransactions] = useState([]);
  const [syncStatus, setSyncStatus] = useState({ pending: 0, lastError: null, lastScan: null });
  const [refreshing, setRefreshing] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const load = async () => {
    setRefreshing(true);
    try {
      // One-time cleanup of duplicates from earlier versions; refetch only if it removed any
      const removed = await dedupeTransactionsOnce().catch(() => 0);
      const data = await fetchTransactions();
      if (removed) console.log('Deduped', removed);
      setTransactions(data);
      scheduleWeeklyDigest(data).catch((e) => console.warn('Digest scheduling failed', e));
      setSyncStatus(await getSyncStatus(auth.currentUser?.uid));
    } finally {
      setRefreshing(false);
      setLoaded(true);
    }
  };

  useEffect(() => {
    const unsub = navigation.addListener('focus', load);
    return unsub;
  }, [navigation]);

  return { transactions, pendingCount: syncStatus.pending, syncStatus, refreshing, loaded, reload: load };
}

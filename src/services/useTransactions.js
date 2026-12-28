import { useCallback, useEffect, useState } from 'react';
import { auth, fetchTransactions, getSyncStatus, dedupeTransactionsOnce } from './firebase';
import { scheduleWeeklyDigest } from './notifications';

// Loads transactions on focus; only pull-to-refresh flips `refreshing` so skeletons don't double up with spinners.
export function useTransactions(navigation) {
  const [transactions, setTransactions] = useState([]);
  const [syncStatus, setSyncStatus] = useState({ pending: 0, lastError: null, lastScan: null });
  const [refreshing, setRefreshing] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async ({ pull = false } = {}) => {
    if (pull) setRefreshing(true);
    try {
      // One-time cleanup of duplicates from earlier versions; refetch only if it removed any
      const removed = await dedupeTransactionsOnce().catch(() => 0);
      const data = await fetchTransactions();
      if (removed) console.log('Deduped', removed);
      setTransactions(data);
      scheduleWeeklyDigest(data).catch((e) => console.warn('Digest scheduling failed', e));
      setSyncStatus(await getSyncStatus(auth.currentUser?.uid));
    } finally {
      if (pull) setRefreshing(false);
      setLoaded(true);
    }
  }, []);

  const reload = useCallback(() => load({ pull: false }), [load]);
  const pullRefresh = useCallback(() => load({ pull: true }), [load]);

  useEffect(() => {
    const unsub = navigation.addListener('focus', reload);
    return unsub;
  }, [navigation, reload]);

  return { transactions, pendingCount: syncStatus.pending, syncStatus, refreshing, loaded, reload, pullRefresh };
}

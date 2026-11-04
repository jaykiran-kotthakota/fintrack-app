import { useEffect, useState } from 'react';
import { fetchTransactions, getPendingWritesCount } from './firebase';
import { scheduleWeeklyDigest } from './notifications';

// Loads transactions whenever the screen gains focus.
export function useTransactions(navigation) {
  const [transactions, setTransactions] = useState([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const load = async () => {
    setRefreshing(true);
    try {
      const data = await fetchTransactions();
      setTransactions(data);
      scheduleWeeklyDigest(data).catch((e) => console.warn('Digest scheduling failed', e));
      setPendingCount(await getPendingWritesCount());
    } finally {
      setRefreshing(false);
      setLoaded(true);
    }
  };

  useEffect(() => {
    const unsub = navigation.addListener('focus', load);
    return unsub;
  }, [navigation]);

  return { transactions, pendingCount, refreshing, loaded, reload: load };
}

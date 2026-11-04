import { useState, useEffect, createContext, useContext } from 'react';
import NetInfo from '@react-native-community/netinfo';
import { flushPendingWrites } from './firebase';

const NetworkContext = createContext({ isOnline: true });

export function NetworkProvider({ children }) {
  const [isOnline, setIsOnline] = useState(true);
  const [wasOffline, setWasOffline] = useState(false);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const connected = !!(state.isConnected && state.isInternetReachable !== false);

      setIsOnline((prev) => {
        if (!prev && connected) {
          // Just came back online — flush any queued writes
          setWasOffline(true);
          flushPendingWrites().catch((err) =>
            console.log('Auto-flush on reconnect failed:', err)
          );
        }
        if (connected) setWasOffline(false);
        return connected;
      });
    });

    return () => unsubscribe();
  }, []);

  return (
    <NetworkContext.Provider value={{ isOnline, wasOffline }}>
      {children}
    </NetworkContext.Provider>
  );
}

export function useNetworkStatus() {
  return useContext(NetworkContext);
}

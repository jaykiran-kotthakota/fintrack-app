// Import the functions you need from the SDKs you need
import { initializeApp, getApp, getApps } from "firebase/app";
import { getAnalytics, isSupported } from "firebase/analytics";
import { initializeAuth, getAuth, GoogleAuthProvider, signInWithCredential, linkWithCredential, onAuthStateChanged, signOut, signInAnonymously, browserLocalPersistence, browserPopupRedirectResolver } from "firebase/auth";
import ReactNativeAsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { getFirestore, initializeFirestore, collection, doc, setDoc, getDocs, query, orderBy, writeBatch } from "firebase/firestore";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyBmbk0aGFNecIjEhZcfUKOKH2ZUIjJ7xRI",
  authDomain: "fintrack-efb60.firebaseapp.com",
  projectId: "fintrack-efb60",
  storageBucket: "fintrack-efb60.firebasestorage.app",
  messagingSenderId: "989624100568",
  appId: "1:989624100568:web:9a881f7111504e7a9019ad",
  measurementId: "G-3S4T7P100Z"
};

// Initialize Firebase only if it hasn't been initialized yet
let app;
let auth;
let db;

if (!getApps().length) {
  app = initializeApp(firebaseConfig);
  
  const authConfig = {};
  if (Platform.OS === 'web') {
    authConfig.persistence = browserLocalPersistence;
    authConfig.popupRedirectResolver = browserPopupRedirectResolver;
  } else {
    const { getReactNativePersistence } = require('firebase/auth');
    authConfig.persistence = getReactNativePersistence(ReactNativeAsyncStorage);
  }
  
  auth = initializeAuth(app, authConfig);
  db = initializeFirestore(app, {
    experimentalForceLongPolling: true,
    // Keep up to 40MB of data cached locally for offline access
    cacheSizeBytes: 40 * 1024 * 1024,
  });
} else {
  app = getApp();
  auth = getAuth(app);
  db = getFirestore(app);
}

// Initialize Analytics conditionally
let analytics = null;
isSupported().then((supported) => {
  if (supported) {
    analytics = getAnalytics(app);
  }
});

export { auth, db };

export function subscribeAuth(callback) {
  return onAuthStateChanged(auth, callback);
}

export async function logout() {
  await signOut(auth);
}

export async function linkOrSignInWithGoogle(idToken) {
  const credential = GoogleAuthProvider.credential(idToken);
  
  if (auth.currentUser && auth.currentUser.isAnonymous) {
    try {
      await linkWithCredential(auth.currentUser, credential);
      console.log('Successfully linked anonymous account to Google');
    } catch (err) {
      if (err.code === 'auth/credential-already-in-use') {
        // The Google account is already linked to another Firebase user.
        // Sign in directly (will lose current anonymous data)
        await signInWithCredential(auth, credential);
      } else {
        throw err;
      }
    }
  } else {
    // New user or signing in again
    await signInWithCredential(auth, credential);
  }
}

export async function ensureSignedIn() {
  // Use the already-loaded user first — avoids a network call when offline
  if (auth.currentUser) return auth.currentUser;

  await auth.authStateReady();
  if (!auth.currentUser) {
    await signInAnonymously(auth);
  }
  return auth.currentUser;
}

export async function getPendingWritesCount() {
  const q = await ReactNativeAsyncStorage.getItem('pending_writes');
  const writes = q ? JSON.parse(q) : [];
  return writes.length;
}

// Transactions are stored at users/{uid}/transactions/{txId}
// txId is derived from date+amount+merchant so re-syncing the same SMS never
// creates a duplicate document.
function txId(t) {
  return `${t.date}_${Math.round(t.amount * 100)}_${t.merchant}`.replace(/[^a-zA-Z0-9_]/g, '');
}

export async function syncTransactions(transactions) {
  console.log('syncTransactions: Ensuring signed in...');
  const user = await ensureSignedIn();
  console.log('syncTransactions: User signed in:', user.uid);
  
  if (!transactions || transactions.length === 0) {
    console.log('syncTransactions: No transactions to sync.');
    return;
  }

  const col = collection(db, 'users', user.uid, 'transactions');
  console.log('syncTransactions: Writing', transactions.length, 'documents with batch...');
  
  try {
    const batch = writeBatch(db);
    transactions.forEach((t) => {
      batch.set(doc(col, txId(t)), t, { merge: true });
    });
    
    await batch.commit();
    console.log('syncTransactions: Batch write complete!');
  } catch (err) {
    console.log('syncTransactions: Network failed, queuing sync operations offline');
    for (const t of transactions) {
      await queuePendingWrite({ action: 'SET', id: txId(t), data: t });
    }
  }
}

async function queuePendingWrite(writeObj) {
  const q = await ReactNativeAsyncStorage.getItem('pending_writes');
  const writes = q ? JSON.parse(q) : [];
  writes.push(writeObj);
  await ReactNativeAsyncStorage.setItem('pending_writes', JSON.stringify(writes));
}

export async function flushPendingWrites() {
  const q = await ReactNativeAsyncStorage.getItem('pending_writes');
  if (!q) return;
  const writes = JSON.parse(q);
  if (writes.length === 0) return;
  
  try {
    const user = await ensureSignedIn();
    const batch = writeBatch(db);
    writes.forEach(w => {
      if (w.action === 'DELETE') {
        batch.delete(doc(db, 'users', user.uid, 'transactions', w.id));
      } else {
        batch.set(doc(db, 'users', user.uid, 'transactions', w.id), w.data, { merge: true });
      }
    });
    await batch.commit();
    await ReactNativeAsyncStorage.removeItem('pending_writes');
    console.log('Flushed', writes.length, 'offline transactions');
  } catch (err) {
    console.error('Failed to flush offline transactions', err);
  }
}

export async function fetchTransactions() {
  const user = await ensureSignedIn();
  try {
    const col = collection(db, 'users', user.uid, 'transactions');
    const snap = await getDocs(query(col, orderBy('date', 'desc')));
    const data = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    await ReactNativeAsyncStorage.setItem('cached_transactions', JSON.stringify(data));
    return data;
  } catch (err) {
    console.log('fetchTransactions: Network failed, falling back to cache');
    const cached = await ReactNativeAsyncStorage.getItem('cached_transactions');
    return cached ? JSON.parse(cached) : [];
  }
}

// Manually-added transactions (from the + button) get their own id prefix
// so they never collide with SMS-derived ids.
export async function addManualTransaction(transaction) {
  const user = await ensureSignedIn();
  const col = collection(db, 'users', user.uid, 'transactions');
  const id = `manual_${Date.now()}_${Math.round(transaction.amount * 100)}`;
  const data = { ...transaction, source: 'manual' };
  try {
    await setDoc(doc(col, id), data, { merge: true });
  } catch (err) {
    await queuePendingWrite({ action: 'SET', id, data });
  }
}

import { deleteDoc } from "firebase/firestore";

export async function deleteTransaction(id) {
  const user = await ensureSignedIn();
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'transactions', id));
  } catch (err) {
    await queuePendingWrite({ action: 'DELETE', id });
  }
}

export async function updateTransaction(id, data) {
  const user = await ensureSignedIn();
  try {
    await setDoc(doc(db, 'users', user.uid, 'transactions', id), data, { merge: true });
  } catch (err) {
    await queuePendingWrite({ action: 'SET', id, data });
  }
}

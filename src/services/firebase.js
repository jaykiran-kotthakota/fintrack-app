// Import the functions you need from the SDKs you need
import { initializeApp, getApp, getApps } from "firebase/app";
import { getAnalytics, isSupported } from "firebase/analytics";
import { initializeAuth, getAuth, GoogleAuthProvider, signInWithCredential, linkWithCredential, onAuthStateChanged, signOut, signInAnonymously, browserLocalPersistence, browserPopupRedirectResolver } from "firebase/auth";
import ReactNativeAsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { getFirestore, initializeFirestore, persistentLocalCache, collection, doc, getDocs, query, orderBy, writeBatch } from "firebase/firestore";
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
  // Keep up to 40MB cached locally. On web it persists in IndexedDB across reloads (I9);
  // React Native has no IndexedDB, so native keeps the in-memory cache plus our AsyncStorage cache.
  const cacheSizeBytes = 40 * 1024 * 1024;
  db = initializeFirestore(app, Platform.OS === 'web'
    ? { localCache: persistentLocalCache({ cacheSizeBytes }) }
    : { experimentalForceLongPolling: true, cacheSizeBytes });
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
  return (await readQueue()).length;
}

// Transactions are stored at users/{uid}/transactions/{txId}
// txId is derived from date+amount+merchant so re-syncing the same SMS never
// creates a duplicate document.
function txId(t) {
  return `${t.date}_${Math.round(t.amount * 100)}_${t.merchant}`.replace(/[^a-zA-Z0-9_]/g, '');
}

const BATCH_LIMIT = 450; // Firestore allows 500 writes per batch (I10)
const WRITE_TIMEOUT_MS = 4000;

const txCol = (uid) => collection(db, 'users', uid, 'transactions');
// Ids the user deleted, so a re-scan doesn't bring them back (C3)
const deletedCol = (uid) => collection(db, 'users', uid, 'deleted');

/**
 * writes: [{ action: 'CREATE' | 'SET' | 'DELETE', id, data }]
 * CREATE only writes when the doc doesn't exist and wasn't deleted by the user,
 * so a re-scan or re-import never overwrites the user's edits (C3).
 */
async function commitWrites(uid, writes) {
  let skip = new Set();
  if (writes.some((w) => w.action === 'CREATE')) {
    const [existing, deleted] = await Promise.all([getDocs(txCol(uid)), getDocs(deletedCol(uid))]);
    skip = new Set([...existing.docs, ...deleted.docs].map((d) => d.id));
  }
  const ops = writes.filter((w) => !(w.action === 'CREATE' && skip.has(w.id)));
  for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    for (const w of ops.slice(i, i + BATCH_LIMIT)) {
      const ref = doc(txCol(uid), w.id);
      if (w.action === 'DELETE') {
        batch.delete(ref);
        batch.set(doc(deletedCol(uid), w.id), { deletedAt: Date.now() });
      } else if (w.action === 'CREATE') {
        skip.add(w.id);
        batch.set(ref, w.data);
      } else {
        batch.set(ref, w.data, { merge: true });
      }
    }
    await batch.commit();
  }
}

/**
 * Commits now, or queues for later. Offline, Firestore never settles the write,
 * so give up waiting after a few seconds and let the UI move on (I9).
 */
async function writeOrQueue(uid, writes) {
  let timer;
  try {
    const ok = await Promise.race([
      commitWrites(uid, writes).then(() => true),
      new Promise((resolve) => { timer = setTimeout(() => resolve(false), WRITE_TIMEOUT_MS); }),
    ]);
    if (ok) return;
  } catch (err) {
    console.log('Write failed, queuing offline', err?.message);
  } finally {
    clearTimeout(timer);
  }
  await queuePendingWrites(writes);
}

export async function syncTransactions(transactions) {
  const user = await ensureSignedIn();
  if (!transactions || transactions.length === 0) return;
  await writeOrQueue(user.uid, transactions.map((t) => ({ action: 'CREATE', id: txId(t), data: t })));
}

const QUEUE_KEY = 'pending_writes';

async function readQueue() {
  const q = await ReactNativeAsyncStorage.getItem(QUEUE_KEY);
  return q ? JSON.parse(q) : [];
}

async function queuePendingWrites(items) {
  const writes = await readQueue();
  await ReactNativeAsyncStorage.setItem(QUEUE_KEY, JSON.stringify([...writes, ...items]));
}

let flushing = null;
export function flushPendingWrites() {
  // One flush at a time: two overlapping flushes would each drop the same prefix
  if (!flushing) flushing = doFlush().finally(() => { flushing = null; });
  return flushing;
}

async function doFlush() {
  const writes = await readQueue();
  if (writes.length === 0) return;
  try {
    const user = await ensureSignedIn();
    await commitWrites(user.uid, writes);
    // Only drop what was flushed; anything queued meanwhile stays (I8)
    const now = await readQueue();
    await ReactNativeAsyncStorage.setItem(QUEUE_KEY, JSON.stringify(now.slice(writes.length)));
    console.log('Flushed', writes.length, 'offline transactions');
  } catch (err) {
    console.error('Failed to flush offline transactions', err);
  }
}

export async function fetchTransactions() {
  const user = await ensureSignedIn();
  try {
    const snap = await getDocs(query(txCol(user.uid), orderBy('date', 'desc')));
    const data = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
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
  const id = `manual_${Date.now()}_${Math.round(transaction.amount * 100)}`;
  await writeOrQueue(user.uid, [{ action: 'SET', id, data: { ...transaction, source: 'manual' } }]);
}

export async function deleteTransaction(id) {
  const user = await ensureSignedIn();
  await writeOrQueue(user.uid, [{ action: 'DELETE', id }]);
}

export async function updateTransaction(id, data) {
  const user = await ensureSignedIn();
  await writeOrQueue(user.uid, [{ action: 'SET', id, data }]);
}

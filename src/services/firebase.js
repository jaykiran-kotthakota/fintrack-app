// Import the functions you need from the SDKs you need
import { initializeApp, getApp, getApps } from "firebase/app";
import { getAnalytics, isSupported } from "firebase/analytics";
import { initializeAuth, getAuth, GoogleAuthProvider, signInWithCredential, linkWithCredential, onAuthStateChanged, signOut, signInAnonymously, browserLocalPersistence, browserPopupRedirectResolver } from "firebase/auth";
import ReactNativeAsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { refreshWidgets } from '../widgets/refresh';
import { getFirestore, initializeFirestore, persistentLocalCache, collection, doc, getDoc, setDoc, getDocs, query, orderBy, writeBatch } from "firebase/firestore";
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

// Local caches are per user so a different account on this device never sees them (I11)
const cacheKey = (uid) => `cached_transactions:${uid}`;
const queueKey = (uid) => `pending_writes:${uid}`;
const LOCAL_USER_KEYS = ['user_profile', 'onboarding_done', 'cached_transactions', 'pending_writes', 'cached_accounts', 'detected_accounts', 'widget_uid'];

export async function logout() {
  const uid = auth.currentUser?.uid;
  // Last chance for queued edits to reach the server; offline that never settles, so don't wait long
  if (uid) await Promise.race([flushPendingWrites(), new Promise((r) => setTimeout(r, WRITE_TIMEOUT_MS))]);
  const keys = await ReactNativeAsyncStorage.getAllKeys();
  await ReactNativeAsyncStorage.multiRemove(keys.filter((k) => LOCAL_USER_KEYS.some((p) => k === p || k.startsWith(p + ':'))));
  try {
    const { cancelDigest } = require('./notifications');
    await cancelDigest();
  } catch (e) {
    console.warn('Could not cancel digests', e);
  }
  await signOut(auth);
}

const IN_USE = new Set(['auth/credential-already-in-use', 'auth/email-already-in-use']);

/**
 * Google sign-in that upgrades the guest account in place (same uid), ported from Nudge.
 * If that Google account already has a uid, switch to it and copy the guest's transactions over (I12).
 * @param cred  Google credential (native), or null when api.link/api.signIn run a popup (web)
 * @param api   { link(user, cred), signIn(cred), credentialFromError?(e) }
 */
export async function upgradeToGoogle(cred, api) {
  const guest = auth.currentUser;
  if (!guest?.isAnonymous) {
    const { user } = await api.signIn(cred);
    return { uid: user.uid, linked: false };
  }
  try {
    const { user } = await api.link(guest, cred);
    return { uid: user.uid, linked: true };
  } catch (e) {
    if (!IN_USE.has(e?.code)) throw e;
    const existing = cred || api.credentialFromError?.(e);
    if (!existing) throw e;
    const guestTxs = await fetchTransactions(); // must read before switching: rules only allow the owner
    let guestAccounts = [];
    try {
      const { listAccounts } = require('./accounts');
      guestAccounts = await listAccounts();
    } catch {}
    const { user } = await signInWithCredential(auth, existing);
    if (guestTxs.length) {
      await writeOrQueue(user.uid, guestTxs.map(({ id, ...data }) => ({ action: 'CREATE', id, data })));
    }
    if (guestAccounts.length) {
      try {
        const { saveAccount } = require('./accounts');
        for (const a of guestAccounts) {
          await saveAccount(a);
        }
      } catch {}
    }
    return { uid: user.uid, linked: false, merged: guestTxs.length };
  }
}

// User profile synced with Firestore so re-login never asks for details again
export async function loadUserProfile(uid) {
  if (!uid) return null;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) return snap.data();
  } catch (e) {
    console.log('Profile load skipped', e?.message);
  }
  return null;
}

export async function saveUserProfile(uid, profile) {
  if (!uid) return;
  try {
    const data = {
      ...profile,
      onboardingDone: true,
      updatedAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'users', uid), data, { merge: true });
  } catch (e) {
    console.log('Profile save skipped', e?.message);
  }
}

/** Native: idToken from @react-native-google-signin (v11 returns it at the top level, v13+ under .data). */
export function linkOrSignInWithGoogle(idToken) {
  const credential = GoogleAuthProvider.credential(idToken);
  return upgradeToGoogle(credential, {
    link: (user, c) => linkWithCredential(user, c),
    signIn: (c) => signInWithCredential(auth, c),
  });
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
  const uid = auth.currentUser?.uid;
  return uid ? compactQueue(await readQueue(uid)).length : 0;
}

// Transactions are stored at users/{uid}/transactions/{txId}
// txId is derived from date+amount+merchant so re-syncing the same SMS never
// creates a duplicate document.
function txId(t) {
  return `${t.date}_${Math.round(t.amount * 100)}_${t.merchant}`.replace(/[^a-zA-Z0-9_]/g, '');
}

// Same original message (date + amount + raw text) = same transaction, even if a parser
// update changed the merchant name and so the id
function sourceKey(t) {
  return t?.raw ? `src:${t.date}_${Math.round(t.amount * 100)}_${t.raw}` : null;
}

const BATCH_LIMIT = 450; // Firestore allows 500 writes per batch (I10)
const WRITE_TIMEOUT_MS = 4000;
const FLUSH_CHUNK = 100;

const txCol = (uid) => collection(db, 'users', uid, 'transactions');
// Ids the user deleted, so a re-scan doesn't bring them back (C3)
const deletedCol = (uid) => collection(db, 'users', uid, 'deleted');

/**
 * writes: [{ action: 'CREATE' | 'SET' | 'DELETE', id, data }]
 * CREATE only writes when the doc doesn't exist and wasn't deleted by the user,
 * so a re-scan or re-import never overwrites the user's edits (C3).
 */
// Ids (and source keys) a CREATE must not write: already on the server, or deleted by the user.
async function loadSkipSet(uid) {
  const [existing, deleted] = await Promise.all([
    getDocs(txCol(uid)),
    // The tombstone list only stops re-scans resurrecting deletions. If it can't be read
    // (e.g. rules deployed before it existed), save anyway rather than block every sync.
    getDocs(deletedCol(uid)).catch((err) => {
      console.warn('[sync] deleted list unreadable, saving anyway', err?.code != null ? String(err.code) : 'unknown', err?.message || String(err));
      return { docs: [], metadata: {} };
    }),
  ]);
  // A cache-only answer may be missing docs; writing blind would overwrite edits on reconnect
  if (existing.metadata?.fromCache || deleted.metadata?.fromCache) throw new Error('offline: existing transactions unknown');
  const skip = new Set(existing.docs.map((d) => d.id));
  existing.docs.forEach((d) => { const k = sourceKey(d.data()); if (k) skip.add(k); });
  deleted.docs.forEach((d) => { skip.add(d.id); const k = d.data()?.key; if (k) skip.add(k); });
  return skip;
}

async function commitWrites(uid, writes, knownSkip) {
  let skip = knownSkip || new Set();
  if (!knownSkip && writes.some((w) => w.action === 'CREATE')) skip = await loadSkipSet(uid);
  const isSkipped = (w) => w.action === 'CREATE' && (skip.has(w.id) || skip.has(sourceKey(w.data)));
  const skippedExisting = new Set(writes.filter(isSkipped).map((w) => w.id)).size;
  const ops = writes.filter((w) => !isSkipped(w));
  for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    for (const w of ops.slice(i, i + BATCH_LIMIT)) {
      const ref = doc(txCol(uid), w.id);
      if (w.action === 'DELETE') {
        batch.delete(ref);
        batch.set(doc(deletedCol(uid), w.id), { deletedAt: Date.now(), ...(w.key && { key: w.key }) });
      } else if (w.action === 'CREATE') {
        skip.add(w.id);
        const k = sourceKey(w.data);
        if (k) skip.add(k);
        batch.set(ref, { createdAt: Date.now(), ...w.data });
      } else {
        batch.set(ref, w.data, { merge: true });
      }
    }
    await batch.commit();
  }
  return { created: new Set(ops.filter((w) => w.action === 'CREATE').map((w) => w.id)).size, skippedExisting };
}

// The last sync failure, kept until a later commit or flush succeeds, so the UI can show it
const syncErrorKey = (uid) => `last_sync_error:${uid}`;

async function recordSyncError(uid, label, err) {
  const code = err?.code != null ? String(err.code) : 'unknown';
  const message = err?.message || String(err);
  console.warn(label, code, message);
  try {
    await ReactNativeAsyncStorage.setItem(syncErrorKey(uid), JSON.stringify({ at: Date.now(), code, message }));
  } catch {}
}

function clearSyncError(uid) {
  return ReactNativeAsyncStorage.removeItem(syncErrorKey(uid)).catch(() => {});
}

/** { pending, lastError: {at, code, message}|null, lastScan: ScanReport|null } */
export async function getSyncStatus(uid) {
  if (!uid) return { pending: 0, lastError: null, lastScan: null };
  const parse = (v) => { try { return v ? JSON.parse(v) : null; } catch { return null; } };
  const [lastError, lastScan] = await Promise.all([
    ReactNativeAsyncStorage.getItem(syncErrorKey(uid)).then(parse),
    ReactNativeAsyncStorage.getItem(`last_sms_scan_report:${uid}`).then(parse),
  ]);
  return { pending: compactQueue(await readQueue(uid)).length, lastError, lastScan };
}

/**
 * Commits now, or queues for later. Offline, Firestore never settles the write,
 * so give up waiting after a few seconds and let the UI move on (I9).
 */
// Resolves to { created, skippedExisting, queued, error }; queued > 0 when the writes went to the queue.
// Online, a full 90-day scan can take longer than the timeout; the commit keeps running,
// so once it lands its queued copy is dropped again (otherwise every refresh re-queued
// the whole scan and "pending" grew by hundreds per tap).
// Commits still running after their 4 s race. A flush waits for them first, otherwise it would
// read "what exists" before they land and re-send their CREATEs over the user's later edits.
const inFlight = new Set();

async function writeOrQueue(uid, writes) {
  let timer;
  let error = null;
  let pendingReason = 'slow';
  const commit = commitWrites(uid, writes);
  // Only new-transaction (CREATE) commits can be re-sent over later edits; edits never need waiting for.
  if (writes.some((w) => w.action === 'CREATE')) {
    inFlight.add(commit);
    commit.then(() => inFlight.delete(commit), () => inFlight.delete(commit));
  }
  try {
    const res = await Promise.race([
      commit,
      new Promise((resolve) => { timer = setTimeout(() => resolve(null), WRITE_TIMEOUT_MS); }),
    ]);
    if (res !== null) {
      await clearSyncError(uid);
      return { ...res, queued: 0, error: null };
    }
    // Still running: its outcome must not be thrown away (that hid the Nov 2026 sync outage)
    commit.then(
      () => Promise.all([unqueueWrites(uid, writes), clearSyncError(uid)]),
      (err) => recordSyncError(uid, '[sync] background commit failed', err),
    );
  } catch (err) {
    console.log('Write failed, queuing offline', err?.message);
    const offline = /offline/i.test(err?.message || '');
    pendingReason = offline ? 'offline' : 'error';
    if (!offline) await recordSyncError(uid, '[sync] commit failed', err);
    error = err?.code ? String(err.code) : err?.message || 'unknown';
  } finally {
    clearTimeout(timer);
  }
  await queuePendingWrites(uid, writes);
  return { created: 0, skippedExisting: 0, queued: writes.length, error, pendingReason };
}

// Returns { created, skippedExisting, queued, error }
export async function syncTransactions(transactions) {
  const user = await ensureSignedIn();
  if (!transactions || transactions.length === 0) return { created: 0, skippedExisting: 0, queued: 0, error: null };
  return writeOrQueue(user.uid, transactions.map((t) => ({ action: 'CREATE', id: txId(t), data: t })));
}

const writeKey = (w) => `${w.action}:${w.id}`;

// Later write for the same doc replaces the earlier one, so re-queuing a scan never doubles it.
// Also compacts queues already bloated by the old behaviour.
export function compactQueue(writes) {
  const byKey = new Map();
  for (const w of writes) {
    byKey.delete(writeKey(w));
    byKey.set(writeKey(w), w);
  }
  return [...byKey.values()];
}

async function readQueue(uid) {
  const q = await ReactNativeAsyncStorage.getItem(queueKey(uid));
  return q ? JSON.parse(q) : [];
}

async function queuePendingWrites(uid, items) {
  const writes = await readQueue(uid);
  await ReactNativeAsyncStorage.setItem(queueKey(uid), JSON.stringify(compactQueue([...writes, ...items])));
}

async function unqueueWrites(uid, items) {
  // Exact match only: a newer edit to the same doc queued meanwhile must stay (I8)
  const done = new Set(items.map((w) => JSON.stringify(w)));
  const writes = await readQueue(uid);
  await ReactNativeAsyncStorage.setItem(queueKey(uid), JSON.stringify(writes.filter((w) => !done.has(JSON.stringify(w)))));
}

let flushing = null;
export function flushPendingWrites() {
  // One flush at a time: two overlapping flushes would each drop the same prefix
  if (!flushing) flushing = doFlush().finally(() => { flushing = null; });
  return flushing;
}

async function doFlush() {
  // Never create a guest account just to flush: no user means nothing of theirs to send
  await auth.authStateReady?.();
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  // Bounded: an offline commit never settles until reconnect, and the flush must not hang on it.
  if (inFlight.size) await Promise.race([Promise.allSettled([...inFlight]), new Promise((r) => setTimeout(r, 20000))]);
  const writes = compactQueue(await readQueue(uid));
  if (writes.length === 0) return;
  try {
    // One read of what exists, then chunks: each landed chunk leaves the queue at once,
    // so a failure part-way never re-sends (or strands) what already reached the server
    const skip = writes.some((w) => w.action === 'CREATE') ? await loadSkipSet(uid) : new Set();
    for (let i = 0; i < writes.length; i += FLUSH_CHUNK) {
      const chunk = writes.slice(i, i + FLUSH_CHUNK);
      await commitWrites(uid, chunk, skip);
      // Only drop what was flushed; anything queued meanwhile stays (I8)
      await unqueueWrites(uid, chunk);
    }
    await clearSyncError(uid);
    console.log('[sync] flushed', writes.length, 'queued writes');
  } catch (err) {
    // Being offline isn't an error worth a red pill; it just waits.
    if (!/^offline/i.test(err?.message || '')) await recordSyncError(uid, '[sync] flush failed', err);
  }
}

export async function fetchTransactions() {
  const user = await ensureSignedIn();
  try {
    const snap = await getDocs(query(txCol(user.uid), orderBy('date', 'desc')));
    const data = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    await ReactNativeAsyncStorage.setItem(cacheKey(user.uid), JSON.stringify(data));
    refreshWidgets();
    return data;
  } catch (err) {
    console.log('fetchTransactions: Network failed, falling back to cache');
    const cached = await ReactNativeAsyncStorage.getItem(cacheKey(user.uid));
    return cached ? JSON.parse(cached) : [];
  }
}

// One transaction as stored now (server, else this user's cache); null if it's gone.
export async function getTransaction(id) {
  const user = await ensureSignedIn();
  try {
    const snap = await getDoc(doc(txCol(user.uid), id));
    return snap.exists() ? { ...snap.data(), id } : null;
  } catch (err) {
    const cached = JSON.parse((await ReactNativeAsyncStorage.getItem(cacheKey(user.uid))) || '[]');
    return cached.find((t) => t.id === id) || null;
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
  const t = await getTransaction(id).catch(() => null);
  await writeOrQueue(user.uid, [{ action: 'DELETE', id, key: sourceKey(t) }]);
}

export async function updateTransaction(id, data) {
  const user = await ensureSignedIn();
  await writeOrQueue(user.uid, [{ action: 'SET', id, data }]);
}

export async function splitTransaction(parentTx, splits) {
  const user = await ensureSignedIn();
  const now = Date.now();
  const writes = [];
  const childIds = [];

  splits.forEach((split, i) => {
    const childId = `split_${now}_${i}_${Math.round(split.amount * 100)}`;
    childIds.push(childId);
    writes.push({
      action: 'SET',
      id: childId,
      data: {
        amount: split.amount,
        type: parentTx.type,
        merchant: parentTx.merchant || parentTx.category,
        category: split.category || parentTx.category,
        currency: parentTx.currency || 'INR',
        notes: split.notes || parentTx.notes || '',
        bank: parentTx.bank || 'Manual',
        raw: `Split from payment (₹${parentTx.amount})`,
        date: parentTx.date,
        accountId: split.accountId || null,
        splitFrom: parentTx.id,
        source: 'manual',
      },
    });
  });

  writes.push({
    action: 'SET',
    id: parentTx.id,
    data: {
      ...parentTx,
      isSplitParent: true,
      splitInto: childIds,
    },
  });

  await writeOrQueue(user.uid, writes);
  return childIds;
}

// Fields the user can change; a copy that differs in any of them was edited and is kept
const USER_FIELDS = ['amount', 'type', 'merchant', 'category', 'notes', 'currency', 'date', 'bank'];
const dedupeKey = (uid) => `dedupe_v1_done:${uid}`;
const sameUserFields = (a, b) => USER_FIELDS.every((f) => JSON.stringify(a[f] ?? null) === JSON.stringify(b[f] ?? null));
const isManual = (t) => t.source === 'manual' || t.raw === 'Manually added/edited';

/**
 * One-time cleanup of duplicate SMS transactions (same source message) left by earlier versions.
 * Keeps the oldest copy (createdAt, else id order); deletes only copies identical to it in every
 * user-editable field. No tombstones, so nothing the user deleted is affected. Online only.
 * Resolves to the number of docs removed.
 */
export async function dedupeTransactionsOnce() {
  const uid = auth.currentUser?.uid;
  if (!uid || (await ReactNativeAsyncStorage.getItem(dedupeKey(uid)))) return 0;
  let snap;
  try {
    snap = await getDocs(txCol(uid));
  } catch (e) {
    return 0;
  }
  if (snap.metadata?.fromCache) return 0;
  const groups = new Map();
  for (const d of snap.docs) {
    const t = d.data();
    const k = !isManual(t) && sourceKey(t);
    if (!k) continue;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push({ id: d.id, t });
  }
  const remove = [];
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    list.sort((a, b) => (a.t.createdAt ?? Infinity) - (b.t.createdAt ?? Infinity) || (a.id < b.id ? -1 : 1));
    const [keep, ...rest] = list;
    rest.filter((c) => sameUserFields(c.t, keep.t)).forEach((c) => remove.push(c.id));
  }
  for (let i = 0; i < remove.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    remove.slice(i, i + BATCH_LIMIT).forEach((id) => batch.delete(doc(txCol(uid), id)));
    await batch.commit();
  }
  await ReactNativeAsyncStorage.setItem(dedupeKey(uid), String(Date.now()));
  if (remove.length) console.log('Removed', remove.length, 'duplicate transactions');
  return remove.length;
}

// Accounts live at users/{uid}/accounts/{id}, cached per user in AsyncStorage.
// The cache is written first so the UI never waits on the network; writes that don't
// reach Firestore within a few seconds stay marked pending and are retried on the next online list.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { refreshWidgets } from '../widgets/refresh';
import { collection, doc, getDocs, setDoc, deleteDoc } from 'firebase/firestore';
import { db, ensureSignedIn } from './firebase';

const WRITE_TIMEOUT_MS = 4000;
const cacheKey = (uid) => `cached_accounts:${uid}`;
const col = (uid) => collection(db, 'users', uid, 'accounts');

async function readCache(uid) {
  try { return JSON.parse((await AsyncStorage.getItem(cacheKey(uid))) || '[]'); } catch { return []; }
}
const writeCache = (uid, list) => AsyncStorage.setItem(cacheKey(uid), JSON.stringify(list)).then(() => { refreshWidgets(); });

// true when the write landed, false when it timed out or failed (it stays pending)
async function tryWrite(promise) {
  let timer;
  try {
    return await Promise.race([promise.then(() => true), new Promise((r) => { timer = setTimeout(() => r(false), WRITE_TIMEOUT_MS); })]);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

const strip = ({ _pending, _deleted, ...a }) => a;

export async function listAccounts() {
  const { uid } = await ensureSignedIn();
  const cached = await readCache(uid);
  let server;
  try {
    const snap = await getDocs(col(uid));
    if (snap.metadata?.fromCache) throw new Error('cache only');
    server = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
  } catch {
    return cached.filter((a) => !a._deleted).map(strip);
  }
  // Push anything still pending from an offline session, then trust the server
  const pending = cached.filter((a) => a._pending || a._deleted);
  const byId = new Map(server.map((a) => [a.id, a]));
  for (const a of pending) {
    if (a._deleted) { await tryWrite(deleteDoc(doc(col(uid), a.id))); byId.delete(a.id); } else if (await tryWrite(setDoc(doc(col(uid), a.id), strip(a)))) byId.set(a.id, strip(a));
  }
  const list = [...byId.values()];
  await writeCache(uid, list);
  return list;
}

export async function saveAccount(input) {
  const { uid } = await ensureSignedIn();
  const now = new Date().toISOString();
  const account = {
    closed: false,
    openingAt: now,
    openingBalance: 0,
    ...input,
    id: input.id || `acc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    updatedAt: now,
  };
  const data = Object.fromEntries(Object.entries(account).filter(([, v]) => v !== undefined));
  const others = (await readCache(uid)).filter((a) => a.id !== data.id);
  await writeCache(uid, [...others, { ...data, _pending: true }]);
  if (await tryWrite(setDoc(doc(col(uid), data.id), data))) {
    await writeCache(uid, [...(await readCache(uid)).filter((a) => a.id !== data.id), data]);
  }
  return data;
}

/** Merges fields into existing accounts (e.g. balances reported by SMS). */
export async function updateAccounts(updates) {
  const { uid } = await ensureSignedIn();
  const cached = await readCache(uid);
  for (const u of updates) {
    const cur = cached.find((a) => a.id === u.id);
    if (cur) await saveAccount({ ...strip(cur), ...u });
  }
}

export async function deleteAccount(id) {
  const { uid } = await ensureSignedIn();
  const cached = await readCache(uid);
  await writeCache(uid, cached.map((a) => (a.id === id ? { id, _deleted: true } : a)));
  if (await tryWrite(deleteDoc(doc(col(uid), id)))) {
    await writeCache(uid, (await readCache(uid)).filter((a) => a.id !== id));
  }
}

// Investments live at users/{uid}/investments/{id}, cached per user in AsyncStorage (investments:${uid}).
// Mirrors accounts.js: the cache is written first so the UI never waits on the network; writes that
// don't reach Firestore within a few seconds stay marked pending and are retried on the next online list.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { refreshWidgets } from '../widgets/refresh';
import { collection, doc, getDocs, setDoc, deleteDoc } from 'firebase/firestore';
import { db, ensureSignedIn } from './firebase';

const WRITE_TIMEOUT_MS = 4000;
const cacheKey = (uid) => `investments:${uid}`;
const col = (uid) => collection(db, 'users', uid, 'investments');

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

export async function listInvestments() {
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
  const pending = cached.filter((a) => a._pending || a._deleted);
  const byId = new Map(server.map((a) => [a.id, a]));
  // Anything whose retry didn't land stays in the cache with its flag, so it's retried next time
  // instead of being dropped (a rejected write would otherwise be lost for good).
  const stillPending = new Map();
  for (const a of pending) {
    if (a._deleted) {
      if (!(await tryWrite(deleteDoc(doc(col(uid), a.id))))) stillPending.set(a.id, { id: a.id, _deleted: true });
      byId.delete(a.id);
    } else if (await tryWrite(setDoc(doc(col(uid), a.id), strip(a)))) {
      byId.set(a.id, strip(a));
    } else {
      byId.set(a.id, strip(a));
      stillPending.set(a.id, { ...a, _pending: true });
    }
  }
  const list = [...byId.values()];
  await writeCache(uid, [...list.map((a) => stillPending.get(a.id) || a), ...[...stillPending.values()].filter((a) => a._deleted)]);
  return list;
}

export async function saveInvestment(input) {
  const { uid } = await ensureSignedIn();
  if (!uid) throw new Error('Authentication required');
  if (!input?.type || typeof input.type !== 'string') throw new Error('Investment type is required');
  const now = new Date().toISOString();
  const cached = await readCache(uid);
  const existing = input.id ? cached.find((a) => a.id === input.id) : null;
  const inv = {
    closed: false,
    ...strip(input),
    id: input.id || `inv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    createdAt: input.createdAt || existing?.createdAt || now,
    updatedAt: now,
  };
  const data = Object.fromEntries(Object.entries(inv).filter(([, v]) => v !== undefined));
  await writeCache(uid, [...cached.filter((a) => a.id !== data.id), { ...data, _pending: true }]);
  if (await tryWrite(setDoc(doc(col(uid), data.id), data))) {
    await writeCache(uid, [...(await readCache(uid)).filter((a) => a.id !== data.id), data]);
  }
  return data;
}

/** Sets the user-entered price/value and stamps valueUpdatedAt. */
export async function updateInvestmentValue(id, fields) {
  const { uid } = await ensureSignedIn();
  const cur = (await readCache(uid)).find((a) => a.id === id && !a._deleted);
  if (!cur) throw new Error('Investment not found');
  return saveInvestment({ ...strip(cur), ...fields, valueUpdatedAt: new Date().toISOString() });
}

export async function deleteInvestment(id) {
  const { uid } = await ensureSignedIn();
  const cached = await readCache(uid);
  await writeCache(uid, cached.map((a) => (a.id === id ? { id, _deleted: true } : a)));
  if (await tryWrite(deleteDoc(doc(col(uid), id)))) {
    await writeCache(uid, (await readCache(uid)).filter((a) => a.id !== id));
  }
}

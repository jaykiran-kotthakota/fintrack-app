// In-memory stand-ins for the Firebase modules used by src/services/firebase.js.
// Each test file calls jest.mock('firebase/firestore', () => require('../../test/fakeFirebase').firestore) etc.
const store = new Map(); // path -> data
const state = { offline: false, cacheOnly: false, commits: [], user: { uid: 'u1', isAnonymous: true } };

const join = (parts) => parts.filter(Boolean).join('/');
const ref = (base, segs) => ({ path: join([base?.path, ...segs]) });

const pending = () => new Promise(() => {}); // what Firestore does offline: never settles

const firestore = {
  initializeFirestore: jest.fn(() => ({})),
  getFirestore: jest.fn(() => ({})),
  persistentLocalCache: jest.fn((o) => ({ kind: 'persistent', ...o })),
  persistentMultipleTabManager: jest.fn(() => ({})),
  memoryLocalCache: jest.fn(() => ({ kind: 'memory' })),
  collection: (base, ...segs) => ref(base, segs),
  doc: (base, ...segs) => ref(base, segs),
  query: (col) => col,
  orderBy: () => null,
  getDoc: async (r) => {
    if (state.offline) throw new Error('offline');
    return { exists: () => store.has(r.path), data: () => store.get(r.path), id: r.path.split('/').pop() };
  },
  getDocs: async (col) => {
    if (state.offline) throw new Error('offline');
    // Simulate a collection the deployed rules refuse, optionally after a delay (like Firestore retries).
    const fail = state.readFailures?.[col.path.split('/').pop()];
    if (fail) {
      if (fail.delayMs) await new Promise((r) => setTimeout(r, fail.delayMs));
      throw Object.assign(new Error(fail.message || fail.code), { code: fail.code });
    }
    const docs = [...store.entries()]
      .filter(([p]) => p.startsWith(col.path + '/') && !p.slice(col.path.length + 1).includes('/'))
      .map(([p, data]) => ({ id: p.split('/').pop(), data: () => data }));
    if (state.cacheOnly) return { docs: [], empty: true, metadata: { fromCache: true } };
    return { docs, empty: !docs.length, metadata: { fromCache: false } };
  },
  setDoc: (r, data, opts) => {
    if (state.offline) return pending();
    store.set(r.path, opts?.merge ? { ...store.get(r.path), ...data } : { ...data });
    return Promise.resolve();
  },
  deleteDoc: (r) => {
    if (state.offline) return pending();
    store.delete(r.path);
    return Promise.resolve();
  },
  writeBatch: () => {
    const ops = [];
    return {
      set: (r, data, opts) => ops.push(['set', r, data, opts]),
      delete: (r) => ops.push(['delete', r]),
      commit: async () => {
        if (state.offline) return pending();
        if (state.commitDelayMs) await new Promise((r) => setTimeout(r, state.commitDelayMs));
        if (ops.length > 500) throw new Error('batch too large');
        state.commits.push(ops.length);
        for (const [op, r, data, opts] of ops) {
          if (op === 'delete') store.delete(r.path);
          else store.set(r.path, opts?.merge ? { ...store.get(r.path), ...data } : { ...data });
        }
      },
    };
  },
};

const auth = {
  initializeAuth: jest.fn(() => authObj),
  getAuth: jest.fn(() => authObj),
  GoogleAuthProvider: { credential: jest.fn((t) => ({ idToken: t })) },
  signInWithCredential: jest.fn(),
  linkWithCredential: jest.fn(),
  linkWithPopup: jest.fn(),
  signInWithPopup: jest.fn(),
  onAuthStateChanged: jest.fn(),
  signOut: jest.fn(async () => { authObj.currentUser = null; }),
  signInAnonymously: jest.fn(),
  getReactNativePersistence: jest.fn(),
  browserLocalPersistence: {},
  browserPopupRedirectResolver: {},
};
const authObj = { get currentUser() { return state.user; }, set currentUser(u) { state.user = u; }, authStateReady: async () => {} };

const app = { initializeApp: jest.fn(() => ({})), getApp: jest.fn(), getApps: jest.fn(() => []) };
const analytics = { getAnalytics: jest.fn(), isSupported: jest.fn(async () => false) };

function reset() {
  store.clear();
  state.offline = false;
  state.cacheOnly = false;
  state.commits = [];
  state.commitDelayMs = 0;
  state.readFailures = {};
  state.user = { uid: 'u1', isAnonymous: true };
}

module.exports = { firestore, auth, app, analytics, store, state, reset, authObj };

// Firestore security rules (M17). Run with: npm run test:rules (starts the Firestore emulator).
import { test, before, after, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, deleteDoc, collection, getDocs } from 'firebase/firestore';

let env;
before(async () => {
  env = await initializeTestEnvironment({ projectId: 'fintrack-rules-test', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
});
after(() => env?.cleanup());
beforeEach(() => env.clearFirestore());

const tx = { date: 1, amount: 250, merchant: 'Swiggy', type: 'debit', category: 'Food & Dining' };

test('owner can write, read and delete own transactions', async () => {
  const db = env.authenticatedContext('alice').firestore();
  await assertSucceeds(setDoc(doc(db, 'users/alice/transactions/t1'), tx));
  await assertSucceeds(getDoc(doc(db, 'users/alice/transactions/t1')));
  await assertSucceeds(getDocs(collection(db, 'users/alice/transactions')));
  await assertSucceeds(setDoc(doc(db, 'users/alice/deleted/t1'), { deletedAt: 1 }));
  await assertSucceeds(deleteDoc(doc(db, 'users/alice/transactions/t1')));
});

test("cannot read another user's transactions", async () => {
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'users/alice/transactions/t1'), tx));
  await assertFails(getDoc(doc(env.authenticatedContext('mallory').firestore(), 'users/alice/transactions/t1')));
  await assertFails(getDocs(collection(env.authenticatedContext('mallory').firestore(), 'users/alice/transactions')));
});

test("cannot write another user's transactions", async () => {
  await assertFails(setDoc(doc(env.authenticatedContext('mallory').firestore(), 'users/alice/transactions/t1'), tx));
});

test('unauthenticated access denied', async () => {
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'users/alice/transactions/t1')));
});

test('nothing outside users/{uid} is open', async () => {
  await assertFails(setDoc(doc(env.authenticatedContext('alice').firestore(), 'public/x'), { a: 1 }));
});

test('owner can write an investment, another user cannot', async () => {
  const inv = { type: 'stock', name: 'Infosys', qty: 10, avgPrice: 1500 };
  await assertSucceeds(setDoc(doc(env.authenticatedContext('alice').firestore(), 'users/alice/investments/i1'), inv));
  await assertFails(setDoc(doc(env.authenticatedContext('mallory').firestore(), 'users/alice/investments/i1'), inv));
  await assertFails(getDoc(doc(env.authenticatedContext('mallory').firestore(), 'users/alice/investments/i1')));
});

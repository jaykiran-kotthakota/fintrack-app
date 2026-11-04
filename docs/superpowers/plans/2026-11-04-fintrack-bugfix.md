# FinTrack Bug-Fix Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the 4 Critical and 11 Important bugs found in the 2026-11-04 audit without changing FinTrack's features or look. Every fix gets a test that failed before the fix.

**Architecture:** No restructuring. Add jest-expo so the pure parsers in `src/utils/*` and `src/services/importer.js` can be tested. Every parser fix starts from a real failing sample string taken from the audit.

**Tech Stack:** stays the same (Expo SDK 51). The SDK upgrade is a **separate plan**: it's needed for Google Play target API 35+ and the 16 KB page-size rule, and it shouldn't be mixed with bug fixes.

## Global Constraints

- Don't change UI copy or styling except where a fix requires it.
- Every Critical or Important fix comes with a regression test named after its audit number, e.g. `C1 csv dd/mm dates`.
- Timezone for date tests: `Asia/Kolkata` (set `TZ` in the jest config).

## Review Focus

1. **Real bank formats:** HDFC, ICICI, SBI and Axis SMS bodies, one of each, must parse. Collect anonymised samples in `src/utils/__fixtures__/sms.json`.
2. **Re-running an import:** importing the same statement twice creates no duplicates and doesn't overwrite the user's edits.
3. **Logging out and in as another user:** none of the previous user's data appears.

### Task 0: Repo hygiene and test harness

- [ ] **Step 1:** Write a proper `.gitignore` (`node_modules/`, `dist/`, `.expo/`, `android/`, `*.swp`, `.DS_Store`, `.env`). Then run `git rm -r --cached node_modules dist` and delete `src/screens/.AddTransactionScreen.js.swp`.
- [ ] **Step 2:** Commit the currently uncommitted work as its own commit, `chore: snapshot work in progress`, so the fixes show up as clean diffs.
- [ ] **Step 3:** Run `npx expo install jest-expo jest -- --save-dev` and add a jest config with `TZ=Asia/Kolkata`. Add one trivial test of `format.js` and check that `npx jest` passes.
- [ ] **Step 4:** Commit `chore: gitignore and test harness (M20)`.

### Task 1: Parser fixes (C1, C4, I5, I6, I7)

**Files:** `src/services/importer.js:34`, `src/utils/statementParser.js:19,60,156`, `src/utils/smsParser.js:14,19,84`. Tests: `src/utils/__tests__/statementParser.test.js`, `smsParser.test.js` and `src/services/__tests__/importer.test.js`.

- [ ] **Step 1: Failing tests, using the audit's exact inputs**
  - **C1:** a CSV row `05/10/2026,...` gives a date of 5 Oct 2026.
  - **C4:** `'20.10.2026 UPI SWIGGY 250.00'` gives amount 250, merchant `Swiggy`, date 20 Oct.
  - **I6:** `'20 Oct 10:30 AM'` gives year 2026 when parsed in 2026, not 2010.
  - **I7:** single-column `'ACH D- MICROSOFT'` is a debit, while `'... CR'` is a credit.
  - **I5:**
    - a message ending `…to VPA merchant@ybl` parses with merchant `merchant@ybl`
    - `'JOHN ONEILL'` stays whole
    - a debit alert that also contains `Available Bal` is kept
- [ ] **Step 2:** Run `npx jest src/utils src/services` and expect FAIL on each.
- [ ] **Step 3:** Fix:
  - **C1:** read CSV with `raw: true` and parse dates with `findDate`.
  - **C4:** remove date matches from the text before extracting money.
  - **I6:** add `(?!:)` after the year so a time isn't read as one.
  - **I7:** match `\bcr\b` instead of any "cr" in the text.
  - **I5:** use `\b` and `(?=\s|[.,]|$)` boundaries, and only drop balance-only messages when there's no debit or credit verb.
- [ ] **Step 4:** Run the tests and expect PASS.
- [ ] **Step 5:** Commit `fix(parsers): dates, amounts, credit detection, SMS formats`.

### Task 2: Data integrity on SMS re-scan and offline queue (C3, I8, I9, I10)

**Files:** `src/services/firebase.js:104-169` and `src/services/networkMonitor.js:16`. Test: `src/services/__tests__/firebase.test.js`, with Firestore functions mocked.

- [ ] **Step 1: Failing tests**
  - **C3:** a re-scan doesn't overwrite a user-edited category and doesn't recreate a deleted transaction. That needs a `deletedTxIds` set stored per user.
  - **I10:** saving 2,000 transactions results in multiple batches of at most 450 each.
  - **I8:** an item queued during a flush survives the flush, and the queue flushes on app start.
- [ ] **Step 2:** Run the tests and expect FAIL.
- [ ] **Step 3:** Fix:
  - **C3:** create the document only if it doesn't exist (a `create` precondition, or check first).
  - **I10:** split writes into chunks of 450.
  - **I8:** remove only the queue entries that were actually flushed, and flush on startup.
  - **I9:** enable `persistentLocalCache` and stop awaiting the server's acknowledgement for UI spinners.
- [ ] **Step 4:** Run the tests and expect PASS.
- [ ] **Step 5:** Commit `fix(sync): no overwrite on rescan, chunked batches, safe offline queue`.

### Task 3: Auth and account isolation (C2, I11, I12)

**Files:** `App.js:180`, `src/services/firebase.js:66-104`, `src/components/GoogleSignInButton*.js`. Port the linking logic from Nudge's `src/sync/google.js`.

- [ ] **Step 1: Failing tests**
  - **C2:** an anonymous user is routed to the app, not the login screen.
  - **I11:** logout clears `cached_transactions`, `pending_writes`, `user_profile` and `onboarding_done`, and cancels scheduled digests.
  - **I12:** a web Google sign-in links the anonymous user, keeping the same uid. If that Google account is already in use, the guest's transactions are merged into it.
- [ ] **Step 2:** Run the tests and expect FAIL.
- [ ] **Step 3:** Fix.
  - In App.js, `isAuthenticated = !!user`.
  - Key the AsyncStorage caches by uid.
  - Use `upgradeToGoogle`, copied from Nudge.
  - Upgrade Google Sign-In handling to read both `res.data.idToken` and `res.idToken`.
- [ ] **Step 4:** Run the tests and expect PASS.
- [ ] **Step 5:** Commit `fix(auth): guest entry, per-user caches, link instead of replace`.

### Task 4: Display and platform fixes (I13, I14, I15)

- [ ] **Step 1: Failing tests**
  - **I14:** exporting a transaction dated local midnight on 5 Nov gives `2026-11-05`.
  - **I13:** with USD selected and no conversion, amounts show their original ₹ symbol. Ruling: the currency picker becomes "Display symbol for new entries" until real multi-currency support exists.
  - **I15:** on web, the Profile screen doesn't render the PDF, Sheet or Screenshot import rows.
- [ ] **Step 2:** Run the tests and expect FAIL.
- [ ] **Step 3:** Fix.
  - **I14:** format exported dates with a local `yyyy-MM-dd` formatter.
  - **I13:** store `currency` on each transaction; amounts show their own symbol.
  - **I15:** gate the import rows with `Platform.OS !== 'web'`.
- [ ] **Step 4:** Run the tests and expect PASS.
- [ ] **Step 5:** Commit `fix: local export dates, honest currency, hide native-only imports on web`.

### Task 5: Security quick wins (M17, M21)

- [ ] **Step 1:** Add `firestore.rules` with owner-only `users/{uid}/**` rules, copied from Nudge, plus an emulator test using Nudge's `tests/rules.test.mjs` pattern. The test must fail against allow-all rules and pass against the real ones.
- [ ] **Step 2:** Upgrade `xlsx` to the SheetJS 0.20.x CDN tarball, and bundle pdf.js 4.x locally with `isEvalSupported: false`.
- [ ] **Step 3:** Run the jest suite and the rules test; both should pass.
- [ ] **Step 4:** Commit `fix(security): firestore rules, patched pdf.js and SheetJS`.

### Task 6: Category edit doesn't save (user-reported, reproduced multiple times)

The user reports that changing a transaction's category through the edit option doesn't stick. Root cause unknown. Candidates: the audit's M19 (`AddTransactionScreen.js:58,68`, stale `TransactionDetailsScreen`), the SMS re-scan overwrite C3, or the `useTransactions` cache.

- [ ] **Step 1:** Use superpowers:systematic-debugging. Trace edit → save → Firestore → list or detail refresh, and find the exact cause.
- [ ] **Step 2:** Write a failing test that reproduces it (edit the category → reload → the category is the new one).
- [ ] **Step 3:** Fix the root cause, and fix the stale detail screen as well.
- [ ] **Step 4:** Run the tests and expect PASS.
- [ ] **Step 5:** Commit `fix: category edits persist`.

### Task 7: SMS scan once a day, plus manual refresh (user request)

Today the "Scan my SMS" (Permission) screen opens on every app launch.

- [ ] **Step 1: Failing tests** for `shouldAutoScan(lastScanAt, now) → boolean`. It returns true only when `lastScanAt` is missing or falls on an earlier local calendar day, using Asia/Kolkata.
- [ ] **Step 2:**
  - Store `last_sms_scan_at` in AsyncStorage (keyed by uid).
  - The app skips the Permission screen and goes straight to Main when a scan already ran today.
  - The scan runs in the background (no full screen) once a day after that.
- [ ] **Step 3:** Add a **refresh icon** (Ionicons `refresh`) in two places:
  - the Home header beside the notifications bell
  - a Profile row "Refresh from SMS"

  Both run the scan in place, spin while it runs, and show a toast such as "Added N new transactions". They are Android only; hide them on web and iOS.
- [ ] **Step 4:** Run the tests and expect PASS, then commit `feat: daily auto-scan and manual SMS refresh`.

**Deferred minors:** M16 (repeated digest notifications), M18 (categorizer substring matches and the hardcoded "prognos" keyword) and M19 (category picker glitches). These go in a follow-up after the SDK upgrade plan.

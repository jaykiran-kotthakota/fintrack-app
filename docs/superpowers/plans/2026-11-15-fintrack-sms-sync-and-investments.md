# FinTrack: SMS Sync Fix + Investments Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:**
- **SMS sync:** bank SMS sync again (no new SMS transactions since 6 Nov; a manual entry on 8 Nov is the latest), and every scan leaves a visible report so the next failure is obvious.
- **Investments:** a "Savings & investments" area on the Money tab, where the user adds any number of stocks, mutual funds/SIPs, FDs, RDs, gold, retirement funds and others by hand.

**Architecture:**
- **SMS:** first make each scan record what it did (`ScanReport`), then use that report on the phone to find the root cause, then fix it test-first.
- **Investments:** a new `users/{uid}/investments` collection, stored the same way as `src/services/accounts.js` (saved on the phone first, sent to Firestore and retried). All valuation maths lives in the pure module `src/utils/investments.js`. Investments count as assets in net worth.

**Tech Stack:** Expo SDK 51 bare workflow, firebase JS SDK, AsyncStorage, `react-native-get-sms-android`, jest-expo.

**Spec:** the user's requests of 2026-11-15:
1. "fintrack is not syncing the msgs from sms, it was synced last on 6th nov and i was able to see the last transaction on 8th nov which is manually"
2. "on money tab … under saving user can select stocks, sips, fd … user can add manually … multiple stocks, sips".

UI rules: `/Users/jay/Downloads/Development/docs/suite-spec-2026-11.md` §2–5 and §8.

## Global Constraints
- **Branch:** `round4`, cut from `round3`. Commit each task. Never push.
- **Native code:** this plan adds no native libraries, so everything ships to installed 1.3.0 apps with `npx eas-cli@latest update --channel preview --platform android`.
- **Money:** amounts are rupee numbers, displayed with `formatCurrency`, and rounded with `round2` from `src/utils/money.js` for display only.
- **Dates:** "today" means the local calendar day in Asia/Kolkata. The jest config already sets `TZ=Asia/Kolkata`.
- **Prices:** no live market prices. Every current price or value is entered by the user and stamped with `valueUpdatedAt`.
- **Copy:** every error goes through `describeError`; every confirmation uses `useDialog`.

## Review Focus
1. **A slow but working connection:** a save taking longer than 4 s must not be reported as "offline". The spinner shows until it lands or truly fails (Task 2).
2. **A side collection that can't be read** (for example `deleted`): saving new transactions still works (Task 2).
3. **A SIP started on the 31st:** months without a 31st count that month's instalment on the last day of the month (Task 3).
4. **An FD whose maturity date has passed:** the current value stops at the maturity amount and shows "Matured" (Task 3).
5. **A stock with no current price entered:** current value = invested, and the gain shows "—", not ₹0 or NaN (Task 3).

---

### Evidence from the phone (2026-11-15, OnePlus 9R, FinTrack 1.3.0 EAS build)
- **Inbox:** 950 SMS in the last 90 days (`content query`, dates only), 78 of them since 6 Nov. So the SMS exist, and the 2,000 `maxCount` and the sort order are **ruled out** (the library returns newest first).
- **Scanning works:** tapping refresh toasts **"Found 287 transactions. They'll sync when you're online."** while the phone is on Wi-Fi. So reading and parsing work, and `syncTransactions` returned `null` (queued).
- **The queue never drains:** the Home chip shows **"308 pending"**, unchanged before and after the scan and still the same 60 s later.
- **The save didn't fail fast:** release builds do log JS (`'[bugsnag]', 'Loaded!'` appears under ReactNativeJS), yet no `Write failed, queuing offline` line appeared. So `commitWrites` did **not** throw within 4 s: the 4 s timeout won the race, and the background commit's outcome is thrown away (`commit.then(..., () => {})`).
- **Firestore config unchanged:** native still uses `experimentalForceLongPolling: true`, the same as the last working build (`08b39e27`).
- **Timing:** the last SMS sync on 6 Nov matches the bug-fix build (7 Nov), which added `getDocs(users/{uid}/deleted)` plus a whole-collection `getDocs(transactions)` before every write.

**Leading hypotheses, in order:**
- **(A) Rules deny the new collection:** fintrack-efb60's deployed rules don't allow `users/{uid}/deleted`. FinTrack's rules were never deployed from the repo. `getDocs` then fails slowly (after retries) and the background error is swallowed.
- **(B) The save is slower than 4 s and later fails** (timeout or quota). This also explains why pending never drains.
- **(C) The flush hits the same failure**, so all 308 stay stuck.

### Task 1: Stop swallowing sync errors and make every scan visible

**Files:** `src/services/firebase.js` (`writeOrQueue`, `commitWrites`, flush), `src/services/smsScan.js`, `src/screens/DashboardScreen.js` (the pending chip), `src/screens/ProfileScreen.js` ("SMS sync" row), `src/components/SmsRefresh.js`. Test: `src/services/__tests__/syncVisibility.test.js`

**Interfaces:**
- **`syncTransactions(txs)`** returns `{ created, skippedExisting, queued, error: string|null }`. Update its callers, `ImportScreen` and `PermissionScreen`.
- **Background errors are recorded:** when the 4 s race times out, the background commit's rejection is no longer discarded. It runs `console.warn('[sync] background commit failed', code, message)` and stores `{ at, code, message }` in AsyncStorage at `last_sync_error:${uid}`. A later successful commit or flush clears it.
- **The flush records too:** `flushQueue` logs and stores its failures the same way.
- **`runSmsScan(uid)`** returns a `ScanReport` and stores it at `last_sms_scan_report:${uid}`:
  ```
  { at, read, newestSmsAt, parsed, created, skippedExisting, queued, error }
  ```
- **`getSyncStatus(uid) → { pending: number, lastError: {at, code, message}|null, lastScan: ScanReport|null }`.**
- **Home pending chip:** "308 waiting to sync" when there's no error. When there is one, it reads "308 not synced — tap for details" in `colors.danger`, and tapping it opens a `useDialog.notify` with `describeError` text plus a **Retry now** button that calls `flushQueue`.
- **Profile row "SMS sync":** "Last checked 15 Nov, 10:42 · 950 messages · newest from 15 Nov · 12 added".

- [ ] **Step 1: Failing tests**
  - The 4 s timeout wins and then the commit rejects with `{code:'permission-denied'}` → `last_sync_error` is stored with that code, and a `console.warn` is emitted.
  - A later successful commit clears the error.
  - A flush failure is stored.
  - `getSyncStatus` reports pending and the error.
  - The `ScanReport` fields come from mocked reader, parser and sync.
- [ ] **Step 2:** Run `npx jest src/services/__tests__/syncVisibility` and expect FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npx jest` and expect all PASS.
- [ ] **Step 5:** Commit `fix(sync): never swallow background sync errors; scan report and sync status`.
- [ ] **Step 6: Collect evidence.** Run `npx eas-cli@latest update --channel preview --platform android --message "sync diagnostics"`. On the phone: open, Restart, tap refresh, wait 60 s, then tap the pending chip. Record the exact error code and `adb -s 3023ae6f logcat -d | grep "\[sync\]"`.

### Task 2: Fix the root cause and drain the 308 stuck writes

**Files:** decided by Task 1's evidence. Candidates: `firestore.rules` plus a deploy, `src/services/firebase.js`. Test: `src/services/__tests__/smsSyncRegression.test.js`

Use **superpowers:systematic-debugging**. Act on the recorded code:
- **`permission-denied` (hypothesis A):**
  - Make `firestore.rules` allow the owner on `users/{uid}/deleted/{id}` and `users/{uid}/accounts/{id}` (and later `investments`), and test it on the emulator, which must fail with the old rules.
  - **After the user confirms**, run `npx firebase-tools deploy --only firestore:rules --project fintrack-efb60`.
  - Also make `commitWrites` treat a `deleted` read failure as "no deletions known" for that read only, so an unreadable side collection never blocks saving.
- **`deadline-exceeded`, `unavailable` or no error with a hang (hypothesis B):**
  - Replace the whole-collection reads with window-scoped server reads. `getDocsFromServer(query(txCol, where('date','>=', minDate)))` reads only the scan window (the last successful scan − 2 days, at most 90 days).
  - Same for `deleted`, using `where('deletedAt','>=', minDate)`.
  - Commit in chunks of 450, each with its own 20 s timeout.
  - A timeout means "still saving" (the spinner stays) and only a real failure goes to the queue. Use `NetInfo.fetch().isConnected === false` to tell real offline apart.
- **Any other cause:** cite the evidence, write a reproducing test and fix it.

- [ ] **Step 1:** Write the failing regression test with the recorded error. Example: a mocked `getDocs` for `deleted` rejects `permission-denied` → `syncTransactions` still creates the new transactions, with `queued: 0`.
- [ ] **Step 2:** Run it and expect FAIL.
- [ ] **Step 3:** Fix the root cause. Then make `flushQueue` drain the existing queue in chunks, and add a test with a queue of 308 CREATEs, of which 290 already exist on the server → 18 created and the queue empties.
- [ ] **Step 4:** Run `npx jest` (and `npm run test:rules` if the rules changed) and expect PASS.
- [ ] **Step 5:** Ship it with an over-the-air update. Expected on the phone:
  - The pending chip disappears.
  - Activity shows SMS transactions after 6 Nov.
  - The Profile "SMS sync" row shows "… added N".
- [ ] **Step 6:** Commit `fix(sms): <root cause in one line>; drain stuck queue`.

### Task 3: Investment valuation maths

**Files:** create `src/utils/investments.js`. Test: `src/utils/__tests__/investments.test.js`

**Interfaces:**
- **`INVESTMENT_TYPES`**, with display labels and Ionicons:
  - `stock` "Stocks" `trending-up`
  - `mf` "Mutual funds & SIPs" `pie-chart`
  - `fd` "Fixed deposits" `lock-closed`
  - `rd` "Recurring deposits" `repeat`
  - `gold` "Gold" `diamond`
  - `retirement` "PPF / EPF / NPS" `umbrella`
  - `other` "Other" `ellipsis-horizontal`
- **Investment shape** (shared fields): `{ id, type, name, createdAt, updatedAt, closed: boolean, notes? }`. Per type:
  - stock: `qty, avgPrice, currentPrice?, valueUpdatedAt?`
  - mf: `mode: 'sip'|'lumpsum'|'both', sipAmount?, sipDay? (1–31), startDate (YYYY-MM-DD), lumpsum?, currentValue?, valueUpdatedAt?`
  - fd: `principal, ratePct, startDate, tenureMonths, compounding: 'quarterly'|'monthly'|'yearly'` (default quarterly)
  - rd: `monthlyAmount, ratePct, startDate, tenureMonths`
  - gold: `grams, buyPricePerGram, currentPricePerGram?, valueUpdatedAt?`
  - retirement: `kind: 'PPF'|'EPF'|'NPS', invested, currentValue, valueUpdatedAt?`
  - other: `invested, currentValue?, valueUpdatedAt?`
- **`valuation(inv, today = 'YYYY-MM-DD') → { invested, current, gain|null, gainPct|null, maturityDate?, maturityValue?, matured?: boolean, nextSipDate? }`:**
  - **stock:** invested = qty·avgPrice. current = qty·currentPrice, or invested with gain `null` when there's no current price.
  - **mf:** invested = lumpsum + sipAmount·`sipInstallments(startDate, sipDay, today)`. current = currentValue, or invested with gain `null`. `nextSipDate` is the next SIP date on or after today.
  - **fd:** compound interest at `ratePct` with the chosen compounding, from `startDate` to `min(today, maturityDate)`. `maturityDate` = startDate + tenureMonths. `matured` = today ≥ maturityDate.
  - **rd:** sum of each instalment compounded quarterly to the valuation date; maturity value uses the maturity date.
  - **gold:** invested = grams·buyPricePerGram; current uses currentPricePerGram if set.
  - **retirement and other:** use the stored values.
- **`sipInstallments(startDate, sipDay, today) → number`:** instalment dates on or before today. In a month with no `sipDay`, the instalment falls on the last day of the month.
- **`portfolioSummary(investments, today) → { invested, current, gain, gainPct, byType: [{type, invested, current}], upcoming: [{id, name, kind: 'sip'|'maturity', date}] }`:**
  - closed investments are excluded
  - `upcoming` covers the next 30 days, sorted by date
  - `gain` only sums holdings whose gain is not null

- [ ] **Step 1: Failing tests, with exact values**
  - **Stock:** 10 @ ₹1,500 with current ₹1,650 → invested 15,000, current 16,500, gain 1,500, gainPct 10.
  - **Stock with no price:** gain is `null`.
  - **MF SIP:** ₹5,000 on day 5 from 2026-08-05, valued at 2026-11-15 → 4 instalments, invested 20,000, nextSipDate 2026-12-05.
  - **SIP day 31** from 2026-01-31, valued at 2026-03-15 → dates 01-31 and 02-28, so 2 instalments.
  - **FD:** ₹1,00,000 at 7% quarterly, 12 months, from 2025-11-15 → maturityValue 107,185.90 (to the paisa) and `matured: true` on 2026-11-15. Valued at 2026-05-15 (181 days), current is 103,501.10 (±0.5).
  - **RD:** ₹2,000/month at 6.5%, 12 months → maturityValue within ±1 of 24,857.29 (each instalment compounded quarterly for its remaining months).
  - **Gold:** 10 g @ 6,000 with current 7,200 → gain 12,000.
  - **`portfolioSummary`:**
    - totals match the sum of the holdings
    - a closed holding is excluded
    - `upcoming` lists the SIP on 12-05 and an FD maturing within 30 days, in date order
- [ ] **Step 2:** Run `npx jest src/utils/__tests__/investments` and expect FAIL.
- [ ] **Step 3:** Implement. FD compounding: `principal·(1 + r/n)^(n·t)`, with t in years from the day count / 365, and n = 4, 12 or 1.
- [ ] **Step 4:** Run the tests and expect PASS.
- [ ] **Step 5:** Commit `feat(investments): valuation maths for stocks, SIPs, FD, RD, gold, retirement`.

### Task 4: Investments storage + net worth

**Files:** create `src/services/investments.js`; modify `src/utils/money.js` (`netWorth` gains an `investments` argument). Test: `src/services/__tests__/investments.test.js`, plus additions to `src/utils/__tests__/accounts.test.js`.

**Interfaces:**
- `listInvestments() → Promise<Investment[]>`
- `saveInvestment(input) → Promise<Investment>` (assigns an id and timestamps)
- `deleteInvestment(id) → Promise<void>`
- `updateInvestmentValue(id, { currentPrice | currentValue | currentPricePerGram }) → Promise<Investment>`, which stamps `valueUpdatedAt`.
- All of these mirror `src/services/accounts.js`: same cache-key pattern `investments:${uid}`, same offline behaviour (save on the phone, retry on the next load), and the collection `users/{uid}/investments/{id}`.
- `netWorth(accounts, txs, investments = [], today)` adds `portfolioSummary(investments, today).current` to `assets`, and returns an extra `investments` field.
- **Firestore rules:** FinTrack's `firestore.rules` already allows owner-only access under `users/{uid}/**`. Add a rules test: the owner can write an investment, another user can't.

- [ ] **Step 1:** Write failing tests:
  - save, list, delete round trip through mocked Firestore and AsyncStorage
  - an offline save is kept on the phone and sent on the next `listInvestments`
  - net worth includes investments
  - the rules test
- [ ] **Step 2:** Run the tests and expect FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npx jest` and `npm run test:rules`, and expect PASS.
- [ ] **Step 5:** Commit `feat(investments): storage and net worth`.

### Task 5: Savings & investments UI on the Money tab

**Files:** create `src/screens/InvestmentFormScreen.js` and `src/screens/InvestmentDetailsScreen.js`; modify `src/screens/MoneyScreen.js` and `App.js` (routes `InvestmentForm` and `InvestmentDetails`). Tests: `src/screens/__tests__/Investments.test.js` and `MoneyScreen` additions.

**Interfaces:**
- **MoneyScreen, Overview:**
  - The existing "Savings" section is renamed **"Savings & investments"**.
  - Its header card shows Invested · Current value · Gain (green/red with %), and a horizontal allocation bar using the type colours.
  - Below that: one row per type that has holdings ("Stocks · 4 holdings · ₹1,23,400 ▲ 8.2%"). Tapping a row opens InvestmentDetails filtered by that type.
  - Then the existing savings goals.
  - Then a "Coming up" list from `portfolioSummary.upcoming`.
  - One primary "Add investment" button. The empty state reads "Track your stocks, SIPs and FDs in one place".
- **InvestmentForm:**
  - Step 1 is a type picker grid (7 tiles with icons).
  - Step 2 shows only that type's fields, grouped into the cards "What", "Amount" and "Dates & rate". Date fields use the native date picker.
  - Inline field errors, for example "Enter how many shares you hold". One primary Save; Delete is a destructive text button that asks through `useDialog`.
  - Multiple holdings of the same type are simply separate entries.
- **InvestmentDetails** (list for one type):
  - Each holding shows its valuation, "Value updated 3 days ago", and an "Update value" action that opens a small inline field (price, NAV value or gold price).
  - FDs and RDs show the maturity date and value, with a "Matured" badge once matured.
  - SIPs show the instalments paid and the next SIP date.
  - Tapping a holding opens the form to edit it.

- [ ] **Step 1: Failing tests**
  - Money Overview with 2 stocks and 1 FD shows "Savings & investments", the totals, the "Stocks · 2 holdings" row and the "Fixed deposits · 1 holding" row.
  - The empty state shows the copy above and "Add investment".
  - The form: picking "Stocks" shows Quantity, Average price and Current price (optional). Saving with an empty quantity shows "Enter how many shares you hold" and doesn't save. Saving valid input calls `saveInvestment` with `type: 'stock'`.
  - Details: "Update value" saves through `updateInvestmentValue`.
- [ ] **Step 2:** Run the tests and expect FAIL.
- [ ] **Step 3:** Implement, following the suite spec.
- [ ] **Step 4:** Run `npx jest` (all pass) and `npx expo export --platform web --output-dir /tmp/fin-web` (exit 0).
- [ ] **Step 5:** Commit `feat(investments): savings & investments on the Money tab`.

### Task 6: Ship

- [ ] **Step 1:** Run `npx eas-cli@latest update --channel preview --platform android --message "SMS sync fix + investments"` (runtime 1.3.0, so no new build is needed).
- [ ] **Step 2:** The user opens FinTrack, taps Restart on the "Update ready" banner, refreshes SMS, and checks the Profile "SMS sync" row and the Money → Savings & investments section.

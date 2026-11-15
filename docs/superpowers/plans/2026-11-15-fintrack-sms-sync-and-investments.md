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
1. **Phone offline or on a weak connection during a scan:** the report says "Saved on this phone — will sync when online", and the next online scan or flush really does write them (Task 2).
2. **More than 2000 SMS in 90 days:** the newest SMS must never be the ones left out (Task 2).
3. **A SIP started on the 31st:** months without a 31st count that month's instalment on the last day of the month (Task 3).
4. **An FD whose maturity date has passed:** the current value stops at the maturity amount and shows "Matured" (Task 3).
5. **A stock with no current price entered:** current value = invested, and the gain shows "—", not ₹0 or NaN (Task 3).

---

### Task 1: Scan report: make every SMS scan visible

**Files:**
- Modify `src/services/smsScan.js`, `src/services/firebase.js` (`syncTransactions` returns a detailed result), `src/screens/ProfileScreen.js` (an "SMS sync" row in the Money group) and `src/components/SmsRefresh.js`.
- Test: `src/services/__tests__/scanReport.test.js`

**Interfaces:**
- **`syncTransactions(txs)` now returns** `{ created: number, skippedExisting: number, queued: number, error: string|null }`, replacing `number|null`. Update the existing callers, `ImportScreen` and `PermissionScreen`.
- **`runSmsScan(uid)` returns a `ScanReport`:**
  ```
  { at: number, read: number, newestSmsAt: number|null, parsed: number, created: number,
    skippedExisting: number, queued: number, error: string|null }
  ```
  and stores it in AsyncStorage at `last_sms_scan_report:${uid}`. A failed scan also stores its report (with `error`), then rethrows.
- **`getLastScanReport(uid) → Promise<ScanReport|null>`.**
- **`scanResultMessage(report)`:**
  - "Added 3 new transactions"
  - "No new transactions (checked 412 messages)"
  - "Saved 5 on this phone — they'll sync when you're online"
  - `describeError` text when `error` is set
- **Profile row** "SMS sync", with this subtitle:
  - `Last checked 15 Nov, 10:42 · 412 messages · newest from 15 Nov` when there's no error
  - otherwise the error in `colors.danger`
  - tapping the row runs the refresh.

- [ ] **Step 1: Failing tests**
  - Mocked reader (3 SMS) and parser, with `syncTransactions` resolving `{created:1, skippedExisting:2, queued:0, error:null}` → the report has `read:3, parsed:3, created:1, skippedExisting:2` and `newestSmsAt` set to the newest SMS date. The report is persisted.
  - A reader rejecting `'Permission denied'` → a stored report with `error` containing "SMS", then the error is rethrown.
  - Each of the four `scanResultMessage` strings above.
- [ ] **Step 2:** Run `npx jest src/services/__tests__/scanReport` and expect FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npx jest` and expect all PASS.
- [ ] **Step 5:** Commit `feat(sms): scan report — what each scan read, added, skipped or queued`.

### Task 2: Find and fix why SMS stopped syncing after 6 Nov

**Files:** decided by the diagnosis. Likely `src/services/smsReader.js`, `src/services/firebase.js` (`commitWrites`, `writeOrQueue`, the flush) or `src/utils/smsParser.js`. Test: `src/services/__tests__/smsSyncRegression.test.js`

Use **superpowers:systematic-debugging**. Get evidence from the phone before changing code: ship Task 1 by over-the-air update, the user taps refresh, then read the Profile "SMS sync" row and `adb -s 3023ae6f logcat -s ReactNativeJS`.

Hypotheses ranked from the code as it stands. Prove or rule out each one with the report numbers:

| # | Hypothesis | Evidence that confirms it | Fix direction |
|---|---|---|---|
| H1 | `commitWrites` throws `offline: existing transactions unknown`. The `getDocs` result came from cache, so every scan goes to the queue, and the flush runs the same CREATE check, so it never lands | `queued > 0` and `created = 0` while online; pending count growing | When `fromCache`, retry `getDocsFromServer` once. Only queue when that fails too, and make the flush use the same server read. |
| H2 | The commit outlives the 4 s race, then fails afterwards (for example over the 500-write batch limit). The queue copy was already removed by `unqueueWrites`, so the writes are lost | `queued = 0`, `created = 0` and `skippedExisting < parsed` with no error | Only remove the queued copy after the commit *succeeds*, and log commit errors. |
| H3 | `readRecentSms` with `maxCount: 2000` returns the oldest 2000, so the newest SMS are cut off | `read = 2000` and `newestSmsAt` around 6 Nov | Pass `sortOrder: 'date DESC'` (or `indexFrom` paging), and read only since the last scan minus 2 days. |
| H4 | A parser change dropped the bank's newer SMS format | `read` includes post-6-Nov SMS, but `parsed` misses them | Add the real (anonymised) SMS as a fixture, then fix the regex. |
| H5 | `sourceKey` collisions mark new SMS as existing | `skippedExisting` counts SMS whose ids aren't in Firestore | Make the key unique per SMS (include the time to the minute plus the bank reference when present). |

- [ ] **Step 1:** Collect the report and logs from the phone. Write down which hypothesis the numbers confirm, citing the exact numbers.
- [ ] **Step 2:** Write a failing regression test that reproduces the confirmed cause with the same shape of input. For H3, for example: a reader mock with 2,500 SMS, where the newest gets dropped.
- [ ] **Step 3:** Run it and expect FAIL.
- [ ] **Step 4:** Fix the root cause, not the symptom. If the queue contains writes stuck since 6 Nov, the fix must also flush them, which needs a test that runs the flush after the fix.
- [ ] **Step 5:** Run `npx jest` and expect all PASS. On the phone: refresh, and the report shows `created > 0`, with transactions after 6 Nov visible in Activity.
- [ ] **Step 6:** Commit `fix(sms): <root cause in one line>`.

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

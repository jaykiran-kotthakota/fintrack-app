# FinTrack Round 3: Self-Transfers Out of Spending, Accounts/Loans/Savings, One-Place Balance

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:**
- **Spending totals:** transactions the user categorises as **Self Transfer** never count as spending or income.
- **Money tab replaces the Insights tab:** Overview (accounts, savings, loans, credits, net worth) + Insights inside it.
- **Balance:** a present balance built from the data the user already has, with system dialogs replaced by in-app ones.

**Architecture:**
- **Accounts:** a new `accounts` collection (`users/{uid}/accounts/{id}`) holds bank accounts, cards, savings, loans and IOUs.
- **Linking:** transactions link to an account by the card or account last-4 digits found in SMS (for balances only — self-transfer is decided by the user's category, not detected).
- **Balances:** the latest "Avl Bal" quoted in bank SMS updates the matching account automatically. Otherwise the balance is the opening balance plus credits minus debits since it was set.
- **Pure logic:** all calculations live in `src/utils/money.js` and are unit-tested.

**Tech Stack:** as in FinTrack (Expo SDK 51, firebase JS SDK, AsyncStorage cache).

**Spec:** the user's requests of 2026-11-08 (item 5, plus item 4's in-app dialogs) and suite spec §3–5 and §8.

## Global Constraints
- Work on branch `round3`, cut from `ux-2026-11`.
- **User decision 2026-11-08 — tabs:** the existing **Insights tab becomes "Money"** (icon `wallet` / `wallet-outline`), same position, tab count unchanged. Inside it a segmented control switches **Overview** and **Insights** (current Insights content unchanged, drill-down to Activity still works).
- **User decision 2026-11-08 — self transfer:** only transactions whose category is "Self Transfer" (chosen by the user) are excluded. No automatic detection.
- **User decision 2026-11-08 — Firebase:** n/a for FinTrack (keeps `fintrack-efb60`). Loan EMIs default to transfers to the loan account (not spending).
- **Amounts:** stored as numbers in rupees (₹), with no float formatting drift; display with `formatCurrency`.
- **Self Transfer category:** never included in "Spent", "Income", category totals, filtered totals or digests.
- **System dialogs:** none anywhere in `src/` (spec §8). The `useDialog` component is copied from Nudge.

## Review Focus
1. **Changing a category to "Self Transfer" and back:** Spent/Income and Insights update immediately (Task 1).
2. **Only one leg categorised:** a self transfer whose credit leg is still "Transfer" keeps counting that leg as income until the user recategorises it (Task 1).
3. **A balance SMS older than a manual balance edit:** it must not overwrite the newer edit (Task 3).
4. **A loan payment:** it reduces the outstanding loan, and counts as spending only if the user says interest counts. Default: the payment is a transfer to the loan account (Task 2).
5. **No accounts set up yet:** the Money tab shows a specific empty state with one primary "Add an account", plus "Detected from your SMS: HDFC ••1234, ICICI ••9876" suggestions (Task 4).

---

### Task 1: "Self Transfer" category excluded from spending

**Files:** `src/utils/money.js` (new), `src/services/categories.js` (ensure built-in category `Self Transfer`, icon `swap-horizontal`), `DashboardScreen.js`, `InsightsScreen.js`, `src/services/notifications.js` (digests), `src/utils/filters.js` totals. Test: `src/utils/__tests__/transfers.test.js`

**Interfaces:**
- `SELF_TRANSFER = 'Self Transfer'`; `isSelfTransfer(tx) → tx.category === SELF_TRANSFER`.
- `spendingTotals(txs) → { spent, income, byCategory }` excluding self transfers; every existing total (Dashboard, Insights, digests, filtered totals) uses it.
- Self transfers still appear in Activity, with a neutral grey amount and a "Self transfer" label, and are filterable.

- [ ] **Step 1: Failing tests** — `spendingTotals` ignores a ₹5,000 debit and ₹5,000 credit categorised Self Transfer; a ₹500 UPI debit in "Transfer" still counts; byCategory has no "Self Transfer" key; digest "spent this week" excludes it; category picker lists "Self Transfer".
- [ ] **Step 2:** run, expect FAIL.
- [ ] **Step 3:** implement; replace every ad-hoc sum with `spendingTotals`.
- [ ] **Step 4:** run, expect PASS.
- [ ] **Step 5:** commit `feat: Self Transfer category excluded from spending`

### Task 2: Accounts model (bank, card, savings, loan, credit)

**Files:** `src/services/accounts.js` (Firestore and cache, following the patterns of `firebase.js` including `writeOrQueue`), `src/utils/money.js`. Test: `src/utils/__tests__/accounts.test.js`

**Interfaces:**
- **Account shape:**
  ```
  { id, kind: 'bank'|'card'|'savings'|'loan'|'lent'|'borrowed', name, last4?, openingBalance, openingAt (ISO),
    reportedBalance?, reportedAt?, target? (savings goal), principal?, interestRate?, emi?, dueDay? (loans/cards),
    person? (lent/borrowed), dueDate?, closed: boolean, updatedAt }
  ```
- `accountBalance(account, txs) → number`:
  - If `reportedAt` is newer than every linked transaction after it, return `reportedBalance` plus the movements after `reportedAt`.
  - Otherwise return `openingBalance` + credits − debits for transactions linked by `accountId`, or by matching `last4` dated after `openingAt`.
  - Loans, cards and `borrowed` are liabilities, shown as positive amounts owed; their payments reduce them.
- `netWorth(accounts, txs) → { assets, liabilities, net, cashOnHand }`:
  - assets = bank + savings + lent
  - liabilities = loan + card + borrowed
  - cashOnHand = bank only
- `loanSummary(loan, txs) → { outstanding, paidSoFar, nextDueDate, monthsLeft }`, where `monthsLeft = ceil(outstanding / emi)`.
- `savingsProgress(acc, txs) → { saved, target, percent }`.

- [ ] **Step 1:** Write failing tests for each function:
  - opening ₹10,000 with a ₹2,000 debit and a ₹500 credit → ₹8,500
  - a reported balance at a later date wins
  - a loan of ₹100,000 with ₹9,000 EMI and 3 payments → ₹73,000 outstanding, `monthsLeft` 9
  - lent ₹2,000 to Ravi with ₹500 returned → ₹1,500
  - net worth sums
- [ ] **Step 2:** Run the tests and expect FAIL.
- [ ] **Step 3:** Implement. Add an Account form screen grouped into "Type", "Details" and "Balance" cards, with one primary Save.
- [ ] **Step 4:** Run the tests and expect PASS.
- [ ] **Step 5:** Commit `feat: accounts, savings, loans and credits`.

### Task 3: Balance from SMS ("Avl Bal")

**Files:** `src/utils/smsParser.js`, `src/services/smsScan.js`. Test: `src/utils/__tests__/balance.test.js`

**Interfaces:**
- `parseBalance(body) → { last4, balance, at }|null`. It reads "Avl Bal Rs 12,345.67", "Available balance: INR 5,000" and "Bal: Rs.1,234". This includes balance-only alerts, which are already skipped as transactions.
- `applyReportedBalances(accounts, balances) → updates[]`: for each account matched on `last4`, take the newest balance, and update only when it is newer than `reportedAt` (Review Focus 3).
- **Detection:** `last4` values seen in SMS with no account yet are returned as `detectedAccounts: [{ bankName, last4 }]` for the empty state.

- [ ] **Step 1:** Write failing tests for each format in the 4 bank fixtures, and that an older SMS doesn't overwrite a newer manual balance.
- [ ] **Step 2:** Run the tests and expect FAIL.
- [ ] **Step 3:** Implement. Run it during the existing SMS scan.
- [ ] **Step 4:** Run the tests and expect PASS.
- [ ] **Step 5:** Commit `feat: balances from bank SMS`.

### Task 4: Money tab replaces Insights (Overview + Insights)

**Files:** `src/screens/MoneyScreen.js` (segmented Overview | Insights; Insights renders the existing InsightsScreen content), `src/screens/AccountDetailsScreen.js`, `App.js` (tab `Insights` → `Money`). Test: `src/screens/__tests__/Money.test.js`

- [ ] **Step 1: Failing tests**
  - The tab bar shows "Money" and no "Insights"; the Insights segment renders the charts and tapping a category still opens Activity filtered.
  - With accounts, the screen shows a "Net worth" card and the sections "Bank accounts", "Savings", "Loans & cards" and "Money lent / borrowed", each with a balance.
  - Tapping an account opens its details, with linked transactions filtered by the account.
  - Empty state: "Add your first account" (primary) plus detected-account chips that pre-fill the form.
- [ ] **Step 2:** Run the tests and expect FAIL.
- [ ] **Step 3:** Implement.
  - **Net worth card** (ink card): Net worth, Cash in bank, Owed by you, Owed to you.
  - **Account rows:** name, ••last4, balance, and when it was last updated ("from SMS · 2h ago" or "set by you").
  - **Loans:** a progress bar for paid vs principal, plus the next EMI date.
  - **Savings:** progress toward the target.
  - **Lent/borrowed:** the person, the amount and the due date, plus a "Mark settled" action that confirms through `useDialog`.
- [ ] **Step 4:** Run the tests and expect PASS. Then check it on the phone through the dev variant.
- [ ] **Step 5:** Commit `feat: Money tab with net worth, accounts, loans, savings, IOUs`.

### Task 5: In-app dialogs and the update-error fix

- **Dialogs:** replace every `Alert.alert`, `window.confirm` and `window.alert` in these files with `useDialog`, copied from Nudge:
  - `ProfileScreen`
  - `TransactionDetailsScreen`
  - `PermissionScreen`
  - `SmsRefresh`
  - `LoginScreen`
  - `AddTransactionScreen`
  - `GoogleSignInButton`

  Errors go through `describeError`; success messages stay as toasts.
- **Update errors:** apply the update-error fix from Nudge round-3 Task 4, using the `fintrack` entry in `releases.json` and runtime `1.3.0`.
- **Steps:** tests → FAIL → implement → PASS plus an empty grep → commit `feat(ui): in-app dialogs; fix(updates)`.

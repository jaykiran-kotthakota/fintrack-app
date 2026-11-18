# FinTrack (RupeeTrail)

A personal money tracker for Android and web. It reads your bank SMS on the phone, adds the transactions it finds, and shows where your money goes. You can also add accounts, loans, savings, investments and manual entries.

Android package: `com.jaykiran.fintrack` · Firebase project: `fintrack-efb60` · Expo SDK 58 · React Native 0.88

## What it does

| Tab | What you see |
|---|---|
| **Home** | This month's spending, income, top categories, recent transactions, and the refresh button |
| **Activity** | Every transaction, with filters for spent/received, month and category, search by name/amount, and removable filter chips |
| **Money** | **Overview** (net worth, bank accounts, savings goals, loans and cards, money lent/borrowed, savings & investments) and **Insights** (charts by category and month; tap a category or month to open Activity filtered to it) |
| **Profile** | Sign-in (guest or Google), categories, SMS settings, refresh, app version and updates |

Other features: home-screen widgets (Spent this month, Recent, Money snapshot), daily automatic SMS scan, "Self Transfer" category that is excluded from spending, PDF/spreadsheet/screenshot statement import, notifications for weekly digests, and in-app updates.

## Using it — Android

1. Install the app and open it. You can **continue as guest** (data stays on the phone) or **sign in with Google** (data syncs to your account).
2. Choose **Scan my SMS** and allow SMS access. FinTrack reads the last 90 days of bank and UPI messages on the phone; nothing leaves the phone except saving to your own Firebase data.
3. Transactions appear on **Home** and **Activity**. Tap one to edit its amount, category, type or merchant. Choose **Self Transfer** for money moved between your own accounts so it isn't counted as spending.
4. Add accounts and savings on **Money → Overview**. Balances update from bank SMS ("Avl Bal") when available.
5. Add stocks, mutual funds/SIPs, FDs, RDs, gold, PPF/EPF/NPS or other holdings under **Money → Savings & investments**, and update their values yourself.
6. Add widgets from the launcher's widget menu: **Spent this month**, **Recent**, **Money**.
7. The **refresh** icon on Home rescans SMS. A new daily scan runs automatically once per day when SMS access is on.
8. Updates arrive as a banner ("Update ready — Restart") or under **Profile → About & updates**.

## Using it — Web

Open the hosted site, or run it locally (see below). On the web there is no SMS reading, widgets, notifications or phone updates; you can add transactions, accounts and investments manually, import statements, and see all charts.

## Commands

```bash
# one-time: install dependencies (run from the workspace root that holds node_modules)
npm install

# run in the browser
npx expo start --web --port 8091

# tests
npx jest

# web build (output in dist/)
npx expo export --platform web --output-dir dist

# Firestore security-rules tests (needs Java 21 and firebase-tools)
npm run test:rules

# Android release APK on this Mac (installs over the EAS-signed app)
npx eas-cli@latest build -p android --profile preview --local --output rupeetrail.apk
adb install -r rupeetrail.apk

# over-the-air update for code-only changes (no reinstall)
npx eas-cli@latest update --channel preview --environment preview --platform android
```

Configuration: Firebase settings come from `EXPO_PUBLIC_FIREBASE_*` environment variables (a git-ignored `.env`, or EAS environment variables for cloud builds). The Firebase web config is not secret; security is enforced by `firestore.rules`.

## Tables and data stored

Cloud (Firestore, per user `users/{uid}`, only that user can read or write it — see `firestore.rules`):

| Path | Contents |
|---|---|
| `users/{uid}` | profile (`user_profile`) |
| `users/{uid}/transactions/{id}` | one document per transaction: amount, type (debit/credit), merchant, date, category, account, source (sms/manual/import), notes, `createdAt` |
| `users/{uid}/deleted/{id}` | tombstones of deleted transactions, so SMS rescans never bring them back |
| `users/{uid}/accounts/{id}` | bank accounts, cards, savings goals, loans, money lent/borrowed: name, kind, last-4, opening and reported balance, EMI, etc. |
| `users/{uid}/investments/{id}` | stocks, MF/SIPs, FDs, RDs, gold, retirement, other: quantities, rates, dates, current value |

On the phone (AsyncStorage, local only):

| Key | Contents |
|---|---|
| `cached_transactions:{uid}`, `cached_accounts:{uid}` | last loaded copies, for offline use |
| `pending_writes:{uid}` | saves waiting to reach the cloud (flushed when online) |
| `last_sms_scan_at:{uid}`, `last_sms_scan_report:{uid}` | when the last SMS scan ran and what it found |
| `last_sync_error:{uid}` | the last sync failure, shown on the red "not synced" chip |
| `custom_categories`, `hidden_categories`, `onboarding_done`, `detected_accounts` | preferences and suggestions |
| `investments:{uid}` | investment cache |

## How data flows

1. SMS → parsed on the phone (`src/utils/smsParser.js`) → categorised → saved as transactions.
2. Each save goes to Firestore. If it takes more than 4 seconds, it continues in the background; if the phone is offline, it is queued in `pending_writes` and sent later.
3. Duplicates are blocked: a transaction already in the cloud, or deleted by you, is never created again.
4. Your edits are never overwritten by a rescan.

## Project layout

```
src/services/   Firebase, SMS reading, scan pipeline, accounts, investments
src/utils/      SMS and statement parsers, categoriser, money maths, investment valuation
src/screens/    Home, Activity, Money, Profile, editors and details
src/widgets/    Android home-screen widgets
modules/sms-inbox/  native Android SMS inbox reader
firestore.rules  per-user security rules
```

## Status

Verified: 231 unit tests pass; Firestore rules tests pass on the emulator; web build works. SMS sync on the phone was being fixed at the time of writing — check the red chip on Home, which shows the exact error if anything is still failing.

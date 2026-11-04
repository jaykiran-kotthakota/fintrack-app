# FinTrack Hardening & SDK Upgrade Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close every item left open after the 2026-11 bug-fix branch, and move FinTrack to Expo SDK 58 so it can ship on Google Play (target API 35+, 16 KB page size).

**Architecture:** Fix the deferred data-integrity bugs first, while still on SDK 51, with a test for each. Then upgrade the SDK in one task, gated on the full suite plus an Android release build. The Google sign-in setup for Android is config only and comes last.

**Tech Stack:** Expo SDK 51 → 58, React Native 0.88, React Navigation 7, firebase JS SDK, `@react-native-google-signin/google-signin` (current), jest-expo, EAS Build.

**Spec:** the audit and review findings recorded in `docs/superpowers/plans/2026-11-04-fintrack-bugfix.md` (deferred list) and the bug-fix branch's final report: M16, M18 and M19, R1–R4 (deferred review items), plus the SDK upgrade notes.

## Global Constraints

- Work on branch `hardening-2026-11`, cut from `bugfix-2026-11`.
- No UI or copy changes except where a task says so.
- Every fix gets a regression test named after its ID (e.g. `R1 stale queued save`).
- **Upgrade target:** Expo SDK 58, `targetSdkVersion` ≥ 35, and every native library must support 16 KB page sizes.
- `npx jest` and `npx expo export --platform web` must both pass at the end of every task.

## Review Focus

1. **An offline edit made, then a newer edit made online:** the newer one must win after the queue flushes (R1, Task 1).
2. **Logout while an SMS scan is running:** none of the transactions it finds may land in the next account (R2, Task 1).
3. **A real ICICI or Axis SMS:** it must parse. The current fixtures were invented, so add real anonymised samples when available (Task 2).
4. **After the SDK upgrade, Google sign-in returns `{type, data}`:** the id token is read from `data.idToken` (Task 4).
5. **After the SDK upgrade, the bottom tab bar under Android 15 edge-to-edge:** it must not be hidden behind the system navigation bar (Task 4).

---

### Task 1: Deferred data-integrity fixes (R1–R3)

**Files:** `src/services/firebase.js`, `src/services/useTransactions.js`. Test: `src/services/__tests__/integrity.test.js`

**Interfaces:**
- Every queued write carries the `updatedAt` it was based on. `flushQueue()` skips a queued write when the server copy's `updatedAt` is newer.
- `logout()` aborts an in-flight scan through an `AbortController` held by `scanSms()`. `scanSms` checks `signal.aborted` and the uid before every batch write.
- `upgradeToGoogle` sends the guest's pending queue into the target account before switching.

- [ ] **Step 1:** Write failing tests:
  - **R1:** a queued write based on `t1`, with the server at `t2 > t1`, is skipped after the flush.
  - **R2:** logout during a scan → zero writes under the new uid.
  - **R3:** a guest with 2 queued writes who switches to an existing Google uid → both writes land in the Google uid.
- [ ] **Step 2:** Run `npx jest src/services/__tests__/integrity` and expect FAIL.
- [ ] **Step 3:** Implement as described in Interfaces.
- [ ] **Step 4:** Run the tests and expect PASS.
- [ ] **Step 5:** Commit `fix(sync): stale queued saves, scan/logout race, guest queue on switch`.

### Task 2: Categorizer, digest and picker minors (M16, M18, M19, R4)

**Files:** `src/utils/categorizer.js`, `src/services/notifications.js`, `src/screens/AddTransactionScreen.js`, the SMS refresh hook. Tests: `categorizer.test.js`, `notifications.test.js`, `AddTransaction.test.js`

- [ ] **Step 1: Failing tests**
  - **M18:** `'MOTOROLA SERVICE'` is not Transport, `'small bills'` is not Shopping, and an unknown credit becomes `Other income`, not `Salary`. Keywords match on word boundaries (`\bola\b`). The hardcoded keyword `prognos` is removed.
  - **M16:** two overlapping `scheduleDigests()` calls leave exactly 4 scheduled notifications, and "across N payments" counts debits only.
  - **M19:**
    - adding a new category shows it once (no duplicate React keys)
    - `'1,200'` saves as `1200`
  - **R4:** the refresh glitches, defined as:
    - a refresh tapped while one is already running is ignored
    - the spinner always stops, even when the scan throws
- [ ] **Step 2:** Run the tests and expect FAIL.
- [ ] **Step 3:** Implement.
  - **M18:** word-boundary regex table.
  - **M16:** a module-level in-flight promise around `scheduleDigests`.
  - **M19:** parse amounts with `parseFloat(s.replace(/,/g, ''))`, and add new categories through one code path only.
  - **R4:** an in-flight guard in the refresh hook, with the spinner reset in `finally`.
- [ ] **Step 4:** Run the tests and expect PASS.
- [ ] **Step 5:** Commit `fix: categorizer boundaries, single digest schedule, picker fixes`.

### Task 3: Bundle pdf.js locally

**Files:** `src/components/PdfTextReader.js` and `assets/pdfjs/` (the `pdf.min.mjs` and `pdf.worker.min.mjs` 4.10.38 files, loaded from the WebView with a local `require`).

- [ ] **Step 1:** Write a failing test checking that the `PdfTextReader` HTML contains no `cdnjs` URL and does set `isEvalSupported: false`.
- [ ] **Step 2:** Run it and expect FAIL.
- [ ] **Step 3:** Implement: inline the library into the WebView `html` string from bundled assets read with `expo-asset`.
- [ ] **Step 4:** Run it and expect PASS. Then do a manual check on a device: import one PDF statement.
- [ ] **Step 5:** Commit `fix(security): bundle pdf.js instead of CDN`.

### Task 4: Expo SDK 51 → 58 upgrade

**Files:** `package.json`, `app.json`, `App.js` (React Navigation 7), `src/components/GoogleSignInButton.js`, `src/services/notifications.js`, every `expo-file-system` import, and every `ImagePicker.MediaTypeOptions` use.

- [ ] **Step 1:** Write failing tests:
  - `GoogleSignInButton` reads the token from `{type:'success', data:{idToken}}`.
  - The notification handler returns `shouldShowBanner`/`shouldShowList`, and triggers use `SchedulableTriggerInputTypes.DATE`.
- [ ] **Step 2:** Run them and expect FAIL.
- [ ] **Step 3:** Upgrade:
  - Step through the SDKs in order: `npx expo install expo@^52` → `--fix`, then 53 → 58, running `npx expo-doctor` after each.
  - React Navigation 7: rename `sceneContainerStyle` to `sceneStyle`.
  - `expo-file-system`: move imports to `expo-file-system/legacy` or the new `File` API.
  - ImagePicker: change `mediaTypes` to `['images']`.
  - Google Sign-In: read `res.data.idToken`.
  - Notifications: use the typed triggers and the new handler fields.
  - Set `runtimeVersion: { policy: 'appVersion' }` for both platforms.
  - Verify `react-native-get-sms-android` under the New Architecture. If it fails, enable `newArchEnabled: false` only for Android and record a ruling.
- [ ] **Step 4:** Run `npx jest` (all pass), `npx expo export --platform web` (exit 0) and `npx expo prebuild --clean -p android && (cd android && ./gradlew :app:assembleRelease)` (exit 0). Then check that `targetSdkVersion` is ≥ 35 in `android/app/build.gradle`.
- [ ] **Step 5:** Run `eas build -p android --profile preview`. Install the APK and smoke-test: SMS scan, add or edit a transaction, PDF import, and the tab bar under edge-to-edge.
- [ ] **Step 6:** Commit `chore: upgrade to Expo SDK 58`.

### Task 5: Google sign-in on Android (config)

- [ ] **Step 1:** Run `eas credentials -p android` and copy the SHA-1 of the preview keystore and of the production keystore.
- [ ] **Step 2:** In the Firebase console (`fintrack-efb60`), add both SHA-1s to the Android app `com.…fintrack`, then download a fresh `google-services.json`.
- [ ] **Step 3:** Rebuild the preview build. On a device, sign in with Google from the guest Profile button and confirm the uid stays the same.
- [ ] **Step 4:** Commit `chore: google-services.json with release SHA-1`.

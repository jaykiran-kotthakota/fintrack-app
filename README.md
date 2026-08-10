# FinTrack

Android app that reads bank/UPI SMS on-device, auto-categorizes transactions,
and syncs them to your own free Firebase project — so the same data shows up
on a web dashboard later. Green, dark, modern UI.

## Why Android-only for SMS

iOS does not allow any third-party app to read SMS. This is an OS-level
restriction, not a limitation of this app. So the "auto-detect from Messages"
feature only runs on Android. A laptop/web dashboard is still fully possible —
it just reads the *already-synced* data from Firebase instead of SMS directly.

## 1. Prerequisites

- Node.js 18+
- Android Studio (for the emulator) or a physical Android phone with USB debugging on
- A free Firebase project: https://console.firebase.google.com
  - Create project → Build → Firestore Database → Create (test mode)
  - Build → Authentication → Sign-in method → enable "Anonymous"
  - Project settings → General → Add app → Web → copy the config object

## 2. Setup

```bash
cd fintrack-app
npm install
```

Paste your Firebase config into `src/services/firebase.js` (replace the
`YOUR_...` placeholders).

## 3. Run it (dev mode, no APK needed yet)

```bash
npx expo run:android
```

This builds a debug version onto a connected phone/emulator and gives you a
live dev session — good for testing the SMS parser against your real inbox
before you build the final APK.

## 4. Build a real APK (sideloadable, no Play Store)

```bash
npm install -g eas-cli
eas login          # free Expo account
eas build:configure
eas build -p android --profile preview
```

EAS builds it in the cloud and gives you a download link for a `.apk` you can
sideload directly onto your phone (Settings → allow install from unknown
sources). No Play Store submission needed.

## 5. Tune the categorizer

`src/utils/categorizer.js` is a plain keyword map — add merchant names you
see in your own SMS as you go. `src/utils/smsParser.js` has the regex
patterns for each bank's SMS format; if a transaction isn't detected, paste
the raw SMS text into a new pattern there.

## Roadmap (not built yet)

- **Web/laptop dashboard**: same Firestore data, plain React + the same
  `theme/colors.js` — reuses `DashboardScreen` logic almost as-is.
- **Wear OS companion**: small "spent today" tile, separate native module —
  worth doing once the phone app is stable, since it's a distinct build.
- **Smarter categorization**: swap the keyword map for a Claude API call on
  uncategorized merchants only, cached so you're not calling it repeatedly.

# App cold-start latency — investigation

**Status: root cause confirmed on-device; fix applied in `src/app/_layout.tsx` and verified on dev build (release APK pending rebuild/reinstall).**

## The complaint

Cold-starting the app took a noticeable hit after the recent hardening commits, stalling on the native splash screen for ~6 seconds on every launch.

## Method

1. Measured cold starts on the connected physical device (`SM-S901N`) against the installed release build (`com.jvstuche.fiftythreexy`, `versionCode=27`) using `adb shell am force-stop` + `adb shell am start -W` and `adb logcat -v threadtime`.
2. Correlated `Running "main"`, `libexpo-sqlite.so`, `ExpoMaterial3Theme`, `Glide`, `VRI[MainActivity]` (`Canceling draw. cancelDueToPreDrawListener=true` → `Draw frame after cancel`), and `ActivityTaskManager: Displayed`.
3. Instrumented `onDbInit`, `ExternalIntentHandler`, `SplashGate`, and `useSplashWatchdog` on the dev client (`com.jvstuche.fiftythreexy.dev`) connected to Metro to trace the exact state transitions.

## Measurements (before fix)

Three consecutive cold starts on the release build (`com.jvstuche.fiftythreexy`):

| Run | Launch type | `TotalTime` (`am start -W`) | `Running "main"` → splash exit | `RootLayout` mount → first frame |
|---|---|---:|---:|---:|
| 1 | Normal launcher intent | 6,135 ms | 5,370 ms | 5,008 ms |
| 2 | Normal launcher intent | 5,715 ms | 5,312 ms | 5,042 ms |
| 3 | `ACTION_VIEW` (`fiftythreexy:///`) | 5,812 ms | 5,332 ms | 4,998 ms |

In every run, `ExpoMaterial3Theme` and `Glide` thumbnail loads finished within ~0.5–0.7s, yet `ViewRootImpl` kept canceling draws via `expo-splash-screen`'s `OnPreDrawListener` until **5.00s** after `RootLayout` mounted — matching `useSplashWatchdog(timeoutMs = 5000)` to the millisecond.

Dev-client trace confirmed why `SplashGate` never called `SplashScreen.hideAsync()`:

```text
+0 ms     useSplashWatchdog armed (5000ms)
+72 ms    onDbInit start
+91 ms    onDbInit done (19 ms)
+480 ms   SplashGate effect { status: 'resolving', initialIntentResolved: false }
+528 ms   ExternalIntentHandler calling Linking.getInitialURL()
+632 ms   getInitialURL resolved
+633 ms   getInitialURL finally -> called onInitialIntentResolved()
+700 ms   SplashGate effect { status: 'done', initialIntentResolved: false }  <-- still false!
+5006 ms  useSplashWatchdog FIRED -> SplashScreen.hideAsync()
```

## Root cause

Commit `bcee2f9` (`fix(onboarding): never let the cold-start gate replace an external player`) gated `SplashGate` on `initialIntentResolved` alongside `OnboardingProvider`'s `status`:

- `initialIntentResolved` state lived in `RootLayout` **above** `<SQLiteProvider>` in [src/app/_layout.tsx](../src/app/_layout.tsx).
- In `expo-sqlite` (`node_modules/expo-sqlite/build/hooks.js`), `SQLiteProvider` wraps itself in a custom `React.memo` comparator that checks `databaseName`, `options`, `assetSource`, `directory`, `onInit`, `onError`, and `useSuspense` — **and does not compare `children`**.
- When `ExternalIntentHandler` resolved `Linking.getInitialURL()` (~100 ms after mount) and called `setInitialIntentResolved(true)`, `RootLayout` re-rendered and built new `children` with `initialIntentResolved={true}`, but `SQLiteProvider` bailed out of re-rendering because its own props were unchanged.
- As a result:
  1. `SplashGate` stayed stuck at `initialIntentResolved: false` forever and never hid the splash screen; only the 5s `useSplashWatchdog` ever dismissed it.
  2. `LibraryOnboardingGate` also stayed stuck at `initialIntentResolved: false` forever, silently preventing `OnboardingGate` from ever mounting on a fresh install.

## Fix

Moved `initialIntentResolved` state and its consumers (`SplashGate`, `LibraryOnboardingGate`, `Stack`, `ExternalIntentHandler`) into a `RootShell` component rendered **below** `<SQLiteProvider>` (inside `<ThemeProvider>`) in [src/app/_layout.tsx](../src/app/_layout.tsx). `useSplashWatchdog()` stays in `RootLayout` above font loading and `SQLiteProvider` so it still guards against font/DB init hangs and render-phase throws.

## Verification

- **On-device dev build (`com.jvstuche.fiftythreexy.dev`)**:
  ```text
  +0 ms    useSplashWatchdog armed (5000ms)
  +83 ms   onDbInit start -> +105 ms done
  +590 ms  ExternalIntentHandler calling Linking.getInitialURL()
  +709 ms  getInitialURL finally -> onInitialIntentResolved()
  +779 ms  SplashGate effect { status: 'done', initialIntentResolved: true }
  +780 ms  SplashGate calling hideAsync()
  ```
  Splash dismissal dropped from **5,006 ms** (watchdog) to **780 ms** (~4.2s saved).
- **Typecheck & tests**: `npx tsc --noEmit` clean; `npm test` passed (`82/82` suites, `701/701` tests).

## Gotcha to remember

Do not hold mutable React state in `RootLayout` above `<SQLiteProvider>` and pass it to descendants via `children` props — `expo-sqlite`'s `SQLiteProvider` `React.memo` comparator intentionally ignores `children` and will swallow all subsequent prop updates.

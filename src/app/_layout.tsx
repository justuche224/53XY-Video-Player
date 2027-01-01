import * as Linking from 'expo-linking';
import { Stack, useGlobalSearchParams, useNavigationContainerRef, usePathname, useRouter } from 'expo-router';
import { SQLiteProvider, type SQLiteDatabase } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useFonts, SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useRef, useState } from 'react';

import { MATERIAL_SYMBOL_FONTS } from '@/components/app-icon';
import { ErrorBoundary } from '@/components/error-boundary';
import { runMigrations } from '@/db/migrate';
import { MIGRATIONS } from '@/db/schema';
import { FilterSettingsProvider } from '@/library/filter-settings';
import { GatedLibraryProvider } from '@/library/gated-library-provider';
import { AutoBackup } from '@/backup/auto-backup';
import { ThumbnailSweep } from '@/media/thumbnail-sweep';
import { OnboardingGate } from '@/onboarding/onboarding-gate';
import { OnboardingProvider, useOnboarding } from '@/onboarding/onboarding-provider';
import { MediaAccessProvider } from '@/permissions/media-access-provider';
import { isExternalPlayerRoute, parseExternalVideoIntent } from '@/player/external-intent';
import { ThemeProvider, useTheme } from '@/theme/theme-provider';

SplashScreen.preventAutoHideAsync();

async function onDbInit(db: SQLiteDatabase) {
  await db.execAsync('PRAGMA journal_mode = WAL');
  // Must be set outside a transaction — SQLite ignores it once one is open.
  // manual_groups relies on ON DELETE CASCADE when a video is removed.
  await db.execAsync('PRAGMA foreign_keys = ON');
  await db.withTransactionAsync(async () => {
    await runMigrations(db, MIGRATIONS);
  });
}

function ThemedStatusBar() {
  const { isDark } = useTheme();
  return <StatusBar style={isDark ? 'light' : 'dark'} />;
}

const INITIAL_URL_TIMEOUT_MS = 2000;

function ExternalIntentHandler({ onInitialIntentResolved }: { onInitialIntentResolved: () => void }) {
  const router = useRouter();
  const navigation = useNavigationContainerRef();
  const handledInitialUrl = useRef(false);

  useEffect(() => {
    let active = true;
    let openedFromEvent = false;
    let pendingUri: string | null = null;

    const navigationSubscription = navigation.addListener('state', () => {
      pendingUri = null;
    });

    const openVideo = ({ uri, title }: NonNullable<ReturnType<typeof parseExternalVideoIntent>>) => {
      const current = navigation.getCurrentRoute() as {
        name: string;
        params?: { external?: string; uri?: string };
      } | undefined;
      if (
        pendingUri === uri ||
        (current?.name === 'player' && current.params?.external === '1' && current.params.uri === uri)
      ) {
        return;
      }
      pendingUri = uri;
      const target = { pathname: '/player' as const, params: { videoId: uri, uri, title, external: '1' } };
      // Replace an already-open player so consecutive external videos never
      // stack two live players (dual audio, doubled native resources).
      if (current?.name === 'player') router.replace(target);
      else router.push(target);
    };

    const subscription = Linking.addEventListener('url', ({ url }) => {
      const parsed = parseExternalVideoIntent(url);
      if (!parsed) return;

      openedFromEvent = true;
      openVideo(parsed);
    });

    // `getInitialURL` should settle immediately on Android; if it ever hangs,
    // stop holding back onboarding (and the splash) after a short grace
    // period. A late URL still opens the player, and the gate defers to it.
    const initialUrlTimeout = setTimeout(() => {
      if (active) onInitialIntentResolved();
    }, INITIAL_URL_TIMEOUT_MS);

    void Linking.getInitialURL().then((url) => {
      if (!active || handledInitialUrl.current) return;
      handledInitialUrl.current = true;
      if (openedFromEvent) return;
      const parsed = parseExternalVideoIntent(url);
      if (parsed) openVideo(parsed);
    }).catch((error) => {
      console.warn('[external-intent] failed to read initial URL:', error);
    }).finally(() => {
      // Resolved right after the cold-start push (if any). The gate reads the
      // navigation container (updated synchronously by the push), not only
      // `pathname`, so it never replaces the just-pushed external player.
      clearTimeout(initialUrlTimeout);
      if (active) onInitialIntentResolved();
    });

    return () => {
      active = false;
      clearTimeout(initialUrlTimeout);
      subscription.remove();
      navigationSubscription();
    };
  }, [navigation, router, onInitialIntentResolved]);

  return null;
}

/**
 * Onboarding is held back until the cold-start intent has been checked:
 * otherwise a fresh install opened via "Open with" would be replaced to
 * `/onboarding` before the external player route is pushed.
 *
 * Once resolved, the external player is detected from the navigation
 * container itself as well as from `usePathname()`. The container's state is
 * updated synchronously by the push, whereas expo-router's `pathname` only
 * catches up in the container's post-commit `onStateChange` effect, which runs
 * AFTER this subtree's effects. Relying on `pathname` alone let the batched
 * "push + resolve" render mount the gate against a stale `/` and replace the
 * just-pushed player with `/onboarding`.
 */
function LibraryOnboardingGate({ initialIntentResolved }: { initialIntentResolved: boolean }) {
  const pathname = usePathname();
  const { external } = useGlobalSearchParams<{ external?: string }>();
  const navigation = useNavigationContainerRef();
  const isOnExternalPlayer = useCallback(
    () => isExternalPlayerRoute(navigation.isReady() ? navigation.getCurrentRoute() : undefined),
    [navigation],
  );
  if (!initialIntentResolved) return null;
  if (pathname === '/player' && external === '1') return null;
  return <OnboardingGate shouldDefer={isOnExternalPlayer} />;
}

/**
 * The splash must wait for the onboarding gate to resolve from SQLite, or the
 * user sees a frame of Home before it snaps to the tour. `useOnboarding`
 * needs to be inside the provider, so the hide is extracted into this small
 * child component. Fonts are no longer a condition here — `RootLayout`
 * already blocks rendering this whole tree until fonts settle (loaded or
 * failed), so by the time this mounts fonts are a non-issue.
 *
 * It also waits for the cold-start intent check, because the onboarding gate
 * does not mount until then; hiding earlier could show a frame of Home before
 * the replace to `/onboarding`.
 */
function SplashGate({ initialIntentResolved }: { initialIntentResolved: boolean }) {
  const { status } = useOnboarding();
  useEffect(() => {
    if (status !== 'resolving' && initialIntentResolved) SplashScreen.hideAsync();
  }, [status, initialIntentResolved]);
  return null;
}

/**
 * Belt-and-suspenders: hides the splash unconditionally after a timeout, no
 * matter what state the gate, fonts, or DB init are in. Covers every render-
 * phase throw below `ErrorBoundary` that isn't the SQLite one already handled
 * there, and a `getSetting` that hangs rather than rejects (the gate's own
 * `.catch` only covers rejection, not a promise that never settles).
 * `hideAsync()` is safe to call more than once.
 */
function useSplashWatchdog(timeoutMs = 5000) {
  useEffect(() => {
    const timer = setTimeout(() => {
      void SplashScreen.hideAsync();
    }, timeoutMs);
    return () => clearTimeout(timer);
  }, [timeoutMs]);
}

/**
 * Holds `initialIntentResolved` below `SQLiteProvider`: `expo-sqlite`'s
 * `SQLiteProvider` wraps itself in a `React.memo` comparator that intentionally
 * ignores `children`, so any state owned above it (in `RootLayout`) never
 * propagates new props to descendants once the provider has mounted.
 */
function RootShell() {
  const { colors } = useTheme();
  const [initialIntentResolved, setInitialIntentResolved] = useState(false);
  const handleInitialIntentResolved = useCallback(() => setInitialIntentResolved(true), []);

  return (
    <>
      <SplashGate initialIntentResolved={initialIntentResolved} />
      <LibraryOnboardingGate initialIntentResolved={initialIntentResolved} />
      <ThemedStatusBar />
      <ThumbnailSweep />
      <AutoBackup />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'default',
          contentStyle: { backgroundColor: colors.background },
        }}>
        <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="group" />
        <Stack.Screen
          name="player"
          options={{
            presentation: 'transparentModal',
            animation: 'none',
            contentStyle: { backgroundColor: 'transparent' },
          }}
        />
        <Stack.Screen name="playlist" />
        <Stack.Screen name="moment" />
        <Stack.Screen name="add-to-playlist" />
        <Stack.Screen name="settings/appearance" />
        <Stack.Screen name="settings/player" />
        <Stack.Screen name="settings/library-filters" />
        <Stack.Screen name="settings/hidden-folders" />
        <Stack.Screen name="settings/storage" />
        <Stack.Screen name="free-space" />
        <Stack.Screen name="settings/about" />
      </Stack>
      <ExternalIntentHandler onInitialIntentResolved={handleInitialIntentResolved} />
    </>
  );
}

export default function RootLayout() {
  // `error` is non-null when a font fails to load (bad network on first run,
  // corrupt cache, etc). Previously only `fontsLoaded` gated the return below,
  // so a font failure left it false forever and RootLayout returned `null`
  // forever — a permanently blank app behind a splash that never hides.
  // Degrading to system fonts on failure is strictly better than a brick.
  const [fontsLoaded, fontsError] = useFonts({
    SpaceGrotesk_600SemiBold,
    SpaceGrotesk_700Bold,
    ...MATERIAL_SYMBOL_FONTS,
  });
  useSplashWatchdog();

  if (!fontsLoaded && !fontsError) return null;

  return (
    <ErrorBoundary>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SQLiteProvider databaseName="p53xy.db" onInit={onDbInit}>
          <FilterSettingsProvider>
            <OnboardingProvider>
              <MediaAccessProvider>
                <GatedLibraryProvider>
                  <ThemeProvider>
                    <RootShell />
                  </ThemeProvider>
                </GatedLibraryProvider>
              </MediaAccessProvider>
            </OnboardingProvider>
          </FilterSettingsProvider>
        </SQLiteProvider>
      </GestureHandlerRootView>
    </ErrorBoundary>
  );
}

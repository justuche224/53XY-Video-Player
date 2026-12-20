import { ModalBottomSheet, RNHostView } from '@expo/ui/jetpack-compose';
import { imePadding } from '@expo/ui/jetpack-compose/modifiers';
import { useContext, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { adaptiveSheetStyle } from './constrained-container';
import { ExpressiveHost, useCanUseCompose } from './expressive-host';
import { SHEET_MAX_WIDTH } from '@/theme/responsive';
import { useTheme } from '@/theme/theme-provider';
import { useLayout } from '@/theme/use-layout';

/**
 * Native Jetpack Compose Material 3 Expressive `ModalBottomSheet` on Android
 * (native drag handle, spring physics, swipe-to-dismiss, `NestedScrollingChild3`
 * coordination with RN `ScrollView`/`FlashList`, IME padding, and native
 * Android predictive back collapse), with an identical RN `<Modal>` fallback on
 * non-Android / Jest.
 */
export function ExpressiveSheet({
  visible,
  onDismiss,
  children,
  skipPartiallyExpanded = true,
  initialFullyExpanded = false,
  showDragHandle = true,
  avoidKeyboard = false,
  fixedHeightFraction,
  contentStyle,
}: {
  visible: boolean;
  onDismiss: () => void;
  children: ReactNode;
  /** Default true so action/option sheets open cleanly to their natural height. */
  skipPartiallyExpanded?: boolean;
  initialFullyExpanded?: boolean;
  showDragHandle?: boolean;
  /** Apply native IME padding / keyboard avoidance for sheets with TextInputs. */
  avoidKeyboard?: boolean;
  /**
   * For virtualized list sheets (`FlashList`), pass a viewport height fraction
   * (e.g. `0.72`) so the RN host gets an explicit bounded height inside Compose.
   */
  fixedHeightFraction?: number;
  contentStyle?: ViewStyle;
}) {
  const { colors, radius, spacing } = useTheme();
  const { widthClass } = useLayout();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const insets = useContext(SafeAreaInsetsContext) ?? { top: 0, right: 0, bottom: 0, left: 0 };
  const canUseCompose = useCanUseCompose();

  if (!visible) return null;

  const isWide = widthClass !== 'compact';
  const containerBg = colors.surfaceContainerLow ?? colors.surface ?? '#1b1b1b';
  const sheetWidth = isWide ? Math.min(SHEET_MAX_WIDTH, windowWidth) : windowWidth;
  const fixedHeight =
    fixedHeightFraction !== undefined
      ? Math.round(windowHeight * fixedHeightFraction)
      : undefined;

  if (canUseCompose) {
    return (
      <ExpressiveHost matchContents={false} style={styles.composeAnchor} pointerEvents="box-none">
        <ModalBottomSheet
          onDismissRequest={onDismiss}
          skipPartiallyExpanded={skipPartiallyExpanded}
          initialFullyExpanded={initialFullyExpanded}
          showDragHandle={showDragHandle}
          containerColor={containerBg}
          contentColor={colors.onSurface}
          scrimColor="rgba(0,0,0,0.54)"
          modifiers={avoidKeyboard ? [imePadding()] : undefined}>
          <RNHostView matchContents>
            <View
              style={[
                {
                  width: sheetWidth,
                  flexShrink: 0,
                  ...(fixedHeight !== undefined ? { height: fixedHeight } : null),
                  paddingBottom: insets.bottom + spacing.md,
                },
                contentStyle,
              ]}>
              {children}
            </View>
          </RNHostView>
        </ModalBottomSheet>
      </ExpressiveHost>
    );
  }

  const body = (
    <Pressable style={styles.backdrop} onPress={onDismiss}>
      <Pressable
        style={[
          styles.fallbackSheet,
          adaptiveSheetStyle(isWide),
          {
            backgroundColor: containerBg,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            paddingTop: showDragHandle ? spacing.sm : spacing.lg,
            paddingBottom: insets.bottom + spacing.md,
            ...(fixedHeight !== undefined ? { height: fixedHeight } : { maxHeight: '85%' }),
          },
          contentStyle,
        ]}
        onPress={() => {}}>
        {showDragHandle ? (
          <View style={[styles.handle, { backgroundColor: colors.outlineVariant ?? colors.outline ?? '#555' }]} />
        ) : null}
        {children}
      </Pressable>
    </Pressable>
  );

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onDismiss}>
      {avoidKeyboard ? (
        <KeyboardAvoidingView
          style={styles.fill}
          behavior={Platform.OS === 'ios' ? 'padding' : 'padding'}>
          {body}
        </KeyboardAvoidingView>
      ) : (
        body
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  composeAnchor: {
    ...StyleSheet.absoluteFill,
  },
  fill: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.54)',
    justifyContent: 'flex-end',
  },
  fallbackSheet: {
    width: '100%',
  },
  handle: {
    width: 32,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 12,
  },
});

import { BasicAlertDialog, RNHostView } from '@expo/ui/jetpack-compose';
import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';

import { adaptiveSheetStyle } from './constrained-container';
import { ExpressiveHost, useCanUseCompose } from './expressive-host';
import { useTheme } from '@/theme/theme-provider';
import { useLayout } from '@/theme/use-layout';

/**
 * Native Jetpack Compose Material 3 `BasicAlertDialog` container on Android
 * (`28dp` M3 surfaceContainerHigh card, native scrim & back press handling),
 * with an identical RN `<Modal>` fallback on non-Android / Jest.
 */
export function ExpressiveDialog({
  visible,
  onDismiss,
  children,
  maxWidth = 420,
  avoidKeyboard = false,
  contentStyle,
}: {
  visible: boolean;
  onDismiss: () => void;
  children: ReactNode;
  maxWidth?: number;
  avoidKeyboard?: boolean;
  contentStyle?: ViewStyle;
}) {
  const { colors, radius, spacing } = useTheme();
  const { widthClass } = useLayout();
  const { width: windowWidth } = useWindowDimensions();
  const canUseCompose = useCanUseCompose();

  if (!visible) return null;

  const isWide = widthClass !== 'compact';
  const dialogWidth = Math.min(maxWidth, Math.max(280, windowWidth - 48));
  const cardBg = colors.surfaceContainerHigh ?? colors.surface ?? '#1e1e1e';

  if (canUseCompose) {
    return (
      <ExpressiveHost matchContents={false} style={styles.composeAnchor} pointerEvents="box-none">
        <BasicAlertDialog
          onDismissRequest={onDismiss}
          properties={{
            dismissOnBackPress: true,
            dismissOnClickOutside: true,
            usePlatformDefaultWidth: false,
          }}>
          <RNHostView matchContents>
            <View
              style={[
                {
                  width: dialogWidth,
                  backgroundColor: cardBg,
                  borderRadius: radius.xl,
                  padding: spacing.xl,
                },
                contentStyle,
              ]}>
              {children}
            </View>
          </RNHostView>
        </BasicAlertDialog>
      </ExpressiveHost>
    );
  }

  const body = (
    <Pressable style={styles.backdrop} onPress={onDismiss}>
      <Pressable
        style={[
          styles.fallbackCard,
          adaptiveSheetStyle(isWide, maxWidth),
          {
            backgroundColor: cardBg,
            borderRadius: radius.xl,
            padding: spacing.xl,
          },
          contentStyle,
        ]}
        onPress={() => {}}>
        {children}
      </Pressable>
    </Pressable>
  );

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onDismiss}>
      {avoidKeyboard ? (
        <KeyboardAvoidingView style={styles.fill} behavior="padding">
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
    position: 'absolute',
    width: 0,
    height: 0,
  },
  fill: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.54)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  fallbackCard: {
    width: '100%',
    maxWidth: 360,
  },
});

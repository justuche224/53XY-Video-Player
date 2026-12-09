// src/components/player/preview-bubble.tsx
import { StyleSheet, Text, View } from 'react-native';

import { formatTime } from '@/player/format-time';
import { PreviewFrameImage } from './preview-frame-image';

export const BUBBLE_WIDTH = 148;

interface PreviewBubbleProps {
  targetSec: number;
  /** Frame to show; null → timestamp-only bubble (never a misleading frame). */
  frameUri: string | null;
  /** Optional saved moment note shown beneath the timestamp while scrubbing near a moment. */
  momentNote?: string | null;
}

/** Frame + timestamp bubble shown above the seekbar thumb while dragging. */
export function PreviewBubble({ targetSec, frameUri, momentNote }: PreviewBubbleProps) {
  const trimmedNote = momentNote?.trim();
  return (
    <View style={styles.bubble}>
      {frameUri && <PreviewFrameImage uri={frameUri} style={styles.frame} />}
      <Text style={styles.time}>{formatTime(targetSec)}</Text>
      {trimmedNote ? (
        <Text style={styles.note} numberOfLines={2} ellipsizeMode="tail">
          {trimmedNote}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: {
    width: BUBBLE_WIDTH,
    backgroundColor: 'rgba(0,0,0,0.75)',
    borderRadius: 10,
    padding: 4,
    alignItems: 'center',
    gap: 2,
  },
  frame: {
    width: BUBBLE_WIDTH - 8,
    height: (BUBBLE_WIDTH - 8) * (9 / 16),
    borderRadius: 7,
    backgroundColor: '#111',
  },
  time: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
  note: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 11,
    lineHeight: 14,
    textAlign: 'center',
    paddingHorizontal: 4,
    paddingBottom: 2,
  },
});

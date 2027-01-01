// `.ts` means two things: an MPEG transport stream (a TV recording) or a
// TypeScript source file. Android goes by the extension, so a folder of code
// on the phone shows up in the library as dozens of unplayable "videos".

const AMBIGUOUS_NAME = /\.(ts|mts|m2ts|m2t)$/i;
const SYNC_BYTE = 0x47;
/** Consecutive packets that must line up before we believe it. */
const PACKETS = 5;
/** 188 is a plain packet; camcorder and Blu-ray files prefix a 4-byte timestamp. */
const STRIDES = [188, 192];

/** Enough bytes to find PACKETS packets wherever the first one starts. */
export const TRANSPORT_HEAD_BYTES = 192 * (PACKETS + 1);

export function looksLikeTransportStream(head: Uint8Array): boolean {
  // A recording can start mid-packet, so the first sync byte may be anywhere
  // in the first packet's length.
  return STRIDES.some((stride) => {
    for (let start = 0; start < stride; start++) {
      if (hasPackets(head, start, stride)) return true;
    }
    return false;
  });
}

function hasPackets(head: Uint8Array, start: number, stride: number): boolean {
  for (let i = 0; i < PACKETS; i++) {
    if (head[start + i * stride] !== SYNC_BYTE) return false;
  }
  return true;
}

/**
 * False only for a file that Android calls a video because of its extension
 * and whose contents say otherwise. Anything measured, or that cannot be read,
 * gets the benefit of the doubt.
 */
export function isRealVideo(
  file: { filename: string; durationMs: number | null },
  readHead: () => Uint8Array | null,
): boolean {
  if (file.durationMs || !AMBIGUOUS_NAME.test(file.filename)) return true;
  const head = readHead();
  return head === null || looksLikeTransportStream(head);
}

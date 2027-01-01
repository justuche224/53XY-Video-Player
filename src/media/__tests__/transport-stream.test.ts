import { isRealVideo, looksLikeTransportStream } from '../transport-stream';

function packets(count: number, stride: number, offset = 0): Uint8Array {
  const bytes = new Uint8Array(offset + count * stride);
  for (let i = 0; i < count; i++) bytes[offset + i * stride] = 0x47;
  return bytes;
}

function text(source: string): Uint8Array {
  return Uint8Array.from(source, (c) => c.charCodeAt(0));
}

const CODE = text(
  "import { Gateway } from './gateway';\nexport const GROUPS = ['G', 'GG', 'GGG'];\n".repeat(30),
);

describe('looksLikeTransportStream', () => {
  it('accepts plain 188-byte packets', () => {
    expect(looksLikeTransportStream(packets(10, 188))).toBe(true);
  });

  it('accepts camcorder and Blu-ray packets, which carry a 4-byte timestamp', () => {
    expect(looksLikeTransportStream(packets(10, 192, 4))).toBe(true);
  });

  it('accepts a recording that starts in the middle of a packet', () => {
    expect(looksLikeTransportStream(packets(10, 188, 61))).toBe(true);
  });

  it('rejects source code', () => {
    expect(looksLikeTransportStream(CODE)).toBe(false);
  });

  it('rejects an empty or tiny file', () => {
    expect(looksLikeTransportStream(new Uint8Array(0))).toBe(false);
    expect(looksLikeTransportStream(packets(2, 188))).toBe(false);
  });
});

describe('isRealVideo', () => {
  const neverRead = () => {
    throw new Error('should not read the file');
  };

  it('trusts anything with a duration without opening it', () => {
    expect(isRealVideo({ filename: 'match.ts', durationMs: 90_000 }, neverRead)).toBe(true);
  });

  it('trusts other extensions even without a duration', () => {
    expect(isRealVideo({ filename: 'broken.mkv', durationMs: null }, neverRead)).toBe(true);
    expect(isRealVideo({ filename: 'notes.ts.mp4', durationMs: 0 }, neverRead)).toBe(true);
  });

  it('drops a .ts file with no duration that is really code', () => {
    expect(isRealVideo({ filename: 'index.ts', durationMs: null }, () => CODE)).toBe(false);
    expect(isRealVideo({ filename: 'types.MTS', durationMs: 0 }, () => CODE)).toBe(false);
  });

  it('keeps a .ts recording Android could not measure', () => {
    expect(isRealVideo({ filename: 'tv.ts', durationMs: null }, () => packets(10, 188))).toBe(true);
  });

  it('keeps the file when it cannot be read', () => {
    expect(isRealVideo({ filename: 'tv.ts', durationMs: null }, () => null)).toBe(true);
  });
});

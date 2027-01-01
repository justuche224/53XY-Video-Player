import type { ByteReader } from '@/lib/file-bytes';
import { readMkvChapters } from '../mkv-chapters';

// ── A tiny MKV writer ───────────────────────────────────────────────────────
type Bytes = number[];

function idBytes(id: number): Bytes {
  const out: Bytes = [];
  for (let rest = id; rest > 0; rest = Math.floor(rest / 256)) out.unshift(rest % 256);
  return out;
}
function uint(value: number): Bytes {
  return value === 0 ? [] : idBytes(value);
}
function text(value: string): Bytes {
  return [...new TextEncoder().encode(value)];
}
/** An element with an 8-byte size, as muxers write for large ones. */
function el(id: number, ...content: Bytes[]): Bytes {
  const data = content.flat();
  const size = idBytes(data.length);
  return [...idBytes(id), 0x01, ...Array<number>(7 - size.length).fill(0), ...size, ...data];
}
const UNKNOWN_SIZE = [0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff];

const ID = {
  ebml: 0x1a45dfa3, segment: 0x18538067, seekHead: 0x114d9b74, seek: 0x4dbb, seekId: 0x53ab,
  seekPosition: 0x53ac, info: 0x1549a966, tracks: 0x1654ae6b, chapters: 0x1043a770, edition: 0x45b9,
  editionDefault: 0x45db, atom: 0xb6, start: 0x91, end: 0x92, hidden: 0x98, enabled: 0x4598,
  segmentUid: 0x6e67, display: 0x80, string: 0x85, cluster: 0x1f43b675, void: 0xec,
};

const sec = (value: number) => value * 1e9;
const atom = (startSec: number, name: string, ...extra: Bytes[]) =>
  el(ID.atom, el(ID.start, uint(sec(startSec))), el(ID.display, el(ID.string, text(name))), ...extra);
const chaptersBlock = (...atoms: Bytes[]) => el(ID.chapters, el(ID.edition, ...atoms));
const cluster = el(ID.cluster, Array<number>(500).fill(0xab));
const seekEntry = (id: number, position: number) =>
  el(ID.seek, el(ID.seekId, idBytes(id)), el(ID.seekPosition, uint(position)));
const header = el(ID.ebml, text('matroska'));

function mkv(...segmentContent: Bytes[]): Bytes {
  return [...header, ...el(ID.segment, ...segmentContent)];
}

function reader(bytes: Bytes): ByteReader & { bytesRead: number } {
  const data = Uint8Array.from(bytes);
  return {
    size: data.length,
    bytesRead: 0,
    read(offset, length) {
      const slice = data.slice(offset, offset + length);
      this.bytesRead += slice.length;
      return slice;
    },
  };
}

const names = (bytes: Bytes) => readMkvChapters(reader(bytes)).map((chapter) => chapter.name);

// ── Where chapters can be ───────────────────────────────────────────────────
describe('readMkvChapters', () => {
  it('reads names and times stored before the video data', () => {
    const file = mkv(
      el(ID.info, text('x')),
      el(ID.tracks, Array<number>(4000).fill(1)),
      chaptersBlock(
        atom(95.5, 'Scene 1'),
        atom(0, 'Recap', el(ID.end, uint(sec(65)))),
        atom(65, 'Intro', el(ID.end, uint(sec(95.5)))),
      ),
      cluster,
    );
    expect(readMkvChapters(reader(file))).toEqual([
      { startSec: 0, endSec: 65, name: 'Recap' },
      { startSec: 65, endSec: 95.5, name: 'Intro' },
      { startSec: 95.5, endSec: null, name: 'Scene 1' },
    ]);
  });

  it('jumps to chapters stored after the video data, without reading through it', () => {
    const body = [...el(ID.info, text('x')), ...el(ID.cluster, Array<number>(50_000).fill(0xab))];
    const seekHeadSize = el(ID.seekHead, seekEntry(ID.chapters, 0xffffff)).length;
    const seekHead = el(ID.seekHead, seekEntry(ID.chapters, 0xffffff));
    const position = seekHeadSize + body.length;
    const padded = el(ID.seekHead, el(ID.seek, el(ID.seekId, idBytes(ID.chapters)),
      el(ID.seekPosition, [Math.floor(position / 65536), Math.floor(position / 256) % 256, position % 256])));
    expect(padded).toHaveLength(seekHead.length);
    const source = reader(mkv(padded, body, chaptersBlock(atom(10, 'Credits'))));
    expect(readMkvChapters(source).map((c) => c.name)).toEqual(['Credits']);
    expect(source.bytesRead).toBeLessThan(2000);
  });

  it('follows a second index, as MakeMKV writes', () => {
    const chapters = chaptersBlock(atom(10, 'Credits'));
    const firstSize = el(ID.seekHead, el(ID.seek, el(ID.seekId, idBytes(ID.seekHead)), el(ID.seekPosition, [0, 0]))).length;
    const chaptersAt = firstSize + cluster.length;
    const secondAt = chaptersAt + chapters.length;
    const first = el(ID.seekHead, el(ID.seek, el(ID.seekId, idBytes(ID.seekHead)),
      el(ID.seekPosition, [Math.floor(secondAt / 256), secondAt % 256])));
    const second = el(ID.seekHead, seekEntry(ID.chapters, chaptersAt));
    expect(names(mkv(first, cluster, chapters, second))).toEqual(['Credits']);
  });

  it('copes with an index that loops back to itself', () => {
    expect(names(mkv(el(ID.seekHead, seekEntry(ID.seekHead, 0)), cluster))).toEqual([]);
  });

  it('reads a file whose length was never filled in, as a live recorder writes', () => {
    const file = [...header, ...idBytes(ID.segment), ...UNKNOWN_SIZE, ...chaptersBlock(atom(3, 'Intro')), ...cluster];
    expect(names(file)).toEqual(['Intro']);
  });

  // ── Which chapters count ──────────────────────────────────────────────────
  it('uses the default list when there are several, else the first', () => {
    const plain = el(ID.edition, atom(0, 'First list'));
    const chosen = el(ID.edition, el(ID.editionDefault, [1]), atom(0, 'Default list'));
    expect(names(mkv(el(ID.chapters, plain, chosen)))).toEqual(['Default list']);
    expect(names(mkv(el(ID.chapters, plain, el(ID.edition, atom(0, 'Other')))))).toEqual(['First list']);
  });

  it('leaves out hidden, disabled and other-file chapters, and sub-chapters', () => {
    const file = mkv(chaptersBlock(
      atom(0, 'Shown', atom(1, 'Nested')),
      atom(2, 'Hidden', el(ID.hidden, [1])),
      atom(3, 'Disabled', el(ID.enabled, [0])),
      atom(4, 'In another file', el(ID.segmentUid, [1, 2, 3])),
      atom(5, 'Also shown', el(ID.hidden, [0]), el(ID.enabled, [1])),
    ));
    expect(names(file)).toEqual(['Shown', 'Also shown']);
  });

  // ── Files that are not what they seem ─────────────────────────────────────
  it('finds nothing in other files and in an MKV without chapters', () => {
    expect(names(text('....ftypisom and so on'))).toEqual([]);
    expect(names([])).toEqual([]);
    expect(names(mkv(el(ID.info, text('x')), cluster, chaptersBlock(atom(0, 'Unindexed'))))).toEqual([]);
  });

  it('never throws on a damaged or cut-off file', () => {
    const file = mkv(el(ID.void, [0, 0]), chaptersBlock(atom(0, 'Intro'), atom(30, 'Scene 1')), cluster);
    for (let length = 0; length < file.length; length += 1) {
      expect(() => names(file.slice(0, length))).not.toThrow();
    }
    for (let at = 0; at < file.length; at += 1) {
      for (const value of [0x00, 0xff]) {
        const damaged = [...file];
        damaged[at] = value;
        expect(() => names(damaged)).not.toThrow();
      }
    }
  });

  // Half a list could end on the credits and hide the scene after them.
  it('ignores a list that is damaged part-way', () => {
    const good = atom(40, 'Credits');
    const bad = atom(50, 'One last scene');
    bad[bad.length - 'One last scene'.length - 1] += 1;
    expect(names(mkv(chaptersBlock(good, atom(50, 'One last scene'))))).toEqual(['Credits', 'One last scene']);
    expect(names(mkv(chaptersBlock(good, bad)))).toEqual([]);
  });

  it('ignores a chapter block too large to be real', () => {
    const huge = [...idBytes(ID.chapters), 0x01, 0, 0, 0, 0x10, 0, 0, 0];
    expect(names(mkv(huge))).toEqual([]);
  });
});

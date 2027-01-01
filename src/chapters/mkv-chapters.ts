import type { ByteReader } from '@/lib/file-bytes';
import { decodeSubtitleBytes } from '@/subtitles/decode-text';

/** One chapter of a video. Times are from the start of the file. */
export interface Chapter {
  startSec: number;
  /** null when the file doesn't say; the chapter then runs to the next one. */
  endSec: number | null;
  name: string;
}

// Matroska element IDs (https://www.matroska.org/technical/elements.html).
const EBML = 0x1a45dfa3;
const SEGMENT = 0x18538067;
const SEEK_HEAD = 0x114d9b74;
const SEEK = 0x4dbb;
const SEEK_ID = 0x53ab;
const SEEK_POSITION = 0x53ac;
const CHAPTERS = 0x1043a770;
const EDITION = 0x45b9;
const EDITION_DEFAULT = 0x45db;
const ATOM = 0xb6;
const ATOM_START = 0x91;
const ATOM_END = 0x92;
const ATOM_HIDDEN = 0x98;
const ATOM_ENABLED = 0x4598;
const ATOM_OTHER_FILE = 0x6e67;
const ATOM_DISPLAY = 0x80;
const DISPLAY_NAME = 0x85;
const CLUSTER = 0x1f43b675;

/** An element's ID (4 bytes at most) and its size (8 at most). */
const MAX_HEADER_BYTES = 12;
/** Far above any real index or chapter list. */
const MAX_BLOCK_BYTES = 1024 * 1024;
/** Far above what comes before the video data. */
const MAX_TOP_LEVEL = 100;

interface Element {
  id: number;
  /** Where its content starts, counted from wherever its header was read. */
  dataAt: number;
  /** null when the file leaves it open, as a live recorder does. */
  size: number | null;
}

/** Bytes in the variable-length number that starts with `first`; 9 or more is not one. */
function numberLength(first: number | undefined): number {
  return Math.clz32(first ?? 0) - 23;
}

function readUint(bytes: Uint8Array): number {
  return bytes.reduce((value, byte) => value * 256 + byte, 0);
}

function parseHeader(bytes: Uint8Array, at: number): Element | null {
  const idLength = numberLength(bytes[at]);
  if (idLength > 4) return null;
  const sizeAt = at + idLength;
  const sizeLength = numberLength(bytes[sizeAt]);
  const dataAt = sizeAt + sizeLength;
  if (sizeLength > 8 || dataAt > bytes.length) return null;

  // The leading 1 bit only says how long the number is. All ones after it
  // means the size was left open.
  const sizeBytes = bytes.slice(sizeAt, dataAt);
  const firstMask = 0xff >> sizeLength;
  sizeBytes[0] &= firstMask;
  const open = sizeBytes.every((byte, index) => byte === (index === 0 ? firstMask : 0xff));
  return { id: readUint(bytes.slice(at, sizeAt)), dataAt, size: open ? null : readUint(sizeBytes) };
}

/**
 * The elements directly inside `bytes`. Throws when they don't add up: half a
 * chapter list is worse than none, because it can hide the scene that follows
 * the credits.
 */
function childrenOf(bytes: Uint8Array): { id: number; data: Uint8Array }[] {
  const children: { id: number; data: Uint8Array }[] = [];
  for (let at = 0; at < bytes.length;) {
    const element = parseHeader(bytes, at);
    const end = element === null || element.size === null ? Infinity : element.dataAt + element.size;
    if (element === null || end > bytes.length) throw new Error('Damaged MKV element');
    children.push({ id: element.id, data: bytes.subarray(element.dataAt, end) });
    at = end;
  }
  return children;
}

/** The header of the element at `offset` in the file, `dataAt` counted from the file's start. */
function readHeader(reader: ByteReader, offset: number): Element | null {
  const element = parseHeader(reader.read(offset, MAX_HEADER_BYTES), 0);
  return element && { ...element, dataAt: offset + element.dataAt };
}

/** The content of `element`, or null when it isn't there in full. */
function readBlock(reader: ByteReader, element: Element): Uint8Array | null {
  if (element.size === null || element.size > MAX_BLOCK_BYTES) return null;
  const block = reader.read(element.dataAt, element.size);
  return block.length === element.size ? block : null;
}

/** Where an index (SeekHead) says the elements with this ID are, from the start of the Segment's content. */
function indexedPositions(index: Uint8Array, id: number): number[] {
  return childrenOf(index).flatMap((entry) => {
    if (entry.id !== SEEK) return [];
    const fields = childrenOf(entry.data);
    const target = fields.find((field) => field.id === SEEK_ID);
    const position = fields.find((field) => field.id === SEEK_POSITION);
    return target && position && readUint(target.data) === id ? [readUint(position.data)] : [];
  });
}

/** The element at `offset`, if it is a whole one with this ID. */
function readBlockAt(reader: ByteReader, offset: number, id: number): Uint8Array | null {
  const element = readHeader(reader, offset);
  return element?.id === id ? readBlock(reader, element) : null;
}

/**
 * Finds the chapter block without reading through the video: it sits before
 * the first video data, or the index at the top says where it is. Some tools
 * list it in a second index that the first one points to.
 */
function findChapterBlock(reader: ByteReader): Uint8Array | null {
  const header = readHeader(reader, 0);
  if (header?.id !== EBML || header.size === null) return null;
  const segment = readHeader(reader, header.dataAt + header.size);
  if (segment?.id !== SEGMENT) return null;

  let offset = segment.dataAt;
  for (let count = 0; count < MAX_TOP_LEVEL; count += 1) {
    const element = readHeader(reader, offset);
    if (element === null || element.size === null || element.id === CLUSTER) return null;
    if (element.id === CHAPTERS) return readBlock(reader, element);
    if (element.id === SEEK_HEAD) {
      const index = readBlock(reader, element);
      const more = index === null ? [] : indexedPositions(index, SEEK_HEAD).flatMap((position) =>
        readBlockAt(reader, segment.dataAt + position, SEEK_HEAD) ?? []);
      for (const list of index === null ? [] : [index, ...more]) {
        for (const position of indexedPositions(list, CHAPTERS)) {
          const block = readBlockAt(reader, segment.dataAt + position, CHAPTERS);
          if (block !== null) return block;
        }
      }
    }
    offset = element.dataAt + element.size;
  }
  return null;
}

/** A yes/no field, with the value it has when the file leaves it out. */
function flag(fields: { id: number; data: Uint8Array }[], id: number, missing: boolean): boolean {
  const field = fields.find((candidate) => candidate.id === id);
  return field?.data.length ? readUint(field.data) !== 0 : missing;
}

function toChapter(atom: Uint8Array): Chapter | null {
  const fields = childrenOf(atom);
  const start = fields.find((field) => field.id === ATOM_START);
  if (
    start === undefined
    || flag(fields, ATOM_HIDDEN, false)
    || !flag(fields, ATOM_ENABLED, true)
    || fields.some((field) => field.id === ATOM_OTHER_FILE)
  ) return null;
  const end = fields.find((field) => field.id === ATOM_END);
  const display = fields.find((field) => field.id === ATOM_DISPLAY);
  const name = display && childrenOf(display.data).find((field) => field.id === DISPLAY_NAME);
  return {
    startSec: readUint(start.data) / 1e9,
    endSec: end === undefined ? null : readUint(end.data) / 1e9,
    name: name ? decodeSubtitleBytes(name.data).replace(/\0+$/, '') : '',
  };
}

/**
 * The chapters of an MKV in time order, [] for any other file. Reads a few
 * hundred bytes here and there, never the video itself.
 */
export function readMkvChapters(reader: ByteReader): Chapter[] {
  try {
    const block = findChapterBlock(reader);
    if (block === null) return [];
    const editions = childrenOf(block)
      .filter((child) => child.id === EDITION)
      .map((edition) => childrenOf(edition.data));
    const edition = editions.find((fields) => flag(fields, EDITION_DEFAULT, false)) ?? editions[0] ?? [];
    return edition
      .flatMap((child) => (child.id === ATOM ? toChapter(child.data) ?? [] : []))
      .sort((a, b) => a.startSec - b.startSec);
  } catch {
    return [];
  }
}

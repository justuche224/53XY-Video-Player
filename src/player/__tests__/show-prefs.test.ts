import { EMPTY_SHOW_PREFS } from '@/db/show-prefs-repo';
import type { Group, LibraryVideo } from '@/library/types';
import {
  appliedSummary,
  decideEmbeddedSubtitle,
  matchTrack,
  resolveDisplayMode,
  resolveIntroSec,
  resolveRate,
  resolveShowKey,
  toTrackMemory,
} from '../show-prefs';

function video(id: string): LibraryVideo {
  return {
    id, uri: `file:///${id}.mp4`, filename: `${id}.mp4`, folder: '/',
    durationMs: null, width: null, height: null, thumbUri: null,
    createdAt: null, modifiedAt: null,
  };
}

const groups: Group[] = [
  { key: 'boston-legal', title: 'Boston Legal', kind: 'name', items: [video('ep1'), video('ep2')], count: 2 },
  { key: 'movie', title: 'Movie', kind: 'name', items: [video('movie')], count: 1 },
];

test.each([
  ['ep2', 'boston-legal'],
  ['movie', null],
  ['external', null],
])('resolves the show key for %s as %s', (id, expected) => {
  expect(resolveShowKey(id, groups)).toBe(expected);
});

test('normalizes missing track metadata', () => {
  expect(toTrackMemory({ language: '', name: undefined }, 2)).toEqual({
    language: null, name: null, index: 2,
  });
});

const tracks = [
  { language: 'en', name: 'Main' },
  { language: 'en', name: 'Commentary' },
  { language: 'ja', name: null },
];

test.each([
  ['en', 'Commentary', 0, tracks[1]],
  ['en', 'Gone', 5, tracks[0]],
  [null, 'Commentary', 0, tracks[1]],
  [null, null, 2, tracks[2]],
  ['fr', null, 0, null],
  [null, null, 9, null],
])('matches track memory (%s, %s, %i)', (language, name, index, expected) => {
  expect(matchTrack(tracks, { language, name, index })).toBe(expected);
});

test.each([[null, 85], [0, 0], [120, 120]])('resolves intro override %s to %i', (introSec, expected) => {
  expect(resolveIntroSec(85, { ...EMPTY_SHOW_PREFS, introSec })).toBe(expected);
});

test.each([
  [1.25, 1, true, 1.25],
  [1.25, 1, false, 1],
  [null, 1.5, true, 1.5],
])('resolves show rate %s, session rate %s, remember speed %s', (rate, sessionRate, rememberSpeed, expected) => {
  expect(resolveRate({ ...EMPTY_SHOW_PREFS, rate }, sessionRate, rememberSpeed)).toBe(expected);
});

test.each([
  ['crop', 'stretch', 'crop'],
  ['fit', 'crop', 'fit'],
  [null, 'stretch', 'stretch'],
  [null, null, null],
])('resolves video mode %s and show mode %s', (videoMode, displayMode, expected) => {
  expect(resolveDisplayMode(videoMode, { ...EMPTY_SHOW_PREFS, displayMode })).toBe(expected);
});

const subtitles = [{ id: 'a', language: 'en' }, { id: 'b', language: 'es' }];
const english = { language: 'en', name: null, index: null };
const french = { language: 'fr', name: null, index: null };

test.each([
  ['b', true, 'off', false, { kind: 'track', id: 'b' }],
  ['__off__', true, null, false, { kind: 'off' }],
  ['b', false, 'off', false, { kind: 'off' }],
  ['b', false, english, false, { kind: 'track', id: 'a' }],
  ['b', false, null, false, { kind: 'track', id: 'b' }],
  [null, false, french, false, { kind: 'default' }],
  ['gone', true, null, false, { kind: 'default' }],
  ['b', true, null, true, { kind: 'off' }],
  [null, false, english, true, { kind: 'off' }],
] as const)('resolves subtitle choice %s, user set %s, show choice %j, external file %s', (id, userSet, subtitle, hasExternalFile, expected) => {
  expect(decideEmbeddedSubtitle(subtitles, { id, userSet }, { ...EMPTY_SHOW_PREFS, subtitle }, hasExternalFile)).toEqual(expected);
});

test.each([
  [1.25, 'English', 'off', 'Boston Legal · 1.25× · English audio · subtitles off'],
  [1, null, 'Spanish', 'Boston Legal · Spanish subtitles'],
  [null, null, null, null],
])('summarizes applied rate %s, audio %s, and subtitle %s', (rate, audioLabel, subtitle, expected) => {
  expect(appliedSummary('Boston Legal', { rate, audioLabel, subtitle })).toBe(expected);
});

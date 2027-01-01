import type { Group, LibraryVideo } from '../types';
import { searchLibrary } from '../search';

const video = (filename: string): LibraryVideo => ({
  id: filename, uri: `file:///${filename}`, filename, durationMs: null, width: null, height: null,
  folder: '/', thumbUri: null, createdAt: null, modifiedAt: null,
});
const group = (title: string, ...files: string[]): Group => ({
  key: title.toLowerCase(), title, kind: 'name', items: files.map(video), count: files.length,
});

const legal = group(
  'Boston Legal',
  'Boston.Legal.S01E01.Head.Cases.720p.x265.mkv',
  "Boston.Legal.S01E02.Still.Crazy.After.All.These.Year's.mkv",
  'Boston Legal - 1x10 - Hired Guns.mkv',
);
const greys = group('Greys Anatomy', "[TIF]_S02_E05_Grey's_Anatomy_Bring_the_Pain.mkv", 'Greys.Anatomy.S02E06.mkv');
const movie = group('Heat', 'Heat.1995.Directors.Cut.mkv');
const library = [legal, greys, movie];

const run = (query: string) => {
  const { groups, episodes } = searchLibrary(library, query);
  return { groups: groups.map((g) => g.title), episodes: episodes.map((v) => v.filename) };
};

describe('searchLibrary', () => {
  it('shows the whole library when nothing is typed', () => {
    expect(searchLibrary(library, '  ')).toEqual({ groups: library, episodes: [] });
  });

  it('still finds shows by any part of the title, without listing their episodes', () => {
    expect(run('ston le')).toEqual({ groups: ['Boston Legal'], episodes: [] });
  });

  it('finds shows from the first letter, in any case', () => {
    expect(run('BO').groups).toEqual(['Boston Legal']);
    expect(run('e').groups).toEqual(['Boston Legal', 'Greys Anatomy', 'Heat']);
    expect(run('zzz')).toEqual({ groups: [], episodes: [] });
  });

  it('finds an episode by its name', () => {
    expect(run('head cases')).toEqual({
      groups: [], episodes: ['Boston.Legal.S01E01.Head.Cases.720p.x265.mkv'],
    });
    expect(run('hired').episodes).toEqual(['Boston Legal - 1x10 - Hired Guns.mkv']);
  });

  it('finds an episode by show and number, however the number is written', () => {
    const second = [legal.items[1].filename];
    for (const query of ['boston s01e02', 'boston S1E2', 'legal 1x02', 'boston legal episode 2', 'boston legal season 1 episode 2']) {
      expect(run(query).episodes).toEqual(second);
    }
    expect(run('boston e10').episodes).toEqual([legal.items[2].filename]);
  });

  it('tells season 1 episode 2 from season 2 episode 1', () => {
    const show = group('Show', 'Show.S01E02.mkv', 'Show.S02E01.mkv');
    const files = (query: string) => searchLibrary([show], query).episodes.map((v) => v.filename);
    expect(files('show season 1 episode 2')).toEqual(['Show.S01E02.mkv']);
    expect(files('show s2')).toEqual(['Show.S02E01.mkv']);
  });

  it('does not mistake a codec or a resolution for an episode number', () => {
    expect(run('boston 65').episodes).toEqual([]);
    expect(run('boston 20').episodes).toEqual([]);
  });

  it('ignores apostrophes and punctuation on both sides', () => {
    expect(run("grey's")).toEqual({ groups: ['Greys Anatomy'], episodes: [] });
    expect(run("grey's pain").episodes).toEqual([greys.items[0].filename]);
    expect(run('these years').episodes).toEqual([legal.items[1].filename]);
    expect(run('head, cases!').episodes).toEqual([legal.items[0].filename]);
  });

  it('shows a single video as itself when only its file name matches', () => {
    expect(run('1995')).toEqual({ groups: ['Heat'], episodes: [] });
    expect(run('directors cut')).toEqual({ groups: ['Heat'], episodes: [] });
  });

  it('waits for a second character before searching inside shows', () => {
    expect(run('h').episodes).toEqual([]);
    expect(run('hi').episodes).toEqual([legal.items[2].filename]);
  });

  it('finds nothing for a query of punctuation only', () => {
    expect(run('--')).toEqual({ groups: [], episodes: [] });
  });
});

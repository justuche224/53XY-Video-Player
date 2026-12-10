import { normalizeTitle } from '../normalize-title';

describe('normalizeTitle', () => {
  it.each([
    ['Banshee S01E01 GalaxyTV.mkv', 'Banshee'],
    ['Banshee S02E03 GalaxyTV.mkv', 'Banshee'],
    ['Boston Legal s01e05.avi', 'Boston Legal'],
    ['Citadel S01E03.mp4', 'Citadel'],
    ['Shifting Gears S01E10.mkv', 'Shifting Gears'],
    ['Steal S01E06.mp4', 'Steal'],
    ['La.casa.de.papel.A.K.A.Money.Heist.S03E06.mkv', 'La casa de papel A K A Money Heist'],
    ['Saved by the Bell S02E10.mkv', 'Saved by the Bell'],
    ['His and Hers 2026 S01E03.mkv', 'His and Hers'],
    ['Citadel S01.mkv', 'Citadel'],
    ['Some.Show.1x05.mp4', 'Some Show'],
    ['Boston Legal S04xE01 - Beauty And The Beast(@Intermedia).avi', 'Boston Legal'],
    ['Boston Legal S04xE02 - The Innocent Man(@Intermedia).avi', 'Boston Legal'],
    ['Show.S01.E05.1080p.mkv', 'Show'],
    ['Squid Game E05 1080p.mkv', 'Squid Game'],
    ['Squid_Game_EP12.mkv', 'Squid Game'],
    ['Squid Game Ep.03.mkv', 'Squid Game'],
    ['[SubsPlease] Frieren - 09 (1080p) [ABCD1234].mkv', 'Frieren'],
    ["[TIF]_S01_E01_Grey's_Anatomy_720p.mkv", "Grey's Anatomy"],
    ["[TIF]_S01_E02_Grey's_Anatomy_720p.mkv", "Grey's Anatomy"],
    ["S01E01 - Grey's Anatomy 1080p.mkv", "Grey's Anatomy"],
    ['Season 1 Episode 03 - Succession 720p @TvChannel.mkv', 'Succession'],
    ['[Group] 1x05 Severance (2022) 1080p.mkv', 'Severance'],
  ])('strips episode markers: %s -> %s', (input, expected) => {
    expect(normalizeTitle(input)).toBe(expected);
  });

  it.each([
    ['The Best Man Holiday 2013 1080p BluRay.mp4', 'The Best Man Holiday'],
    ['Ballerina 2025 JOIN @maxenta.mp4', 'Ballerina'],
    ['Inception (2010) [1080p].mkv', 'Inception'],
  ])('cleans movie titles: %s -> %s', (input, expected) => {
    expect(normalizeTitle(input)).toBe(expected);
  });

  it('collapses whitespace and trims', () => {
    expect(normalizeTitle('  Weird___Name...mkv')).toBe('Weird Name');
  });

  it.each([
    ['Boston Legal - 216 - Live Big.mkv', 'Boston Legal'],
    ['Boston Legal - 302 - New Kids on the Block.mkv', 'Boston Legal'],
    ['Boston Legal - 1x05.mkv', 'Boston Legal'],
    ['Boston Legal -.mkv', 'Boston Legal'],
  ])('cuts dash-delimited episode numbers and trims trailing dashes: %s -> %s', (input, expected) => {
    expect(normalizeTitle(input)).toBe(expected);
  });

  it.each([
    ['127 Hours 1080p.mkv', '127 Hours'],
    ['Apollo 13.mkv', 'Apollo 13'],
    ['Spider-Man.mkv', 'Spider-Man'],
    ['The English Patient 1996 1080p.mkv', 'The English Patient'],
    ['Ex Machina 2014.mkv', 'Ex Machina'],
    ['Edge of Tomorrow.mkv', 'Edge of Tomorrow'],
    ['E.T. 1982.mkv', 'E T'],
  ])('does not mangle numbers/words that belong to the title: %s -> %s', (input, expected) => {
    expect(normalizeTitle(input)).toBe(expected);
  });
});

import { tabIconFor, tabLabelFor } from '../tab-icon';

describe('tabIconFor', () => {
  it('maps each tab route to its Material Symbols icon', () => {
    expect(tabIconFor('index')).toEqual({ active: 'home', inactive: 'home' });
    expect(tabIconFor('playlists')).toEqual({ active: 'playlist_play', inactive: 'playlist_play' });
    expect(tabIconFor('history')).toEqual({ active: 'history', inactive: 'history' });
    expect(tabIconFor('settings')).toEqual({ active: 'settings', inactive: 'settings' });
  });

  it('falls back to a generic icon for unknown routes', () => {
    expect(tabIconFor('whatever')).toEqual({ active: 'circle', inactive: 'circle' });
  });

  it('labels and icons the moments tab', () => {
    expect(tabLabelFor('moments')).toBe('Moments');
    expect(tabIconFor('moments')).toEqual({ active: 'bookmark', inactive: 'bookmark' });
  });
});

describe('tabLabelFor', () => {
  it('maps each tab route to a human label', () => {
    expect(tabLabelFor('index')).toBe('Home');
    expect(tabLabelFor('playlists')).toBe('Playlists');
    expect(tabLabelFor('history')).toBe('History');
    expect(tabLabelFor('settings')).toBe('Settings');
  });

  it('falls back to the route name for unknown routes', () => {
    expect(tabLabelFor('whatever')).toBe('whatever');
  });
});

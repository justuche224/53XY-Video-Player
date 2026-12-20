// Pure mapping from a tab route name to its Material Symbols names.
// Active tabs render with semibold Material Symbols weight inside the M3 pill;
// inactive tabs render at regular weight.
import type { AppIconName } from '@/components/app-icon';

export type TabIcon = { active: AppIconName; inactive: AppIconName };

export function tabLabelFor(routeName: string): string {
  switch (routeName) {
    case 'index':
      return 'Home';
    case 'playlists':
      return 'Playlists';
    case 'history':
      return 'History';
    case 'moments':
      return 'Moments';
    case 'settings':
      return 'Settings';
    default:
      return routeName;
  }
}

export function tabIconFor(routeName: string): TabIcon {
  switch (routeName) {
    case 'index':
      return { active: 'home', inactive: 'home' };
    case 'playlists':
      return { active: 'playlist_play', inactive: 'playlist_play' };
    case 'history':
      return { active: 'history', inactive: 'history' };
    case 'moments':
      return { active: 'bookmark', inactive: 'bookmark' };
    case 'settings':
      return { active: 'settings', inactive: 'settings' };
    default:
      return { active: 'circle', inactive: 'circle' };
  }
}

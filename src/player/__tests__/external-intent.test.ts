import { parseExternalVideoIntent } from '../external-intent';

describe('parseExternalVideoIntent', () => {
  it.each([
    ['content://provider/videos/Clip.mp4', 'Clip.mp4'],
    ['file:///storage/emulated/0/Movies/Clip.mkv', 'Clip.mkv'],
    ['file:///Movies/Caf%C3%A9%20%231%3F.mp4?token=a/b#ignored', 'Café #1?.mp4'],
    ['file:///Movies/A+B.mp4#ignored/path', 'A+B.mp4'],
    ['content://provider/document/primary%3AMovies%2FMy%20Clip.mp4', 'My Clip.mp4'],
    ['content://provider/document/msf:12345', 'External video'],
    ['content://provider/document/video%3A12345', 'External video'],
    ['content://provider/videos/12345', 'External video'],
    ['content://provider', 'External video'],
    ['content://provider/videos/?name=Clip.mp4', 'External video'],
    ['file:///Movies/%20', 'External video'],
    ['file:///Movies/%zz.mp4', 'External video'],
  ])('preserves %s and derives a title', (uri, title) => {
    expect(parseExternalVideoIntent(uri)).toEqual({ uri, title });
  });

  it.each([
    null,
    undefined,
    '',
    ' ',
    'fiftythreexy://player',
    'exp://localhost:8081/--/player',
    'http://example.com/video.mp4',
    'https://example.com/video.mp4',
    'ftp://example.com/video.mp4',
    '/Movies/Clip.mp4',
    'content:/provider/Clip.mp4',
  ])('rejects %p', (url) => {
    expect(parseExternalVideoIntent(url)).toBeNull();
  });
});

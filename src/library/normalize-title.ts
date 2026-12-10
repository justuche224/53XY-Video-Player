// Matches the first season/episode marker; the show name is everything before it.
const EPISODE_MARKER =
  /\b(s\d{1,2}(x?e\d{1,3})?|\d{1,2}x\d{1,3}|season\s*\d+|episode\s*\d+|ep\s*\d{1,3}|e\d{1,3})\b/i;
// Anchored version used to peel off leading episode tokens when the marker
// precedes the show name (e.g. "[TIF]_S01_E01_Grey's_Anatomy_720p.mkv").
const LEADING_EPISODE_MARKER =
  /^[\s\-–·]*(?:s\d{1,2}(?:x?e\d{1,3})?|\d{1,2}x\d{1,3}|season\s*\d+|episode\s*\d+|ep\s*\d{1,3}|e\d{1,3})\b/i;
// A number delimited by a dash (e.g. "Show - 216 - Title") is an episode marker.
const DASH_NUMBER = /\s[-–]\s*\d{1,4}\b/;
// Promo junk that signals the title has ended (handles, "JOIN ...", urls).
const PROMO_MARKER = /(@\w+|\bjoin\b|\bwww\.|https?:\/\/)/i;
// Quality / release-group tokens to drop from movie titles.
const QUALITY_TAGS =
  /\b(480p|720p|1080p|2160p|4k|x264|x265|h\.?264|h\.?265|hevc|bluray|brrip|bdrip|webrip|web-?dl|hdrip|dvdrip|aac|ac3|dts|hdr|10bit|remux|proper|repack)\b/gi;
const YEAR = /\b(19|20)\d{2}\b/g;
const BRACKETED = /[[({][^\])}]*[\])}]/g;
// Leftover separators at the start/end after cutting (e.g. "Boston Legal -").
const EDGE_SEPARATORS = /^[\s\-–·]+|[\s\-–·]+$/g;

function cleanAfterTitle(raw: string): string {
  let s = raw;
  const promo = s.match(PROMO_MARKER);
  if (promo && promo.index !== undefined) s = s.slice(0, promo.index);
  return s.replace(QUALITY_TAGS, ' ');
}

export function normalizeTitle(filename: string): string {
  // 1. strip extension
  let s = filename.replace(/\.[a-z0-9]{2,4}$/i, '');
  // 2. normalize separators
  s = s.replace(/[._]+/g, ' ');
  // 3. remove bracketed content e.g. (2010), [1080p]
  s = s.replace(BRACKETED, ' ');
  // 4. cut at the earliest episode marker OR dash-delimited episode number
  const ep = s.match(EPISODE_MARKER);
  const dn = s.match(DASH_NUMBER);
  const cuts = [ep?.index, dn?.index].filter((i): i is number => i !== undefined);
  if (cuts.length) {
    const cutAt = Math.min(...cuts);
    const before = s.slice(0, cutAt).replace(EDGE_SEPARATORS, '').trim();
    if (before) {
      s = before;
    } else {
      // Episode marker came before the show name (e.g. "[TIF]_S01_E01_Grey's_Anatomy_720p.mkv"):
      // peel off all leading episode tokens and clean the trailing title.
      let after = s.slice(cutAt);
      while (LEADING_EPISODE_MARKER.test(after)) {
        after = after.replace(LEADING_EPISODE_MARKER, '');
      }
      s = cleanAfterTitle(after);
    }
  } else {
    // movie: cut at promo junk, then drop quality tags
    s = cleanAfterTitle(s);
  }
  // 5. drop standalone years, collapse whitespace, strip leftover edge separators
  s = s.replace(YEAR, ' ').replace(/\s+/g, ' ').trim();
  s = s.replace(EDGE_SEPARATORS, '').trim();
  return s;
}

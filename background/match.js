// Deciding whether a search result is the song that's playing.

import { toSimplified } from "./hanzi.js";

export const MIN_SCORE = 3; // artist match (2) + at least a partial title match (1)

// "Song - Remastered 2011" / "Song (feat. X)" / "Song - Live at Wembley" -> "Song"
export function cleanTitle(t) {
  return String(t || "")
    .replace(/\s*[(\[](feat\.?|ft\.?|featuring|with)\s[^)\]]*[)\]]/gi, "")
    .replace(/\s*[(\[][^)\]]*\b(remaster(ed)?|version|edit|live|mono|stereo|demo|acoustic)\b[^)\]]*[)\]]/gi, "")
    .replace(/\s+[-–—]\s+.*\b(remaster(ed)?|live|edit|version|mix|mono|stereo|acoustic|demo|from|recorded|session|bonus|instrumental)\b.*$/i, "")
    .trim();
}

// Lowercase, no accents, no punctuation/spaces; "&" == "and". Keeps non-Latin letters.
export function norm(s) {
  return String(s ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .normalize("NFC") // recompose (NFKD splits Korean syllables into jamo)
    .replace(/&/g, "and")
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

// Matching only: fold Traditional Chinese to Simplified so Spotify's 羅大佑 can match
// LRCLIB's 罗大佑. Cache keys keep using norm() so existing saved lyrics are preserved.
export const matchNorm = (s) => toSimplified(norm(s));

// Cache key for a track. Spotify's track ID isn't reliably on the page, so artists + title.
export function trackKey(track) {
  return `${(track.artists || []).map(norm).join(",")}|${norm(track.title)}`;
}

const JUNK = /\b(karaoke|instrumental|tribute|8d audio|sped up|slowed|nightcore)\b/i;
const LIVE = /\blive\b/i;

function sameArtist(hitArtist, wantArtists) {
  return !!(hitArtist && wantArtists.some((a) => hitArtist.includes(a) || a.includes(hitArtist)));
}

function titleScore(hitTitle, wantTitle) {
  if (!hitTitle || !wantTitle) return 0;
  if (hitTitle === wantTitle) return 2;
  if (hitTitle.includes(wantTitle) || wantTitle.includes(hitTitle)) return 1;
  return 0;
}

// Whether a source result is the song that's playing: title and artist must both match.
// The duration bonus in scoreMatch only applies after that, so an artist match plus a
// similar length can't pass MIN_SCORE with an unrelated song title.
export function matchesTrack(hit, want) {
  const hitTitle = matchNorm(cleanTitle(hit?.title));
  const wantTitle = matchNorm(cleanTitle(want?.title));
  const hitArtist = matchNorm(hit?.artist);
  const wantArtists = (want?.artists || []).map(matchNorm).filter(Boolean);
  return titleScore(hitTitle, wantTitle) > 0 && sameArtist(hitArtist, wantArtists);
}

// hit: {title, artist, duration?}  want: {title, artists[], duration?}
export function scoreMatch(hit, want) {
  const wantTitle = matchNorm(cleanTitle(want.title));
  const hitTitle = matchNorm(cleanTitle(hit.title));
  const wantArtists = (want.artists || []).map(matchNorm).filter(Boolean);
  const hitArtist = matchNorm(hit.artist);
  const artist = sameArtist(hitArtist, wantArtists);
  const title = titleScore(hitTitle, wantTitle);
  let score = 0;

  if (artist) score += 2;
  score += title;

  // Close duration is only evidence for the same recording; it must not let a different
  // song by the same artist (or a cover with the same title) cross MIN_SCORE on its own.
  if (artist && title && hit.duration && want.duration) {
    const diff = Math.abs(hit.duration - want.duration);
    if (diff <= 3) score += 1;
    else if (diff > 30) score -= 1;
  }

  // Genius' own translation pages ("Genius Traducciones al Español", ...).
  if (/^genius/.test(norm(hit.artist))) score -= 3;
  if (JUNK.test(hit.title || "") && !JUNK.test(want.title || "")) score -= 2;
  // cleanTitle() hides "(Live at ...)", so check the raw titles: a live take has other timing.
  if (LIVE.test(hit.title || "") && !LIVE.test(want.title || "")) score -= 1;

  return score;
}

export function rank(candidates, want) {
  const durationGap = (candidate) => {
    if (!want?.duration || !Number.isFinite(Number(candidate.duration))) return Infinity;
    return Math.abs(Number(candidate.duration) - Number(want.duration));
  };
  return candidates
    .map((c) => ({ ...c, score: scoreMatch(c, want) }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      // A matching synced version beats an equally good plain upload. When both are
      // synced, prefer the recording length closest to what is playing.
      if (!!a.synced !== !!b.synced) return a.synced ? -1 : 1;
      const aGap = durationGap(a);
      const bGap = durationGap(b);
      if (aGap === bGap) return 0;
      if (!Number.isFinite(aGap)) return 1;
      if (!Number.isFinite(bGap)) return -1;
      return aGap - bGap;
    });
}

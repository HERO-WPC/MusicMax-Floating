// LRCLIB (lrclib.net): free, open lyrics database, often with synced (timed) lyrics.

import { parseLrc, plainLines, isReallySynced } from "../lrc.js";
import { toSimplified } from "../hanzi.js";

const NO_COOKIES = { credentials: "omit" }; // LRCLIB needs none

export function createLrclib(http) {
  async function fetchResults(params) {
    const list = await http.json(`https://lrclib.net/api/search?${new URLSearchParams(params)}`, NO_COOKIES);
    return (Array.isArray(list) ? list : [])
      .filter((r) => r.plainLyrics || r.syncedLyrics)
      .map((r) => ({
        source: "LRCLIB",
        ref: r.id,
        title: r.trackName,
        artist: r.artistName,
        duration: r.duration || null,
        synced: !!r.syncedLyrics,
        record: r, // search results already include the lyrics: no second request needed
      }));
  }

  function merge(...lists) {
    const seen = new Set();
    return lists.flat().filter((c) => {
      if (seen.has(c.ref)) return false;
      seen.add(c.ref);
      return true;
    });
  }

  async function queryAll(queries) {
    const settled = await Promise.allSettled(queries.map(fetchResults));
    const lists = settled.filter((r) => r.status === "fulfilled").map((r) => r.value);
    const failed = settled.find((r) => r.status === "rejected");
    if (!lists.length) throw failed.reason;
    const candidates = merge(...lists);
    // An empty answer from the surviving query must not hide a variant that was down:
    // the lookup would otherwise remember "not found".
    if (!candidates.length && failed) throw failed.reason;
    return candidates;
  }

  // Either a free-text query, or a precise title + artist search. LRCLIB does not convert
  // Traditional and Simplified Chinese, and a synced upload may only exist under one
  // script (for example 京城夜 is listed as 罗大佑 while Spotify has 羅大佑). Try the
  // converted query at the same time, and keep the result that the ranker picks.
  async function search({ q, title, artist }) {
    if (q) {
      const folded = toSimplified(q);
      return queryAll(folded === q ? [{ q }] : [{ q }, { q: folded }]);
    }

    const titleText = title ?? "";
    const artistText = artist ?? "";
    const foldedTitle = toSimplified(titleText);
    const foldedArtist = toSimplified(artistText);
    const queries = [{ track_name: titleText, artist_name: artistText }];
    if (foldedTitle !== titleText || foldedArtist !== artistText) {
      queries.push({ track_name: foldedTitle, artist_name: foldedArtist });
    }
    return queryAll(queries);
  }

  async function fetchLyrics(c) {
    const r = c.record || (await http.json(`https://lrclib.net/api/get/${encodeURIComponent(c.ref)}`, NO_COOKIES));
    if (r.instrumental) return null;
    const synced = r.syncedLyrics ? parseLrc(r.syncedLyrics) : [];
    const useSynced = synced.length > 0 && isReallySynced(synced);
    const lines = useSynced ? synced : plainLines(r.plainLyrics);
    if (!lines.length) return null;
    return {
      source: "LRCLIB",
      synced: useSynced,
      lines,
      url: `https://lrclib.net/api/get/${r.id}`,
      title: r.trackName,
      artist: r.artistName,
      duration: r.duration || null,
    };
  }

  return {
    name: "LRCLIB",
    search,
    fetchLyrics,
    autoQuery: (t) => ({ title: t.cleanTitle, artist: t.artists[0] }),
  };
}

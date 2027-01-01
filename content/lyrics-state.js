// The rows a lyric view should actually show. One rule: a synced song whose first line
// starts after a few seconds gets an empty intro row at t=0, so the view can show break dots
// and the current-line index still maps to the same row in every surface (page, card, PiP).

(() => {
  const SGL = (globalThis.SGL = globalThis.SGL || {});
  const INTRO_BREAK = 4;

  function displayLines(result) {
    const lines = result?.lines || [];
    if (result?.synced && lines.length && lines[0].t > INTRO_BREAK) return [{ t: 0, text: "" }, ...lines];
    return lines;
  }

  SGL.lyricsState = { INTRO_BREAK, displayLines };
})();

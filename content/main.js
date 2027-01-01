// Main loop. Every half second: which song is playing, does Spotify have lyrics for it,
// and if not, fetch ours and show them through Spotify's own (disabled) lyrics controls:
// the mic button, the expanded view's lyrics tab, and a card in the Now Playing sidebar.

(() => {
  const SGL = globalThis.SGL;
  const { spotify, sync, log, guard, settings } = SGL;

  const POLL_MS = 500;
  const SYNC_MS = 100;
  const SETTLE_MS = 1200; // let Spotify update its mic button after a track change
  const RETRY_MS = [5000, 30000, 120000]; // after a failed lookup
  const PIP_SCALES = { s: 0.86, m: 1, l: 1.14, xl: 1.28 };
  const html = document.documentElement;
  const langName = (code) => {
    try {
      return new Intl.DisplayNames(["zh-CN"], { type: "language" }).of(code);
    } catch {
      return code;
    }
  };

  // { id, title, artists, cover, duration, since, missing, loading, result, color,
  //   attempts, retryAt, lang, trans }
  let current = null;
  let mirrored = ""; // the Spotify lines the pop-out is showing
  let mirroredNote = ""; // the last note mirrored into the pop-out
  let lastPath = location.pathname;
  let S = settings.get();
  const clock = sync.createClock();
  // Permissions can only be asked from extension pages, not from Spotify's: open the popup on
  // the Genius & NetEase switch.
  const allowExtras = () => SGL.send({ type: "openPopup", focus: "extraSources" });

  const view = SGL.createView({
    onClose: () => closeView(),
    onSeek: seek,
    onWrongLyrics: () => openPicker(),
    onSearchManually: () => openPicker(),
    onPopOut: () => togglePip(),
    onAllowExtras: allowExtras,
  });
  const card = SGL.createCard({
    onOpenView: () => openView(),
    onSettings: () => {
      openView();
      view.toggleSettings(true);
    },
    onSeek: seek,
  });
  const picker = SGL.createPicker({ mount: view.root, onSearch, onChoose, onReset });
  // Pop-out lyrics window. While it's open it drives the timing from its own timer: this tab's
  // timers slow down to once a second when you're in another tab or app.
  let pipTimer = 0;
  const pip = SGL.createPip({
    onSeek: seek,
    onSettings: () => SGL.send({ type: "openPopup" }),
    onReturn: () => {
      pip.close();
      window.focus();
    },
    onOpen: (w) => {
      render();
      let n = 0;
      pipTimer = w.setInterval(
        guard("pip", () => {
          if (!on()) return;
          if (!document.hidden) return; // this tab's own timers are running normally
          if (++n % 5 === 0) tick();
          syncNow();
        }),
        SYNC_MS
      );
    },
    onClose: () => {
      pipTimer = 0;
      updateExtras();
    },
  });
  // Optional native window. It gets the same snapshot the browser pop-out would render; the
  // bridge only sends it while the native window is open. If it is missing, P falls back to
  // Document PiP.
  let nativeTicks = 0;
  const native = SGL.createNativeWindow({
    onAction: guard("native", (action) => {
      if (action.type === "tick") {
        if (!on() || !document.hidden) return;
        if (++nativeTicks % 5 === 0) tick();
        syncNow();
      } else if (action.type === "press") {
        if (Number.isInteger(action.index)) pip.pressIndex(action.index);
        else if (action.slot) pip.pressSlot(action.slot);
      } else if (action.type === "note") {
        pip.pressNote();
      } else if (action.type === "settings") {
        SGL.send({ type: "openPopup" });
      }
    }),
    onClosed: () => {
      updateExtras();
      placeBarButton();
    },
  });
  pip.subscribe(() => native.update(pip.snapshot()));
  const floatingOpen = () => pip.isOpen() || native.isOpen();

  // Pop-out button in the player bar, next to Spotify's mic: there whether or not the
  // song's lyrics are ours. Spotify re-renders the bar, so it's put back when it goes.
  const barBtn = SGL.iconButton("popout", "悬浮歌词（P）", () => togglePip());
  barBtn.classList.add("sgl-bar-btn");
  function placeBarButton() {
    const mic = spotify.micButton();
    if (!pip.supported || !on() || !mic) return barBtn.remove();
    if (barBtn.nextElementSibling !== mic) mic.before(barBtn);
    barBtn.classList.toggle("is-on", floatingOpen());
  }
  let openingPip = false;
  async function togglePip() {
    if (!on() || openingPip) return;
    openingPip = true;
    try {
      if (pip.isOpen()) {
        pip.close();
        return;
      }
      if (native.isAvailable()) {
        // The native window is not opened by Document PiP, so no `onOpen` render runs.
        // Make sure it receives the current no-song/loading state too.
        render();
        SGL.flash("正在启动原生悬浮窗…");
        const res = await native.toggle(pip.snapshot());
        if (res?.ok) return;
        log.warn("native", `native window unavailable: ${res?.reason || "unknown"}`);
        if (res?.reason === "timeout") {
          // The click's user activation is long gone after waiting for the host, so retrying
          // Document PiP right now would only fail with a browser error. The native path is
          // marked unavailable; the next P press opens the browser fallback.
          SGL.flash("原生悬浮窗启动超时，请再按一次 P 打开浏览器悬浮窗。");
          return;
        }
      }
      if (!pip.supported) {
        SGL.flash("无法打开悬浮歌词：原生窗口不可用，当前浏览器也不支持 Document Picture-in-Picture。");
        return;
      }
      await pip.open();
    } catch (err) {
      log.warn("pip", `pop-out refused: ${err.message}`);
      SGL.flash(`无法打开悬浮歌词：${err.message}`);
    } finally {
      openingPip = false;
    }
  }
  // Translation on Spotify's own lyrics.
  const spLyrics = SGL.createSpotifyLyrics({
    getExtras: async (texts, onNote) => {
      const track = current;
      return (
        track &&
        (await computeExtras(track, texts, {
          kind: "spotify",
          stale: () => track !== current,
          onNote: (note) => {
            onNote?.(note);
            showNote(note?.button ? { ...note, onClick: () => spLyrics.retry() } : note);
          },
        }))
      );
    },
  });

  const found = () => current?.result?.status === "found";
  // Worth replacing Spotify's own lyrics for: timed lyrics, or the ones you picked. Plain
  // lyrics (usually from Genius) are not: Spotify's are official and usually timed.
  const beatsSpotify = () => found() && (current.result.synced || current.result.manual);
  // Lyrics to show (sidebar card).
  const on = () => S.enabled !== false; // the popup's "Turn off MusicMax" button
  const hasLyrics = () => on() && !!current?.missing && found();
  // The floating window shows our lyrics when Spotify has none, or when ours beat Spotify's
  // (timed, or picked by hand). Otherwise it mirrors Spotify's own lines.
  const pipOurs = () => floatingOpen() && found() && (!!current?.missing || beatsSpotify());
  // The mic / tab also work when nothing was found, to offer a manual search.
  const canOpen = () => on() && !!current?.missing && (found() || current.result?.status === "notFound");
  const trackMsg = (t) => ({ title: t.title, artists: t.artists, duration: t.duration, cover: t.cover });
  const label = (t) => `"${t.artists.join(", ")} - ${t.title}"`;
  const lists = () => [view.isOpen() && view.list, card.isPlaced() && card.list].filter(Boolean);

  // ---------- theme & settings ----------

  function applyTheme(theme) {
    const bg = theme?.bg || "rgb(53, 53, 53)";
    const tint = theme?.tint || "rgb(200, 200, 200)";
    for (const node of [view.root, card.root]) {
      node.style.setProperty("--sgl-bg", bg);
      node.style.setProperty("--sgl-tint", tint);
    }
  }
  applyTheme(null);

  function applySettings(next) {
    const prev = S;
    S = next;
    const opacity = Number.isFinite(Number(S.floatingOpacity)) ? Number(S.floatingOpacity) / 100 : 0.78;
    pip.setOptions({
      opacity: Math.min(1, Math.max(0, opacity)),
      fontScale: PIP_SCALES[S.pipFontSize] || 1,
      showNeighbors: S.pipShowNeighbors !== false,
      minimal: S.nativeMinimal !== false,
      lineCount: Math.max(1, Math.min(7, Math.trunc(Number(S.nativeLineCount) || 1))),
    });
    if (!on()) shutDown();
    if (prev === next) return;
    if (["translate", "translateTo"].some((k) => prev[k] !== S[k])) updateExtras();
    // Genius & NetEase just allowed: look again for the song LRCLIB didn't have.
    if (!prev.extraSources && S.extraSources && current?.result?.status === "notFound" && !current.loading) {
      resetTrackData(current);
      load(current);
    } else if (prev.extraSources !== S.extraSources) render();
  }
  settings.onChange(guard("settings", applySettings));
  applySettings(S);

  function resetTrackData(track) {
    track.result = null;
    track.lang = undefined;
    track.trans = {};
  }

  // ---------- rendering ----------

  function render() {
    const result = current?.result;
    view.render({ title: current?.title, result, loading: current?.loading, extrasOff: !S.extraSources });
    // Same rows as the page view, including its intro-break row: the active index and the
    // translation array are indexed against this list in the floating window too.
    const displayLines = view.list.data;
    card.list.render(found() ? result : null);
    if (current) {
      pip.setTrack(current);
      pip.render({ result, loading: current?.loading, lines: displayLines });
    } else {
      pip.setTrack({ title: "", artists: [] });
      pip.render({ result: null, loading: false });
      pip.setStatus("请在 Spotify 中播放歌曲。");
    }
    mirrored = "";
    mirroredNote = "";
    updateExtras();
    syncNow(true);
  }

  // Translation for our lyrics or for Spotify's own lines. Returns { trans, note }, arrays
  // aligned with texts.
  async function computeExtras(track, texts, { kind = "ours", stale = () => false, onNote = () => {} } = {}) {
    const langKey = kind === "ours" ? "lang" : "spLang";
    if (track[langKey] === undefined) track[langKey] = SGL.lang.detect(texts.filter(Boolean));
    const lang = track[langKey];
    if (!S.translate) return stale() ? null : { trans: null, note: null };
    const res = await translateSong(track, texts, lang, kind, stale, onNote);
    if (res === null) return null;
    return stale() ? null : { trans: res.trans ?? null, note: res.note ?? null };
  }

  const TRANSLATION_FAILURES = {
    stalled: "翻译模型下载中断，请检查网络或代理。",
    network: "无法下载浏览器翻译模型，请检查网络或代理。",
    blocked: "浏览器不允许启动翻译。",
    failed: "这次翻译没有成功。",
  };

  // Every outcome of a translation attempt says so: nothing ends in silence.
  async function translateSong(track, texts, lang, kind, stale, onNote) {
    const to = S.translateTo;
    const key = `${kind}:${lang}>${to}`;
    track.trans ??= {};
    if (track.trans[key]) return { trans: track.trans[key] };

    const status = lang && lang !== to ? await SGL.lang.translatorStatus(lang, to) : null;
    if (stale()) return null;
    // A click in the pop-out counts in the pop-out's window, not in this one.
    const clicked = [window, pip.window()].find((w) => w?.navigator.userActivation?.isActive);
    const step = SGL.lang.translationStep({ from: lang, to, status, activated: !!clicked });
    if (step === "unknown-language") return { note: { text: "无法判断这首歌的语言，暂时不能翻译。" } };
    if (step === "same-language") return { note: { text: `这首歌已经是${langName(to)}了。`, brief: true } };
    if (step === "no-translator") {
      return {
        note: {
          text: SGL.firefox
            ? "Firefox 无法使用扩展的内置翻译功能。"
            : "当前浏览器没有可用的内置翻译功能，请更新 Edge 或 Chrome。",
        },
      };
    }
    if (step === "pair-unavailable") return { note: { text: `浏览器无法将${langName(lang)}翻译为${langName(to)}。` } };
    if (step === "needs-download") {
      return {
        note: {
          text: `从${langName(lang)}翻译需要一次性下载语言包（下载后可离线使用）。`,
          button: "下载并翻译",
        },
      };
    }

    onNote({ text: `正在从${langName(lang)}翻译…` });
    try {
      const trans = await SGL.lang.translateLines(texts, lang, to, {
        api: clicked?.Translator,
        onProgress: (p) => {
          if (!stale()) onNote({ text: `正在下载${langName(lang)}语言包… ${Math.round(p * 100)}%` });
        },
      });
      track.trans[key] = trans;
      return { trans };
    } catch (err) {
      log.warn("translate", `${lang}→${to} failed: ${err.name}: ${err.message}`);
      return { note: { text: TRANSLATION_FAILURES[SGL.lang.translationFailure(err)], button: "重试" } };
    }
  }

  // Our view and sidebar card.
  let extrasToken = 0;
  const showNote = (note) => [view, card, pip].forEach((place) => place.setNote(note));
  async function updateExtras() {
    const token = ++extrasToken;
    const track = current;
    const stale = () => token !== extrasToken || track !== current;
    showNote(null);
    if (!track || !(hasLyrics() || pipOurs()) || !S.translate) {
      view.list.setExtras({});
      card.list.setExtras({});
      pip.setExtras({});
      return;
    }
    const data = view.list.data;
    const res = await computeExtras(track, data.map((l) => l.text), { stale, onNote: showNote });
    if (!res || stale()) return;
    view.list.setExtras(res);
    card.list.setExtras(res);
    pip.setExtras(res);
    if (res.note?.button) res.note.onClick = () => updateExtras(); // a click: Chrome allows the download
    showNote(res.note);
  }

  // ---------- view ----------

  // The lyrics view (mic, L, the card's "Open lyrics view") lives inside Spotify's own Now
  // Playing view, under its header (artwork / Canvas / lyrics tabs, full screen, minimize),
  // the same as Spotify's lyrics. If that view can't be opened, ours covers the main area.
  let openingNowPlaying = false;
  function openView({ overlay = false } = {}) {
    if (!canOpen() || openingNowPlaying) return;
    if (overlay || spotify.expandedContainer()) return showView({ overlay });
    // Spotify flies the cover into its big view; when it opens for our lyrics, skip that
    // flight or the cover crosses over them (content.css, "sgl-opening").
    html.classList.add("sgl-opening");
    // Panel open: one press on its Expand. Closed: open the panel, then press Expand.
    let expanded = spotify.pressExpandNowPlaying();
    if (!expanded && !spotify.pressNowPlayingPanel()) {
      html.classList.remove("sgl-opening");
      return showView({ overlay: true });
    }
    openingNowPlaying = true;
    // Spotify draws its big view on the cover tab first. A MutationObserver runs right after
    // Spotify changes the page and before the browser paints, so our lyrics go in before the
    // cover shows. (A 40 ms timer let the cover show for up to a second while Spotify was busy.)
    const timer = setTimeout(guard("view", () => finish(!!spotify.expandedContainer())), 1500);
    const check = guard("view", () => {
      if (spotify.expandedContainer()) return finish(true);
      if (!expanded) expanded = spotify.pressExpandNowPlaying();
    });
    const observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true, subtree: true });
    check();
    function finish(ready) {
      observer.disconnect();
      clearTimeout(timer);
      openingNowPlaying = false;
      showView({ overlay: !ready });
      // Spotify's opening animation runs about half a second past this point.
      setTimeout(() => html.classList.remove("sgl-opening"), 1000);
    }
  }

  // Shows our view where it is asked: in the Now Playing view if it's open, else over the page.
  function showView({ overlay = false } = {}) {
    if (!canOpen()) return;
    const container = overlay ? null : spotify.expandedContainer();
    if (container && !html.classList.contains("sgl-tab-open")) {
      // Unchecked tabs use Spotify's tint color; reuse it for the tab we "uncheck".
      html.style.setProperty("--sgl-tab-off", getComputedStyle(spotify.lyricsTab()).color);
    }
    view.open(container);
    html.classList.toggle("sgl-tab-open", !!container);
    html.classList.add("sgl-view-open");
    syncNow(true);
  }

  function closeView() {
    picker.close();
    view.close();
    html.classList.remove("sgl-view-open", "sgl-tab-open");
  }

  function seek(t) {
    if (t == null || !spotify.seekTo(t)) return;
    clock.jump(t);
    syncNow(true);
  }

  // ---------- following the song ----------

  // Pop-out on a song where Spotify's lyrics are the better ones: show those. They only exist
  // while Spotify has them on the page, so otherwise it says how to get them.
  function mirrorSpotifyLyrics() {
    if (!floatingOpen() || !current?.result || current.loading || beatsSpotify()) return;
    const { texts, active } = spLyrics.isActive() ? spLyrics.snapshot() : { texts: [] };
    if (texts.length) {
      const key = texts.join("\n");
      if (key !== mirrored) {
        mirrored = key;
        pip.showSpotifyLines(texts, (i) => spLyrics.pressLine(i));
      }
      pip.setMirrorExtras(spLyrics.extras());
      const extras = spLyrics.extras();
      if (extras) {
        const note = extras.note;
        const key = note ? `${note.text}|${note.button || ""}` : "";
        if (key !== mirroredNote) {
          mirroredNote = key;
          pip.setNote(note?.button ? { ...note, onClick: () => spLyrics.retry() } : note || null);
        }
      } else mirroredNote = "";
      pip.setActive(active);
    } else if (spotify.micButton()?.disabled === false && !found()) {
      pip.setStatus("Spotify 有这首歌的歌词，请先在 Spotify 中打开。");
    }
  }

  function syncNow(force = false) {
    const jumped = clock.update(spotify.positionText());
    const pos = clock.position() + sync.LEAD;
    if (floatingOpen() && current) {
      pip.setProgress({ position: pos, duration: current?.duration || spotify.duration() || 0 });
    }
    if (spLyrics.isActive()) spLyrics.sync({ jumped: jumped || force, follow: floatingOpen() });
    mirrorSpotifyLyrics();
    const r = current?.result;
    if (r?.status !== "found" || !r.synced) return;
    const data = view.list.data;
    const idx = sync.activeIndex(data, pos);
    for (const list of lists()) list.setActive(idx);
    if (floatingOpen()) pip.setActive(idx);
  }

  // ---------- "Wrong lyrics?" / manual search ----------

  // The song the picker was opened for. Searches and choices apply to it, even if the
  // next song starts meanwhile (picking must never save lyrics under the wrong song).
  let pickerTrack = null;

  function openPicker() {
    if (!current) return;
    if (!view.isOpen()) openView();
    pickerTrack = current;
    view.toggleSettings(false);
    const title = current.title.replace(/\s*[(\[][^)\]]*[)\]]/g, "").replace(/\s+-\s+.*$/, "");
    picker.open({ query: `${current.artists[0]} ${title}`, manual: !!current.result?.manual });
  }

  async function onSearch(query) {
    if (!pickerTrack) return { error: "no song" };
    return SGL.send({ type: "search", query, track: trackMsg(pickerTrack) });
  }

  function adopt(track, res) {
    if (track !== current || res?.error || !res?.result) return;
    resetTrackData(track);
    track.result = res.result;
    if (res.color) track.color = res.color;
    applyTheme(track.color);
    render();
  }

  async function onChoose(candidate) {
    const track = pickerTrack;
    if (!track) return { error: "the song changed" };
    const res = await SGL.send({ type: "choose", track: trackMsg(track), candidate });
    if (res?.result?.status === "found") {
      adopt(track, res);
      log.info("choose", `${label(track)} → ${candidate.source} "${candidate.artist} - ${candidate.title}"`, undefined, { forward: false });
    }
    return res;
  }

  async function onReset() {
    const track = pickerTrack;
    if (!track) return { error: "the song changed" };
    const res = await SGL.send({ type: "reset", track: trackMsg(track) });
    adopt(track, res);
    return res;
  }

  // ---------- loading ----------

  async function load(track) {
    track.loading = true;
    track.attempts++;
    if (track === current) render();
    const res = await SGL.send({ type: "lookup", track: trackMsg(track) });
    track.loading = false;

    if (res.error) {
      track.result = { status: "error", error: res.error };
      log.warn("lookup", `${label(track)}: ${res.error}`);
      if (!res.invalidated) track.retryAt = Date.now() + (RETRY_MS[track.attempts - 1] ?? Infinity);
    } else {
      track.result = res.result;
      track.color = res.color;
      if (res.result.status === "error") track.retryAt = Date.now() + (RETRY_MS[track.attempts - 1] ?? Infinity);
      const r = res.result;
      const what = r.status === "found" ? `${r.source}${r.synced ? " synced" : ""}, ${r.lines.length} lines` : r.status === "error" ? `error: ${r.error}` : "not found";
      // Console only: the background already logged this lookup.
      log.info("lookup", `${label(track)} → ${what}${res.cached ? " (saved)" : ""}`, res.trace, { forward: false });
    }

    if (track === current) {
      applyTheme(track.color);
      render();
      tick();
    }
  }

  // ---------- main loop ----------

  function onTrackChange(t) {
    const prevDuration = current?.duration ?? spotify.duration();
    current = { ...t, prevDuration, since: Date.now(), missing: false, loading: false, result: null, color: null, attempts: 0, retryAt: null, duration: null, trans: {} };
    card.collapse();
    card.remove();
    picker.close();
    pickerTrack = null;
    html.classList.remove("sgl-has-lyrics");
    // Spotify has lyrics for the new song: don't leave our view up while we settle.
    const mic = spotify.micButton();
    if (view.isOpen() && mic && !mic.disabled) closeView();
    render();
    log.debug("track", `now playing ${label(t)}`);
  }

  function tick() {
    if (location.pathname !== lastPath) {
      lastPath = location.pathname;
      if (view.isOpen() && !view.isEmbedded()) closeView(); // user navigated somewhere in Spotify
    }

    const t = spotify.readTrack();
    if (!t) return;
    if (t.id !== current?.id) onTrackChange(t);
    // Look the new song up as soon as Spotify shows its length (it changes a moment after
    // the title), not after the settle delay: saved lyrics then show up right away.
    if (!current.result && !current.loading && !current.attempts) {
      const d = spotify.duration();
      if (d && d !== current.prevDuration) {
        current.duration = d;
        load(current);
      }
    }
    if (Date.now() - current.since < SETTLE_MS) return;

    const mic = spotify.micButton();
    const spotifyHas = !!mic && !mic.disabled;
    // Look the song up when we'll show it, or when the floating window needs its lines.
    if (!spotifyHas || floatingOpen()) {
      current.duration ??= spotify.duration();
      const due = !current.result || (current.result.status === "error" && Date.now() >= (current.retryAt ?? Infinity));
      if (due && !current.loading) load(current);
    }
    // "missing" = we show the lyrics. Spotify's own stay when we found nothing.
    current.missing = !spotifyHas;
    // The lyrics may have arrived while our view was still settling: compute their
    // translation as soon as they become visible.
    if (hasLyrics() !== !!current.shown) {
      current.shown = hasLyrics();
      if (current.shown) updateExtras();
    }

    html.classList.toggle("sgl-has-lyrics", canOpen());
    placeBarButton();
    card.place(hasLyrics() ? spotify.sidebarColumn() : null);

    // Mark the expanded view's lyrics tab so CSS can make it look enabled.
    const tab = spotify.lyricsTab();
    if (tab) {
      if (tab.disabled && canOpen()) tab.dataset.sglTab = "";
      else delete tab.dataset.sglTab;
    }

    if (view.isOpen()) {
      const container = spotify.expandedContainer();
      if (!(current.missing && (current.loading || canOpen()))) {
        closeView();
      }
      else if (view.isEmbedded() && !container) closeView(); // expanded view minimized
      else if (!view.isEmbedded() && container && canOpen()) openView(); // expanded view opened: move inside it
      else view.place();
    }
  }

  // ---------- clicks on Spotify's disabled controls ----------

  const hit = (e, node) => {
    if (!node) return false;
    const r = node.getBoundingClientRect();
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  };

  // Spotify keeps the mic button and the lyrics tab `disabled` when it has no lyrics. We
  // never touch them (React owns them); CSS makes them look enabled. Chrome never fires
  // `click` on a disabled button, but it does fire `pointerup`, so that is our "click".
  addEventListener(
    "pointerup",
    guard("click", (e) => {
      if (e.button !== 0 || !canOpen()) return;
      const mic = spotify.micButton();
      const tab = spotify.lyricsTab();
      const ours = (b) => b && b.disabled; // controls we answer for
      const onMic = ours(mic) && hit(e, mic);
      const onTab = ours(tab) && hit(e, tab);
      if (!onMic && !onTab) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      toggleFrom(onTab);
    }),
    true
  );

  function toggleFrom(tab) {
    if (tab) openView(); // a tab only selects; clicking it again keeps lyrics shown
    else if (view.isOpen()) {
      const inNowPlaying = view.isEmbedded();
      closeView();
      // Lyrics off from the mic: back to where you were, not to the big view's artwork.
      if (inNowPlaying) spotify.pressMinimizeNowPlaying();
    } else openView();
  }

  // Another tab (artwork, Canvas...) chosen while our lyrics are in the expanded view.
  addEventListener(
    "click",
    guard("click", (e) => {
      if (view.isOpen() && view.isEmbedded() && spotify.isSpotifyTab(e.target)) closeView();
    }),
    true
  );

  // ---------- keyboard ----------

  // Anything you type into (Spotify's search box, our picker, settings...) is left alone.
  const TYPING =
    'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="searchbox"], [role="combobox"], .sgl-picker, .sgl-settings';
  function isTyping(e) {
    const target = e.composedPath?.()[0] || e.target;
    const active = document.activeElement;
    return !!(target?.closest?.(TYPING) || active?.closest?.(TYPING) || active?.isContentEditable);
  }

  // Shortcuts: L = lyrics (ours, or Spotify's own when it has them), P = floating window.
  // Plain keys only (no Ctrl/Alt/Cmd), never while typing, never on key repeat.
  addEventListener(
    "keydown",
    guard("keys", (e) => {
      if (!on() || !S.shortcuts || e.defaultPrevented || e.repeat || e.isComposing) return;
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e)) return;
      const key = e.key.toLowerCase();
      if (key === "l") {
        if (canOpen()) toggleFrom(false); // same as the mic
        else {
          const mic = spotify.micButton();
          if (!mic || mic.disabled) return;
          mic.click();
        }
      } else if (key === "p") togglePip();
      else return;
      e.preventDefault();
      e.stopPropagation();
    }),
    true
  );

  addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || e.defaultPrevented || isTyping(e)) return;
    if (picker.isOpen() || view.settingsOpen()) return;
    if (view.isOpen()) return closeView();
    if (pip.isOpen()) pip.close();
    if (native.isOpen()) native.close();
  });

  addEventListener("resize", () => {
    view.place();
    view.list.recenter();
    card.list.recenter();
  });

  // MusicMax turned off in the popup: put Spotify back exactly as it was.
  function shutDown() {
    closeView();
    pip.close();
    native.close();
    barBtn.remove();
    card.remove();
    spLyrics.reset();
    html.classList.remove("sgl-has-lyrics", "sgl-view-open", "sgl-tab-open");
    document.querySelectorAll("[data-sgl-tab]").forEach((t) => delete t.dataset.sglTab);
  }

  setInterval(guard("tick", () => on() && tick()), POLL_MS);
  setInterval(guard("sync", () => on() && syncNow()), SYNC_MS);
  setInterval(guard("spotify-lyrics", () => on() && spLyrics.update(S, current?.id)), POLL_MS);
  setTimeout(guard("startup", spotify.checkSelectors), 6000);
  log.info("content", `v${chrome.runtime.getManifest().version} running`, undefined, { forward: false });
  if (on()) guard("tick", tick)();
})();

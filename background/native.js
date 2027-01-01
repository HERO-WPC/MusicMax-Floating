// Native Messaging relay for the optional native floating window. One port is open at
// a time; the host process owns the Tauri window and exits when the port closes.

const HOST = "com.musicmax.floating";
// The Tauri/WebKitGTK host can take several seconds to become ready after a cold start
// (7.6 s measured here, 0.4–0.5 s once warm). The old 5 s limit disconnected that first
// launch and sent the user to the browser fallback.
const READY_TIMEOUT_MS = 20000;
const ACTIONS = new Set(["tick", "press", "note", "settings"]);

export function createNativeBridge({ log } = {}) {
  let port = null;
  let tabId = null;
  let ready = false;
  let opening = null;

  function note(message, data) {
    log?.info?.("native", message, data);
  }

  function notifyTab(tab, message) {
    if (tab == null) return;
    try {
      chrome.tabs.sendMessage(tab, message).catch?.(() => {});
    } catch {}
  }

  function toTab(message) {
    notifyTab(tabId, message);
  }

  function disconnectCurrent() {
    if (!port) return;
    const old = port;
    port = null;
    ready = false;
    tabId = null;
    try {
      old.disconnect();
    } catch {}
  }

  function close(reason) {
    disconnectCurrent();
    if (reason) note(reason);
  }

  function connect(targetTab) {
    return new Promise((resolve) => {
      let settled = false;
      let timer = 0;
      let p;
      try {
        p = chrome.runtime.connectNative(HOST);
      } catch (err) {
        resolve({ ok: false, reason: "no-host" });
        return;
      }

      const fail = (reason) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try {
          p.disconnect();
        } catch {}
        resolve({ ok: false, reason });
      };

      timer = setTimeout(() => fail("timeout"), READY_TIMEOUT_MS);

      p.onMessage.addListener((message) => {
        if (!message || typeof message !== "object") return;
        if (message.type === "ready") {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          port = p;
          tabId = targetTab;
          ready = true;
          resolve({ ok: true, action: "opened" });
          return;
        }
        if (!ACTIONS.has(message.type) || !ready || port !== p) return;
        toTab({ type: "nativeAction", action: message });
      });

      p.onDisconnect.addListener(() => {
        const error = chrome.runtime.lastError?.message || "";
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve({
            ok: false,
            reason: /not found|not installed|forbidden|access/i.test(error) ? "no-host" : "disconnected",
          });
          return;
        }
        if (port !== p) return;
        const goneTab = tabId;
        port = null;
        ready = false;
        tabId = null;
        note("native window closed");
        notifyTab(goneTab, { type: "nativeClosed" });
      });
    });
  }

  function toggle(sender) {
    const tab = sender?.tab?.id;
    if (tab == null) return { ok: false, reason: "no-tab" };

    if (port) {
      const sameTab = tabId === tab;
      const oldTab = tabId;
      disconnectCurrent();
      note("native window closed");
      if (!sameTab) notifyTab(oldTab, { type: "nativeClosed" });
      if (sameTab) return { ok: true, action: "closed" };
    }

    if (opening) return opening;
    opening = connect(tab)
      .then((res) => {
        opening = null;
        if (res.ok) note("native window opened");
        return res;
      })
      .catch((err) => {
        opening = null;
        return { ok: false, reason: err?.message || "failed" };
      });
    return opening;
  }

  function update(message, sender) {
    if (!port || !ready) return { ok: false, reason: "not-open" };
    if (sender?.tab?.id !== tabId) return { ok: false, reason: "other-tab" };
    port.postMessage({ type: "state", state: message.state });
    return { ok: true };
  }

  function closeFromExtension(sender) {
    if (!port) return { ok: true };
    if (sender?.tab?.id !== tabId) return { ok: false, reason: "other-tab" };
    disconnectCurrent();
    note("native window closed");
    return { ok: true };
  }

  chrome.tabs.onRemoved.addListener((id) => {
    if (id === tabId) {
      disconnectCurrent();
      note("native window closed with its tab");
    }
  });

  return {
    toggle,
    update,
    close: closeFromExtension,
    isOpen: () => !!port && ready,
    closeAll: () => close("native window closed"),
  };
}

// Bridge to the optional native floating window. The native window is a separate
// process launched by the background worker through Native Messaging; this file only
// sends the view model that content/pip.js already computed and receives small actions
// (tick, press, note, settings). The browser Document PiP stays as the fallback.

(() => {
  const SGL = (globalThis.SGL = globalThis.SGL || {});

  SGL.createNativeWindow = ({ onAction, onClosed } = {}) => {
    let open = false;
    let unavailable = false;
    let state = null;
    let scheduled = false;

    function send(message) {
      // SGL.send never throws and turns an invalidated extension context into a value.
      SGL.send(message);
    }

    function flush() {
      scheduled = false;
      if (!open || !state) return;
      send({ type: "nativeState", state });
    }

    function update(next) {
      if (next) state = next;
      else return;
      if (!open || scheduled) return;
      scheduled = true;
      // Coalesce the several state calls one main.js step can make (source, slots,
      // progress) into a single native message.
      queueMicrotask(flush);
    }

    function closedLocally() {
      const wasOpen = open;
      open = false;
      scheduled = false;
      if (wasOpen) onClosed?.();
    }

    async function toggle(next) {
      if (next) state = next;
      if (unavailable) return { ok: false, reason: "unavailable" };
      const res = await SGL.send({ type: "nativeToggle" });
      if (!res?.ok) {
        unavailable = true;
        return res || { ok: false, reason: "no-response" };
      }
      if (res.action === "opened") {
        open = true;
        flush();
      } else if (res.action === "closed") {
        closedLocally();
      }
      return res;
    }

    async function close() {
      if (!open) return { ok: true };
      const res = await SGL.send({ type: "nativeClose" });
      closedLocally();
      return res;
    }

    function onMessage(message) {
      if (message?.type === "nativeAction") {
        if (!open || !message.action || typeof message.action !== "object") return;
        onAction?.(message.action);
      } else if (message?.type === "nativeClosed") {
        closedLocally();
      }
    }
    chrome.runtime.onMessage.addListener(onMessage);

    // Navigating away or reloading Spotify must not leave the separate window behind.
    // The background worker also closes it when the tab is removed.
    addEventListener("pagehide", () => {
      if (open) SGL.send({ type: "nativeClose" });
    });

    return {
      isOpen: () => open,
      isAvailable: () => !unavailable,
      toggle,
      close,
      update,
    };
  };
})();

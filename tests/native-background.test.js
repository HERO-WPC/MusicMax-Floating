// Background Native Messaging relay with a fake chrome runtime/port.
import { test } from "node:test";
import assert from "node:assert/strict";

function fakePort() {
  const message = [];
  const disconnect = [];
  return {
    message,
    disconnectListeners: disconnect,
    sent: [],
    closed: false,
    onMessage: { addListener: (fn) => message.push(fn) },
    onDisconnect: { addListener: (fn) => disconnect.push(fn) },
    postMessage: (value) => (this?.sent ?? []).push(value),
    disconnect: () => {},
  };
}

test("native background: ready opens, actions are forwarded, an unexpected close notifies the tab", async () => {
  const port = fakePort();
  port.sent = [];
  const tabMessages = [];
  globalThis.chrome = {
    runtime: {
      connectNative: () => port,
      lastError: undefined,
    },
    tabs: {
      sendMessage: async (tabId, message) => tabMessages.push({ tabId, message }),
      onRemoved: { addListener: () => {} },
    },
  };
  const { createNativeBridge } = await import("../background/native.js");
  const bridge = createNativeBridge({ log: null });
  const opening = bridge.toggle({ tab: { id: 7 } });
  port.message.forEach((fn) => fn({ type: "ready" }));
  assert.deepEqual(await opening, { ok: true, action: "opened" });
  assert.equal(bridge.isOpen(), true);

  port.message.forEach((fn) => fn({ type: "tick" }));
  await Promise.resolve();
  assert.deepEqual(tabMessages.at(-1), { tabId: 7, message: { type: "nativeAction", action: { type: "tick" } } });

  // The host exits on its own (for example its close button).
  port.disconnectListeners.forEach((fn) => fn());
  await Promise.resolve();
  assert.equal(bridge.isOpen(), false);
  assert.deepEqual(tabMessages.at(-1), { tabId: 7, message: { type: "nativeClosed" } });
});

test("native background: a cold start slower than five seconds still opens", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const port = fakePort();
  port.sent = [];
  globalThis.chrome = {
    runtime: {
      connectNative: () => port,
      lastError: undefined,
    },
    tabs: {
      sendMessage: async () => {},
      onRemoved: { addListener: () => {} },
    },
  };
  const { createNativeBridge } = await import("../background/native.js");
  const bridge = createNativeBridge({ log: null });
  const opening = bridge.toggle({ tab: { id: 7 } });

  // The old 5 s timeout failed here instead of waiting for the WebKitGTK webview.
  t.mock.timers.tick(7000);
  port.message.forEach((fn) => fn({ type: "ready" }));

  assert.deepEqual(await opening, { ok: true, action: "opened" });
  assert.equal(bridge.isOpen(), true);
});

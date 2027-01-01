// Host manifest and unpacked-id helpers for the optional native companion.
import { test } from "node:test";
import assert from "node:assert/strict";
import { unpackedExtensionId, hostManifest } from "../scripts/install-native.mjs";

test("native install: unpacked id has the Chrome shape", () => {
  const id = unpackedExtensionId("/home/example/musicmax");
  assert.match(id, /^[a-p]{32}$/);
  assert.equal(id, unpackedExtensionId("/home/example/musicmax"));
  assert.notEqual(id, unpackedExtensionId("/home/example/other"));
});

test("native install: host manifest is restricted to the given extension origins", () => {
  const manifest = hostManifest("/home/example/.local/lib/musicmax-floating/musicmax-floating", ["abc", "abc", "def"]);
  assert.equal(manifest.name, "com.musicmax.floating");
  assert.equal(manifest.type, "stdio");
  assert.deepEqual(manifest.allowed_origins, [
    "chrome-extension://abc/",
    "chrome-extension://def/",
  ]);
});

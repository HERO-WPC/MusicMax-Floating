// Sources against canned API responses, including the broken ones.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHttp } from "../background/http.js";
import { createGenius } from "../background/sources/genius.js";
import { createLrclib } from "../background/sources/lrclib.js";
import { createNetease } from "../background/sources/netease.js";

// fetch stand-in: routes by URL substring → { status, body }.
function fakeFetch(routes) {
  return async (url) => {
    const route = Object.entries(routes).find(([part]) => url.includes(part));
    if (!route) return new Response("not found", { status: 404 });
    const r = typeof route[1] === "function" ? route[1](url) : route[1];
    const body = typeof r.body === "string" ? r.body : JSON.stringify(r.body);
    return new Response(body, { status: r.status ?? 200 });
  };
}
const http = (routes) => createHttp(fakeFetch(routes), { timeoutMs: 500 });

test("LRCLIB: synced lyrics win over plain, instrumental is skipped", async () => {
  const lrclib = createLrclib(
    http({
      "api/search": {
        body: [
          { id: 1, trackName: "Song", artistName: "A", duration: 200, plainLyrics: "x\ny", syncedLyrics: "[00:01.00]x\n[00:02.00]y\n[00:03.00]z" },
          { id: 2, trackName: "Song", artistName: "A", duration: 200, instrumental: true, plainLyrics: "" },
        ],
      },
    })
  );
  const [c] = await lrclib.search({ title: "Song", artist: "A" });
  const res = await lrclib.fetchLyrics(c);
  assert.equal(res.synced, true);
  assert.equal(res.lines.length, 3);
  assert.equal(await lrclib.fetchLyrics({ record: { instrumental: true } }), null);
});

test("LRCLIB: a non-array response is treated as no results", async () => {
  const lrclib = createLrclib(http({ "api/search": { body: { error: "weird" } } }));
  assert.deepEqual(await lrclib.search({ q: "x" }), []);
});

test("LRCLIB: searches the Simplified artist variant when it differs", async () => {
  const urls = [];
  const record = (id, artistName, synced) => ({
    id,
    trackName: "京城夜",
    artistName,
    duration: 261 + (synced ? 2 : 0),
    plainLyrics: "a\nb\nc",
    syncedLyrics: synced ? "[00:01.00]a\n[00:02.00]b\n[00:03.00]c" : "",
  });
  const lrclib = createLrclib(
    http({
      "api/search": (url) => {
        const decoded = decodeURIComponent(url);
        urls.push(decoded);
        return {
          body: [
            decoded.includes("artist_name=羅大佑")
              ? record(1, "羅大佑", false)
              : record(2, "罗大佑", true),
          ],
        };
      },
    }),
  );
  const list = await lrclib.search({ title: "京城夜", artist: "羅大佑" });
  assert.equal(urls.length, 2);
  assert.ok(urls.some((u) => u.includes("artist_name=罗大佑")));
  assert.deepEqual(list.map((c) => c.ref).sort(), [1, 2]);
  assert.equal(list.find((c) => c.ref === 2).synced, true);
});

test("LRCLIB: queries both variants when the names differ, even if one has synced lyrics", async () => {
  let calls = 0;
  const lrclib = createLrclib(
    http({
      "api/search": () => {
        calls++;
        return {
          body: [
            {
              id: 1,
              trackName: "愛人同志",
              artistName: "羅大佑",
              duration: 246,
              plainLyrics: "a\nb\nc",
              syncedLyrics: "[00:01.00]a\n[00:02.00]b\n[00:03.00]c",
            },
          ],
        };
      },
    }),
  );
  const list = await lrclib.search({ title: "愛人同志", artist: "羅大佑" });
  assert.equal(calls, 2);
  assert.equal(list.length, 1);
  assert.equal(list[0].synced, true);
});

test("LRCLIB: does not repeat the query when the names need no folding", async () => {
  let calls = 0;
  const lrclib = createLrclib(
    http({
      "api/search": () => {
        calls++;
        return {
          body: [
            {
              id: 1,
              trackName: "Song",
              artistName: "A",
              duration: 200,
              plainLyrics: "a\nb\nc",
              syncedLyrics: "[00:01.00]a\n[00:02.00]b\n[00:03.00]c",
            },
          ],
        };
      },
    }),
  );
  const list = await lrclib.search({ title: "Song", artist: "A" });
  assert.equal(calls, 1);
  assert.equal(list.length, 1);
});

test("LRCLIB: one failed query variant still keeps the other's results", async () => {
  const lrclib = createLrclib(
    http({
      "api/search": (url) => {
        const decoded = decodeURIComponent(url);
        if (decoded.includes("artist_name=羅大佑")) return { status: 500, body: "busy" };
        return {
          body: [
            {
              id: 1,
              trackName: "京城夜",
              artistName: "罗大佑",
              duration: 261,
              plainLyrics: "a\nb\nc",
              syncedLyrics: "",
            },
          ],
        };
      },
    }),
  );
  const list = await lrclib.search({ title: "京城夜", artist: "羅大佑" });
  assert.equal(list.length, 1);
  assert.equal(list[0].artist, "罗大佑");
});

test("LRCLIB: a failed variant is an error when the surviving query is empty", async () => {
  const lrclib = createLrclib(
    http({
      "api/search": (url) => {
        const decoded = decodeURIComponent(url);
        if (decoded.includes("artist_name=羅大佑")) return { status: 500, body: "busy" };
        return { body: [] };
      },
    }),
  );
  await assert.rejects(lrclib.search({ title: "京城夜", artist: "羅大佑" }), /HTTP 500/);
});

test("LRCLIB: manual search also tries the Simplified query", async () => {
  const urls = [];
  const lrclib = createLrclib(
    http({
      "api/search": (url) => {
        const decoded = decodeURIComponent(url);
        urls.push(decoded);
        return {
          body: [
            {
              id: decoded.includes("罗大佑") ? 2 : 1,
              trackName: "京城夜",
              artistName: decoded.includes("罗大佑") ? "罗大佑" : "羅大佑",
              duration: 261,
              plainLyrics: "a\nb\nc",
              syncedLyrics: "",
            },
          ],
        };
      },
    }),
  );
  const list = await lrclib.search({ q: "羅大佑 京城夜" });
  assert.equal(urls.length, 2);
  assert.deepEqual(list.map((c) => c.ref).sort(), [1, 2]);
});

test("NetEase: parses search and timed lyrics, strips credits", async () => {
  const ne = createNetease(
    http({
      "search/get": { body: { result: { songs: [{ id: 7, name: "Song", artists: [{ name: "A" }, { name: "B" }], duration: 200500 }] } } },
      "song/lyric": { body: { lrc: { lyric: "[00:00.00] 作词 : X\n[00:05.00]one\n[00:06.00]two\n[00:07.00]three" } } },
    })
  );
  const [c] = await ne.search({ q: "a song" });
  assert.equal(c.artist, "A, B");
  assert.equal(c.duration, 200.5);
  const res = await ne.fetchLyrics(c);
  assert.equal(res.synced, true);
  assert.deepEqual(res.lines.map((l) => l.text), ["one", "two", "three"]);
});

test("NetEase and LRCLIB requests never carry cookies", async () => {
  const seen = [];
  const spy = createHttp(async (url, opts) => {
    seen.push([new URL(url).host, opts.credentials]);
    return new Response(url.includes("lrclib") ? "[]" : JSON.stringify({ result: { songs: [] }, lrc: { lyric: "" } }));
  });
  await createNetease(spy).search({ q: "x" });
  await createNetease(spy).fetchLyrics({ ref: 1 });
  await createLrclib(spy).search({ q: "x" });
  assert.deepEqual(seen, [
    ["music.163.com", "omit"],
    ["music.163.com", "omit"],
    ["lrclib.net", "omit"],
  ]);
});

test("NetEase: instrumental, missing and 'no lyric' songs give null", async () => {
  const cases = [{ nolyric: true }, { uncollected: true }, { lrc: { lyric: "[00:00.00]纯音乐，请欣赏" } }, {}, { lrc: { lyric: "[00:01]only one line" } }];
  for (const body of cases) {
    const ne = createNetease(http({ "song/lyric": { body } }));
    assert.equal(await ne.fetchLyrics({ ref: 1 }), null, JSON.stringify(body));
  }
});

test("NetEase: an empty search result is an empty list", async () => {
  const ne = createNetease(http({ "search/get": { body: { result: {} } } }));
  assert.deepEqual(await ne.search({ q: "x" }), []);
});

test("Genius: search maps hits, Cloudflare block surfaces as a readable error", async () => {
  const ok = createGenius(
    http({
      "api/search/song": {
        body: { response: { sections: [{ hits: [{ result: { url: "https://genius.com/a", title: "Song", artist_names: "A" } }, { result: {} }] }] } },
      },
    })
  );
  const hits = await ok.search({ q: "a song" });
  assert.equal(hits.length, 1);
  assert.equal(hits[0].ref, "https://genius.com/a");

  const blocked = createGenius(http({ "api/search/song": { status: 403, body: "<html>Just a moment...</html>" } }));
  await assert.rejects(blocked.search({ q: "x" }), /请求 genius\.com 失败（HTTP 403）/);
});

test("Genius: HTML instead of JSON is an error, not a crash elsewhere", async () => {
  const g = createGenius(http({ "api/search/song": { body: "<html>captcha</html>" } }));
  await assert.rejects(g.search({ q: "x" }));
});

test("http: slow servers time out with a clear message", async () => {
  const slow = createHttp(
    (url, { signal }) =>
      new Promise((_, reject) => signal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })))),
    { timeoutMs: 50 }
  );
  await assert.rejects(slow.json("https://lrclib.net/api/search?q=x"), /请求 lrclib\.net 超时（0\.05 秒）/);
});

test("http: a 503 is retried once, then succeeds", async () => {
  let calls = 0;
  const flaky = createHttp(
    async () => (++calls === 1 ? new Response("busy", { status: 503 }) : new Response("[1]", { status: 200 })),
    { retryDelayMs: 1 }
  );
  assert.deepEqual(await flaky.json("https://lrclib.net/api/search?q=x"), [1]);
  assert.equal(calls, 2);
});

test("http: a 404 is not retried; a second 503 gives up", async () => {
  let calls = 0;
  const notFound = createHttp(async () => (calls++, new Response("", { status: 404 })), { retryDelayMs: 1 });
  await assert.rejects(notFound.json("https://lrclib.net/x"), /HTTP 404/);
  assert.equal(calls, 1);
  calls = 0;
  const down = createHttp(async () => (calls++, new Response("", { status: 503 })), { retryDelayMs: 1 });
  await assert.rejects(down.json("https://lrclib.net/x"), /HTTP 503/);
  assert.equal(calls, 2);
});

test("http: network failure passes through", async () => {
  const down = createHttp(async () => {
    throw new TypeError("Failed to fetch");
  });
  await assert.rejects(down.json("https://genius.com/x"), /无法连接 genius\.com/);
});

test("http: a brief connection failure is retried once", async () => {
  let calls = 0;
  const http = createHttp(
    async () => {
      if (++calls === 1) throw new TypeError("Failed to fetch");
      return new Response("ok");
    },
    { retryDelayMs: 1 }
  );
  assert.equal(await http.text("https://example.com/"), "ok");
  assert.equal(calls, 2);
});

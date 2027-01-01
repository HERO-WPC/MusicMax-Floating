// Welcome page, opened after install (background/index.js) and from the popup's "How to use".
// Two optional choices,
// saved through the same settings as the popup and the panel inside Spotify.

const $ = (id) => document.getElementById(id);
const { settings } = globalThis.SGL;

// "Translate to" choices: the same list as the settings.
for (const [code, name] of settings.LANGUAGES) {
  const o = document.createElement("option");
  o.value = code;
  o.textContent = name;
  $("translateTo").append(o);
}

// Genius & NetEase need the browser's permission for their sites, asked straight from the click.
const EXTRA_ORIGINS = settings.SCHEMA.flatMap((g) => g.items).find((i) => i.key === "extraSources").origins;

// The floating window only exists in Chromium browsers: hide the shortcut elsewhere.
for (const el of document.querySelectorAll("[data-needs-popout]")) el.hidden = !("documentPictureInPicture" in window);

// "More below" chevron: only while there's more page under the window and you haven't scrolled
// (or reached the bottom, on a page just a little taller than the window).
function updateMoreBelow() {
  const left = document.documentElement.scrollHeight - innerHeight - scrollY;
  $("moreBelow").classList.toggle("is-gone", left < 40 || scrollY > 80);
}
addEventListener("scroll", updateMoreBelow, { passive: true });
addEventListener("resize", updateMoreBelow);
updateMoreBelow();
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
$("moreBelow")
  .querySelector("button")
  .addEventListener("click", () => scrollBy({ top: innerHeight * 0.75, behavior: reduceMotion.matches ? "auto" : "smooth" }));

function sync(s) {
  $("extraSources").setAttribute("aria-checked", String(!!s.extraSources));
  $("translate").setAttribute("aria-checked", String(!!s.translate));
  $("translateTo").value = s.translateTo;
  $("langRow").hidden = !s.translate;
}
settings.onChange(sync);
settings.ready.then(() => sync(settings.get()));

let savedTimer = 0;
async function save(key, value) {
  await settings.set(key, value);
  $("saved").textContent = "Saved. It applies right away in Spotify.";
  clearTimeout(savedTimer);
  savedTimer = setTimeout(() => ($("saved").textContent = ""), 2500);
}

$("extraSources").addEventListener("click", async () => {
  if (settings.get().extraSources) {
    await save("extraSources", false);
    return chrome.permissions.remove({ origins: EXTRA_ORIGINS }).catch(() => {});
  }
  // Declined in the browser's prompt: the switch stays off, nothing to save.
  if (await chrome.permissions.request({ origins: EXTRA_ORIGINS }).catch(() => false)) save("extraSources", true);
});
$("translate").addEventListener("click", () => save("translate", !settings.get().translate));
$("translateTo").addEventListener("change", (e) => save("translateTo", e.target.value));

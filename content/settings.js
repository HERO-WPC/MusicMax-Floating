// Settings: one list of options, used by both the toolbar popup and the panel inside
// Spotify. Stored in chrome.storage.local under "settings"; every page updates live.

(() => {
  const SGL = (globalThis.SGL = globalThis.SGL || {});

  const LANGUAGES = [
    ["en", "英语"],
    ["fr", "法语"],
    ["es", "西班牙语"],
    ["pt", "葡萄牙语"],
    ["de", "德语"],
    ["it", "意大利语"],
    ["nl", "荷兰语"],
    ["ja", "日语"],
    ["ko", "韩语"],
    ["zh", "中文（简体）"],
    ["zh-Hant", "中文（繁体）"],
    ["ru", "俄语"],
    ["ar", "阿拉伯语"],
    ["tr", "土耳其语"],
    ["hi", "印地语"],
    ["bn", "孟加拉语"],
    ["ta", "泰米尔语"],
    ["te", "泰卢固语"],
    ["mr", "马拉地语"],
    ["id", "印度尼西亚语"],
    ["vi", "越南语"],
    ["th", "泰语"],
    ["pl", "波兰语"],
    ["uk", "乌克兰语"],
    ["sv", "瑞典语"],
  ];
  const browser = navigator.language || "en";
  const browserLang = /^zh-(tw|hk|mo|hant)/i.test(browser) ? "zh-Hant" : browser.slice(0, 2);

  const SCHEMA = [
    {
      group: "歌词",
      items: [
        { key: "translate", label: "在每行歌词下显示翻译", type: "toggle", default: false },
        {
          key: "translateTo",
          label: "翻译为",
          type: "select",
          options: LANGUAGES,
          default: LANGUAGES.some(([c]) => c === browserLang) ? browserLang : "en",
        },
        // Off by default: songs are looked up on LRCLIB only. Turning this on asks Chrome
        // for access to these sites (optional_host_permissions in the manifest).
        {
          key: "extraSources",
          label: "同时搜索 Genius 和网易云音乐（更多歌曲，可手动搜索）",
          type: "toggle",
          default: false,
          origins: ["https://genius.com/*", "https://music.163.com/*"],
        },
      ],
    },
    {
      group: "悬浮窗",
      items: [
        {
          key: "nativeMinimal",
          label: "极简：只显示歌词（背景全透明）",
          type: "toggle",
          default: true,
          hint: "开启后原生窗口隐藏卡片、标题和按钮，背景完全透明；显示几行由下面的“极简模式歌词行数”决定。关闭后使用完整卡片（另有不透明度、字号和前后句设置）。",
        },
        {
          key: "nativeLineCount",
          label: "极简模式歌词行数",
          type: "choice",
          options: [
            ["1", "1 行"],
            ["3", "3 行"],
            ["5", "5 行"],
            ["7", "7 行"],
          ],
          default: "1",
          hint: "极简模式下围绕当前句显示多少行同步歌词；1 行即只显示当前句。原生窗口大小可直接拖动边缘调整，自动保存；高度不超过 80px 时只显示当前句、隐藏译文，拉高可恢复。",
        },
        { key: "floatingOpacity", label: "面板不透明度", type: "range", min: 35, max: 100, step: 5, default: 78 },
        {
          key: "pipFontSize",
          label: "文字大小",
          type: "choice",
          options: [
            ["s", "S"],
            ["m", "M"],
            ["l", "L"],
            ["xl", "XL"],
          ],
          default: "m",
        },
        {
          key: "pipShowNeighbors",
          label: "显示上一句和下一句",
          type: "toggle",
          default: true,
          hint: "仅完整卡片和浏览器回退窗口生效；极简模式使用上面的行数设置。",
        },
      ],
    },
    {
      group: "快捷键",
      items: [
        { key: "shortcuts", label: "键盘快捷键：L 歌词 · P 悬浮窗", type: "toggle", default: true },
      ],
    },
  ];

  const DEFAULTS = Object.fromEntries(SCHEMA.flatMap((g) => g.items).map((i) => [i.key, i.default]));
  DEFAULTS.verbose = false;
  DEFAULTS.enabled = true; // the popup's "Turn off MusicMax" button
  // Old versions saved keys for features that no longer exist (ambient, karaoke...).
  // Ignore them on load: a missing or unknown old key must never break startup.
  const known = (saved) => {
    const out = {};
    for (const key of Object.keys(DEFAULTS)) if (saved && key in saved) out[key] = saved[key];
    return out;
  };

  let current = { ...DEFAULTS };
  const listeners = new Set();
  const notify = () => listeners.forEach((fn) => fn(current));

  const ready = chrome.storage.local
    .get("settings")
    .then((r) => {
      current = { ...DEFAULTS, ...known(r.settings) };
      notify();
    })
    .catch(() => {});

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes.settings) return;
    current = { ...DEFAULTS, ...known(changes.settings.newValue) };
    notify();
  });

  // Writes go out one at a time: two quick changes used to read the same stored settings
  // and the second write erased the first. `unsaved` holds this page's changes until
  // they're written.
  const unsaved = {};
  let writing = Promise.resolve();

  function set(key, value) {
    current = { ...current, [key]: value };
    unsaved[key] = value;
    notify();
    writing = writing
      .then(async () => {
        const batch = { ...unsaved };
        if (!Object.keys(batch).length) return;
        const { settings = {} } = await chrome.storage.local.get("settings");
        await chrome.storage.local.set({ settings: { ...settings, ...batch } });
        for (const [k, v] of Object.entries(batch)) if (unsaved[k] === v) delete unsaved[k];
      })
      .catch(() => {});
    return writing;
  }

  function reset() {
    current = { ...DEFAULTS };
    for (const key of Object.keys(unsaved)) delete unsaved[key];
    notify();
    writing = writing
      .then(() => chrome.storage.local.set({ settings: { ...DEFAULTS } }))
      .catch(() => {});
    return writing;
  }

  // Builds the controls into `container`. Used by the popup and the in-page panel.
  // heading: the group titles' level, one below the page's (h2 in the popup, h3 under the panel's h2).
  function render(container, { heading = "h3" } = {}) {
    const el = (tag, cls, text) => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    };
    const controls = new Map();

    for (const group of SCHEMA) {
      const section = el(group.collapsed ? "details" : "section", "sgs-group");
      section.append(el(group.collapsed ? "summary" : heading, "sgs-group-title", group.group));
      for (const item of group.items) {
        const row = el("div", `sgs-row sgs-row-${item.type}`);
        row.dataset.key = item.key;
        const label = el("span", "sgs-label", item.label);
        row.append(label);
        let control;

        if (item.type === "toggle") {
          control = el("button", "sgs-switch");
          control.type = "button";
          control.setAttribute("role", "switch");
          control.setAttribute("aria-label", item.label);
          control.addEventListener("click", () => {
            const on = !current[item.key];
            if (!item.origins) return set(item.key, on);
            // Only extension pages (the popup) can ask for permissions, and only straight
            // from the click. The panel inside Spotify opens the popup instead.
            if (!chrome.permissions) return chrome.runtime.sendMessage({ type: "openPopup", focus: item.key }).catch(() => {});
            if (!on) {
              set(item.key, false);
              return chrome.permissions.remove({ origins: item.origins }).catch(() => {});
            }
            chrome.permissions.request({ origins: item.origins }).then((ok) => ok && set(item.key, true), () => {});
          });
          control.sync = (v) => control.setAttribute("aria-checked", String(!!v));
        } else if (item.type === "choice") {
          control = el("div", "sgs-segmented");
          control.setAttribute("role", "radiogroup");
          control.setAttribute("aria-label", item.label);
          const buttons = item.options.map(([value, text]) => {
            const b = el("button", "sgs-seg", text);
            b.type = "button";
            b.setAttribute("role", "radio");
            b.addEventListener("click", () => set(item.key, value));
            control.append(b);
            return [value, b];
          });
          control.sync = (v) => buttons.forEach(([value, b]) => b.setAttribute("aria-checked", String(value === v)));
        } else if (item.type === "select") {
          control = el("select", "sgs-select");
          control.setAttribute("aria-label", item.label);
          for (const [value, text] of item.options) {
            const o = el("option", null, text);
            o.value = value;
            control.append(o);
          }
          control.addEventListener("change", () => set(item.key, control.value));
          control.sync = (v) => (control.value = v);
        } else if (item.type === "range") {
          control = el("input", "sgs-range");
          control.type = "range";
          control.min = item.min;
          control.max = item.max;
          control.step = item.step;
          control.setAttribute("aria-label", item.label);
          control.addEventListener("input", () => set(item.key, Number(control.value)));
          control.sync = (v) => {
            control.value = v;
            control.style.setProperty("--sgs-fill", `${((v - item.min) / (item.max - item.min)) * 100}%`);
          };
        }
        row.append(control);
        controls.set(item.key, control);
        section.append(row);
        if (item.hint) section.append(el("p", "sgs-hint", item.hint));
      }
      container.append(section);
    }

    const resetBtn = el("button", "sgl-link-btn sgs-reset", "恢复默认设置");
    resetBtn.type = "button";
    resetBtn.addEventListener("click", () => reset());
    container.append(resetBtn);

    const sync = (s) => {
      controls.forEach((c, key) => {
        c.sync(s[key]);
      });
    };
    sync(current);
    listeners.add(sync);
    // Keep Spotify's keyboard shortcuts away from these controls (Escape still closes the panel).
    for (const type of ["keydown", "keyup", "keypress"]) {
      container.addEventListener(type, (e) => e.key !== "Escape" && e.stopPropagation());
    }
    return () => listeners.delete(sync);
  }

  SGL.settings = {
    SCHEMA,
    DEFAULTS,
    LANGUAGES,
    ready,
    get: () => current,
    set,
    reset,
    onChange: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    render,
  };
})();

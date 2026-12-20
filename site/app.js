import { loadExplorer } from "./catalog.js";
import { local, presets, motionIndex } from "./motion.js";
import {
  families,
  sizes,
  easings,
  layered,
  normalize,
  defaults,
  details,
  motions,
  svg,
  search,
} from "./render.js";
const $ = (id) => document.getElementById(id);
const {
  icons,
  byId,
  ensureTerms,
  ensure: loadDrawing,
} = await loadExplorer(motionIndex, local, presets);

// Module paths come only from the compiled motion table. Previews never
// need the keyframes, but selection and direct links must await both.
function needsMotion(icon) {
  return local[icon.id]?.[4];
}
const attempts = new Map();
async function ensure(icon) {
  const file = needsMotion(icon);
  if (!file) return loadDrawing(icon);
  // A browser can cache a failed module import. Give a deliberate retry
  // a fresh URL without bypassing the cache on successful requests.
  const url = new URL(file, import.meta.url);
  const attempt = attempts.get(file) ?? 0;
  if (attempt) url.searchParams.set("retry", String(attempt));
  const motion = import(url.href).then(
    ({ default: effects }) => {
      attempts.delete(file);
      for (const [id, effect] of Object.entries(effects)) {
        local[id] = effect;
        presets[effect[0]] = effect[2];
      }
    },
    (error) => {
      attempts.set(file, attempt + 1);
      throw error;
    },
  );
  await Promise.all([loadDrawing(icon), motion]);
}
const read = (k) => {
  try {
    return JSON.parse(localStorage.getItem("dots-" + k) || "[]").filter(byId);
  } catch {
    return [];
  }
};
const save = (k, v) => {
  try {
    localStorage.setItem("dots-" + k, JSON.stringify(v));
  } catch {}
};
let fav = read("favorites"),
  recent = read("recent"),
  tab = "All icons",
  timer;
const url = new URLSearchParams(location.search);
let icon = byId(url.get("icon")) || icons[0],
  ground =
    ["Light", "Dark", "Grid"].find((x) => x === url.get("bg")) || "Light";
while (icon.sheet !== undefined || needsMotion(icon)) {
  try {
    await ensure(icon);
  } catch {
    const dialog = $("unavailable");
    dialog.returnValue = "";
    $("load-message").textContent = "Couldn’t load " + icon.name + ".";
    dialog.showModal();
    await new Promise((resolve) =>
      dialog.addEventListener("close", resolve, { once: true }),
    );
    if (dialog.returnValue !== "retry") {
      icon = icons[0];
      url.delete("icon");
      history.replaceState(null, "", location.pathname);
    }
  }
}
const palette = [
  "#20201e",
  "#fa521c",
  "#eb4385",
  "#8457ed",
  "#377bee",
  "#149c78",
];
let o = normalize(icon, {
  ...defaults,
  color: palette[1],
  accent: "#266bef",
  ...Object.fromEntries(url),
});
if (!sizes.includes(o.size)) o.size = 24;
if (o.color === "currentColor") o.color = palette[1];
if (o.accent === "currentColor") o.accent = "#266bef";
const tiny = (id, size = 18, family = "Line") =>
  svg(byId(id), { size, family, weight: 1.85 });
for (const el of document.querySelectorAll("[data-icon]"))
  el.insertAdjacentHTML(
    "afterbegin",
    tiny(el.dataset.icon, el.id === "restore" ? 14 : 18),
  );
const options = (id, items) =>
  $(id).replaceChildren(...items.map((x) => new Option(x, x)));
function group(id, items, fn) {
  $(id).replaceChildren(
    ...items.map(([name, html, bg]) => {
      const b = document.createElement("button");
      b.title = name;
      b.setAttribute("aria-label", name);
      b.innerHTML = html;
      if (bg) b.style.background = bg;
      b.onclick = () => fn(name);
      return b;
    }),
  );
}
function press(id, value) {
  for (const b of $(id).children)
    b.setAttribute("aria-pressed", b.title === value);
}
group(
  "styles",
  families.slice(0, 3).map((f) => [f, tiny("heart", 17, f) + f]),
  (family) => {
    o.family = family;
    update();
  },
);
group(
  "grounds",
  [
    ["Light", "", "#faf9f6"],
    ["Dark", "", "#232320"],
    ["Grid", "", "repeating-conic-gradient(#ccc 0 25%,#fff 0 50%) 0 0/8px 8px"],
  ],
  (bg) => {
    ground = bg;
    preview();
  },
);
group(
  "tabs",
  [
    ["All icons", tiny("grid", 16) + "All icons"],
    ["Favorites", tiny("heart", 16) + "Favorites"],
    ["Recent", tiny("history", 16) + "Recent"],
  ],
  (v) => {
    tab = v;
    gallery();
  },
);
group(
  "swatches",
  palette.map((c) => [c, "", c]),
  (color) => {
    o.color = color;
    preview();
  },
);
options("cat", ["All categories", ...new Set(icons.map((x) => x.category))]);
options("effect", [
  "Any",
  ...new Set(
    icons
      .flatMap((i) => motions(i, "Line"))
      .slice(1)
      .filter((x) => x !== "Still"),
  ),
]);
options("family", families);
options("allStyles", ["More", ...families.slice(3)]);
$("allStyles").onchange = () => {
  o.family = $("allStyles").value === "More" ? "Line" : $("allStyles").value;
  update();
};
$("studio").onclick = $("openStudio").onclick = () => {
  const p = new URL(shareUrl());
  p.pathname = "/studio.html";
  location.href = p.href;
};
options("ease", easings);
options("direction", ["normal", "reverse", "alternate"]);
options("trigger", ["auto", "hover", "press"]);
options("loops", [...Array.from({ length: 20 }, (_, i) => i + 1), "infinite"]);
const mobile = matchMedia("(max-width:800px)");
let browsing = mobile.matches && !url.has("icon");
function dismiss() {
  selection++;
  browsing = mobile.matches;
  if (browsing) history.replaceState(null, "", location.pathname);
  document.body.classList.remove("inspect");
  $("browse").inert = false;
  document.querySelector("header").inert = false;
  document
    .querySelector(".tile[aria-pressed=true]")
    ?.focus({ preventScroll: true });
}
mobile.onchange = () => {
  dismiss();
  if (!mobile.matches) preview();
};
$("back").onclick = dismiss;
let selection = 0;
// Moving to another control while artwork loads cancels the pending selection.
document.addEventListener("focusin", () => selection++);
async function select(i, keyboard = false) {
  const request = ++selection;
  if (i.sheet !== undefined || needsMotion(i)) {
    try {
      await loadPreview(i, true);
    } catch {
      if (request === selection)
        notify("Could not load artwork. Select it to retry.");
      return;
    }
    if (request !== selection) return;
  }
  browsing = false;
  icon = i;
  recent = [i.id, ...recent.filter((id) => id !== i.id)].slice(0, 24);
  save("recent", recent);
  update();
  if (mobile.matches) {
    document.body.classList.add("inspect");
    $("browse").inert = true;
    document.querySelector("header").inert = true;
    $("back").focus();
  } else if (keyboard) $("panel").focus({ preventScroll: true });
  else
    document
      .querySelector(".tile[aria-pressed=true]")
      ?.focus({ preventScroll: true });
  $("panel").scrollTop = 0;
}
const paintTile = (button, i) => {
  if (!button.isConnected || !button.querySelector("i")) return;
  button.removeAttribute("aria-busy");
  button.removeAttribute("aria-describedby");
  button.querySelector("i").outerHTML = svg(i, {
    family: o.family,
    size: 30,
    accent: "#fa521c",
  });
};
async function loadPreview(item, selecting = false) {
  if (selecting) await ensure(item);
  else await loadDrawing(item);
  // One recovered sheet may also restore previews outside the viewport.
  for (const button of document.querySelectorAll(
    '[aria-describedby="retry-preview"]',
  )) {
    const icon = byId(button.dataset.iconId || button.title);
    if (icon.sheet !== undefined) continue;
    if (button.dataset.iconId) paintTile(button, icon);
    else {
      button.innerHTML = tiny(icon.id, 22);
      button.removeAttribute("aria-describedby");
    }
  }
}
const visibleTiles = new IntersectionObserver(
  (entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting || !target.isConnected) continue;
      visibleTiles.unobserve(target);
      const item = byId(target.dataset.iconId);
      loadPreview(item).then(
        () => paintTile(target, item),
        () => {
          target.removeAttribute("aria-busy");
          target.setAttribute("aria-describedby", "retry-preview");
          target.querySelector("i").textContent = "Retry";
        },
      );
    }
  },
  { rootMargin: "180px" },
);
let galleryVersion = 0;
let partialSearch = false;
async function gallery() {
  selection++;
  const version = ++galleryVersion;
  visibleTiles.disconnect();
  press("tabs", tab);
  const querying = !!$("query").value.trim();
  $("search-progress").textContent = "";
  $("partial").hidden = true;
  const terms = querying && !partialSearch && ensureTerms();
  if (terms) {
    $("gallery").replaceChildren();
    $("count").textContent = "";
    $("summary").textContent = "";
    $("search-progress").textContent = "Searching…";
    $("empty").hidden = true;
    try {
      await terms;
    } catch {
      partialSearch = true;
    }
    if (version !== galleryVersion) return;
    $("search-progress").textContent = "";
  }
  $("partial").hidden = !querying || !partialSearch;
  const list = search(
    tab === "All icons" ? icons : (tab === "Recent" ? recent : fav).map(byId),
    $("query").value,
  ).filter(
    (i) =>
      (!$("cat").selectedIndex || i.category === $("cat").value) &&
      (!$("effect").selectedIndex ||
        motions(i, o.family).includes($("effect").value)) &&
      (!$("level").selectedIndex || details(i).includes($("level").value)) &&
      (!$("colors").selectedIndex || layered(i, o)),
  );
  $("count").textContent = list.length;
  $("summary").textContent =
    list.length === icons.length
      ? icons.filter((i) => !i.action).length +
        " drawings · " +
        icons.filter((i) => i.action).length +
        " actions · CC0"
      : list.length + " results";
  $("empty").hidden = !!list.length;
  $("gallery").replaceChildren(
    ...list.map((i) => {
      const b = document.createElement("button");
      b.className = "tile";
      b.setAttribute("aria-pressed", icon === i);
      b.innerHTML =
        (i.sheet === undefined
          ? svg(i, { family: o.family, size: 30, accent: "#fa521c" })
          : '<i aria-hidden="true"></i>') +
        "<span>" +
        i.name +
        "</span>";
      if (i.sheet !== undefined) {
        b.dataset.iconId = i.id;
        b.setAttribute("aria-busy", "true");
        visibleTiles.observe(b);
      }
      b.onclick = (e) => select(i, e.detail === 0);
      return b;
    }),
  );
}
$("query").oninput = gallery;
$("retry-terms").onclick = () => {
  partialSearch = false;
  $("query").focus();
  gallery();
};
$("filter").onclick = () => {
  $("filters").hidden = !$("filters").hidden;
  $("filter").setAttribute("aria-expanded", !$("filters").hidden);
};
for (const x of $("filters").querySelectorAll("select")) x.onchange = gallery;
$("clear").onclick = () => {
  for (const x of $("filters").querySelectorAll("select")) x.selectedIndex = 0;
  gallery();
};
$("reset").onclick = () => {
  tab = "All icons";
  $("query").value = "";
  $("clear").click();
};
$("fav").onclick = () => {
  fav = fav.includes(icon.id)
    ? fav.filter((x) => x !== icon.id)
    : [icon.id, ...fav];
  save("favorites", fav);
  $("fav").setAttribute("aria-pressed", fav.includes(icon.id));
  gallery();
};
$("theme").onclick = () => {
  const dark = document.documentElement.classList.toggle("dark");
  $("theme").innerHTML = tiny(dark ? "sun" : "moon");
};
const license = "Original icon artwork · CC0 1.0. Code · MIT.";
$("terms").textContent = $("license").textContent = license;
function update() {
  o = normalize(icon, o);
  options("detail", details(icon));
  options("motion", motions(icon, o.family));
  for (const key of Object.keys(o))
    if ($(key)) $(key).value = key === "size" ? sizes.indexOf(o.size) : o[key];
  press("styles", o.family);
  $("allStyles").value = families.slice(0, 3).includes(o.family)
    ? "More"
    : o.family;
  $("name").textContent = icon.name;
  $("meta").textContent = [icon.id, icon.category, ...icon.tags].join(" · ");
  $("fav").setAttribute("aria-pressed", fav.includes(icon.id));
  group(
    "related",
    icons
      .filter((i) => i.category === icon.category && i !== icon)
      .slice(0, 5)
      .map((i) => [i.id, i.sheet === undefined ? tiny(i.id, 22) : "…"]),
    (id) => select(byId(id)),
  );
  for (const b of $("related").children) {
    const item = byId(b.title);
    if (item.sheet !== undefined)
      loadPreview(item).then(
        () => {
          if (b.isConnected) b.innerHTML = tiny(item.id, 22);
        },
        () => {
          b.setAttribute("aria-describedby", "retry-preview");
          b.textContent = "↻";
        },
      );
  }
  $("weightRow").hidden = o.family === "Ink";
  $("timing").hidden = $("play").hidden = o.motion === "Still";
  $("trigger").disabled = o.motion === "Still";

  gallery();
  preview();
}
let visible = true;
function suspend() {
  if (!$("art")) return;
  $("art").classList.toggle(
    "paused",
    !visible || document.hidden || $("pause").textContent === "Resume",
  );
}
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  suspend();
}).observe($("art"));
document.addEventListener("visibilitychange", suspend);
function preview(force = false) {
  o = normalize(icon, o);
  $("second").hidden = !(
    (["Duet", "Pop", "Glass", "Blueprint", "Isometric", "Depth"].includes(
      o.family,
    ) &&
      (layered(icon, o) || o.family !== "Duet" || icon.action)) ||
    (icon.action && ["Sketch", "Sticker"].includes(o.family)) ||
    o.motion === "Tint"
  );
  $("size").setAttribute("aria-valuetext", o.size + " pixels");
  $("canvas").dataset.ground = ground;
  press("grounds", ground);
  $("color").value = o.color;
  press("swatches", o.color);
  $("px").textContent = o.size + " px";
  $("wt").textContent = o.weight;
  const art = $("art");
  const still = $("reduce").checked || o.motion === "Still";
  const once = force && o.trigger !== "auto";
  art.disabled = still;
  art.setAttribute(
    "aria-label",
    still ? icon.name : "Test " + icon.name + " animation",
  );
  art.innerHTML = svg(icon, {
    ...o,
    loops: once ? 1 : o.loops,
    trigger: force ? "auto" : o.trigger,
    motion: $("reduce").checked ? "Still" : o.motion,
    label: icon.name,
  });
  const original = art.firstElementChild;
  if (once) {
    const restore = () => {
      if (original === art.firstElementChild) preview();
    };
    original.addEventListener("animationend", restore, { once: true });
    original.addEventListener("pointerenter", restore, { once: true });
    art.onfocus = restore;
  } else art.onfocus = null;
  $("pause").textContent = "Pause";
  suspend();
  history.replaceState(null, "", browsing ? location.pathname : shareUrl());
}
function shareUrl() {
  const p = new URLSearchParams({ icon: icon.id, bg: ground, ...o });
  return location.origin + location.pathname + "?" + p;
}
for (const key of Object.keys(o)) {
  const el = $(key);
  if (!el) continue;
  el.addEventListener(
    el.type === "range" || el.type === "color" ? "input" : "change",
    () => {
      o[key] = key === "size" ? sizes[+el.value] : el.value;
      if (["family", "motion", "speed", "delay"].includes(key)) update();
      else {
        preview();
        if (["size", "detail"].includes(key) && $("colors").selectedIndex)
          gallery();
      }
    },
  );
}
$("play").onclick = () => preview(true);
$("art").onclick = (e) => {
  if (o.trigger === "auto" || e.detail === 0) preview(true);
};
$("reduce").onchange = () => preview();
$("pause").onclick = () => {
  const paused = $("pause").textContent === "Pause";

  $("pause").textContent = paused ? "Resume" : "Pause";
  suspend();
};
$("restore").onclick = () => {
  o = { ...defaults, color: palette[1], accent: "#266bef" };
  $("reduce").checked = false;
  update();
};
function notify(msg) {
  const el = $("status");
  $("modal").open ? $("modal").append(el) : document.body.append(el);
  el.textContent = msg;
  clearTimeout(timer);
  timer = setTimeout(() => (el.textContent = ""), 2600);
}
async function copy(value) {
  try {
    await navigator.clipboard.writeText(value);
    notify("Copied to clipboard");
  } catch {
    $("examples").hidden = false;
    $("docs").hidden = true;
    $("modalHeading").textContent = "Copy manually";
    if (!$("modal").open) $("modal").showModal();
    document.querySelector("textarea").value = value;
    document.querySelector("textarea").select();
    notify("Clipboard unavailable. Copy the selected text.");
  }
}
$("copy").onclick = () => copy(svg(icon, o));
$("share").onclick = () => copy(shareUrl());
$("download").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([svg(icon, o)], { type: "image/svg+xml" }),
  );
  a.download =
    icon.id +
    "-" +
    o.family.toLowerCase() +
    (o.motion === "Still" ? "" : "-animated") +
    ".svg";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
};
options("format", [
  "Inline SVG",
  "JavaScript",
  "TypeScript",
  "React",
  "Vue",
  "Image",
  "Sprite",
  "CSS mask",
  "Web Component",
  "Blade",
  "CDN",
]);
function format() {
  let id = icon.id,
    key = id + "-" + o.family.toLowerCase(),
    props = JSON.stringify(o, null, 2),
    size = o.size;
  const js =
    "import draw from 'dots-to-icons/icons/" +
    id +
    ".js'\nconst markup = draw(" +
    props +
    ")";
  const samples = {
    "Inline SVG": svg(icon, o),
    "Web Component":
      '<script type="module" src="https://icons.dots.to/v0.2.0/dots.js"></script>\n<dots-icon name="' +
      id +
      "\" options='" +
      JSON.stringify(o) +
      "'></dots-icon>",
    Blade:
      '<x-dots::icon name="' +
      id +
      '" family="' +
      o.family +
      '" :size="' +
      size +
      '" />',
    CDN:
      '<img alt="" src="https://icons.dots.to/i/' +
      id +
      ".svg?" +
      new URLSearchParams({ ...o, trigger: "auto" })
        .toString()
        .replaceAll("&", "&amp;") +
      '">',
    JavaScript: js,
    TypeScript: js,
    React:
      "import Icon from 'dots-to-icons/react/" +
      id +
      ".js'\nexport default () => <Icon {..." +
      props +
      "} />",
    Vue:
      "<script setup>\nimport Icon from 'dots-to-icons/vue/" +
      id +
      ".js'\nconst options = " +
      props +
      '\n</script>\n<template><Icon v-bind="options" /></template>',
    Image: '<img alt="" width="' + size + '" src="/svg/' + key + '.svg">',
    Sprite:
      '<svg aria-hidden="true" width="' +
      size +
      '" height="' +
      size +
      '" style="color:' +
      o.color +
      '"><use href="/sprite.svg#' +
      key +
      '"/></svg>',
    "CSS mask":
      '<link rel="stylesheet" href="/mask.css">\n<span aria-hidden="true" class="dots-' +
      id +
      '" style="color:' +
      o.color +
      ";font-size:" +
      size +
      'px"></span>',
  };
  document.querySelector("textarea").value = samples[$("format").value];
  $("hint").textContent =
    $("format").value === "CDN"
      ? "External images play automatically. Use inline SVG for interactive triggers."
      : ["Image", "Sprite", "CSS mask", "Blade"].includes($("format").value)
        ? "Static defaults. Serve the generated assets locally. Masks use Line. Images use intrinsic colors."
        : "Install the local package for imports. Use unique mask IDs for repeated inline copies. Hover and press need inline SVG.";
}
$("format").onchange = format;
$("snippet").onclick = () => copy(document.querySelector("textarea").value);
for (const id of ["guide", "code"])
  $(id).onclick = () => {
    $("examples").hidden = id === "guide";
    $("docs").hidden = id === "code";
    $("modalHeading").textContent =
      id === "guide" ? "Quick guide" : "Use " + icon.name;
    format();
    $("modal").showModal();
  };
$("dismiss").onclick = () => $("modal").close();
document.onkeydown = (e) => {
  if ($("modal").open) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    dismiss();
    $("query").focus();
    $("query").select();
    return;
  }
  if (
    e.key === "Escape" &&
    (mobile.matches || $("panel").contains(document.activeElement))
  ) {
    dismiss();
    const selected = document.querySelector(".tile[aria-pressed=true]");
    if (selected) selected.focus();
    else $("query").focus();
  }
  if (
    e.key === "/" &&
    !["INPUT", "TEXTAREA"].includes(e.target.tagName) &&
    !$("browse").inert
  ) {
    e.preventDefault();
    $("query").focus();
  }
};
update();
if (mobile.matches && url.has("icon")) select(icon);

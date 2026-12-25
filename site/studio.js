import { teamPanel } from "./team.js";
import { loadCatalog } from "./catalog.js";
import {
  families,
  sizes,
  motions,
  details,
  search,
  svg,
  easings,
} from "./render.js";
import { engine, packs } from "./composition.js";
import { cost, download, raster, ico, bundle, exportId } from "./export.js";
import { sequence } from "./frames.js";
import { similar } from "./match.js";
const $ = (id) => document.getElementById(id);
const icons = await loadCatalog();
const { clean, normalizeLayers, render, catalog } = engine(icons);
let params = Object.fromEntries(new URLSearchParams(location.search));
const initial = catalog.has(params.icon) ? params.icon : "flower";
const make = (id, options = {}) =>
  clean({ id, options: { color: "#eb471a", accent: "#365fec", ...options } });
let layers = [make(initial, params)],
  index = 0,
  mode = "",
  past = [],
  future = [],
  timer;
const active = () => layers[index],
  opts = () => active().options,
  art = () => catalog.get(active().id);
function node(tag, parent, text) {
  const n = document.createElement(tag);
  parent.append(n);
  if (text !== undefined) n.textContent = text;
  return n;
}
function button(parent, text, action) {
  const b = node("button", parent, text);
  b.onclick = (e) => {
    const region = b.closest("#picks,#stack,#compare,#members");
    const offset =
      region && document.activeElement === b
        ? [...region.querySelectorAll("button")].indexOf(b)
        : -1;
    action(e);
    if (document.activeElement !== document.body) return;
    if (offset >= 0) {
      const next = region.querySelectorAll("button")[offset];
      if (region.id === "stack" || !next || next.disabled)
        (
          region.querySelector(
            "button[aria-pressed=true], button:not(:disabled)",
          ) ?? $("keep")
        ).focus();
      else next.focus({ preventScroll: true });
    } else if (!b.getClientRects().length)
      $("ribbon").querySelector("[aria-pressed=true]").focus();
  };
  return b;
}
function message(text) {
  $("status").textContent = text;
  clearTimeout(timer);
  timer = setTimeout(() => ($("status").textContent = ""), 3500);
}
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    message("Copied");
  } catch {
    prompt("Copy this text", text);
  }
}
function remember() {
  past.push(JSON.stringify(layers));
  if (past.length > 80) past.shift();
  future = [];
}
function undo(from, to) {
  if (!from.length) return;
  to.push(JSON.stringify(layers));
  layers = JSON.parse(from.pop());
  index = Math.min(index, layers.length - 1);
  refresh();
}
$("undo").onclick = () => undo(past, future);
$("redo").onclick = () => undo(future, past);
function set(values) {
  remember();
  layers[index] = clean({ ...active(), options: { ...opts(), ...values } });
  refresh();
}
function choose(id) {
  remember();
  layers[index] = clean({ ...active(), id });
  refresh();
}
function picks(items, parent) {
  parent.replaceChildren();
  for (const i of items) {
    const b = button(parent, "", () => choose(i.id));
    b.title = i.name;
    b.setAttribute("aria-label", i.name);
    b.setAttribute("aria-pressed", art() === i);
    b.innerHTML = svg(i, { size: 21 });
  }
}
function find() {
  const results = search(icons, $("find").value).slice(0, 42);
  picks(results, $("picks"));
  if (!results.length) node("p", $("picks"), "No matching drawings.");
}
$("find").oninput = find;
const tabs = [
  "Design",
  "Layers",
  "Motion",
  "Kits",
  "Match",
  "Play",
  "Gallery",
  "Export",
];
function tab(name) {
  mode = name;
  for (const x of tabs) $(x).hidden = x !== mode;
  for (const b of $("ribbon").children)
    b.setAttribute("aria-pressed", b.textContent === name);
  $("picks").hidden = $("find").parentElement.parentElement.hidden = ![
    "Design",
    "Layers",
  ].includes(name);
  refresh();
}
for (const t of tabs) button($("ribbon"), t, () => tab(t));
const optsFor = (el, items) =>
  el.replaceChildren(...items.map((x) => new Option(x, x)));
const fields = {
  Design: [
    ["family", "Family", families],
    ["detail", "Optical detail", () => details(art())],
    ["color", "Primary", "color"],
    ["accent", "Secondary", "color"],
    ["third", "Accent / badge", "color"],
    ["paint", "Paint", ["Flat", "Linear", "Radial"]],
    ["size", "Export size", sizes],
    ["weight", "Stroke", [1, 1.25, 1.5, 1.75, 2, 2.25]],
    ["pattern", "Line", ["Solid", "Dashed", "Dotted"]],
    ["cap", "Caps", ["Default", "round", "square", "butt"]],
    ["join", "Joins", ["Default", "round", "bevel", "miter"]],
    ["alpha", "Opacity %", 10, 100],
    ["mirror", "Mirror", ["None", "Vertical", "Horizontal", "Both"]],
    ["rotation", "Rotation °", -180, 180],
    ["padding", "Padding", 0, 8],
    ["finish", "Effect", ["Plain", "Shadow", "Glow"]],
    ["tile", "Container", ["None", "Circle", "Square", "Squircle", "Diamond"]],
    ["paper", "Surface", "color"],
    ["radius", "Corner radius", 0, 12],
    ["badge", "Badge · 3 characters", "text"],
    ["corner", "Corner", ["NE", "NW", "SE", "SW"]],
    [
      "indicator",
      "Indicator",
      [
        "None",
        "Online",
        "Offline",
        "Verified",
        "Error",
        "Disabled",
        "Progress",
      ],
    ],
    ["value", "Progress %", 0, 100],
  ],
  moves: [
    ["motion", "Preset", () => motions(art(), opts().family)],
    ["trigger", "Trigger", ["auto", "hover", "press"]],
    ["speed", "Duration (ms)", 120, 10000],
    ["delay", "Delay (ms)", 0, 5000],
    ["direction", "Direction", ["normal", "reverse", "alternate"]],
    [
      "loops",
      "Iterations",
      [...Array.from({ length: 20 }, (_, i) => i + 1), "infinite"],
    ],
    ["ease", "Easing", easings],
  ],
  position: [
    ["x", "Horizontal", -24, 24],
    ["y", "Vertical", -24, 24],
    ["scale", "Scale", 0.1, 2],
  ],
};
const inputs = [];
for (const [parent, rows] of Object.entries(fields)) {
  const box = $(parent);
  box.classList.add("pair");
  for (const [key, title, spec, max] of rows) {
    const lab = node("label", box, title),
      el = node(
        Array.isArray(spec) || typeof spec === "function" ? "select" : "input",
        lab,
      );
    el.id = key;
    if (el.tagName === "INPUT") {
      el.type = max ? "number" : spec;
      if (max) {
        el.min = spec;
        el.max = max;
        el.step = key === "scale" ? 0.05 : 1;
      }
      if (key === "badge") el.maxLength = 3;
    } else if (Array.isArray(spec)) optsFor(el, spec);
    el.onchange = () => {
      if (key === "badge" && !/^[a-zA-Z0-9+!?-]{0,3}$/.test(el.value)) {
        message("Use up to three letters, digits or + ! ? -");
        el.value = opts().badge;
        return;
      }
      if (parent === "position") {
        remember();
        layers[index] = clean({ ...active(), [key]: el.value });
        refresh();
      } else if (key === "size") {
        remember();
        layers = layers.map((l) =>
          clean({ ...l, options: { ...l.options, size: el.value } }),
        );
        refresh();
      } else set({ [key]: el.value });
    };
    inputs.push(() => {
      if (typeof spec === "function") optsFor(el, spec());
      el.value = (parent === "position" ? active() : opts())[key];
      el.disabled = key === "weight" && opts().family === "Ink";
    });
  }
}
function layerUI() {
  const stack = $("stack");
  stack.replaceChildren();
  layers.forEach((l, i) => {
    const row = document.createElement("div");
    stack.prepend(row);
    row.className = "row";
    const b = button(row, catalog.get(l.id).name, () => {
      index = i;
      refresh();
    });
    b.setAttribute("aria-pressed", i === index);
    for (const [title, delta] of [
      ["Up", 1],
      ["Down", -1],
    ]) {
      button(row, title, () => {
        remember();
        layers.splice(i, 1);
        index = i + delta;
        layers.splice(index, 0, l);
        refresh();
      }).disabled = !layers[i + delta];
    }
    button(row, "Remove", () => {
      remember();
      layers.splice(i, 1);
      index = 0;
      refresh();
    }).disabled = layers.length === 1;
  });
}
function add(layer) {
  if (layers.length >= 12) return message("Up to 12 layers");
  remember();
  layers.push(layer);
  index = layers.length - 1;
  tab("Layers");
}
$("add").onclick = () =>
  add(
    clean({
      id: "plus",
      scale: 0.42,
      x: 6,
      y: 6,
      options: {
        size: opts().size,
        tile: "Circle",
        paper: "#242424",
        color: "#ffffff",
      },
    }),
  );
$("duplicate").onclick = () => add(structuredClone(active()));
let start;
$("board").onpointerdown = (e) => {
  if (mode !== "Layers") return;
  const { x, y } = active();
  start = { from: [e.clientX, e.clientY], origin: [x, y], moved: false };
  $("board").setPointerCapture(e.pointerId);
};
$("board").onpointermove = (e) => {
  if (!start) return;
  const factor = 24 / +$("zoom").value;
  // An axis that has not travelled keeps its typed, possibly fractional, value.
  const pos = (k) => {
    const travel = ([e.clientX, e.clientY][k] - start.from[k]) * factor;
    return Math.round(travel)
      ? Math.round(start.origin[k] + travel)
      : start.origin[k];
  };
  const moved = clean({ ...active(), x: pos(0), y: pos(1) });
  if (moved.x === active().x && moved.y === active().y) return;
  // A click alone must not add an undo step or discard redo history.
  if (!start.moved) remember();
  start.moved = true;
  layers[index] = moved;
  $("x").value = active().x;
  $("y").value = active().y;
  canvas();
};
$("board").onlostpointercapture = () => {
  start = null;
  refresh();
};
$("center").onclick = () => {
  remember();
  active().x = active().y = 0;
  refresh();
};
$("zoom").oninput = () =>
  $("board").style.setProperty("--size", $("zoom").value + "px");
$("guide").onchange = () =>
  ($("ruler").style.display = $("guide").checked ? "block" : "none");
let bg;
$("ground").onchange = () => {
  const g = $("ground").value;
  $("photoLabel").hidden = g !== "Photo";
  $("board").style.backgroundImage =
    g === "Photo" && bg ? "url(" + bg + ")" : "";
  $("board").dataset.mode = g;
  stats();
};
$("photo").onchange = () => {
  const file = $("photo").files[0];
  if (!file) return;
  if (bg) URL.revokeObjectURL(bg);
  bg = URL.createObjectURL(file);
  $("ground").onchange();
};
function luminance(c) {
  const rgb = c.match(/[\da-f]{2}/gi)?.map((h) => parseInt(h, 16) / 255);
  if (rgb?.length !== 3) return 0;
  return rgb.reduce(
    (s, n, i) =>
      s +
      [0.2126, 0.7152, 0.0722][i] *
        (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4),
    0,
  );
}
function stats() {
  $("bytes").textContent = cost(render(layers, { uid: "export" }));
  const a = luminance(opts().color) + 0.05,
    b =
      luminance(
        opts().tile !== "None"
          ? opts().paper
          : $("ground").value === "Dark"
            ? "#232323"
            : "#ffffff",
      ) + 0.05;
  const ratio = Math.max(a / b, b / a);
  $("contrast").textContent =
    opts().color === "currentColor" ||
    opts().paper === "currentColor" ||
    opts().alpha !== 100 ||
    opts().paint !== "Flat" ||
    opts().family === "Glass" ||
    layers.length > 1 ||
    ["Photo", "Checker"].includes($("ground").value)
      ? "Check actual contrast"
      : "Primary / surface " +
        ratio.toFixed(2) +
        "∶1" +
        (ratio < 3 ? " · low contrast" : "");
}
let visible = true,
  pausedTime = null;
function seek(ms) {
  pausedTime = ms;
  const { delay, speed } = opts();
  $("time").value = Math.min(100, Math.max(0, (100 * (ms - delay)) / speed));
  for (const animation of $("object").getAnimations({ subtree: true })) {
    animation.pause();
    animation.currentTime = ms;
  }
  $("hold").textContent = "Resume";
  suspend();
}
function suspend() {
  $("object").classList.toggle(
    "paused",
    document.hidden || !visible || $("hold").textContent === "Resume",
  );
}
document.addEventListener("visibilitychange", suspend);
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  suspend();
}).observe($("object"));
function canvas(force = false) {
  const object = $("object");
  object.innerHTML = render(layers, { still: $("still").checked });
  if (force) pausedTime = null;
  if (force || pausedTime !== null) {
    const graphics = object.querySelectorAll("svg");
    graphics.forEach((el) => el.classList.add("dots-replay"));
    const interactive = object
      .getAnimations({ subtree: true })
      .filter((a) =>
        a.effect.target.closest('g[class$="hover"],g[class$="press"]'),
      );
    for (const animation of interactive)
      animation.effect.updateTiming({ iterations: 1 });
    Promise.allSettled(interactive.map((a) => a.finished)).then(() =>
      graphics.forEach((el) => el.classList.remove("dots-replay")),
    );
  }
  if (pausedTime !== null) seek(pausedTime);
  else {
    $("time").value = "0";
    $("hold").textContent = "Pause";
    suspend();
  }
}
async function showcase() {
  if ($("showcase").children.length) return;
  const target = $("showcase");
  const wait = node("p", target, "Loading compositions…");
  try {
    const entries = await (await fetch("/showcase.json")).json();
    for (const entry of entries) {
      const drawing = normalizeLayers(entry.layers);
      const b = button(target, "", () => {
        remember();
        layers = structuredClone(drawing);
        index = layers.length - 1;
        tab("Layers");
      });
      b.innerHTML = render(drawing, { size: 64 });
      node("span", b, entry.title);
      node("small", b, entry.author);
    }
  } catch {
    message("Gallery unavailable. Try again later.");
  } finally {
    wait.remove();
  }
}
function refresh() {
  $("title").textContent = art().name;
  $("undo").disabled = !past.length;
  $("redo").disabled = !future.length;
  inputs.forEach((f) => f());
  find();
  canvas();
  stats();
  $("actual").replaceChildren();
  for (const s of [12, 16, 20, 24, 32, 48, 64]) {
    const d = node("div", $("actual"));
    d.innerHTML =
      render(layers, { size: s, still: true }) + "<span>" + s + "</span>";
  }
  if (mode === "Layers") layerUI();
  if (mode === "Kits") kitUI();
  if (mode === "Play") play();
  if (mode === "Gallery") showcase();
  if (mode === "Export") output();
}
const animations = () => $("object").getAnimations({ subtree: true });
$("hold").onclick = () => {
  if (pausedTime === null) {
    const ms = Math.max(0, ...animations().map((a) => a.currentTime ?? 0));
    seek(ms);
  } else {
    pausedTime = null;
    $("hold").textContent = "Pause";
    suspend();
    animations().forEach((a) => a.play());
  }
};
$("replay").onclick = () => canvas(true);
$("still").onchange = () => canvas();
$("time").oninput = () => {
  const ms = opts().delay + (opts().speed * Number($("time").value)) / 100;
  canvas(true);
  seek(ms);
};
function play() {
  const mock = $("mock");
  mock.replaceChildren();
  const draw = (name, size = 21) =>
    svg(catalog.get(name), { ...opts(), motion: "Still", size });
  const demo = (text, graphic) => {
    const box = node("div", mock);
    box.className = "row";
    box.innerHTML =
      '<span class="sample">' +
      graphic +
      text +
      "</span>" +
      draw("chevron-right", 18);
  };
  demo("Project settings", render(layers, { size: 22, still: true }));
  demo("Changes saved", draw("check"));
  demo("Notification", draw("bell"));
  const bar = node("div", mock);
  bar.className = "row";
  bar.innerHTML = ["home", "search", art().id, "heart", "user"]
    .map((n) => draw(n))
    .join("");
  $("compare").replaceChildren();
  for (const f of families) {
    const b = button($("compare"), f, () => set({ family: f }));
    b.insertAdjacentHTML(
      "afterbegin",
      svg(art(), {
        family: f,
        color: opts().color,
        accent: opts().accent,
        size: 28,
      }),
    );
  }
}
$("vision").onchange = () =>
  ($("object").style.filter = ["", "grayscale(1)", "blur(2px)", "contrast(2)"][
    $("vision").selectedIndex
  ]);
const validateKit = (kit) => {
  if (!Array.isArray(kit) || kit.length > 128)
    throw Error("Use up to 128 drawings");
  return kit.map(normalizeLayers);
};
let kits = [{ name: "My kit", items: [] }],
  selected = 0,
  unreadable = false,
  snapshot;
try {
  const raw = localStorage.getItem("dots-kits");
  unreadable = true;
  const saved = JSON.parse(raw || "null");
  if (Array.isArray(saved) && saved.length)
    kits = saved.map((k) => ({
      name: String(k.name),
      items: validateKit(k.items),
    }));
  snapshot = raw;
  unreadable = false;
} catch {
  message("Local kits unavailable");
}
const current = () => kits[selected].items;
teamPanel({
  validateKit,
  local: () => kits[selected],
  copy: create,
  drawing: () => structuredClone(layers),
  title: (list) => catalog.get(list[0].id).name,
  open: (list) => {
    remember();
    layers = list;
    index = 0;
    refresh();
  },
  render,
});
function storageWarning(reason) {
  $("storageWarning").hidden = false;
  $("storageWarning").textContent =
    reason +
    " Unsaved changes remain in this tab. Export each changed kit as JSON before reloading, then import those files.";
}
function persist() {
  if (localStorage.getItem("dots-kits") !== snapshot) {
    storageWarning(
      unreadable
        ? "Some saved kits could not be read. Saving has stopped to protect them."
        : "Kits changed in another tab. Saving has stopped to protect both copies.",
    );
    return;
  }
  const next = JSON.stringify(kits);
  localStorage.setItem("dots-kits", next);
  snapshot = next;
  if (sharedKitLink || history.state?.kitIndex !== undefined) {
    history.replaceState(
      { kitIndex: selected },
      "",
      location.pathname + location.search,
    );
    sharedKitLink = false;
  }
  $("storageWarning").hidden = true;
}
async function save() {
  kitUI();
  try {
    if (navigator.locks)
      await navigator.locks.request("dots-kit-storage", persist);
    else persist();
  } catch {
    storageWarning("Storage unavailable.");
  }
}
function create(name, items = []) {
  if (!name?.trim()) return;
  selected =
    kits.push({ name: name.trim().slice(0, 55), items: validateKit(items) }) -
    1;
  save();
}
function kitUI() {
  optsFor(
    $("kit"),
    kits.map((k) => k.name),
  );
  $("kit").selectedIndex = selected;
  $("members").replaceChildren();
  let bytes = 0;
  current().forEach((list, i) => {
    const r = node("div", $("members"));
    r.className = "row";
    const b = button(r, catalog.get(list[0].id).name, () => {
      remember();
      layers = structuredClone(list);
      index = 0;
      refresh();
    });
    b.insertAdjacentHTML("afterbegin", render(list, { size: 21, still: true }));
    bytes += new TextEncoder().encode(render(list)).length;
    button(r, "Replace", () => {
      current()[i] = structuredClone(layers);
      save();
    });
    button(r, "Remove", () => {
      current().splice(i, 1);
      save();
    });
  });
  $("budget").textContent =
    current().length + " items · " + bytes + " B raw SVG";
  for (const id of ["manifest", "zip", "shareKit", "batch"])
    $(id).disabled = !current().length;
}
$("kit").onchange = () => {
  selected = $("kit").selectedIndex;
  kitUI();
};
$("new").onclick = () => create(prompt("Kit name"));
$("rename").onclick = () => {
  const value = prompt("Kit name", kits[selected].name)?.trim();
  if (value) {
    kits[selected].name = value.slice(0, 55);
    save();
  }
};
$("removeKit").onclick = () => {
  if (!confirm("Remove this kit from this browser?")) return;
  kits.splice(selected, 1);
  if (!kits.length) kits.push({ name: "My kit", items: [] });
  selected = Math.max(0, selected - 1);
  save();
};
$("clone").onclick = () => create(kits[selected].name + " copy", current());
$("keep").onclick = () => {
  if (current().length >= 128) return message("Kit is full");
  current().push(structuredClone(layers));
  save();
};
$("batch").onclick = () => {
  const { color, accent, third, family, weight, size, motion } = opts();
  kits[selected].items = current().map((list) =>
    list.map((l) =>
      clean({
        ...l,
        options: {
          ...l.options,
          color,
          accent,
          third,
          family,
          weight,
          size,
          motion,
        },
      }),
    ),
  );
  save();
};
optsFor($("pack"), ["Choose a pack", ...Object.keys(packs)]);
$("pack").onchange = () => {
  if (!$("pack").selectedIndex) return;
  const name = $("pack").value;
  create(
    name,
    packs[name].split(" ").map((id) => [make(id, opts())]),
  );
  $("pack").selectedIndex = 0;
};
$("fav").onclick = () => {
  try {
    const favorites = JSON.parse(
      localStorage.getItem("dots-favorites") || "[]",
    ).filter((i) => catalog.has(i));
    if (!favorites.length)
      return message("Favorite a drawing in the library first");
    create(
      "Favorites",
      favorites.slice(0, 128).map((i) => [make(i, opts())]),
    );
  } catch {
    message("Unable to read favorites");
  }
};
$("manifest").onclick = () =>
  download(
    JSON.stringify(current(), null, 2),
    "dots-kit.json",
    "application/json",
  );
$("zip").onclick = async () => {
  try {
    download(
      await bundle(current(), render),
      "dots-kit.zip",
      "application/zip",
    );
  } catch (e) {
    message(e.message);
  }
};
$("importKit").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    if (file.size > 2e6) throw Error();
    const data = JSON.parse(await file.text());
    if (Array.isArray(data) && data.length && !Array.isArray(data[0])) {
      const imported = normalizeLayers(data);
      remember();
      layers = imported;
      index = 0;
      tab("Layers");
      message("Drawing imported");
    } else create(file.name, data);
  } catch {
    message("Choose a Dots drawing or kit JSON file under 2 MB.");
  }
  e.target.value = "";
};
function share(value) {
  const url =
    location.origin +
    location.pathname +
    "#" +
    encodeURIComponent(JSON.stringify(value));
  if (url.length > 60000) return message("Use a JSON file for kits this large");
  copy(url);
}
$("link").onclick = () => share({ layers });
$("shareKit").onclick = () => share({ kit: current() });
const formats = [
  "SVG",
  "Static SVG",
  "PNG",
  "WebP",
  "ICO",
  "APNG",
  "PNG frames",
  "WebM",
  "Vector Lottie",
  "Lottie",
  "JSON",
  "HTML",
  "React",
  "Vue",
  "Blade",
  "Web Component",
];
optsFor($("format"), formats);
$("format").querySelector('[value="Lottie"]').textContent =
  "Lottie with PNG frames";
$("actionName").oninput = output;
function output() {
  const f = $("format").value;
  $("actionField").hidden = f !== "HTML";
  const sample = document.createElement("button");
  sample.type = "button";
  $("actionName").placeholder = catalog.get(layers[0].id).name;
  sample.setAttribute(
    "aria-label",
    $("actionName").value.trim() || $("actionName").placeholder,
  );
  const uid = exportId();
  const asset = render(layers, { uid, still: f === "Static SVG" });
  const perInstance = JSON.stringify(asset).split(uid).join('" + id + "');
  const newId = "const id='dots'+useId().replace(/[^a-zA-Z0-9_-]/g,'_')";
  const rasterized = [
    "PNG",
    "WebP",
    "ICO",
    "APNG",
    "PNG frames",
    "WebM",
    "Vector Lottie",
    "Lottie",
  ].includes(f);
  $("source").value =
    f === "JSON"
      ? JSON.stringify(layers, null, 2)
      : f === "HTML"
        ? sample.outerHTML.replace("</button>", () => asset + "</button>")
        : f === "React"
          ? "import {useId} from 'react'\nexport default function Icon(){" +
            newId +
            "\nreturn <span dangerouslySetInnerHTML={{__html:" +
            perInstance +
            "}} />}"
          : f === "Vue"
            ? "<script setup>import {useId} from 'vue'\n" +
              newId +
              "\nconst artwork=" +
              perInstance +
              '</script>\n<template><span v-html="artwork"/></template>'
            : f === "Web Component"
              ? '<script type="module" src="https://icons.dots.to/v0.2.0/dots.js"></script>\n<dots-icon layers=\'' +
                JSON.stringify(layers) +
                "'></dots-icon>"
              : asset;
  $("hint").textContent =
    f === "Vector Lottie"
      ? "Editable paths, strokes, fills and motion. Use flat colors without filters, masks, text or clipping effects."
      : f === "Lottie"
        ? "Lottie JSON with embedded raster frames. Keep your SVG or drawing JSON for editing."
        : f === "WebM"
          ? "Real-time recording on white. Keep this tab visible during export."
          : ["APNG", "PNG frames"].includes(f)
            ? "One automatic cycle, including delay. Up to 72 frames. Animated PNG plays once."
            : rasterized
              ? "Static transparent image. ICO embeds a 256 px PNG."
              : "Inline SVG supports interactive motion. Use unique IDs if repeating a composition.";
  $("source").hidden = $("copy").hidden = rasterized;
}
$("format").onchange = output;
$("copy").onclick = () => copy($("source").value);
$("download").onclick = () =>
  download(
    render(layers, { uid: exportId() }),
    art().id + ".svg",
    "image/svg+xml",
  );
$("export").onclick = async () => {
  const f = $("format").value;
  const ext =
    {
      "PNG frames": "zip",
      "Vector Lottie": "vector.lottie.json",
      Lottie: "lottie.json",
      "Static SVG": "svg",
      React: "jsx",
      Blade: "blade.php",
      "Web Component": "html",
    }[f] || f.toLowerCase();
  try {
    if (["APNG", "PNG frames", "WebM", "Vector Lottie", "Lottie"].includes(f)) {
      $("export").disabled = true;
      const source = render(
        layers.map((l) => ({
          ...l,
          options: { ...l.options, loops: 1, trigger: "auto" },
        })),
      );
      const blob = await sequence(
        source,
        layers[0].options.size,
        f === "APNG" ? false : f,
        layers.map((l) => catalog.get(l.id).name),
      );
      download(blob, art().id + "." + ext);
      return;
    }
    const image = render(layers, { still: true });
    const data =
      f === "ICO"
        ? await ico(image)
        : ["WebP", "PNG"].includes(f)
          ? await raster(image, layers[0].options.size, "image/" + ext)
          : $("source").value;
    download(data, art().id + "." + ext);
  } catch (e) {
    message(e.message);
  } finally {
    $("export").disabled = false;
  }
};
const sketch = $("sketch"),
  ctx = sketch.getContext("2d");
ctx.lineCap = ctx.lineJoin = "round";
ctx.lineWidth = 12;
$("wipe").onclick = () => {
  ctx.clearRect(0, 0, 192, 192);
  $("hits").replaceChildren();
};
sketch.onpointerdown = (e) => {
  sketch.setPointerCapture(e.pointerId);
  ctx.beginPath();
  ctx.moveTo(e.offsetX, e.offsetY);
};
sketch.onpointermove = (e) => {
  if (sketch.hasPointerCapture(e.pointerId)) {
    ctx.lineTo(e.offsetX, e.offsetY);
    ctx.stroke();
  }
};
$("sample").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    if (
      file.size > 8e6 ||
      !["image/png", "image/jpeg", "image/webp"].includes(file.type)
    )
      throw Error();
    const im = await createImageBitmap(file, {
      resizeWidth: 192,
      resizeHeight: 192,
    });
    $("wipe").click();
    ctx.drawImage(im, 0, 0);
    im.close();
  } catch {
    message("Choose a PNG, JPEG or WebP under 8 MB");
  }
};
$("match").onclick = async () => {
  if (
    !ctx.getImageData(0, 0, 192, 192).data.some((v, i) => i % 4 === 3 && v > 0)
  ) {
    $("hits").replaceChildren();
    return message("Sketch a shape or choose an image first");
  }
  $("match").disabled = true;
  try {
    picks(await similar(sketch, icons), $("hits"));
  } catch {
    message("Could not compare this image");
  } finally {
    $("match").disabled = false;
  }
};
let sharedKitLink = false;
function loadShare(initialLoad = false) {
  sharedKitLink = false;
  const localIndex = history.state?.kitIndex;
  if (!location.hash && Number.isInteger(localIndex) && kits[localIndex]) {
    selected = localIndex;
    layers = structuredClone(current()[0] ?? [make(initial, params)]);
    index = 0;
    tab("Kits");
    return;
  }
  try {
    const data = location.hash
      ? JSON.parse(decodeURIComponent(location.hash.slice(1)))
      : { layers: [make(initial, params)] };
    const kit = data.kit ? validateKit(data.kit) : null;
    const drawing = normalizeLayers(data.layers ?? kit?.[0]);
    if (!initialLoad) remember();
    layers = drawing;
    index = 0;
    sharedKitLink = !!kit;
    if (kit) selected = kits.push({ name: "Shared kit", items: kit }) - 1;
    tab(kit ? "Kits" : "Design");
  } catch {
    if (initialLoad) tab("Design");
    message("Invalid shared project");
  }
}
window.addEventListener("hashchange", () => loadShare());
loadShare(true);

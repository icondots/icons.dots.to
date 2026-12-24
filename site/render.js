import { families, styleOptions, hex, number } from "./design.js";
import { presets, local, universal, transitions } from "./motion.js";
import { decorate } from "./design.js";
export { families };
export { search } from "./search.js";
export const sizes = [12, 16, 20, 24, 32, 48, 64, 96, 128];
export const easings = ["ease-in-out", "ease-in", "ease-out", "linear"];
export const defaults = {
  family: "Line",
  detail: "Auto",
  size: 24,
  color: "#20201e",
  accent: "#ff602c",
  weight: 1.75,
  motion: "Still",
  speed: 800,
  delay: 0,
  loops: 1,
  direction: "normal",
  ease: "ease-in-out",
  trigger: "auto",
};
export const color = hex;
const choose = (a, b) => (a.includes(b) ? b : a[0]);
export function details(icon) {
  return [
    "Auto",
    ...(icon.fine || icon.micro || icon.flags & 1 ? ["Micro"] : []),
    "Standard",
    ...(icon.etch || icon.flags & 2 ? ["Detailed"] : []),
  ];
}
// Markup that leaves a page or process needs IDs that stay unique beside
// markup from another session. The sequential default only covers one.
export function exportId() {
  return (
    "dots" +
    Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("")
  );
}
function opticalLevel({ detail = "Auto", size = 24 }) {
  return detail === "Auto"
    ? size <= 16
      ? "Micro"
      : size >= 48
        ? "Detailed"
        : "Standard"
    : detail;
}
function lineParts(icon, level) {
  const d = [icon.line, level !== "Micro" && icon.fine]
    .filter(Boolean)
    .join(" ");
  const split = d.indexOf("M", 1);
  return split > 0 ? [d.slice(0, split), d.slice(split)] : [d];
}
export function layered(icon, options = {}) {
  if (icon.flags !== undefined)
    return !!(
      icon.flags & (opticalLevel(normalize(icon, options)) === "Micro" ? 8 : 4)
    );
  return (
    !!icon.body ||
    lineParts(icon, opticalLevel(normalize(icon, options))).length > 1
  );
}
export function motions(icon, family) {
  let x = ["Still", "Appear", "Fade", "Pulse", "Tint", ...universal];
  if (transitions[icon.id]) x.push(transitions[icon.id][0]);
  const custom = local[icon.id];
  if (custom && (family !== "Ink" || custom[1] !== "mark")) x.push(custom[0]);
  if (family === "Line") x.push("Draw", "Trace", "Erase", "March");
  if (["sync", "sun", "loader", "flower", "compass", "clock"].includes(icon.id))
    x.push("Spin", "Turn");
  if (
    [
      "bell",
      "alarm",
      "error",
      "warning",
      "key",
      "lock",
      "chat",
      "paw",
      "mail",
      "heart",
      "smile",
    ].includes(icon.id)
  )
    x.push("Shake");
  if (
    [
      "download",
      "upload",
      "arrow-up",
      "arrow-down",
      "box",
      "pin",
      "heart",
      "bolt",
      "plus",
      "bell",
      "cart",
      "bag",
      "star",
    ].includes(icon.id)
  )
    x.push("Bounce");
  if (icon.id === "menu") x.push("Close");
  return x;
}
export function normalize(icon, o = {}) {
  let family = choose(families, o.family);
  return {
    ...styleOptions(o),
    family,
    detail: choose(details(icon), o.detail),
    size: number(o.size, 12, 512, 24),
    weight: number(o.weight, 1, 2.25, 1.75),
    color: color(o.color, "currentColor"),
    accent: color(o.accent, "#ff602c"),
    motion: choose(motions(icon, family), o.motion),
    speed: number(o.speed, 120, 10000, 800),
    delay: number(o.delay, 0, 5000, 0),
    loops:
      o.loops === "infinite"
        ? "infinite"
        : Math.round(number(o.loops, 1, 20, 1)),
    ease: choose(easings, o.ease),
    direction: choose(["normal", "reverse", "alternate"], o.direction),
    trigger: choose(["auto", "hover", "press"], o.trigger),
  };
}
const frames = {
  ...presets,
  Appear: "from{opacity:0;transform:scale(.7)}",
  Fade: "50%{opacity:.15}",
  Pulse: "50%{transform:scale(.82)}",
  Tint: "50%{color:var(--dots-highlight)}",
  Draw: "from{stroke-dashoffset:1}",
  Spin: "to{transform:rotate(360deg)}",
  Turn: "50%{transform:rotate(35deg)}",
  Shake:
    "25%,75%{transform:scale(.92) rotate(-9deg)}50%{transform:scale(.92) rotate(9deg)}",
  Bounce: "35%{transform:translateY(-1px) scale(.91)}70%{transform:scaleY(.9)}",
  Close: 'to{d:path("M5 5H5L19 19M12 12H12L12 12M5 19H5L19 5")}',
};
const morphEnds = { Close: "M5 5H5L19 19M12 12H12L12 12M5 19H5L19 5" };
const morphNames = new Set(["Close"]);
for (const [name, , end] of Object.values(transitions)) {
  morphNames.add(name);
  morphEnds[name] = end;
  frames[name] = 'to{d:path("' + end + '")}';
}
function animation(o, part, segment = "") {
  if (o.motion === "Still") return "";
  let m = o.motion,
    name = "dots" + m,
    selector =
      "." + name + o.trigger + (morphNames.has(m) ? " .morph" + segment : "");
  // The gallery registers drawing-specific frames when their module arrives.
  let keyframes = frames[m] ?? presets[m];
  if (segment) {
    const end = morphEnds[m];
    const split = end.indexOf("M", 1);
    name += segment;
    keyframes =
      'to{d:path("' +
      (segment === "First" ? end.slice(0, split) : end.slice(split)) +
      '")}';
  }
  if (part) selector += " .piece-" + part;
  const base = selector;
  if (o.trigger !== "auto")
    selector =
      "svg" +
      (o.trigger === "hover"
        ? ":is(:hover,:focus-visible,.dots-hover,.dots-replay)"
        : ":is(:active,.dots-press,.dots-replay)") +
      " " +
      selector +
      ",:is(button,a)" +
      (o.trigger === "hover" ? ":is(:hover,:focus-visible)" : ":active") +
      " svg " +
      base;
  return (
    "<style>@keyframes " +
    name +
    "{" +
    keyframes +
    "}@media (prefers-reduced-motion:no-preference){" +
    selector +
    "{animation: " +
    name +
    " var(--dt) var(--de) var(--dl) var(--dn) var(--dd) " +
    (morphNames.has(m) ? "both" : "backwards") +
    "}}</style>"
  );
}
export function accessibility(text) {
  const label = String(text || "")
    .replace(/[\x00-\x1f]/g, " ")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
  return label ? 'role="img" aria-label="' + label + '"' : 'aria-hidden="true"';
}
export function svg(icon, options = {}) {
  const o = normalize(icon, options),
    { family, size, weight, motion } = o;
  const level = opticalLevel(o);
  const ink = family === "Ink",
    duo = ["Duet", "Pop", "Glass", "Blueprint"].includes(family),
    id = "d" + String(options.uid ?? ++svg.seq).replace(/[^a-zA-Z0-9_-]/g, "_");
  const width = ink
    ? icon.body
      ? 1.5
      : 2.7
    : family === "Soft"
      ? Math.min(weight * 1.45, 3)
      : ["Blueprint", "Sketch"].includes(family)
        ? weight * 0.74
        : weight;
  const part = local[icon.id]?.[0] === motion ? local[icon.id][1] : null;
  const primary = "var(--dots-primary," + o.color + ")",
    secondary = "var(--dots-secondary," + o.accent + ")";
  const stroke = family === "Pop" ? o.third : secondary;
  const detail = level === "Detailed" && icon.etch;
  // Pivoted marks move independently of fine structural details, such
  // as the page fold around a file's waveform or code symbol.
  const fixedDetail = part === "mark" && local[icon.id][3] && detail;
  const marks = [
    (level === "Micro" && icon.micro) || icon.mark,
    ink && icon.inset,
    !fixedDetail && detail,
  ]
    .filter(Boolean)
    .join(" ");
  const sourceParts = lineParts(icon, level);
  const morphStart =
    motion === "Close"
      ? "M3 6H3L21 6M3 12H3L21 12M3 18H3L21 18"
      : transitions[icon.id]?.[0] === motion
        ? transitions[icon.id][1]
        : null;
  const lines = morphStart || sourceParts.join(" ");
  const twoStrokes = duo && !icon.body && sourceParts.length > 1;
  const splitMorph = morphStart && twoStrokes;
  const draw = ["Draw", "Trace", "Erase"].includes(motion)
    ? ' pathLength="1" stroke-dasharray="1"'
    : motion === "March"
      ? ' stroke-dasharray="3 2"'
      : "";
  function path(d, attrs = "", role = "body") {
    if (!d) return "";
    const klass =
      morphNames.has(motion) && role === "line"
        ? ' class="morph"'
        : role === part
          ? ' class="piece-' +
            part +
            '" style="transform-origin:' +
            (local[icon.id][3] ?? "12px 12px") +
            '"'
          : "";
    return '<path d="' + d + '"' + attrs + draw + klass + "/>";
  }
  let inner = "";
  if (ink && marks) {
    inner =
      '<defs><mask id="' +
      id +
      '" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24"><rect width="24" height="24" fill="white" stroke="none"/>' +
      path(marks, ' stroke="black" stroke-width="1.65"', "mask") +
      "</mask></defs>";
  }
  inner += path(
    icon.body,
    ink
      ? ' fill="currentColor"' + (marks ? ' mask="url(#' + id + ')"' : "")
      : duo
        ? ' fill="' +
          secondary +
          '" fill-opacity="' +
          (family === "Pop" ? ".7" : family === "Glass" ? ".18" : ".32") +
          '"'
        : "",
  );
  // A body carries its markings. Ink cutouts already follow the body
  // through its mask and must not be transformed a second time.
  if (!ink)
    inner += path(
      marks,
      duo ? ' stroke="' + stroke + '"' : "",
      part === "body" ? "body" : "mark",
    );
  if (fixedDetail)
    inner += path(fixedDetail, duo ? ' stroke="' + stroke + '"' : "", "etch");
  if (!ink && icon.inset) inner += path(icon.inset, "", "inset");
  const accentStroke = ' stroke="' + secondary + '"';
  if (part === "line" && local[icon.id][3] && icon.fine) {
    // Pivot-based line effects move the primary detail only. Auxiliary
    // geometry (handles, levers, etc.) stays fixed at larger optical sizes.
    const attrs = duo && icon.body ? ' stroke="' + stroke + '"' : "";
    if (twoStrokes) {
      // Split only the animated geometry. A separate fine path keeps
      // the same accent as the remaining subpaths in the static drawing.
      const [first, rest] = lineParts(icon, "Micro");
      inner += path(first, "", "line") + path(rest, accentStroke, "line");
    } else inner += path(icon.line, attrs, "line");
    if (level !== "Micro")
      inner += path(icon.fine, twoStrokes ? accentStroke : attrs, "fine");
  } else if (part === "arrow") {
    const [shaft, head, tray] = lines.match(/M[^M]+/g);
    const attrs = twoStrokes ? accentStroke : "";
    inner +=
      path(shaft, "", "arrow") +
      path(head, attrs, "arrow") +
      path(tray, attrs, "tray");
  } else if (splitMorph) {
    const split = morphStart.indexOf("M", 1);
    inner +=
      path(morphStart.slice(0, split), ' class="morphFirst"') +
      path(morphStart.slice(split), ' class="morphRest"' + accentStroke);
  } else if (twoStrokes && !morphStart) {
    inner +=
      path(sourceParts[0], "", "line") +
      path(sourceParts[1], accentStroke, "line");
  } else
    inner += path(
      lines,
      duo && icon.body ? ' stroke="' + stroke + '"' : "",
      "line",
    );
  if (
    Object.keys(styleOptions({})).some((k) => o[k] !== plain[k]) ||
    icon.action ||
    !["Line", "Ink", "Duet"].includes(family)
  )
    inner = decorate(inner, o, id, icon, primary, secondary);
  const access = accessibility(options.label);
  const anim =
    motion === "Still"
      ? ""
      : ' class="dots' +
        motion +
        o.trigger +
        '" style="transform-origin:12px 12px;--dt:' +
        o.speed +
        "ms;--de:" +
        o.ease +
        ";--dl:" +
        o.delay +
        "ms;--dn:" +
        o.loops +
        ";--dd:" +
        o.direction +
        ";--dots-highlight:" +
        secondary +
        '"';
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' +
    width +
    '" stroke-linecap="' +
    (o.cap === "Default" ? (family === "Sharp" ? "square" : "round") : o.cap) +
    '" stroke-linejoin="' +
    (o.join === "Default" ? (family === "Sharp" ? "miter" : "round") : o.join) +
    '" stroke-miterlimit="2" ' +
    access +
    ">" +
    (splitMorph
      ? animation(o, part, "First") + animation(o, part, "Rest")
      : animation(o, part)) +
    '<g style="color:' +
    primary +
    '"><g' +
    anim +
    ">" +
    inner +
    "</g></g></svg>"
  );
}
svg.seq = 0;
const plain = styleOptions({});

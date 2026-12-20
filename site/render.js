export const families = ["Line", "Ink", "Duet"];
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
export const color = (x, f) =>
  /^#[0-9a-f]{6}$/i.test(x) || x === "currentColor" ? x : f;
const clamp = (v, min, max, f) =>
  Number.isFinite(+v) ? Math.min(max, Math.max(min, +v)) : f;
const choose = (a, b) => (a.includes(b) ? b : a[0]);
export function details(icon) {
  return [
    "Auto",
    ...(icon.fine || icon.micro ? ["Micro"] : []),
    "Standard",
    ...(icon.etch ? ["Detailed"] : []),
  ];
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
  return (
    !!icon.body ||
    lineParts(icon, opticalLevel(normalize(icon, options))).length > 1
  );
}
export function motions(icon, family) {
  let x = ["Still", "Appear", "Fade", "Pulse", "Tint"];
  if (family === "Line") x.push("Draw");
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
    family,
    detail: choose(details(icon), o.detail),
    size: clamp(o.size, 12, 512, 24),
    weight: clamp(o.weight, 1, 2.25, 1.75),
    color: color(o.color, "currentColor"),
    accent: color(o.accent, "#ff602c"),
    motion: choose(motions(icon, family), o.motion),
    speed: clamp(o.speed, 120, 10000, 800),
    delay: clamp(o.delay, 0, 5000, 0),
    loops:
      o.loops === "infinite"
        ? "infinite"
        : Math.round(clamp(o.loops, 1, 20, 1)),
    ease: choose(easings, o.ease),
    direction: choose(["normal", "reverse", "alternate"], o.direction),
    trigger: choose(["auto", "hover", "press"], o.trigger),
  };
}
const frames = {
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
function animation(o) {
  if (o.motion === "Still") return "";
  let m = o.motion,
    name = "dots" + m,
    selector = "." + name + o.trigger + (m === "Close" ? " path" : "");
  const base = selector;
  if (o.trigger !== "auto")
    selector =
      "svg" +
      (o.trigger === "hover" ? ":is(:hover,:focus-visible)" : ":active") +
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
    frames[m] +
    "}@media (prefers-reduced-motion:no-preference){" +
    selector +
    "{animation: " +
    name +
    " var(--dt) var(--de) var(--dl) var(--dn) var(--dd) " +
    (m === "Close" ? "both" : "backwards") +
    "}}</style>"
  );
}
export function svg(icon, options = {}) {
  const o = normalize(icon, options),
    { family, size, weight, motion } = o;
  const level = opticalLevel(o);
  const ink = family === "Ink",
    duo = family === "Duet",
    id = "d" + String(options.uid ?? ++svg.seq).replace(/[^a-zA-Z0-9_-]/g, "_");
  const width = ink ? (icon.body ? 1.5 : 2.7) : weight;
  const primary = "var(--dots-primary," + o.color + ")",
    secondary = "var(--dots-secondary," + o.accent + ")";
  const marks = [
    (level === "Micro" && icon.micro) || icon.mark,
    level === "Detailed" && icon.etch,
  ]
    .filter(Boolean)
    .join(" ");
  const parts = lineParts(icon, level);
  const lines = duo && !icon.body && parts.length > 1 ? parts : parts.join(" ");
  const draw = motion === "Draw" ? ' pathLength="1" stroke-dasharray="1"' : "";
  const path = (d, attrs = "") =>
    d ? '<path d="' + d + '"' + attrs + draw + "/>" : "";
  let inner = "";
  if (ink && marks) {
    inner =
      '<defs><mask id="' +
      id +
      '" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24"><rect width="24" height="24" fill="white" stroke="none"/>' +
      path(marks, ' stroke="black" stroke-width="1.65"') +
      "</mask></defs>";
  }
  inner += path(
    icon.body,
    ink
      ? ' fill="currentColor"' + (marks ? ' mask="url(#' + id + ')"' : "")
      : duo
        ? ' fill="' + secondary + '" fill-opacity=".32"'
        : "",
  );
  if (!ink) inner += path(marks, duo ? ' stroke="' + secondary + '"' : "");
  if (Array.isArray(lines) && motion !== "Close")
    inner += path(lines[0]) + path(lines[1], ' stroke="' + secondary + '"');
  else
    inner += path(
      motion === "Close" ? "M3 6H3L21 6M3 12H3L21 12M3 18H3L21 18" : lines,
      duo && icon.body ? ' stroke="' + secondary + '"' : "",
    );
  const label = String(options.label || "")
    .replace(/[\x00-\x1f]/g, " ")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
  const access = label
    ? 'role="img" aria-label="' + label + '"'
    : 'aria-hidden="true"';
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
    '" stroke-linecap="round" stroke-linejoin="round" ' +
    access +
    ">" +
    animation(o) +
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
export function search(icons, q) {
  const terms = q
    .toLowerCase()
    .trim()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  return icons.filter((x) => terms.every((t) => x.keywords.includes(t)));
}

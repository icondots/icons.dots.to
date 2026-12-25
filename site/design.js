export const families = [
  "Line",
  "Ink",
  "Duet",
  "Soft",
  "Sharp",
  "Pop",
  "Depth",
  "Sticker",
  "Sketch",
  "Blueprint",
  "Isometric",
  "Glass",
];
export const one = (a, x) => (a.includes(x) ? x : a[0]);
// Blank fields and null must fall back like any other unsupported value.
// Number() would turn both into 0 and clamp them to the minimum.
export const number = (x, l, h, d) =>
  (typeof x === "number" || (typeof x === "string" && x.trim())) &&
  Number.isFinite(+x)
    ? Math.min(h, Math.max(l, +x))
    : d;
export const hex = (x, d) =>
  typeof x === "string" && (/^#[0-9a-f]{6}$/i.test(x) || x === "currentColor")
    ? x
    : d;
export function styleOptions(o) {
  return {
    third: hex(o.third, "#ef4e82"),
    paper: hex(o.paper, "#fff0dd"),
    tile: one(["None", "Circle", "Square", "Squircle", "Diamond"], o.tile),
    radius: number(o.radius, 0, 12, 5),
    paint: one(["Flat", "Linear", "Radial"], o.paint),
    finish: one(["Plain", "Shadow", "Glow"], o.finish),
    pattern: one(["Solid", "Dashed", "Dotted"], o.pattern),
    cap: one(["Default", "round", "butt", "square"], o.cap),
    join: one(["Default", "round", "bevel", "miter"], o.join),
    alpha: number(o.alpha, 10, 100, 100),
    rotation: number(o.rotation, -180, 180, 0),
    mirror: one(["None", "Horizontal", "Vertical", "Both"], o.mirror),
    padding: number(o.padding, 0, 8, 0),
    badge: /^[a-zA-Z0-9+!?-]{1,3}$/.test(o.badge ?? "") ? String(o.badge) : "",
    corner: one(["NE", "SE", "SW", "NW"], o.corner),
    indicator: one(
      [
        "None",
        "Online",
        "Offline",
        "Verified",
        "Error",
        "Disabled",
        "Progress",
      ],
      o.indicator,
    ),
    value: number(o.value, 0, 100, 75),
  };
}
const glyphs = {
  add: "M-3 0H3M0 -3V3",
  remove: "M-3 0H3",
  check: "M-3 0L-1 2L3 -2",
  warning: "M0 -3V0M0 3H.1",
  lock: "M-3 0H3V3H-3ZM-2 0V-1A2 2 0 0 1 2 -1V0",
  search: "M-3 -1a2.3 2.3 0 1 1 4.6 0a2.3 2.3 0 1 1 -4.6 0M1 1L3 3",
  download: "M0 -3V3M-3 0L0 3L3 0",
  upload: "M0 3V-3M-3 0L0 -3L3 0",
  edit: "M-3 1L1 -3L3 -1L-1 3H-3Z",
  heart: "M0 3C-7 -1 -2 -5 0 -2C2 -5 7 -1 0 3Z",
  clock: "M-3.4 0a3.4 3.4 0 1 1 6.8 0a3.4 3.4 0 1 1 -6.8 0M0 -1V0H1",
  share: "M-2 2Q-2 0 0 0H3M1 -2L3 0L1 2",
};
export function decorate(inner, o, id, icon, primary, second) {
  const {
    family: f,
    third,
    tile,
    paper,
    rotation,
    mirror,
    finish,
    pattern,
    indicator,
    corner,
    badge,
  } = o;
  let defs = "",
    under = "",
    over = "",
    pen = "",
    style = "";
  const hasAction = Object.hasOwn(glyphs, icon.action);
  const matrix = {
    Isometric:
      "translate(12 12) matrix(.49 .29 -.49 .29 0 0) translate(-12 -12)",
  };
  const circle = (x, y, r, fill) =>
    '<circle cx="' +
    x +
    '" cy="' +
    y +
    '" r="' +
    r +
    '" stroke="none" fill="' +
    fill +
    '"/>';
  const tileAttrs =
    tile === "Diamond"
      ? 'x="4" y="4" width="16" height="16" rx="2" transform="rotate(45 12 12)"'
      : 'x=".25" y=".25" width="23.5" height="23.5" rx="' +
        (tile === "Square" ? 0 : o.radius) +
        '"';
  if (tile !== "None")
    under =
      tile === "Circle"
        ? circle(12, 12, 12, paper)
        : "<rect " + tileAttrs + ' fill="' + paper + '" stroke="none"/>';
  if (f === "Blueprint") {
    under +=
      '<path d="M4.3 4H19.7M4.3 20H19.7M4 4.3V19.7M20 4.3V19.7M2 12H22M12 2V22" stroke="' +
      second +
      '" opacity=".65" stroke-width=".5" stroke-dasharray="1 1"/>';
  }
  if (o.paint !== "Flat" || f === "Glass") {
    const tag = o.paint === "Radial" ? "radialGradient" : "linearGradient";
    defs +=
      "<" +
      tag +
      ' id="' +
      id +
      'grad" ' +
      'gradientUnits="userSpaceOnUse" ' +
      (tag === "linearGradient"
        ? 'x2="24" y2="24"'
        : 'cx="12" cy="12" r="12"') +
      '><stop stop-color="' +
      primary +
      '"/><stop offset="1" stop-color="' +
      second +
      '"/></' +
      tag +
      ">";
    pen = ' stroke="url(#' + id + 'grad)"';
  }
  if (pattern !== "Solid" && o.motion !== "Draw")
    pen +=
      ' stroke-dasharray="' + (pattern === "Dashed" ? "3 2" : ".1 3") + '"';
  if (finish !== "Plain")
    style +=
      "filter:drop-shadow(" +
      (finish === "Glow" ? "0 0 1px " : "0 1px .7px ") +
      third +
      ");";
  if (f === "Sketch") {
    defs +=
      '<filter id="' +
      id +
      'rough" filterUnits="userSpaceOnUse" x="-4" y="-4" width="32" height="32"><feTurbulence type="fractalNoise" baseFrequency=".26" numOctaves="2" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.55"/></filter>';
    pen += ' filter="url(#' + id + 'rough)"';
  }
  const hasBadge =
    !!badge || ["Online", "Offline", "Verified", "Error"].includes(indicator);
  const x = corner.endsWith("E") ? 19 : 5,
    y = corner.startsWith("N") ? 5 : 19;
  if (hasBadge) {
    const fill =
      {
        Online: "#158850",
        Offline: "#74777f",
        Verified: "#2563eb",
        Error: "#d32124",
      }[indicator] || third;
    over += circle(x, y, 5, fill);
    if (badge)
      over +=
        '<text x="' +
        x +
        '" y="' +
        (y + 0.2) +
        '" font-size="' +
        (badge.length === 3 ? 4 : 5.7) +
        '" text-anchor="middle" dominant-baseline="central" fill="#fff" stroke="none" font-family="sans-serif" font-weight="700">' +
        badge +
        "</text>";
    else if (indicator === "Verified" || indicator === "Error")
      over +=
        '<path transform="translate(' +
        x +
        " " +
        y +
        ')" d="' +
        glyphs[indicator === "Verified" ? "check" : "warning"] +
        '" stroke="white" stroke-width="1.4"/>';
  }
  if (indicator === "Disabled")
    over += '<path stroke="' + third + '" d="M3 3L21 21"/>';
  if (indicator === "Progress")
    over +=
      '<circle cx="12" cy="12" r="11" stroke="' +
      third +
      '" stroke-width="1.5" transform="rotate(-90 12 12)" pathLength="100" stroke-dasharray="' +
      o.value +
      ' 100"/>';
  if (hasAction) {
    inner =
      '<g transform="translate(.2 .2) scale(.74)">' +
      inner +
      '</g><g transform="translate(18 18)" stroke="' +
      (["Line", "Sharp", "Ink", "Soft"].includes(f) ? "currentColor" : second) +
      '" stroke-width="1.7" stroke-linecap="round"><path d="' +
      glyphs[icon.action] +
      '"/></g>';
  }
  const rot = ((rotation % 90) * Math.PI) / 180;
  const scale =
    ((1 - o.padding / 12) *
      Math.min(
        tile === "None" ? 1 : 0.68,
        indicator === "Progress" ? 0.64 : 1,
        hasBadge ? 0.78 : 1,
        finish === "Plain" ? 1 : 0.78,
        ["Depth", "Sticker", "Sketch", "Glass"].includes(f) ? 0.85 : 1,
      )) /
    (Math.abs(Math.cos(rot)) + Math.abs(Math.sin(rot)));
  let transform =
    scale === 1 && !rotation && mirror === "None"
      ? ""
      : ' transform="translate(12 12) rotate(' +
        rotation +
        ") scale(" +
        scale * (["Horizontal", "Both"].includes(mirror) ? -1 : 1) +
        " " +
        scale * (["Vertical", "Both"].includes(mirror) ? -1 : 1) +
        ') translate(-12 -12)"';
  let shadow = "";
  if (["Sticker", "Depth", "Isometric"].includes(f)) {
    const silhouette = inner
      .replace(/ (stroke|fill)="[^"]*"/g, "")
      .replace(/<defs>.*?<\/defs>/g, "");
    shadow =
      '<g transform="translate(0 ' +
      (f === "Sticker" ? 0 : f === "Depth" ? 1.7 : 3) +
      ')" stroke="' +
      (f === "Sticker" ? paper : second) +
      '" stroke-width="' +
      (f === "Sticker" ? 5 : 2) +
      '" opacity="' +
      (f === "Sticker" ? 1 : 0.64) +
      '">' +
      silhouette +
      "</g>";
  }
  const art = "<g" + pen + ">" + inner + "</g>";
  const drawing = matrix[f]
    ? '<g transform="' + matrix[f] + '">' + art + "</g>"
    : art;
  if (matrix[f])
    shadow =
      '<g transform="translate(0 2) ' +
      matrix[f] +
      '">' +
      shadow.replace("translate(0 3)", "translate(0 0)") +
      "</g>";
  return (
    (defs ? "<defs>" + defs + "</defs>" : "") +
    under +
    "<g" +
    transform +
    ' style="opacity:' +
    o.alpha / 100 +
    ";" +
    style +
    '">' +
    shadow +
    drawing +
    "</g>" +
    over
  );
}

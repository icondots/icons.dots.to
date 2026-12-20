import svgpath from "svgpath";

// Convert SVG subpaths to editable cubic Beziers. Lottie control points
// are offsets from the surrounding vertices, including the closing edge.
const fixed = (k) => ({ a: 0, k });
const round = (n) => Math.round(n * 1e5) / 1e5;
const relative = (x, y, [a, b], ratio = 1) => [
  round((x - a) * ratio),
  round((y - b) * ratio),
];
function curves(d) {
  const commands = svgpath(d).abs().unshort().unarc();
  if (commands.err) throw Error(commands.err);
  const paths = [];
  let p;
  for (const [type, x, y, a, b, c, e] of commands.segments) {
    if (type === "M") {
      p = { v: [[x, y]], i: [[0, 0]], o: [[0, 0]], c: false };
      paths.push(p);
      continue;
    }
    const last = p.v.at(-1);
    if (type === "Z") {
      p.c = true;
      if (p.v.length > 1 && last[0] === p.v[0][0] && last[1] === p.v[0][1]) {
        p.v.pop();
        p.o.pop();
        p.i[0] = p.i.pop();
      }
      continue;
    }
    let next = [x, y],
      incoming = [0, 0];
    if (type === "H") next = [x, last[1]];
    else if (type === "V") next = [last[0], x];
    else if (type === "Q" || type === "C") {
      const quad = type === "Q";
      next = quad ? [a, b] : [c, e];
      p.o[p.o.length - 1] = relative(x, y, last, quad ? 2 / 3 : 1);
      incoming = quad ? relative(x, y, next, 2 / 3) : relative(a, b, next);
    } else if (type !== "L") throw Error("Unsupported path command " + type);
    p.v.push(next.map(round));
    p.o.push([0, 0]);
    p.i.push(incoming);
  }
  return paths;
}
function geometry(node, style) {
  if (node.localName === "path") {
    const d = style.getPropertyValue("d").match(/^path\(["'](.*)["']\)$/)?.[1];
    if (!d && node.getAttribute("class")?.startsWith("morph"))
      unsupported("path morphing in this browser");
    return d || node.getAttribute("d");
  }
  const value = (name) => node[name].baseVal.value;
  if (node.localName === "circle") {
    const x = value("cx"),
      y = value("cy"),
      r = value("r");
    return (
      "M" +
      (x + r) +
      " " +
      y +
      "a" +
      r +
      " " +
      r +
      " 0 1 1 " +
      -2 * r +
      " 0a" +
      r +
      " " +
      r +
      " 0 1 1 " +
      r * 2 +
      " 0Z"
    );
  }
  const x = value("x"),
    y = value("y"),
    w = value("width"),
    h = value("height");
  const r = Math.min(w / 2, h / 2, value("rx"));
  const arc = (a, b) => (r ? "a" + r + " " + r + " 0 0 1 " + a + " " + b : "");
  return (
    "M" +
    (x + r) +
    " " +
    y +
    "h" +
    (w - 2 * r) +
    arc(r, r) +
    "v" +
    (h - 2 * r) +
    arc(-r, r) +
    "h" +
    (2 * r - w) +
    arc(-r, -r) +
    "v" +
    (2 * r - h) +
    arc(r, -r) +
    "Z"
  );
}
function unsupported(effect) {
  throw Error(
    "Vector Lottie cannot export " +
      effect +
      ". Remove it or choose Lottie with PNG frames.",
  );
}
function rgb(value) {
  if (!value.startsWith("rgb(")) unsupported("gradients or non-RGB paint");
  return value
    .match(/[\d.]+/g)
    .map((v) => +v / 255)
    .concat(1);
}
// Collapse constant properties, keeping a single editable path per contour.
// Sampled CSS easing is already baked into the keyframe values.
function property(values, times) {
  const first = JSON.stringify(values[0]);
  if (values.every((v) => JSON.stringify(v) === first)) return fixed(values[0]);
  return {
    a: 1,
    k: values.map((v, i) => ({
      t: times[i],
      s: Array.isArray(v) ? v : [v],
      ...(i < times.length - 1
        ? { i: { x: 0.667, y: 0.667 }, o: { x: 0.333, y: 0.333 } }
        : {}),
    })),
  };
}
function transform(style) {
  const m =
    style.transform === "none"
      ? new DOMMatrix()
      : new DOMMatrix(style.transform);
  const [x, y] = style.transformOrigin.split(" ").map(parseFloat);
  // Interpolate horizontal flips through a zero scale, without introducing
  // a half-turn at the frame where the matrix changes orientation.
  const horizontal = m.a < 0 && !m.b && !m.c && m.d >= 0;
  const sx = horizontal ? m.a : Math.hypot(m.a, m.b);
  const sy = sx ? (m.a * m.d - m.b * m.c) / sx : Math.hypot(m.c, m.d);
  const rotation = horizontal
    ? 0
    : sx
      ? Math.atan2(m.b, m.a)
      : Math.atan2(-m.c, m.d);
  const skew = sx && sy ? -Math.atan((m.a * m.c + m.b * m.d) / (sx * sy)) : 0;
  return {
    a: [x, y],
    p: [x + m.e, y + m.f].map(round),
    r: round((rotation * 180) / Math.PI),
    s: [100 * sx, 100 * sy].map(round),
    sk: round((skew * 180) / Math.PI),
    o: +style.opacity * 100,
  };
}
function snapshot(node) {
  const style = getComputedStyle(node);
  if (style.filter !== "none") unsupported("filters, shadows or glow");
  if (style.clipPath !== "none") unsupported("clip effects");
  if (node.hasAttribute("mask")) unsupported("Ink cutout masks");
  const state = transform(style);
  if (node.localName === "g" || node.localName === "svg") return state;
  state.d = geometry(node, style);
  if (style.stroke !== "none") state.stroke = rgb(style.stroke);
  if (style.fill !== "none") state.fill = rgb(style.fill);
  if (style.strokeDasharray !== "none") {
    const unit = node.pathLength.baseVal;
    const scale = unit ? node.getTotalLength() / unit : 1;
    state.dash = style.strokeDasharray
      .split(",")
      .map((d) => round(parseFloat(d) * scale));
    state.offset = round(parseFloat(style.strokeDashoffset) * scale);
  }
  return state;
}
function group(node, states, times) {
  const frames = states.get(node);
  const track = (name) =>
    property(
      frames.map((f) => f[name]),
      times,
    );
  const first = frames[0],
    style = getComputedStyle(node);
  const items = [];
  if (first.d) {
    const paths = new Map();
    const shapes = frames.map(({ d }) => {
      if (!paths.has(d)) paths.set(d, curves(d));
      return paths.get(d);
    });
    shapes[0].forEach((_, i) =>
      items.push({
        ty: "sh",
        nm: "Contour " + (i + 1),
        ks: property(
          shapes.map((s) => s[i]),
          times,
        ),
      }),
    );
    if (first.stroke) {
      const stroke = {
        ty: "st",
        nm: "Stroke",
        c: track("stroke"),
        w: fixed(parseFloat(style.strokeWidth)),
        lc: 1 + ["butt", "round", "square"].indexOf(style.strokeLinecap),
        lj: 1 + ["miter", "round", "bevel"].indexOf(style.strokeLinejoin),
        ml: +style.strokeMiterlimit,
        o: fixed(100 * style.strokeOpacity),
      };
      if (first.dash) {
        const [dash, gap = dash] = first.dash;
        stroke.d = [
          { n: "d", v: fixed(dash) },
          { n: "g", v: fixed(gap) },
          { n: "o", v: track("offset") },
        ];
      }
      items.push(stroke);
    }
    if (first.fill)
      items.push({
        ty: "fl",
        nm: "Fill",
        c: track("fill"),
        o: fixed(100 * style.fillOpacity),
        r: 1,
      });
  } else {
    for (const child of [...node.children].reverse())
      if (states.has(child)) items.push(group(child, states, times));
  }
  // CSS matrices wrap rotations at 180 degrees. Unwrap before interpolation.
  for (let i = 1; i < frames.length; i++) {
    const prev = frames[i - 1].r;
    while (frames[i].r - prev > 180) frames[i].r -= 360;
    while (frames[i].r - prev < -180) frames[i].r += 360;
  }
  items.push({
    ty: "tr",
    a: track("a"),
    p: track("p"),
    s: track("s"),
    r: track("r"),
    o: track("o"),
    sk: track("sk"),
    sa: fixed(0),
  });
  return {
    ty: "gr",
    nm: node.getAttribute("class") || node.localName,
    it: items,
  };
}
// Give each layer its own timeline. Short gestures retain their extrema
// even when another layer is delayed or runs for several seconds.
function layerShape(root, animations, fr) {
  const local = animations.filter((a) => root.contains(a.effect.target));
  const samples = new Set([0]);
  for (const { effect } of local) {
    const { delay, duration, direction } = effect.getTiming();
    const steps = Math.max(
      12,
      Math.min(120, 4 * Math.ceil((duration * fr) / 4000)),
    );
    for (let i = 0; i <= steps; i++)
      samples.add(round(delay + (i * duration) / steps));
    for (const { computedOffset } of effect.getKeyframes()) {
      const at = direction === "reverse" ? 1 - computedOffset : computedOffset;
      samples.add(round(delay + duration * at));
    }
  }
  const timeline = [...samples].sort((a, b) => a - b);
  const nodes = [
    root,
    ...root.querySelectorAll("svg,g,path,rect,circle"),
  ].filter((n) => !n.closest("defs"));
  const states = new Map(nodes.map((n) => [n, []]));
  for (const time of timeline) {
    for (const animation of local) animation.currentTime = time;
    for (const [node, frames] of states) frames.push(snapshot(node));
  }
  return group(
    root,
    states,
    timeline.map((t) => (t * fr) / 1000),
  );
}
// Nested SVG viewports clip in local coordinates before layer composition.
function viewport(root) {
  if (root.localName === "svg") return {};
  const matrix = new DOMMatrix(getComputedStyle(root).transform);
  const vertices = [
    [0, 0],
    [24, 0],
    [24, 24],
    [0, 24],
  ].map(([x, y]) => {
    const point = matrix.transformPoint({ x, y });
    return [point.x, point.y];
  });
  const zero = vertices.map(() => [0, 0]);
  return {
    hasMask: true,
    masksProperties: [
      {
        mode: "a",
        inv: false,
        nm: "Layer bounds",
        o: fixed(100),
        x: fixed(0),
        pt: fixed({ c: true, v: vertices, i: zero, o: zero }),
      },
    ],
  };
}
export function vector(svg, animations, duration, size, labels = []) {
  if (svg.querySelector("text")) unsupported("text badges");
  const roots = svg.querySelector("svg") ? [...svg.children] : [svg];
  const fr = 60,
    op = Math.ceil((duration * fr) / 1000) + 1;
  const layers = roots
    .map((root, i) => ({
      ty: 4,
      nm: labels[i] || "Icon " + (i + 1),
      ind: i + 1,
      ip: 0,
      op,
      st: 0,
      sr: 1,
      ddd: 0,
      ks: {
        p: fixed([0, 0, 0]),
        a: fixed([0, 0, 0]),
        s: fixed([(size / 24) * 100, (size / 24) * 100, 100]),
        r: fixed(0),
        o: fixed(100),
      },
      ...viewport(root),
      shapes: [layerShape(root, animations, fr)],
    }))
    .reverse();
  return new Blob(
    [
      JSON.stringify({
        v: "5.12.2",
        nm: "Dots Icons",
        fr,
        ip: 0,
        op,
        w: size,
        h: size,
        ddd: 0,
        assets: [],
        layers,
      }),
    ],
    { type: "application/json" },
  );
}

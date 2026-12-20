import { zipSync } from "./zip.js";
import { raster } from "./export.js";

// Sample the actual browser animation at a deterministic series of times.
export async function sequence(source, res, asArchive, labels) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches)
    throw Error("Motion is disabled by your system preference");
  const holder = document.createElement("div");
  holder.style.cssText =
    "position:fixed;left:-2000px;top:0;pointer-events:none";
  const root = holder.attachShadow({ mode: "open" });
  root.innerHTML = source;
  document.body.append(holder);
  try {
    const animations = root.getAnimations();
    if (!animations.length) throw Error("Select a motion preset first");
    // Include each start, midpoint and endpoint. A long initial delay gets one
    // held frame, preserving samples for even the shortest layer.
    const times = new Set([0]);
    let duration = 0,
      start = Infinity;
    for (const animation of animations) {
      animation.pause();
      const t = animation.effect.getTiming(),
        end = t.delay + Number(t.duration);
      start = Math.min(start, t.delay);
      duration = Math.max(duration, end);
      times
        .add(t.delay)
        .add((t.delay + end) / 2)
        .add(end);
      // Preserve the actual endpoint even for reverse playback.
      animation.effect.updateTiming({ fill: "both" });
    }
    if (asArchive === "Vector Lottie") {
      const { vector } = await import("./vector.js");
      return vector(root.firstElementChild, animations, duration, res, labels);
    }
    const count = Math.max(
      6,
      Math.min(72 - times.size + 2, Math.ceil((duration - start) * 0.024)),
    );
    for (let i = 1; i < count - 1; i++)
      times.add(start + (i * (duration - start)) / (count - 1));
    const timeline = [...times].sort((a, b) => a - b);
    const frames = [];
    for (const time of timeline) {
      animations.forEach((a) => {
        a.currentTime = time;
      });
      const original = root.firstElementChild,
        copy = original.cloneNode(true);
      // Resolve inherited currentColor consistently for whole and part motion.
      copy.style.color = getComputedStyle(original).color;
      const nodes = [...original.querySelectorAll("*")],
        clones = copy.querySelectorAll("*");
      for (const element of new Set(animations.map((a) => a.effect.target))) {
        const target = clones[nodes.indexOf(element)],
          style = getComputedStyle(element);
        for (const prop of [
          "transform",
          "transform-origin",
          "opacity",
          "filter",
          "stroke-dashoffset",
          "color",
          "clip-path",
          "d",
        ]) {
          const v = style.getPropertyValue(prop);
          if (v) target.style.setProperty(prop, v);
        }
      }
      copy.querySelectorAll("style").forEach((el) => el.remove());
      frames.push(
        new Uint8Array(await (await raster(copy.outerHTML, res)).arrayBuffer()),
      );
    }
    if (asArchive === "Lottie") return lottie(frames, timeline, res);
    if (asArchive === "WebM") return await video(frames, timeline, res);
    if (asArchive)
      return zipSync(
        Object.fromEntries(
          frames.map((frame, i) => [
            "frame-" + String(i).padStart(3, "0") + ".png",
            frame,
          ]),
        ),
        { level: 0 },
      );
    return animate(frames, timeline);
  } finally {
    holder.remove();
  }
}
function uint(n) {
  const data = new Uint8Array(4);
  new DataView(data.buffer).setUint32(0, n);
  return data;
}
function chunk(type, ...payload) {
  const size = payload.reduce((s, p) => s + p.length, 0),
    out = new Uint8Array(size + 12);
  out.set(uint(size));
  out.set(new TextEncoder().encode(type), 4);
  let offset = 8,
    crc = 0xffffffff;
  for (const p of payload) {
    out.set(p, offset);
    offset += p.length;
  }
  for (const b of out.subarray(4, offset)) {
    crc ^= b;
    for (let bit = 0; bit < 8; bit++)
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  out.set(uint(~crc), offset);
  return out;
}
function animate(frames, timeline) {
  const first = frames[0],
    parts = [first.slice(0, 33), chunk("acTL", uint(frames.length), uint(1))];
  let sequence = 0;
  frames.forEach((frame, index) => {
    const view = new DataView(frame.buffer);
    parts.push(
      chunk(
        "fcTL",
        uint(sequence++),
        first.slice(16, 24),
        uint(0),
        uint(0),
        uint(
          Math.max(
            1,
            Math.round(
              (timeline[index + 1] ?? timeline[index] + 1) - timeline[index],
            ),
          ),
        ).slice(2),
        uint(1000).slice(2),
        new Uint8Array([0, 0]),
      ),
    );
    for (let off = 33; off < frame.length;) {
      const length = view.getUint32(off);
      if (view.getUint32(off + 4) === 0x49444154) {
        const data = frame.slice(off + 8, off + 8 + length);
        parts.push(
          index === 0
            ? chunk("IDAT", data)
            : chunk("fdAT", uint(sequence++), data),
        );
      }
      off += 12 + length;
    }
  });
  parts.push(chunk("IEND"));
  return new Blob(parts, { type: "image/apng" });
}

// Lottie image layers keep browser-specific SVG effects without claiming editable paths.
function lottie(frames, timeline, res) {
  const property = (k) => ({ a: 0, k });
  const assets = frames.map((data, i) => {
    let s = "";
    for (let j = 0; j < data.length; j += 8192)
      s += String.fromCharCode(...data.subarray(j, j + 8192));
    return {
      id: "image_" + i,
      w: res,
      h: res,
      e: 1,
      u: "",
      p: "data:image/png;base64," + btoa(s),
    };
  });
  const layers = assets.map(({ id }, i) => ({
    ty: 2,
    ind: i + 1,
    nm: "Frame " + i,
    refId: id,
    ddd: 0,
    sr: 1,
    ao: 0,
    bm: 0,
    st: 0,
    ip: timeline[i] * 0.06,
    op: (timeline[i + 1] ?? timeline[i] + 50) * 0.06,
    ks: {
      o: property(100),
      r: property(0),
      p: property([0, 0, 0]),
      a: property([0, 0, 0]),
      s: property([100, 100, 100]),
    },
  }));
  return new Blob(
    [
      JSON.stringify({
        v: "5.9.0",
        fr: 60,
        ip: 0,
        op: layers.at(-1).op,
        w: res,
        h: res,
        nm: "Dots Icons",
        ddd: 0,
        assets,
        layers,
      }),
    ],
    { type: "application/json" },
  );
}
async function video(frames, timeline, res) {
  if (
    !globalThis.MediaRecorder?.isTypeSupported("video/webm") ||
    !HTMLCanvasElement.prototype.captureStream
  )
    throw Error("WebM recording unavailable in this browser");
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = res;
  const ctx = canvas.getContext("2d"),
    parts = [],
    images = [];
  let stream, recorder;
  try {
    for (const data of frames)
      images.push(
        await createImageBitmap(new Blob([data], { type: "image/png" })),
      );
    stream = canvas.captureStream(30);
    recorder = new MediaRecorder(stream, { mimeType: "video/webm" });
    let failed = false;
    recorder.onerror = () => {
      failed = true;
    };
    recorder.ondataavailable = (e) => {
      if (e.data.size) parts.push(e.data);
    };
    const finish = new Promise((resolve) => {
      recorder.onstop = resolve;
    });
    recorder.start();
    const start = performance.now();
    for (const [i, image] of images.entries()) {
      if (document.hidden || failed)
        throw Error("Keep Studio visible while recording");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, res, res);
      ctx.drawImage(image, 0, 0);
      const next = timeline[i + 1] ?? timeline[i] + 120;
      await new Promise((resolve) =>
        setTimeout(resolve, Math.max(1, start + next - performance.now())),
      );
    }
    if (recorder.state !== "inactive") recorder.stop();
    await finish;
    if (failed || !parts.length) throw Error("WebM export failed");
    return new Blob(parts, { type: "video/webm" });
  } finally {
    if (recorder?.state === "recording") recorder.stop();
    stream?.getTracks().forEach((t) => t.stop());
    images.forEach((i) => i.close());
  }
}

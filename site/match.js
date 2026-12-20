import { defaults } from "./render.js";
const cache = new Map();
function surface(size) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  return c.getContext("2d", { willReadFrequently: true });
}
function matrix(src, ctx) {
  ctx.clearRect(0, 0, 16, 16);
  ctx.drawImage(src, 0, 0, 16, 16);
  const pixels = ctx.getImageData(0, 0, 16, 16).data;
  let a = [],
    sum = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const x =
      ((1 - (pixels[i] + pixels[i + 1] + pixels[i + 2]) / 765) *
        pixels[i + 3]) /
      255;
    a.push(x);
    sum += x * x;
  }
  const norm = Math.sqrt(sum || 1);
  return a.map((x) => x / norm);
}
export async function similar(canvas, icons) {
  const sample = surface(16),
    pen = surface(64);
  const q = matrix(canvas, sample),
    rows = [];
  pen.scale(64 / 24, 64 / 24);
  pen.lineCap = pen.lineJoin = "round";
  pen.lineWidth = defaults.weight;
  let start = performance.now();
  for (const icon of icons.filter((x) => !x.action)) {
    if (!cache.has(icon.id)) {
      // Match the default 64 px Line rendering directly, without a PNG
      // encode/decode for each candidate. Micro replaces mark only at small sizes.
      pen.clearRect(0, 0, 24, 24);
      for (const path of [
        icon.body,
        icon.mark,
        icon.inset,
        icon.etch,
        icon.line,
        icon.fine,
      ]) {
        if (path) pen.stroke(new Path2D(path));
      }
      cache.set(icon.id, matrix(pen.canvas, sample));
      if (performance.now() - start > 12) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        start = performance.now();
      }
    }
    const v = cache.get(icon.id);
    rows.push([icon, v.reduce((sum, val, i) => sum + val * q[i], 0)]);
  }
  return rows
    .sort((a, b) => b[1] - a[1])
    .slice(0, 14)
    .map((v) => v[0]);
}

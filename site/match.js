import { svg } from "./render.js";
import { raster } from "./export.js";
const cache = new Map();
function matrix(src) {
  const c = document.createElement("canvas");
  c.width = c.height = 16;
  const ctx = c.getContext("2d");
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
  return a.map((x) => x / Math.sqrt(sum || 1));
}
export async function similar(canvas, icons) {
  const q = matrix(canvas),
    rows = [];
  for (const icon of icons.filter((x) => !x.action)) {
    if (!cache.has(icon.id)) {
      const file = await raster(svg(icon, { size: 64, color: "#000000" }), 64);
      const bmp = await createImageBitmap(file);
      cache.set(icon.id, matrix(bmp));
      bmp.close();
    }
    const v = cache.get(icon.id);
    rows.push([icon, v.reduce((sum, val, i) => sum + val * q[i], 0)]);
  }
  return rows
    .sort((a, b) => b[1] - a[1])
    .slice(0, 14)
    .map((v) => v[0]);
}

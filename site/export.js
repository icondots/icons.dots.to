import { zipSync, strToU8, gzipSync } from "./zip.js";
// Namespace fragments independently of icon names, including exports from separate tabs.
export function exportId() {
  return (
    "dots" +
    Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("")
  );
}
export function download(data, name, type = "application/octet-stream") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 8000);
}
export function cost(s) {
  const bytes = strToU8(s);
  return (
    bytes.length +
    " B · " +
    gzipSync(bytes).length +
    " B gzip · " +
    (s.match(/<path /g) || []).length +
    " paths"
  );
}
export async function raster(s, res = 256, mime = "image/png") {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = res;
  const im = new Image();
  const url = URL.createObjectURL(new Blob([s], { type: "image/svg+xml" }));
  try {
    im.src = url;
    await im.decode();
    canvas.getContext("2d").drawImage(im, 0, 0, res, res);
  } finally {
    URL.revokeObjectURL(url);
  }
  const blob = await new Promise((r) => canvas.toBlob(r, mime, 0.96));
  if (!blob || blob.type !== mime)
    throw Error("Unsupported file type in this browser");
  return blob;
}
export async function ico(s) {
  const data = await raster(s, 256);
  const header = new Uint8Array(22),
    v = new DataView(header.buffer);
  header[2] = header[4] = header[10] = 1;
  header[12] = 32;
  v.setUint32(14, data.size, true);
  v.setUint32(18, 22, true);
  return new Blob([header, data]);
}
export function multiSprite(kit, render) {
  return (
    '<svg xmlns="http://www.w3.org/2000/svg">' +
    kit
      .map((layers, i) => {
        const key = layers[0].id + "-" + (i + 1);
        return (
          '<symbol id="' +
          key +
          '" viewBox="0 0 24 24">' +
          render(layers, { uid: key, still: true }).replace(
            /width="[0-9.]+" height="[0-9.]+"/,
            'width="24" height="24"',
          ) +
          "</symbol>"
        );
      })
      .join("") +
    "</svg>"
  );
}
export async function bundle(kit, render) {
  const out = {
    "kit.json": strToU8(JSON.stringify(kit, null, 2)),
    "sprite.svg": strToU8(multiSprite(kit, render)),
    "tokens.json": strToU8(
      JSON.stringify(
        kit.map((a) => a.map((l) => l.options)),
        null,
        2,
      ),
    ),
  };
  kit.forEach((layers, i) => {
    out[layers[0].id + "-" + (i + 1) + ".svg"] = strToU8(
      render(layers, { uid: exportId() }),
    );
  });
  for (const file of ["LICENSE", "LICENSE-ARTWORK"]) {
    const res = await fetch("/" + file + ".txt");
    if (!res.ok) throw Error("Unable to include licenses");
    out[file] = strToU8(await res.text());
  }
  return zipSync(out);
}

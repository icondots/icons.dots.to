import { chromium } from "playwright";
import { existsSync } from "node:fs";
import { once } from "node:events";
import { serve } from "./serve.mjs";
const chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const browser = await chromium.launch(
  existsSync(chrome) ? { executablePath: chrome } : {},
);
const server = serve();
await once(server, "listening");
try {
  const p = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await p.goto("http://127.0.0.1:" + server.address().port);
  await p.waitForSelector(".tile");
  await p.evaluate(async () => {
    const { svg } = await import("/render.js");
    const all = await (await fetch("icons.json")).json();
    document.body.innerHTML =
      '<div style="font-size:104px;letter-spacing:-7px;font-weight:800;display:flex;align-items:center;justify-content:center;gap:32px;margin:98px 0 62px"><img width="122" alt="" src="/mark.svg">Dots Icons</div><div style="display:grid;grid-template-columns:repeat(9,88px);gap:22px;justify-content:center">' +
      [0, 2, 5, 7, 9, 10, 1, 6, 3, 11, 12, 13, 8, 24, 27, 30, 31, 34]
        .map(
          (n, i) =>
            '<div style="display:grid;place-items:center;height:88px;border-radius:20px;background:white">' +
            svg(all[n], {
              size: 46,
              color: i % 4 === 0 ? "#fa521c" : "#242322",
              family: ["Line", "Ink", "Duet"][i % 3],
            }) +
            "</div>",
        )
        .join("") +
      "</div>";
    await document.fonts.ready;
  });
  await p.screenshot({ path: "site/social.png" });
} finally {
  server.close();
  await browser.close();
}

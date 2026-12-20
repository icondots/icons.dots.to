import { serve } from "../scripts/serve.mjs";
import { chromium } from "playwright";
import { once } from "node:events";
import { existsSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
const chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const browser = await chromium.launch(
  existsSync(chrome) ? { executablePath: chrome } : {},
);
const server = serve();
await once(server, "listening");
try {
  const page = await browser.newPage({ reducedMotion: "no-preference" });
  page.on("pageerror", (e) => console.error(e.message));
  await page.route("**/test-unzip.js", (route) =>
    route.fulfill({
      path: "node_modules/fflate/esm/browser.js",
      contentType: "text/javascript",
    }),
  );
  await page.goto(
    "http://127.0.0.1:" + server.address().port + "/studio.html?icon=bell",
  );
  await page.waitForSelector("#object svg");
  page.setDefaultTimeout(7500);
  await page
    .getByRole("button", { name: "Motion", exact: true })
    .first()
    .click();
  await page.selectOption("#motion", "Pulse");
  await page
    .getByRole("button", { name: "Export", exact: true })
    .first()
    .click();
  await page.selectOption("#format", "Vector Lottie");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await assert.rejects(
    page.evaluate(async () => {
      const { sequence } = await import("/frames.js");
      await sequence(
        document.querySelector("#object svg").outerHTML,
        96,
        "Vector Lottie",
      );
    }),
    /disabled by your system preference/,
  );
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const download = page.waitForEvent("download");
  await page.click("#export");
  const file = await download;
  assert(file.suggestedFilename().endsWith(".vector.lottie.json"));
  assert.equal(JSON.parse(readFileSync(await file.path())).layers[0].ty, 4);
  await page.addScriptTag({
    path: "node_modules/lottie-web/build/player/lottie_light.min.js",
  });
  const results = await page.evaluate(async () => {
    const { sequence } = await import("/frames.js");
    const { engine } = await import("/composition.js");
    const { render } = engine(await (await fetch("/icons.json")).json());
    const { unzipSync } = await import("/test-unzip.js");
    const size = 96;
    const host = document.createElement("div");
    document.body.append(host);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const pixels = async (blob) => {
      const im = await createImageBitmap(blob);
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(im, 0, 0);
      im.close();
      return ctx.getImageData(0, 0, size, size).data;
    };
    async function play(data, frames) {
      const player = lottie.loadAnimation({
        container: host,
        renderer: "svg",
        loop: false,
        autoplay: false,
        animationData: structuredClone(data),
      });
      try {
        if (!player.isLoaded)
          await new Promise((ok, fail) => {
            player.addEventListener("DOMLoaded", ok);
            player.addEventListener("data_failed", fail);
            setTimeout(() => fail(Error("player timeout")), 3000);
          });
        const out = [];
        for (const frame of frames) {
          player.goToAndStop(frame, true);
          const svg = host.querySelector("svg");
          svg.setAttribute("width", size);
          svg.setAttribute("height", size);
          svg.style.removeProperty("height");
          svg.style.removeProperty("width");
          const im = new Image();
          im.src =
            "data:image/svg+xml," +
            encodeURIComponent(new XMLSerializer().serializeToString(svg));
          await im.decode();
          ctx.clearRect(0, 0, size, size);
          ctx.drawImage(im, 0, 0, size, size);
          out.push(ctx.getImageData(0, 0, size, size).data);
        }
        return out;
      } finally {
        player.destroy();
      }
    }
    const difference = (a, b, reference) => {
      let change = 0,
        total = 0;
      for (let i = 3; i < a.length; i += 4) {
        change += Math.abs(a[i] - b[i]);
        total += Math.max(a[i], b[i]);
        for (let j = 1; j <= 3; j++)
          change +=
            (Math.abs(a[i - j] - b[i - j]) * Math.min(a[i], b[i])) / 765;
      }
      // Normalize nearly transparent frames by the icon's visible footprint.
      if (reference)
        total = Math.max(
          total,
          reference.filter((_, i) => i % 4 === 3).reduce((a, b) => a + b, 0),
        );
      return total ? change / total : 0;
    };
    const results = {};
    for (const [id, motion, options = {}, extra = []] of [
      ["bell", "Pulse"],
      ["heart", "Tint", { family: "Duet", rotation: 20, mirror: "Horizontal" }],
      ["menu", "Close", { family: "Duet" }],
      ["check", "Cancel"],
      ["clock", "Spin"],
      ["washing-machine", "Wash", { family: "Duet" }],
      ["kettle", "Steam"],
      ["motherboard", "Compute", { family: "Duet" }],
      ["moon-stars", "Twinkle"],
      ["swimming", "Swim"],
      ["pendulum", "Pendulum", { family: "Duet" }],
      ["penguin", "Flippers", { family: "Duet" }],
      ["ladybug", "Feelers"],
      ["blender", "Liquefy"],
      ["buoy", "Bob"],
      ["observatory", "WatchSky"],
      ["turbine", "WindPower"],
      ["kettlebell", "BellSwing"],
      ["waffle", "WaffleFlip"],
      ["oscilloscope", "SignalTrace"],
      ["dizzy", "Dazed"],
      ["cursor-drag", "PointerPull"],
      ["agent-loop", "TaskCycle", { family: "Duet" }],
      ["loyalty-card", "RewardPop"],
      ["treble-clef", "ClefDance"],
      ["lion", "LionRoar"],
      ["birthday-candle", "BirthdayFlame"],
      ["laurel", "LaurelLift"],
      ["sandglass-flow", "SandTurn"],
      ["calendar-event", "EventStar"],
      ["punching-bag", "HeavyBag", { family: "Duet" }],
      ["squid", "SquidJet"],
      ["ice-pop", "IceWobble"],
      ["baggage-carousel", "BagBelt", { family: "Duet" }],
      ["pixel-heart", "PixelBeat"],
      ["card-club", "ClubFlip"],
      ["crossed-swords", "SwordClash", { family: "Duet" }],
      ["garden-swing", "SeatSwing", { family: "Duet" }],
      ["moth", "MothWings"],
      ["wind-up-key", "TurnKey"],
      ["snowflake", "SnowTurn"],
      ["touchpad-scroll", "TwoFingerScroll", { family: "Duet" }],
      ["model-training", "TrainModel"],
      ["scan-document", "Digitize", { family: "Duet" }],
      ["biometric-eye", "IrisScan"],
      ["loading-dots", "Gather", { family: "Duet" }],
      ["screen-reader", "Narrate", { family: "Duet" }],
      ["barrier", "Toll"],
      ["cable-car", "Glide"],
      ["clock", "Turn", { tile: "Square" }],
      ["bell", "Ring"],
      ["pencil", "Rise", { family: "Pop", tile: "Squircle" }],
      [
        "plus",
        "Fade",
        { family: "Sharp" },
        [
          {
            id: "search",
            scale: 0.5,
            x: 4,
            options: { family: "Duet", motion: "Pulse" },
          },
        ],
      ],
      ["heart", "Flip", { indicator: "Verified" }],
      ["pencil", "Flip", { family: "Isometric" }],
      ["search", "Jelly"],
      ["plane", "Rise"],
      ["user-add", "Wiggle"],
      ["record", "Draw"],
      ["lock", "Pulse", { indicator: "Progress", value: 25 }],
    ]) {
      const layers = [
        {
          id,
          scale: motion === "Turn" ? 0.5 : 1,
          options: { size, motion, ...options },
        },
        ...extra,
      ];
      const source = render(layers);
      const file = await sequence(
        source,
        size,
        "Vector Lottie",
        layers.map((l) => l.id),
      );
      const data = JSON.parse(await file.text());
      if (
        data.assets.length ||
        data.layers.length !== layers.length ||
        data.layers.some((l) => l.ty !== 4) ||
        data.layers.at(-1).nm !== id
      )
        throw Error(id + " shape layers");
      const png = Object.values(unzipSync(await sequence(source, size, true)));
      const targets = await Promise.all(
        [png[0], png.at(-1), png[Math.floor(png.length / 2)]].map((p) =>
          pixels(new Blob([p], { type: "image/png" })),
        ),
      );
      const [start, quarter, middle, end] = await play(data, [0, 12, 24, 48]);
      results[id + motion] = [
        difference(start, targets[0], end),
        difference(end, targets[1], start),
        Math.max(difference(start, middle), difference(start, quarter)),
        difference(middle, targets[2], start),
      ];
      if (id === "bell" && motion === "Pulse") {
        const find = (items) =>
          items.flatMap((s) => (s.ty === "sh" ? [s] : find(s.it || [])));
        const paths = find(data.layers[0].shapes);
        for (const p of paths) for (const v of p.ks.k.v) v[0] += 3;
        if (difference(start, (await play(data, [0]))[0]) < 0.2)
          throw Error("Editing paths did not change rendering");
      }
    }
    const delayed = render([
      {
        id: "heart",
        options: { size, motion: "Appear", direction: "reverse", delay: 500 },
      },
    ]);
    const reversed = JSON.parse(
      await (await sequence(delayed, size, "Vector Lottie")).text(),
    );
    const [before, during, after] = await play(reversed, [0, 20, 78]);
    if (
      !before.some((v) => v) ||
      difference(before, during) > 0.01 ||
      after.some((v) => v)
    )
      throw Error(
        "Reverse playback did not preserve the initial delay or endpoint",
      );
    const combined = render([
      { id: "clock", options: { motion: "Spin", speed: 120, ease: "linear" } },
      { id: "bell", options: { motion: "Ring", speed: 120, ease: "linear" } },
      { id: "heart", options: { motion: "Pulse", speed: 10000 } },
    ]);
    const mixed = JSON.parse(
      await (await sequence(combined, size, "Vector Lottie")).text(),
    );
    function tracks(items, key) {
      return items.flatMap((s) =>
        s.ty === "tr" && s[key].a ? [s[key].k] : tracks(s.it || [], key),
      );
    }
    // A horizontal flip must keep its height when it passes through zero width.
    const flip = JSON.parse(
      await (
        await sequence(
          render([
            { id: "card-club", options: { motion: "ClubFlip", speed: 10000 } },
          ]),
          size,
          "Vector Lottie",
        )
      ).text(),
    );
    const scales = tracks(flip.layers[0].shapes, "s").find((track) =>
      track.some((frame) => frame.s[0] < 0),
    );
    if (!scales || scales.some((frame) => Math.abs(frame.s[1] - 100) > 0.01))
      throw Error("ClubFlip lost its height at the turn");
    const angles = tracks(mixed.layers[2].shapes, "r")[0];
    const positions = tracks(mixed.layers[1].shapes, "p")[0];
    if (
      Math.abs(angles.at(-1).s[0] - 360) > 0.01 ||
      !angles.some((f) => f.s[0] === 270) ||
      !positions.some((f) => f.s[0] === 10.4) ||
      !positions.some((f) => f.s[0] === 13.6)
    )
      throw Error("Fast layers lost keyframes");
    for (const options of [
      { paint: "Radial" },
      { finish: "Glow" },
      { motion: "Wipe" },
      { badge: "1" },
    ]) {
      try {
        await sequence(
          render([{ id: "bell", options: { motion: "Pulse", ...options } }]),
          size,
          "Vector Lottie",
        );
        throw Error("missing rejection");
      } catch (e) {
        if (!e.message.includes("PNG frames")) throw e;
      }
    }
    return results;
  });
  console.log(
    Object.entries(results).map(([id, f]) => [
      id,
      ...f.map((v) => +v.toFixed(3)),
    ]),
  );
  for (const [id, [first, last, motion, mid]] of Object.entries(results)) {
    assert(
      first < 0.1 && last < 0.1 && mid < 0.1,
      id + " must match browser frames",
    );
    assert(motion > 0.01, id + " must animate");
  }
} finally {
  server.close();
  await browser.close();
}

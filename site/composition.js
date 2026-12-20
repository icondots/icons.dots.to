import { svg, normalize, accessibility } from "./render.js";
import { number } from "./design.js";
export function engine(icons) {
  const catalog = new Map(icons.map((i) => [i.id, i]));
  function clean(l) {
    const icon = catalog.get(l.id);
    if (!icon) throw Error("Unknown icon");
    return {
      id: l.id,
      x: number(l.x, -24, 24, 0),
      y: number(l.y, -24, 24, 0),
      scale: number(l.scale, 0.1, 2, 1),
      options: normalize(icon, l.options || {}),
    };
  }
  function normalizeLayers(layers) {
    if (!Array.isArray(layers) || !layers.length || layers.length > 12)
      throw Error("Use 1–12 layers");
    return layers.map(clean);
  }
  function render(
    layers,
    {
      uid = "scene" + ++render.count,
      size,
      label = layers?.length === 1 ? layers[0]?.options?.label : undefined,
      still = false,
    } = {},
  ) {
    const safe = normalizeLayers(layers);
    const dim = number(size, 12, 512, safe[0].options.size);
    if (safe.length === 1 && !safe[0].x && !safe[0].y && safe[0].scale === 1)
      return svg(catalog.get(safe[0].id), {
        ...safe[0].options,
        uid,
        label,
        size: dim,
        ...(still ? { motion: "Still" } : {}),
      });
    const inner = safe
      .map(({ id, x, y, scale, options }, i) => {
        const art = svg(catalog.get(id), {
          ...options,
          size: dim,
          uid: uid + "-" + i,
          ...(still ? { motion: "Still" } : {}),
        });
        return (
          '<g transform="translate(' +
          (x + 12) +
          " " +
          (y + 12) +
          ") scale(" +
          scale +
          ') translate(-12 -12)">' +
          art.replace(
            'width="' + dim + '" height="' + dim + '"',
            'width="24" height="24"',
          ) +
          "</g>"
        );
      })
      .join("");
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" ' +
      accessibility(label) +
      ' width="' +
      dim +
      '" height="' +
      dim +
      '" viewBox="0 0 24 24">' +
      inner +
      "</svg>"
    );
  }
  render.count = 0;
  return { catalog, clean, normalizeLayers, render };
}
export const packs = {
  SaaS: "dashboard team chart sliders settings bell search calendar task cloud",
  Developer:
    "branch terminal bug code api server deploy database container nodes",
  Arcade: "gamepad gem trophy sword dice castle chest medal ghost crown",
  Banking: "bank wallet cash card receipt coin percent pie shield",
  Healthcare:
    "hospital pill bandage syringe wheelchair heart activity thermometer",
  Shop: "store cart bag tag card receipt box truck gift",
  Travel: "pin map plane boat train suitcase ticket route compass",
  Onboarding: "user smile rocket sparkles flag check verified",
  "AI tools": "bot brain prompt token scan nodes wand sparkles",
  "Empty states": "empty search offline cloud folder mail",
  Music: "music headphones mic volume play pause stop next shuffle",
  Nature: "leaf flower sprout tree mountain fish paw rain wind",
  Productivity: "task clipboard calendar clock kanban book checklist flag",
  Mobile: "home search heart bell user menu chat bookmark",
  Education: "book graduate calculator bulb brain ruler presentation",
  Creative: "palette brush eraser image camera scissors crop layers",
  Security: "passkey shield key lock unlock fingerprint verified face-scan",
  Weather: "sun moon rain cloud wind snow umbrella sunrise",
};

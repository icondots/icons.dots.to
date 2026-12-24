import { engine } from "./composition.js";
const cache = new Map();
async function load(id) {
  if (!/^[a-z]+(-[a-z]+)*$/.test(id)) throw Error("Invalid icon");
  if (!cache.has(id)) {
    const request = fetch(new URL("./" + id + ".json", import.meta.url))
      .then((r) => {
        if (!r.ok) throw Error("Missing icon");
        return r.json();
      })
      .catch((e) => {
        cache.delete(id);
        throw e;
      });
    cache.set(id, request);
  }
  return cache.get(id);
}
function updateValues(icon, v, time) {
  if (time && icon.id === "clock") {
    const now = new Date();
    const hand = (n, l) =>
      "M12 12L" + (12 + l * Math.sin(n)) + " " + (12 - l * Math.cos(n));
    return {
      ...icon,
      mark:
        hand((now.getMinutes() * Math.PI) / 30, 7) +
        hand(((now.getHours() + now.getMinutes() / 60) * Math.PI) / 6, 4),
    };
  }
  if (v === null) return icon;
  const n = Math.max(0, Math.min(100, Number(v) || 0));
  if (icon.id === "battery")
    return {
      ...icon,
      mark: Array.from(
        { length: Math.ceil(n / 25) },
        (_, i) => "M" + (5 + i * 3.6) + " 9V15",
      ).join(""),
    };
  if (icon.id === "volume")
    return {
      ...icon,
      line: n > 0 ? icon.line : "M16 10L20 14M20 10L16 14",
      fine: n > 50 ? icon.fine : "",
    };
  if (icon.id === "signal")
    return {
      ...icon,
      line:
        icon.line
          .match(/M[^M]+/g)
          .slice(0, Math.ceil(n / 25))
          .join("") || "M3 19H21",
    };
  return icon;
}
const controls = [
  "name",
  "label",
  "options",
  "layers",
  "size",
  "value",
  "family",
  "color",
  "motion",
  "active",
  "alternate",
  "live",
];
class DotsIcon extends HTMLElement {
  static observedAttributes = controls;
  #root = this.attachShadow({ mode: "open" });
  #revision = 0;
  #drawing;
  #timer;
  #visible = true;
  #observer = new IntersectionObserver(([entry]) => {
    this.#visible = entry.isIntersecting;
    this.#sync();
  });
  #sync = () => {
    const hidden = document.hidden || !this.#visible;
    for (const a of this.#root.getAnimations({ subtree: true })) {
      if (hidden && a.playState === "running") a.pause();
      else if (!hidden && a.playState === "paused") a.play();
    }
  };
  #listeners;
  #pressed = false;
  #reflectControl = () => {
    const control = this.closest("button,a");
    const hover = control?.matches(":hover,:focus-visible") ?? false;
    for (const el of this.#root.querySelectorAll("svg")) {
      el.classList.toggle("dots-hover", hover);
      el.classList.toggle("dots-press", this.#pressed);
    }
  };
  connectedCallback() {
    this.#listeners = new AbortController();
    const control = this.closest("button,a");
    if (control) {
      const on = (target, name, handler) =>
        target.addEventListener(name, handler, {
          signal: this.#listeners.signal,
        });
      const press = (value) => {
        this.#pressed = value;
        this.#reflectControl();
      };
      for (const event of ["pointerenter", "pointerleave", "focus", "focusin"])
        on(control, event, this.#reflectControl);
      on(control, "pointerdown", () => press(true));
      on(control, "keydown", (e) => {
        if (e.key === " " || e.key === "Enter") press(true);
      });
      for (const event of ["blur", "keyup"])
        on(control, event, () => press(false));
      for (const event of ["pointerup", "pointercancel", "blur"])
        on(window, event, () => press(false));
    }
    this.#observer.observe(this);
    document.addEventListener("visibilitychange", this.#sync);
    this.refresh();
  }
  disconnectedCallback() {
    this.#listeners?.abort();
    this.#pressed = false;
    this.#revision++;
    clearTimeout(this.#timer);
    this.#observer.disconnect();
    document.removeEventListener("visibilitychange", this.#sync);
  }
  attributeChangedCallback() {
    if (this.isConnected) this.refresh();
  }
  async refresh() {
    const version = ++this.#revision;
    clearTimeout(this.#timer);
    const attr = (k) => this.getAttribute(k);
    try {
      const options = JSON.parse(attr("options") || "{}");
      for (const k of ["size", "family", "color", "motion"])
        if (this.hasAttribute(k)) options[k] = attr(k);
      const id =
        (this.hasAttribute("active") && attr("alternate")) || attr("name");
      const layers = JSON.parse(attr("layers") || "null") || [{ id, options }];
      if (!Array.isArray(layers) || !layers.length || layers.length > 12)
        throw Error();
      const live = this.hasAttribute("live");
      const icons = (await Promise.all(layers.map((l) => load(l.id)))).map(
        (i) => updateValues(i, attr("value"), live),
      );
      if (version !== this.#revision) return;
      const html = engine(icons).render(layers, {
        size: options.size,
        label: attr("label") ?? options.label,
      });
      // Only a different drawing animates. Resizing or a clock tick does not.
      const drawing = layers.map((l) => l.id).join(" ");
      const swap =
        this.#root.firstChild &&
        this.#drawing !== drawing &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches;
      this.#root.innerHTML = html;
      this.#reflectControl();
      this.#drawing = drawing;
      this.dataset.rendered = id || "layers";
      if (swap)
        this.#root.firstChild.animate(
          [
            { opacity: 0.25, transform: "scale(.82)" },
            { opacity: 1, transform: "scale(1)" },
          ],
          { duration: 160, easing: "ease-out" },
        );
      this.#sync();
      if (live && icons.some((i) => i.id === "clock"))
        this.#timer = setTimeout(
          () => this.refresh(),
          60000 - (Date.now() % 60000),
        );
    } catch {
      if (version === this.#revision) {
        this.#root.innerHTML = "<slot></slot>";
        this.dispatchEvent(new Event("iconerror"));
      }
    }
  }
}
if (!customElements.get("dots-icon"))
  customElements.define("dots-icon", DotsIcon);

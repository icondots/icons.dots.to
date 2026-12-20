// The explorer downloads each piece of artwork once. The full public index
// remains available at /icons.json for clients that need standalone records.
function setTerms(icon, words) {
  icon.tags = words ? words.split(" ") : [];
  icon.keywords = [icon.id, icon.category, words].join(" ").toLowerCase();
}
export function expandCatalog({ drawings, actions }) {
  const byId = new Map();
  const entries = drawings.map(([id, category, words, art]) => {
    const name = id.replaceAll("-", " ").replace(/^./, (s) => s.toUpperCase());
    const icon = {
      id,
      name,
      category,
      ...art,
    };
    setTerms(icon, words);
    byId.set(id, icon);
    return icon;
  });
  for (const [action, names] of Object.entries(actions))
    for (const base of names) {
      const source = byId.get(base),
        id = base + "-" + action;
      if (!source || source.action || byId.has(id))
        throw Error("Invalid action " + id);
      const icon = {
        ...source,
        id,
        name: source.name + " " + action,
        action,
        base,
        keywords: [base, action, source.category.toLowerCase()].join(" "),
        tags: [base, action],
      };
      entries.push(icon);
      byId.set(id, icon);
    }
  return entries;
}
export async function loadCatalog() {
  const response = await fetch("/catalog.json");
  if (!response.ok) throw Error("Could not load catalog");
  return expandCatalog(await response.json());
}
export function explorer(
  { drawings, actions, sheets, synonyms },
  request = fetch,
) {
  const icons = expandCatalog({ drawings, actions });
  const pending = new Map();
  const byId = new Map(icons.map((i) => [i.id, i]));
  const missing = icons.filter((i) => !i.action && !i.tags.length);
  let searching;
  function ensureTerms() {
    if (!missing.length) return;
    if (!searching) {
      searching = (async () => {
        // Keep name and category search usable on a stalled connection.
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4000);
        let terms;
        try {
          const response = await request("/" + synonyms, {
            signal: controller.signal,
          });
          if (!response.ok) throw Error("Unavailable synonyms");
          terms = await response.json();
        } finally {
          clearTimeout(timer);
        }
        if (
          missing.some(({ id }) => typeof terms[id] !== "string" || !terms[id])
        )
          throw Error("Incomplete synonyms");
        for (const icon of missing) setTerms(icon, terms[icon.id]);
        missing.length = 0;
      })().finally(() => {
        searching = undefined;
      });
    }
    return searching;
  }
  async function ensure(icon) {
    const { sheet } = icon;
    if (sheet === undefined) return;
    if (!pending.has(sheet)) {
      const task = (async () => {
        const response = await request("/" + sheets[sheet]);
        if (!response.ok) throw Error("Unavailable sheet");
        const data = await response.json();
        const entries = icons.filter((i) => i.sheet === sheet);
        if (entries.some((i) => !Object.hasOwn(data, i.base || i.id)))
          throw Error("Incomplete sheet");
        for (const entry of entries) {
          const { words, ...art } = data[entry.base || entry.id];
          if (!entry.action && words) setTerms(entry, words);
          Object.assign(entry, art);
          delete entry.sheet;
          delete entry.flags;
        }
      })();
      pending.set(sheet, task);
      task.then(
        () => pending.delete(sheet),
        () => pending.delete(sheet),
      );
    }
    await pending.get(sheet);
  }
  return { icons, byId: (id) => byId.get(id), ensure, ensureTerms };
}
export function registerEffects(index, manifest, local) {
  if (!manifest) return;
  if (index.revision !== manifest.revision) throw Error("Stale motion index");
  for (const [id, , , art, name, part] of index.drawings) {
    if (!name) continue;
    const file = manifest.files[art.sheet];
    if (!file) throw Error("Missing motion sheet");
    local[id] = [name, part, null, null, file];
  }
}
export async function loadExplorer(manifest, local, presets) {
  try {
    const response = await fetch("/explorer.json");
    if (!response.ok) throw Error("Unavailable index");
    const index = await response.json();
    const result = explorer(index);
    registerEffects(index, manifest, local);
    return result;
  } catch {
    // Either the app or the index may be older than the deployment.
    // Fetch current geometry and effects together at a stable address.
    let icons;
    if (manifest) {
      let full;
      const fresh = { cache: "no-store" };
      try {
        const response = await fetch("/recovery.json", fresh);
        if (!response.ok) throw Error("Unavailable recovery file");
        full = await response.json();
        icons = expandCatalog(full);
      } catch {
        // Releases before the combined file shipped both of these assets.
        const response = await fetch("/icons.json", fresh);
        if (!response.ok) throw Error("Could not load catalog");
        icons = await response.json();
        full = await import(
          new URL("./motion.js?v=" + manifest.revision, import.meta.url).href
        );
      }
      for (const id of Object.keys(local)) delete local[id];
      Object.assign(local, full.local);
      Object.assign(presets, full.presets);
    } else icons = await loadCatalog();
    return {
      icons,
      byId: (id) => icons.find((i) => i.id === id),
      ensure: async () => {},
      ensureTerms: () => {},
    };
  }
}

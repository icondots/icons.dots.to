// The explorer downloads each piece of artwork once. The full public index
// remains available at /icons.json for clients that need standalone records.
export function expandCatalog({ drawings, actions }) {
  const byId = new Map();
  const entries = drawings.map(([id, category, words, art]) => {
    const name = id.replaceAll("-", " ").replace(/^./, (s) => s.toUpperCase());
    const icon = {
      id,
      name,
      category,
      tags: words.split(" "),
      keywords: [id, category, words].join(" ").toLowerCase(),
      ...art,
    };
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
export function explorer({ drawings, actions, sheets }, request = fetch) {
  const icons = expandCatalog({ drawings, actions });
  const pending = new Map();
  const byId = new Map(icons.map((i) => [i.id, i]));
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
          Object.assign(entry, data[entry.base || entry.id]);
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
  return { icons, byId: (id) => byId.get(id), ensure };
}
export async function loadExplorer() {
  try {
    const response = await fetch("/explorer.json");
    if (!response.ok) throw Error("Unavailable index");
    return explorer(await response.json());
  } catch {
    // Older static caches may only contain the full compact index.
    const icons = await loadCatalog();
    return {
      icons,
      byId: (id) => icons.find((i) => i.id === id),
      ensure: async () => {},
    };
  }
}

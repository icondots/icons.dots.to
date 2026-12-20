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

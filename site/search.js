const topics = {
  authentication:
    "lock unlock key shield verified fingerprint passkey face-scan login logout",
  security: "lock shield fingerprint passkey unlock key face-scan verified",
  billing: "receipt card cash coin wallet bank percent",
  onboarding: "sparkles rocket user task flag",
  cloud: "cloud server database deploy container",
  settings: "sliders settings wrench",
  delete: "trash remove minus close",
  success: "check task verified shield",
  favorite: "heart star bookmark",
  magnifier: "search",
  pictures: "image camera",
  sound: "volume mic headphones music",
  people: "team user badge",
  notification: "bell chat mail alarm",
  dark: "moon",
  light: "sun bulb lamp",
  mobile: "phone",
  processing: "loader sync",
  lock: "lock",
  home: "home",
  house: "home",
  heart: "heart",
  search: "search",
};
const translate = {
  buscar: "search",
  suche: "search",
  sog: "search",
  recherche: "search",
  buscarlo: "search",
  casa: "home",
  maison: "home",
  haus: "home",
  hjem: "home",
  hjerte: "heart",
  coeur: "heart",
  herz: "heart",
  corazon: "heart",
  ajustes: "settings",
  parametres: "settings",
  indstillinger: "settings",
  benutzer: "user",
  usuario: "user",
  bruger: "user",
  alarme: "bell",
  campana: "bell",
  glocke: "bell",
  wolke: "cloud",
  nube: "cloud",
  soleil: "sun",
  sol: "sun",
  sonne: "sun",
  luna: "moon",
  mond: "moon",
  cadenas: "lock",
  schloss: "lock",
  las: "lock",
};
function near(a, b) {
  if (a.length < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (a[i] && a[i] === b[i]) i++;
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    a.slice(i + 1) === b.slice(i) ||
    a.slice(i) === b.slice(i + 1) ||
    (a[i] === b[i + 1] &&
      a[i + 1] === b[i] &&
      a.slice(i + 2) === b.slice(i + 2))
  );
}
export function search(icons, q) {
  const words = String(q)
    .normalize("NFD")
    .replace(/[øØ]/g, "o")
    .replace(/[œŒ]/g, "oe")
    .replace(/[æÆ]/g, "ae")
    .replace(/ß/g, "ss")
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const terms = words
    .filter(
      (w) =>
        ![
          "an",
          "for",
          "the",
          "with",
          "of",
          "a",
          "icon",
          "icons",
          "my",
          "to",
        ].includes(w),
    )
    .slice(0, 8)
    .map((w) => (Object.hasOwn(translate, w) ? translate[w] : w));
  // Text this index cannot read, such as another script, matches nothing.
  if (!terms.length)
    return !String(q).trim() ||
      (words.length && !/[^\p{Script=Latin}\P{L}]/u.test(q))
      ? icons
      : [];
  const exact = String(q).trim().toLowerCase().replace(/\s+/g, "-");
  const ranked = icons
    .map((i) => {
      if (i.id === exact) return [1000, i];
      let score = 0;
      for (const t of terms) {
        if (i.id === t) score += 12;
        else if (i.id.split("-").includes(t)) score += 8;
        else if (i.keywords.includes(t)) score += 5;
        else if (
          Object.hasOwn(topics, t) &&
          topics[t].split(" ").includes(i.id)
        )
          score += 3;
        else if (i.keywords.split(/[ -]/).some((w) => near(t, w))) score++;
        else return null;
      }
      return [score, i];
    })
    .filter(Boolean);
  return ranked.sort((a, b) => b[0] - a[0]).map((x) => x[1]);
}

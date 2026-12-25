const input = document.querySelector("input"),
  grid = document.querySelector("main"),
  statusLine = document.querySelector("p");
async function start() {
  const icons = await (await fetch("icons.json")).json();
  input.oninput = () => {
    grid.replaceChildren();
    const terms = input.value
      .toLowerCase()
      .split(/[\s-]+/)
      .filter(Boolean);
    const matches = icons.filter((i) => {
      const words = [i.id, ...i.tags].join(" ");
      return terms.every((term) => words.includes(term));
    });
    const exact = matches.findIndex((i) => i.id === terms.join("-"));
    if (exact > 0) matches.unshift(...matches.splice(exact, 1));
    statusLine.textContent = matches.length
      ? matches.length + " icons · click to copy"
      : "No results. Try a shorter search.";
    for (const { svg, id } of matches) {
      const b = document.createElement("button");
      b.title = id;
      b.setAttribute("aria-label", id);
      b.innerHTML = svg;
      b.onclick = async () => {
        try {
          await navigator.clipboard.writeText(svg);
          statusLine.textContent = "Copied " + id;
        } catch {
          statusLine.textContent = "Clipboard unavailable";
        }
      };
      grid.append(b);
    }
  };
  input.oninput();
}
start();

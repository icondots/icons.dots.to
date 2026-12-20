const input = document.querySelector("input"),
  grid = document.querySelector("main"),
  statusLine = document.querySelector("p");
async function start() {
  const icons = await (await fetch("icons.json")).json();
  input.oninput = () => {
    grid.replaceChildren();
    const matches = icons.filter((i) =>
      [i.id, ...i.tags].join(" ").includes(input.value.toLowerCase()),
    );
    statusLine.textContent = matches.length + " icons · click to copy";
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

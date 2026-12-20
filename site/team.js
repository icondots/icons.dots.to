// One immutable file per revision. Two writers can both commit without
// racing to replace a shared index or relying on synchronized clocks.
const id = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const filename = (rev) => "dots-" + rev + ".kit.json";
const limit = 2_000_000;
const stale =
  "The team collection changed. Refresh and review the new versions before saving.";
export function folderStore(directory, validateKit) {
  const cache = new Map();
  function parse(value, rev) {
    const { schema, collection, parents, name, items } = value;
    if (
      schema !== 1 ||
      !id.test(String(collection)) ||
      typeof collection !== "string" ||
      !Array.isArray(parents) ||
      parents.length > 5000 ||
      parents.some((p) => typeof p !== "string" || !id.test(p) || p === rev) ||
      typeof name !== "string" ||
      !name.trim() ||
      name.length > 55
    )
      throw Error("Invalid Dots revision");
    return {
      schema,
      rev,
      collection,
      parents,
      name,
      items: validateKit(items),
    };
  }
  async function read(file, rev) {
    if (file.size > limit) throw Error("File too large");
    return parse(JSON.parse(await file.text()), rev);
  }
  async function scan() {
    const records = new Map(),
      obsolete = new Set();
    let ignored = 0;
    for await (const entry of directory.values()) {
      if (entry.kind !== "file") continue;
      const rev = entry.name.slice(5, -9);
      if (!id.test(rev) || entry.name !== filename(rev)) continue;
      const file = await entry.getFile();
      let row = cache.get(rev);
      if (
        !row ||
        row.size !== file.size ||
        row.modified !== file.lastModified
      ) {
        let data;
        try {
          data = await read(file, rev);
        } catch (error) {
          if (error instanceof DOMException) throw error;
          ignored++;
          continue;
        }
        // Keep only metadata for historical revisions.
        const { collection, parents, name } = data;
        row = {
          collection,
          parents,
          name,
          rev,
          size: file.size,
          modified: file.lastModified,
        };
        cache.set(rev, row);
      }
      records.set(rev, row);
    }
    for (const key of cache.keys()) if (!records.has(key)) cache.delete(key);
    // Only complete, acyclic chains can supersede an earlier revision.
    // Traverse iteratively so a long history cannot exhaust the stack.
    const children = new Map(),
      remaining = new Map(),
      valid = new Set();
    const queue = [];
    for (const row of records.values()) {
      remaining.set(row.rev, row.parents.length);
      if (!row.parents.length) queue.push(row);
      for (const parent of row.parents) {
        if (records.get(parent)?.collection !== row.collection) continue;
        if (!children.has(parent)) children.set(parent, []);
        children.get(parent).push(row);
      }
    }
    for (const row of queue) {
      valid.add(row.rev);
      for (const parent of row.parents) obsolete.add(parent);
      for (const child of children.get(row.rev) ?? []) {
        remaining.set(child.rev, remaining.get(child.rev) - 1);
        if (remaining.get(child.rev) === 0) queue.push(child);
      }
    }
    const heads = queue
      .filter((r) => !obsolete.has(r.rev))
      .sort(
        (a, b) => a.name.localeCompare(b.name) || a.rev.localeCompare(b.rev),
      );
    function follows(row, ancestor) {
      const seen = new Set(),
        pending = [row.rev];
      for (const rev of pending) {
        if (rev === ancestor) return true;
        if (seen.has(rev) || !valid.has(rev)) continue;
        seen.add(rev);
        pending.push(...records.get(rev).parents);
      }
      return false;
    }
    return {
      heads,
      ignored: ignored + records.size - valid.size,
      count: records.size + ignored,
      follows,
    };
  }
  async function load(row) {
    const file = await (
      await directory.getFileHandle(filename(row.rev))
    ).getFile();
    if (row.size !== file.size || row.modified !== file.lastModified)
      throw Error(stale);
    return read(file, row.rev);
  }
  async function save({ name, items }, base = null, resolve = []) {
    const rev = crypto.randomUUID(),
      collection = base?.collection ?? crypto.randomUUID();
    const parents = base ? [base.rev, ...resolve] : [];
    const data = parse({ schema: 1, collection, parents, name, items }, rev);
    const raw = JSON.stringify(data);
    if (new Blob([raw]).size > limit) throw Error("Team kit exceeds 2 MB.");
    const { heads, count } = await scan();
    if (count >= 5000)
      throw Error(
        "This folder is full. Copy the kits to a fresh shared folder.",
      );
    if (base) {
      const current = heads.filter((r) => r.collection === collection);
      if (
        current.length !== parents.length ||
        current.some((r) => !parents.includes(r.rev))
      )
        throw Error(stale);
      if (JSON.stringify(await load(base)) !== JSON.stringify(base.data))
        throw Error(stale);
    }
    const handle = await directory.getFileHandle(filename(rev), {
      create: true,
    });
    if ((await handle.getFile()).size)
      throw Error("Revision name already in use.");
    const stream = await handle.createWritable();
    try {
      await stream.write(raw);
      await stream.close();
    } catch (e) {
      await stream.abort().catch(() => {});
      throw e;
    }
    return rev;
  }
  return { scan, load, save };
}
export function teamPanel({
  validateKit,
  local,
  copy,
  drawing,
  open,
  render,
  title,
}) {
  const $ = (key) => document.getElementById("team" + key);
  const say = (text) => ($("Status").textContent = text);
  let store,
    active,
    opened,
    heads = [],
    busy = false,
    checking = false,
    needsChoice = false,
    timer,
    signature;
  const picker = $("Choose");
  if (!window.showDirectoryPicker) {
    $("Connect").disabled = true;
    say(
      "To sync a folder, use a browser with directory access on HTTPS or localhost. JSON import and export remain available.",
    );
    return;
  }
  async function run(task) {
    if (busy) {
      say("A folder check is in progress. Try again shortly.");
      return;
    }
    const focus = document.activeElement;
    const inside = $("Panel").contains(focus);
    const rowIndex = [...$("Members").children].indexOf(focus.closest(".row"));
    busy = true;
    $("Panel").disabled = true;
    try {
      await task();
    } catch (e) {
      if (e.name !== "AbortError")
        say("Sync paused. " + e.message + " Check folder access and refresh.");
      if (store) {
        stop();
        $("View").hidden = true;
        $("Share").disabled = true;
      }
    } finally {
      busy = false;
      $("Panel").disabled = false;
      if (inside && document.activeElement === document.body) {
        const usable = (element) =>
          element?.isConnected &&
          !element.disabled &&
          element.getClientRects().length;
        const row = $("Members").children[rowIndex]?.firstElementChild;
        // New positions may refer to other drawings. Focus the preview,
        // never the potentially destructive action that occupied the row.
        const next = [focus, row, picker, $("Refresh"), $("Connect")].find(
          usable,
        );
        next?.focus({ preventScroll: true });
      }
    }
  }
  function stop() {
    clearInterval(timer);
    timer = null;
  }
  function watch() {
    if (!timer)
      timer = setInterval(async () => {
        if (
          document.hidden ||
          $("Area").closest("[hidden]") ||
          busy ||
          checking
        )
          return;
        checking = true;
        const observed = store;
        try {
          const remote = await observed.scan();
          if (
            observed === store &&
            !busy &&
            JSON.stringify(remote) !== signature
          )
            await run(() => refresh(active?.rev));
        } catch (e) {
          if (observed === store && !busy) {
            stop();
            say("Sync paused. Check folder access and refresh.");
          }
        } finally {
          checking = false;
        }
      }, 6000);
  }
  function button(parent, text, action) {
    const element = document.createElement("button");
    element.textContent = text;
    element.onclick = action;
    parent.append(element);
  }
  const peers = (row) =>
    heads.filter((h) => h.collection === row.collection && h.rev !== row.rev);
  async function refresh(prefer) {
    const requested = heads.find((h) => h.rev === prefer);
    const result = await store.scan();
    const hash = JSON.stringify(result);
    let row = result.heads.find((r) => r.rev === (prefer || active?.rev));
    if (!row && requested)
      row = result.heads.find(
        (r) =>
          r.collection === requested.collection &&
          result.follows(r, requested.rev),
      );
    if (row) needsChoice = false;
    else if (prefer) needsChoice = true;
    if (!needsChoice) row ??= result.heads[0];
    const data = row ? await store.load(row) : null;
    const full = result.count >= 5000;
    $("Share").disabled = full;
    heads = result.heads;
    active = row ? { ...row, data } : null;
    picker.replaceChildren(
      ...heads.map(
        (h) => new Option(h.name + " · " + h.rev.slice(0, 8), h.rev),
      ),
    );
    if (needsChoice) {
      picker.prepend(new Option("Select a team kit", "", true, true));
      picker.options[0].disabled = true;
    }
    $("View").hidden = !heads.length;
    $("Copy").disabled = !active;
    const list = $("Members");
    list.replaceChildren();
    const conflicts = active ? peers(active) : [];
    $("Use").hidden = full || !conflicts.length;
    $("Add").disabled =
      !active || full || !!conflicts.length || data?.items.length >= 128;
    if (active) {
      picker.value = active.rev;
      data.items.forEach((layers, i) => {
        const name =
          title(layers) + " · " + (i + 1) + " of " + data.items.length;
        const line = document.createElement("div");
        line.className = "row";
        button(line, title(layers), () => {
          opened = { collection: active.collection, rev: active.rev };
          open(structuredClone(layers));
        });
        line.firstChild.insertAdjacentHTML(
          "afterbegin",
          render(layers, { size: 21, still: true }),
        );
        if (!full && !conflicts.length) {
          button(line, "Replace", () => {
            const changed =
              opened?.collection === active.collection &&
              opened.rev !== active.rev;
            const warning = changed
              ? "The team kit changed since you opened this drawing. "
              : "";
            if (
              confirm(
                warning +
                  "Replace " +
                  name +
                  " in the current team version with the drawing on your canvas?",
              )
            )
              edit((items) => items.splice(i, 1, drawing()));
          });
          button(line, "Remove", () => {
            if (confirm("Remove " + name + " from the team collection?"))
              edit((items) => items.splice(i, 1));
          });
        }
        for (const [index, b] of [...line.children].entries())
          b.setAttribute(
            "aria-label",
            (index ? b.textContent + " " : "") + name,
          );
        list.append(line);
      });
    }
    signature = hash;
    say(
      (needsChoice
        ? "The previous revision is missing. Check folder sync and select a kit to continue."
        : full
          ? "Folder full. Copy collections to your local kits and reconnect to a fresh folder."
          : conflicts.length
            ? "Concurrent edits. Compare the versions and copy any changes you want to keep before resolving."
            : active
              ? "Following this folder · " + data.items.length + " drawings."
              : "No team kits yet. Share a copy of your selected local kit.") +
        (result.ignored
          ? " Ignored " + result.ignored + " invalid revision files."
          : ""),
    );
    watch();
  }
  function edit(change, resolve = []) {
    const base = active;
    const data = structuredClone(base.data);
    change(data.items);
    run(async () => refresh(await store.save(data, base, resolve)));
  }
  $("Connect").onclick = () =>
    run(async () => {
      const directory = await window.showDirectoryPicker({
        mode: "readwrite",
        id: "dots-team",
      });
      store = folderStore(directory, validateKit);
      $("Connect").hidden = true;
      $("Area").hidden = false;
      $("Folder").textContent = directory.name;
      await refresh(null);
    });
  $("Leave").onclick = () => {
    stop();
    store = active = signature = null;
    needsChoice = false;
    heads = [];
    picker.replaceChildren();
    $("Members").replaceChildren();
    $("View").hidden = $("Area").hidden = true;
    $("Connect").hidden = false;
    $("Folder").textContent = "";
    $("Connect").focus();
    say("Disconnected. Shared files and local kits are unchanged.");
  };
  $("Refresh").onclick = () => run(() => refresh(active?.rev));
  picker.onchange = () => run(() => refresh(picker.value));
  $("Share").onclick = () => {
    const kit = structuredClone(local());
    if (
      !confirm(
        "Share a copy of “" +
          kit.name +
          "” with everyone who can read this folder?",
      )
    )
      return;
    run(async () => refresh(await store.save(kit)));
  };
  $("Add").onclick = () => edit((items) => items.push(drawing()));
  $("Copy").onclick = () =>
    copy(active.data.name, structuredClone(active.data.items));
  $("Use").onclick = () => {
    if (
      confirm(
        "Use this version for everyone? The other revisions will stay in the folder as history.",
      )
    )
      edit(
        () => {},
        peers(active).map((r) => r.rev),
      );
  };
}

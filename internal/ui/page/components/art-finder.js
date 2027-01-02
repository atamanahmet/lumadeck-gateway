import { createButton } from "./button.js";
import { element } from "./element.js";
import { createSortable } from "./sortable.js";
import { openWideDialog } from "./wide-dialog.js";

const words = {
  cover: { title: "Find cover", hint: "Tap the pictures to keep.", none: "No release with a cover was found." },
  booklet: { title: "Find booklet", hint: "Drag the pages into reading order.", none: "No release with booklet pages was found." },
};

const describe = ({ title, format, country, date, label, images }) =>
  `${[title, format, country, date, label].filter(Boolean).join(", ")}. ${images.length} pictures`;

/**
 * Searches releases for covers or booklet pages, shows their pictures and saves
 * the picked ones to the album folder.
 */
export function openArtFinder({ finder, folder, kind, query, onSaved }) {
  const text = words[kind];
  const input = element("input");
  input.type = "search";
  input.value = query;
  input.setAttribute("aria-label", "Artist and album");
  const form = element("form", "art-search", input, createButton({ label: "Search", onClick: () => search() }));
  const status = element("p", "booklet-status");
  status.setAttribute("role", "status");
  const releases = element("div", "art-releases");
  const pictures = element("div", "art-pictures");
  const save = createButton({ label: "Save to deck", name: "primary", onClick: () => download() });
  const dialog = openWideDialog(text.title, element("p", "", "From the Cover Art Archive"), form, status, releases, pictures,
    element("div", "booklet-bar", save));

  let turn = 0;
  let chosen = null;
  let picked = () => [];

  /**
   * Clears the pictures. Loading that started before stops.
   */
  function reset() {
    pictures.replaceChildren();
    save.hidden = true;
    chosen = null;
    return ++turn;
  }

  const fail = (error) => (status.textContent = error.message.trim());

  async function search() {
    const mine = reset();
    releases.replaceChildren();
    status.textContent = "Searching";
    try {
      const found = (await finder.search(input.value, kind)).releases;
      if (mine !== turn) {
        return;
      }
      status.textContent = found.length ? "" : `${text.none} Try other words.`;
      releases.replaceChildren(...found.map((release) => {
        const button = createButton({ label: describe(release), name: "art-release", onClick: () => {
          for (const each of releases.children) {
            each.setAttribute("aria-pressed", String(each === button));
            each.classList.toggle("selected", each === button);
          }
          choose(release);
        } });
        button.setAttribute("aria-pressed", "false");
        return button;
      }));
    } catch (error) {
      if (mine === turn) {
        fail(error);
      }
    }
  }

  function toggles(items) {
    const ids = new Set();
    pictures.replaceChildren(element("div", "art-grid", ...items.map(({ preview, value }) => {
      const image = element("img");
      image.src = preview;
      image.alt = "";
      const mark = element("span", "art-mark", "Keep");
      const button = element("button", "art-pick", image, mark);
      button.type = "button";
      button.setAttribute("aria-pressed", "false");
      button.addEventListener("click", () => {
        const on = !ids.delete(value);
        if (on) {
          ids.add(value);
        }
        button.setAttribute("aria-pressed", String(on));
        save.disabled = !ids.size;
      });
      return button;
    })));
    save.disabled = true;
    return () => [...ids];
  }

  function sorted(items) {
    const sortable = createSortable(items);
    pictures.replaceChildren(sortable.element);
    save.disabled = false;
    return sortable.order;
  }

  async function choose(release) {
    const mine = reset();
    const items = [];
    try {
      for (const { id } of release.images) {
        status.textContent = `Loading picture ${items.length + 1} of ${release.images.length}`;
        const { mime, data } = await finder.preview(release.id, id);
        if (mine !== turn || !dialog.open) {
          return;
        }
        items.push({ preview: `data:${mime};base64,${data}`, value: id });
      }
    } catch (error) {
      if (mine === turn) {
        fail(error);
      }
      return;
    }
    const source = element("a", "", "View this release on MusicBrainz");
    source.href = `https://musicbrainz.org/release/${encodeURIComponent(release.id)}`;
    source.target = "_blank";
    source.rel = "noreferrer";
    picked = kind === "booklet" ? sorted(items) : toggles(items);
    pictures.append(source);
    status.textContent = text.hint;
    chosen = release;
    save.hidden = false;
  }

  async function download() {
    const ids = picked();
    const release = chosen;
    let saved = 0;
    form.inert = releases.inert = pictures.inert = save.disabled = true;
    try {
      for (const id of ids) {
        status.textContent = `Saving picture ${saved + 1} of ${ids.length}`;
        await finder.download(folder, kind, release.id, id);
        saved += 1;
      }
      dialog.close();
    } catch (error) {
      fail(error);
      form.inert = releases.inert = pictures.inert = save.disabled = false;
    }
    if (saved) {
      onSaved();
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    search();
  });
  search();
}

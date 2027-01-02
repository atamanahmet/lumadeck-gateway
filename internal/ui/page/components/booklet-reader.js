import { waitingText } from "../state/upload-queue.js";
import { createButton, setLabel } from "./button.js";
import { confirmAction } from "./dialog.js";
import { element } from "./element.js";
import { createFileButton } from "./file-button.js";
import { createFlipBook } from "./flip-book.js";
import { createSortable } from "./sortable.js";
import { openWideDialog } from "./wide-dialog.js";
import { createZoomView } from "./zoom-view.js";

const dataUrl = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

const ratioOf = async (source) => {
  const image = new Image();
  image.src = source;
  await image.decode();
  return image.naturalHeight / image.naturalWidth;
};

/**
 * The modal that reads the booklet of an album, and adds or deletes its pages.
 */
export function openBooklet({ booklet, folder, title, canAdd, canDelete, onFind }) {
  const status = element("p", "booklet-status");
  status.setAttribute("role", "status");
  const where = element("span", "booklet-where");
  const previous = createButton({ label: "Previous", onClick: () => book.turn(-1) });
  const next = createButton({ label: "Next", onClick: () => book.turn(1) });
  const book = createFlipBook({ onSpread: (spread, last) => {
    where.textContent = `${spread + 1} of ${last + 1}`;
    previous.disabled = spread === 0;
    next.disabled = spread === last;
  } });
  const zoom = createZoomView(book.element, { grab: book.grab });
  const reader = element("div", "booklet-reader", zoom.element,
    element("div", "booklet-bar", previous, where, next, ...zoom.buttons));

  const add = createFileButton({ label: "Add pages", accept: "image/jpeg,image/png", multiple: true,
    onPick: (scans) => attempt(() => sort(scans)) });
  const erase = createButton({ label: "Delete booklet", name: "danger", onClick: () => remove() });
  const find = createButton({ label: "Find booklet", onClick: () => onFind(() => attempt(show)) });
  find.hidden = !onFind;
  const tools = element("div", "booklet-bar", find, add, erase);
  const sorting = element("div", "booklet-sorting");

  /**
   * Runs a step and shows what went wrong in the dialog.
   */
  async function attempt(step) {
    tools.inert = sorting.inert = true;
    try {
      await step();
    } catch (error) {
      status.textContent = error.message.trim();
    }
    tools.inert = sorting.inert = false;
  }

  async function show() {
    reader.hidden = erase.hidden = true;
    sorting.replaceChildren();
    add.hidden = !canAdd;
    status.textContent = "Loading";
    const pages = await booklet.load(folder, (done, total) => (status.textContent = `Loading page ${done} of ${total}`));
    status.textContent = pages.length ? "" : "This album has no booklet yet.";
    if (!pages.length) {
      return;
    }
    reader.hidden = false;
    erase.hidden = !canDelete;
    zoom.reset();
    book.open(pages, await ratioOf(pages[0]));
  }

  async function sort(scans) {
    status.textContent = "Reading the scans";
    const pages = await booklet.prepare(scans);
    const items = [];
    for (const page of pages) {
      items.push({ preview: await dataUrl(page), value: page });
    }
    const sortable = createSortable(items);
    reader.hidden = tools.hidden = true;
    status.textContent = "Drag the pages into reading order.";
    const done = () => {
      tools.hidden = false;
      return attempt(show);
    };
    const save = createButton({ label: "Save to deck", name: "primary", onClick: () => upload(sortable.order()) });
    const upload = (order) => attempt(async () => {
      save.disabled = true;
      setLabel(save, "Uploading page…");
      try {
        let saving = "";
        await booklet.add(folder, order, (at, total) => (status.textContent = saving = `Saving page ${at} of ${total}`),
          (waiting) => (status.textContent = waiting ? waitingText : saving));
        await done();
      } finally {
        save.disabled = false;
        setLabel(save, "Save to deck");
      }
    });
    sorting.replaceChildren(sortable.element, element("div", "booklet-bar",
      createButton({ label: "Cancel", onClick: done }), save));
  }

  async function remove() {
    if (await confirmAction({ title: "Delete booklet?", text: "All its pages are deleted from the deck. This cannot be undone.", action: "Delete" })) {
      attempt(async () => {
        await booklet.remove(folder);
        await show();
      });
    }
  }

  const dialog = openWideDialog(`Booklet, ${title}`, status, reader, sorting, tools);
  dialog.addEventListener("keydown", (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (step && !reader.hidden) {
      book.turn(step);
    }
  });
  attempt(show);
}

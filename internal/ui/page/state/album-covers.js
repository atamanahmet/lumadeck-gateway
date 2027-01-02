import { isBookletPage } from "./booklet.js";
import { waitingText } from "./upload-queue.js";

const imageName = /\.(jpe?g|png)$/i;
const deckNames = ["cover.jpg", "cover.png"];
const needsGateway = "Extra covers show after the gateway is updated.";
const needsPlayer = "The player cannot delete this picture. It is gone, or the player needs an update.";

/**
 * The cover file the deck shows on its screen, or undefined.
 */
export const deckCover = (files) => deckNames.map((name) => files.find((file) => file.name === name)).find(Boolean);

/**
 * The name of a new cover: the deck cover when there is none, else the first
 * free extra name.
 */
export function newCoverName(files, ending = "jpg") {
  if (!deckCover(files)) {
    return `cover.${ending}`;
  }
  const taken = new Set(files.map((file) => file.name.toLowerCase()));
  let number = 2;
  while (taken.has(`art-${number}.${ending}`)) {
    number += 1;
  }
  return `art-${number}.${ending}`;
}

/**
 * The folders with the cover this device chose in place of the deck cover.
 */
export function withChoices(folders, choices) {
  return folders?.map((folder) => (choices[folder.folder] ? { ...folder, ...choices[folder.folder] } : folder)) ?? null;
}

const chosen = ({ name, size }) => ({ file: name, cover: `${name}-${size}` });

/**
 * The covers of one album: lists them, adds or deletes one, sets the deck cover
 * and keeps the choice of this device.
 */
export function createAlbumCovers({ files, upload, erase, read, thumb, shrink, choices, choose, onAdded, onChange }) {
  let folder = null;
  let list = [];
  let images = [];
  let note = "";
  const sending = new Set();

  const put = (wanted, name, picture) => upload(wanted, name, picture, undefined, (waiting) => {
    if (folder === wanted) {
      note = waiting ? waitingText : "";
      onChange();
    }
  });

  /**
   * Runs one upload of a folder. A second tap on the same action does nothing
   * until the first has ended.
   */
  async function during(wanted, action, step) {
    const id = `${wanted}\n${action}`;
    if (sending.has(id)) {
      return;
    }
    sending.add(id);
    onChange();
    try {
      await step();
    } finally {
      sending.delete(id);
      onChange();
    }
  }

  const uploading = (wanted) => (action) => sending.has(`${wanted}\n${action}`);

  async function load(next) {
    folder = next;
    list = [];
    images = [];
    note = "Loading";
    onChange();
    const found = await files(next);
    if (folder !== next) {
      return;
    }
    const main = deckCover(found);
    list = found.filter((file) => imageName.test(file.name) && !isBookletPage(file.name)).toSorted((a, b) => (b === main) - (a === main));
    images = list.map(() => null);
    note = list.length ? "" : "This album has no cover yet.";
    onChange();
    await Promise.all(list.map(async (file, index) => {
      const item = file === main ? { folder: next, cover: chosen(file).cover } : { folder: next, ...chosen(file) };
      const image = await thumb(item);
      if (folder === next) {
        images[index] = image;
        note = !image && item.file ? needsGateway : note;
        onChange();
      }
    }));
  }

  /**
   * The covers of the folder, the one this device shows is selected.
   */
  function view(wanted) {
    if (wanted !== folder) {
      return { note: "Loading", items: [], uploading: uploading(wanted) };
    }
    const main = deckCover(list);
    const picked = list.find((file) => file.name === choices()[folder]?.file) ?? main;
    return {
      note,
      uploading: uploading(wanted),
      items: list.map((file, index) => ({ name: file.name, image: images[index], deck: file === main, selected: file === picked })),
    };
  }

  function pick(wanted, name) {
    const file = list.find((each) => each.name === name);
    if (wanted !== folder || !file) {
      return;
    }
    choose(folder, file === deckCover(list) ? null : chosen(file));
    onChange();
  }

  /**
   * Uploads the picture as a new cover and shows it on this device.
   */
  const add = (wanted, picture) => during(wanted, "add", async () => {
    const image = await shrink(picture);
    const present = await files(wanted);
    const name = newCoverName(present);
    await put(wanted, name, image);
    choose(wanted, deckCover(present) ? chosen({ name, size: image.size }) : null);
    await onAdded();
    await load(wanted);
  });

  /**
   * Uploads the picture as the deck cover, the old one stays as an extra cover.
   */
  async function setDeck(wanted, picture) {
    const image = await shrink(picture);
    const present = await files(wanted);
    const old = deckCover(present);
    if (old) {
      await put(wanted, newCoverName(present, old.name.slice(-3)), await read(wanted));
    }
    await put(wanted, "cover.jpg", image);
    choose(wanted, null);
  }

  const replace = (wanted, picture) => during(wanted, "replace", async () => {
    await setDeck(wanted, picture);
    await onAdded();
    await load(wanted);
  });

  /**
   * Deletes the picture from the deck.
   */
  async function remove(wanted, name) {
    try {
      await erase([`${wanted}/${name}`]);
    } catch (error) {
      if (error.code !== "no_such_file") {
        throw error;
      }
      note = needsPlayer;
      onChange();
      return;
    }
    if (choices()[wanted]?.file === name) {
      choose(wanted, null);
    }
    await onAdded();
    await load(wanted);
  }

  /**
   * Makes a listed picture the deck cover. A player that cannot delete leaves
   * the source file next to it.
   */
  const promote = (wanted, name) => during(wanted, `promote ${name}`, async () => {
    await setDeck(wanted, await read(wanted, name));
    try {
      await erase([`${wanted}/${name}`]);
    } catch (error) {
      if (error.code !== "no_such_file") {
        throw error;
      }
    }
    await onAdded();
    await load(wanted);
  });

  return { load, view, pick, add, replace, remove, promote };
}

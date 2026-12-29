const imageName = /\.(jpe?g|png)$/i;
const deckNames = ["cover.jpg", "cover.png"];
const needsGateway = "Extra covers show after the gateway is updated.";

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
 * The covers of one album: lists them, adds one and keeps the choice of this
 * device. Nothing is ever deleted.
 */
export function createAlbumCovers({ files, upload, read, thumb, shrink, choices, choose, onAdded, onChange }) {
  let folder = null;
  let list = [];
  let images = [];
  let note = "";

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
    list = found.filter((file) => imageName.test(file.name)).toSorted((a, b) => (b === main) - (a === main));
    images = list.map(() => "");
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
      return { note: "Loading", items: [] };
    }
    const main = deckCover(list);
    const picked = list.find((file) => file.name === choices()[folder]?.file) ?? main;
    return {
      note,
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
  async function add(wanted, picture) {
    const image = await shrink(picture);
    const present = await files(wanted);
    const name = newCoverName(present);
    await upload(wanted, name, image);
    choose(wanted, deckCover(present) ? chosen({ name, size: image.size }) : null);
    await onAdded();
    await load(wanted);
  }

  /**
   * Changes the deck cover, the old one stays as an extra cover.
   */
  async function replace(wanted, picture) {
    const image = await shrink(picture);
    const present = await files(wanted);
    const old = deckCover(present);
    if (old) {
      await upload(wanted, newCoverName(present, old.name.slice(-3)), await read(wanted));
    }
    await upload(wanted, "cover.jpg", image);
    choose(wanted, null);
    await onAdded();
    await load(wanted);
  }

  return { load, view, pick, add, replace };
}

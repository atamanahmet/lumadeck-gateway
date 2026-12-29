const key = "lumadeck-fonts";
const types = /\.(woff2|woff|ttf|otf)$/i;

export const maxBytes = 20 * 1024 * 1024;
export const roles = ["heading", "body"];
export const familyOf = (id) => `lumadeck-${id}`;

/**
 * Whether the file holds a range of weights, which its table list shows by an
 * "fvar" table. WOFF2 names that table by its number 47.
 */
export function isVariable(data) {
  const view = new DataView(data);
  const tag = (at) => String.fromCharCode(...new Uint8Array(data, at, 4));
  try {
    const kind = tag(0);
    if (kind === "wOF2") {
      let at = 48;
      for (let left = view.getUint16(12); left > 0; left -= 1) {
        const flags = view.getUint8(at++);
        const number = flags & 63;
        if (number === 47 || (number === 63 && tag(at) === "fvar")) {
          return true;
        }
        at += number === 63 ? 4 : 0;
        const skip = () => {
          while (view.getUint8(at++) & 128);
        };
        skip();
        const version = flags >> 6;
        if (number === 10 || number === 11 ? version !== 3 : version !== 0) {
          skip();
        }
      }
      return false;
    }
    const woff = kind === "wOFF";
    const [count, first, size] = woff ? [view.getUint16(12), 44, 20] : [view.getUint16(4), 12, 16];
    return Array.from({ length: count }, (_, index) => tag(first + index * size)).includes("fvar");
  } catch {
    return false;
  }
}

/**
 * Reads the font from its bytes, which fails for a broken file, and makes it
 * usable on the page.
 */
async function loadFontFace(family, data) {
  const face = new FontFace(family, data, isVariable(data) ? { weight: "100 900" } : {});
  await face.load();
  document.fonts.add(face);
  return () => document.fonts.delete(face);
}

/**
 * The uploaded fonts of this device and the two chosen ones. use gets a role and
 * a font family, or null for the system font.
 */
export function createFonts({ store, use, onChange = () => {}, loadFace = loadFontFace, openStorage = () => localStorage }) {
  let fonts = [];
  let chosen = read();
  const unload = new Map();

  function read() {
    try {
      return { heading: "", body: "", ...JSON.parse(openStorage().getItem(key)) };
    } catch {
      return { heading: "", body: "" };
    }
  }

  function write() {
    try {
      openStorage().setItem(key, JSON.stringify(chosen));
    } catch {
      return;
    }
  }

  function apply(changes) {
    chosen = { ...chosen, ...changes };
    write();
    show();
  }

  function show() {
    for (const role of roles) {
      use(role, unload.has(chosen[role]) ? familyOf(chosen[role]) : null);
    }
    onChange();
  }

  async function load() {
    for (const { id, name, data } of await store.all()) {
      try {
        unload.set(id, await loadFace(familyOf(id), data));
        fonts.push({ id, name });
      } catch {
        await store.remove(id);
      }
    }
    show();
  }

  /**
   * Keeps a new font, or says why not. The chosen fonts stay as they are.
   */
  async function add(file) {
    if (!types.test(file.name)) {
      throw new Error("That is not a font file. Pick a woff2, woff, ttf or otf file.");
    }
    if (file.size > maxBytes) {
      throw new Error("That font is over 20 MB. Pick a smaller file.");
    }
    const id = crypto.randomUUID();
    const name = file.name.replace(types, "");
    const data = await file.arrayBuffer();
    let release;
    try {
      release = await loadFace(familyOf(id), data);
    } catch {
      throw new Error("That file is broken or not a font. The current font stays.");
    }
    try {
      await store.put({ id, name, data });
    } catch {
      release();
      throw new Error("This browser could not save the font. Check the free space, and private mode.");
    }
    unload.set(id, release);
    fonts = [...fonts, { id, name }];
    onChange();
  }

  async function remove(id) {
    await store.remove(id);
    unload.get(id)?.();
    unload.delete(id);
    fonts = fonts.filter((font) => font.id !== id);
    apply(Object.fromEntries(roles.filter((role) => chosen[role] === id).map((role) => [role, ""])));
  }

  return {
    load,
    add,
    remove,
    choose: (role, id) => apply({ [role]: id }),
    chooseBoth: (id) => apply({ heading: id, body: id }),
    reset: () => apply({ heading: "", body: "" }),
    list: () => fonts,
    chosen: () => chosen,
  };
}

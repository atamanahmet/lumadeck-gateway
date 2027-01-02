const pageName = /^booklet-(\d+)\.(jpe?g|png)$/i;
const spreadRatio = 1.8;
const pageSide = 2000;

export const isBookletPage = (name) => pageName.test(name);

const numberOf = ({ name }) => Number(name.match(pageName)[1]);

export const bookletPages = (files) => files.filter(({ name }) => isBookletPage(name)).toSorted((a, b) => numberOf(a) - numberOf(b));

/**
 * Names for new pages, after the last page that is there.
 */
export function newPageNames(files, count) {
  const last = Math.max(0, ...bookletPages(files).map(numberOf));
  return Array.from({ length: count }, (_, index) => `booklet-${String(last + index + 1).padStart(2, "0")}.jpg`);
}

/**
 * The parts of a scan to use as pages. A scan of two pages side by side is cut
 * in the middle.
 */
export function pageAreas({ width, height }) {
  if (width / height < spreadRatio) {
    return [{ x: 0, y: 0, width, height }];
  }
  const half = Math.floor(width / 2);
  return [{ x: 0, y: 0, width: half, height }, { x: half, y: 0, width: width - half, height }];
}

/**
 * The booklet of one album folder: reads its pages, adds pages and deletes it.
 */
export function createBooklet({ files, upload, erase, read, measure, cut }) {
  async function load(folder, onPage = () => {}) {
    const pages = bookletPages(await files(folder));
    const sources = [];
    for (const { name } of pages) {
      sources.push(await read(folder, name));
      onPage(sources.length, pages.length);
    }
    return sources;
  }

  /**
   * The pages of the picked scans, ready to sort and upload.
   */
  async function prepare(scans) {
    const pages = [];
    for (const scan of scans) {
      for (const area of pageAreas(await measure(scan))) {
        pages.push(await cut(scan, area, pageSide));
      }
    }
    return pages;
  }

  async function add(folder, pages, onPage = () => {}, onWait = () => {}) {
    const names = newPageNames(await files(folder), pages.length);
    for (const [index, page] of pages.entries()) {
      onPage(index + 1, pages.length);
      await upload(folder, names[index], page, undefined, onWait);
    }
  }

  async function remove(folder) {
    const paths = bookletPages(await files(folder)).map(({ name }) => `${folder}/${name}`);
    if (paths.length) {
      await erase(paths);
    }
  }

  return { load, prepare, add, remove };
}

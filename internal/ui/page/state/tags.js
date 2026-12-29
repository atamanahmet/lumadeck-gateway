const vorbisComment = 4;
const names = ["album", "albumartist", "artist", "title"];

const bytesOf = async (file, start, length) => new Uint8Array(await file.slice(start, start + length).arrayBuffer());

function parse(block) {
  const view = new DataView(block.buffer);
  const decoder = new TextDecoder();
  const tags = {};
  let at = 4 + view.getUint32(0, true);
  const count = view.getUint32(at, true);
  at += 4;
  for (let index = 0; index < count; index += 1) {
    const length = view.getUint32(at, true);
    const entry = decoder.decode(block.subarray(at + 4, at + 4 + length));
    at += 4 + length;
    const split = entry.indexOf("=");
    const name = entry.slice(0, split).toLowerCase();
    const value = entry.slice(split + 1).trim();
    if (split > 0 && value && names.includes(name)) {
      tags[name] ??= value;
    }
  }
  return tags;
}

/**
 * Reads the album, artist and title tags of a FLAC file. Other and broken files
 * give no tags.
 */
export async function flacTags(file) {
  try {
    if (new TextDecoder().decode(await bytesOf(file, 0, 4)) !== "fLaC") {
      return {};
    }
    for (let at = 4; at < file.size;) {
      const [type, high, middle, low] = await bytesOf(file, at, 4);
      const length = (high << 16) | (middle << 8) | low;
      if ((type & 0x7f) === vorbisComment) {
        return parse(await bytesOf(file, at + 4, length));
      }
      if (type & 0x80) {
        break;
      }
      at += 4 + length;
    }
  } catch {
    return {};
  }
  return {};
}

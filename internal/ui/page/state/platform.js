/**
 * Whether the browser can pick a folder. iPhone and iPad offer the property
 * before they can, so their version is checked too.
 */
export function canPickFolders({ userAgent, maxTouchPoints }, inputPrototype) {
  if (!("webkitdirectory" in inputPrototype)) {
    return false;
  }
  const mobile = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  if (!mobile) {
    return true;
  }
  const [, major, minor] = userAgent.match(/(?:OS |Version\/)(\d+)[_.](\d+)/) ?? [0, 0, 0];
  return Number(major) > 18 || (Number(major) === 18 && Number(minor) >= 4);
}

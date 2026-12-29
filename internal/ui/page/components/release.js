/**
 * Lets the user pick another release when more than one matched the disc.
 */
export function createRelease({ onPick }) {
  const element = document.createElement("label");
  element.className = "release";
  const text = document.createElement("span");
  text.textContent = "Release";
  const select = document.createElement("select");
  element.append(text, select);
  let shown = "";
  select.addEventListener("change", () => onPick(select.value));

  function update({ releases, release, canPick }) {
    element.hidden = !canPick || releases.length < 2;
    const key = JSON.stringify(releases);
    if (key !== shown) {
      shown = key;
      select.replaceChildren(...releases.map((each) =>
        new Option([each.year, each.title, each.artist].filter(Boolean).join(", "), each.release)));
    }
    select.value = release;
  }

  return { element, update };
}

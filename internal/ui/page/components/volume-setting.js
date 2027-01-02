import { volumeIcon, volumeStyles } from "../icons.js";
import { markerStyles } from "../state/cap-position.js";
import { readIcon } from "../state/custom-icon.js";
import { createButton } from "./button.js";
import { createChoice } from "./choice.js";
import { element } from "./element.js";

const options = [...volumeStyles, ["custom", "Your own"]];

/**
 * Picks the volume icon, or uploads one for this device.
 */
export function createVolumeSetting({ onChange }) {
  let custom = "";
  let drawn = null;
  const choice = createChoice({ name: "volume-icon", label: "Volume icon", options,
    onPick: (value) => onChange("volumeIcon", value), mark: () => element("span", "volume-option") });
  const inputs = [...choice.element.querySelectorAll("input")];
  const own = inputs.at(-1).parentElement;
  const message = element("p", "volume-message");
  message.setAttribute("role", "alert");
  const input = element("input", "file-input");
  input.type = "file";
  input.accept = "image/svg+xml,image/png";
  input.addEventListener("change", async () => {
    const [file] = input.files;
    input.value = "";
    if (!file) {
      return;
    }
    message.textContent = "";
    try {
      onChange("customIcon", await readIcon(file));
      onChange("volumeIcon", "custom");
    } catch (error) {
      message.textContent = error.message;
    }
  });
  const remove = createButton({ label: "Remove your own", name: "danger", onClick: () => {
    onChange("volumeIcon", volumeStyles[0][0]);
    onChange("customIcon", "");
  } });

  const markerTitle = element("p", "field", "Maximum volume marker");
  const marker = createChoice({ name: "cap-marker-style", label: "Maximum volume marker", options: markerStyles,
    onPick: (value) => onChange("capMarker", value),
    mark: (value) => element("span", `marker-preview ${value}`, element("i")) });
  const markerNodes = element("div", "marker-setting", markerTitle, marker.element);

  function update({ volumeIcon: chosen, customIcon, capMarker }, hasCap) {
    markerNodes.hidden = !hasCap;
    marker.update(capMarker, true);
    custom = customIcon;
    if (custom !== drawn) {
      drawn = custom;
      inputs.forEach((each) => each.parentElement.querySelector(".volume-option").replaceChildren(volumeIcon(each.value, custom)));
    }
    own.hidden = remove.hidden = !custom;
    choice.update(chosen === "custom" && !custom ? volumeStyles[0][0] : chosen, true);
  }

  const upload = element("label", "", "Your own: SVG or PNG with a see-through background, up to 64 KB", input);
  return { nodes: [choice.element, upload, message, remove, markerNodes], update };
}

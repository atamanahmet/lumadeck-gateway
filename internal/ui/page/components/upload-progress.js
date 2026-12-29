import { megabytesPerSecond } from "../state/upload-progress.js";
import { element } from "./element.js";

function bar(label) {
  const meter = element("progress");
  meter.max = 100;
  meter.setAttribute("aria-label", label);
  return meter;
}

export function createUploadProgress() {
  const name = element("p", "upload-name");
  const position = element("p");
  const current = element("div", "", name, position);
  current.setAttribute("role", "status");
  const file = bar("Current file");
  const detail = element("p");
  const total = bar("All files");
  const totalText = element("p");
  const panel = element("div", "upload-progress", current, file, detail, total, totalText);
  panel.hidden = true;

  function write(target, text) {
    if (target.textContent !== text) {
      target.textContent = text;
    }
  }

  function update(view) {
    panel.hidden = !view;
    if (!view) {
      return;
    }
    write(name, view.name);
    write(position, view.index ? `File ${view.index} of ${view.count}` : "Starting");
    file.value = view.filePercent;
    detail.textContent = view.speed === null ? `${view.filePercent}%` : `${view.filePercent}%, ${megabytesPerSecond(view.speed)}`;
    total.value = view.totalPercent;
    totalText.textContent = `Total ${view.totalPercent}%`;
  }

  return { element: panel, update };
}

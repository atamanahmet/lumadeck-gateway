import { existingFolder, fileStatus, filesOf, folderName, planFolders, sendPlan } from "../state/upload-plan.js";
import { flacTags } from "../state/tags.js";
import { createButton } from "./button.js";
import { element } from "./element.js";

const statusText = { new: "new", same: "already there, skipped", differs: "other size there, not replaced" };

function picker(label, accept, multiple, onPick) {
  const input = element("input");
  input.type = "file";
  input.accept = accept;
  input.multiple = multiple;
  input.addEventListener("change", () => onPick(Array.from(input.files)));
  return element("label", "picker", element("span", "", label), input);
}

function count(number) {
  return number === 1 ? "1 file" : `${number} files`;
}

/**
 * Picks files, shows the folders they go to, and uploads them.
 */
export function createAddMusic({ api, onDone, attempt }) {
  let plan = [];
  const list = element("div", "plan-list");
  const status = element("p", "plan-status");
  status.setAttribute("role", "status");
  const report = element("ul", "plan-report");
  const send = createButton({ label: "Upload", name: "plan-send", onClick: () => upload() });
  const files = picker("Music files", "", true, (picked) => attempt(() => read(picked)));
  const panel = element("div", "add-music",
    element("p", "", "Any file can be added. The player shows only FLAC."), files, list, send, status, report);
  send.hidden = true;

  async function describe(entry, box) {
    const name = folderName(entry.folder);
    const found = existingFolder(name, await api.albums());
    const present = found ? await filesOf(api, found.folder) : [];
    if (name !== folderName(entry.folder)) {
      return;
    }
    const lines = entry.files.map((file) => element("li", "", `${file.name}, ${statusText[fileStatus(file, present)]}`));
    box.replaceChildren(
      element("p", "", `${found ? "Existing folder" : "New folder"}, ${count(entry.files.length)}`),
      element("ul", "", ...lines));
  }

  async function card(entry) {
    const input = element("input");
    input.value = entry.folder;
    input.setAttribute("aria-label", "Folder name");
    const box = element("div");
    input.addEventListener("change", () => {
      entry.folder = input.value;
      attempt(() => describe(entry, box));
    });
    const cover = picker("Cover, optional", "image/jpeg,image/png", false, ([file]) => {
      entry.cover = file ?? null;
    });
    list.append(element("div", "plan", input, box, cover));
    await describe(entry, box);
  }

  async function read(picked) {
    status.textContent = "Reading the files";
    report.replaceChildren();
    list.replaceChildren();
    send.hidden = true;
    const items = [];
    for (const file of picked) {
      items.push({ file, name: file.name, tags: await flacTags(file) });
    }
    plan = planFolders(items);
    for (const entry of plan) {
      await card(entry);
    }
    status.textContent = "";
    send.textContent = `Upload ${count(plan.reduce((sum, entry) => sum + entry.files.length, 0))}`;
    send.hidden = !plan.length;
  }

  function upload() {
    send.disabled = true;
    attempt(async () => {
      try {
        const result = await sendPlan(api, plan, (text) => {
          status.textContent = text;
        });
        status.textContent = `Uploaded ${count(result.sent)}, skipped ${result.skipped}. New songs show up in a few seconds.`;
        report.replaceChildren(...result.failed.map((text) => element("li", "", text)));
        list.replaceChildren();
        files.querySelector("input").value = "";
        send.hidden = true;
        await onDone();
      } catch (error) {
        status.textContent = "The upload stopped. Upload again, files already there are skipped.";
        throw error;
      } finally {
        send.disabled = false;
      }
    });
  }

  return { element: panel };
}

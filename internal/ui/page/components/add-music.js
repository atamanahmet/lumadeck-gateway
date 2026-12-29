import { coverName, existingFolder, fileStatus, filesOf, folderName, planFolders, planTree, sameName, sendPlan } from "../state/upload-plan.js";
import { pickFiles, pickFolder, remembersFolder } from "../state/file-picker.js";
import { canPickFolders } from "../state/platform.js";
import { flacTags } from "../state/tags.js";
import { createProgress } from "../state/upload-progress.js";
import { createButton, setLabel } from "./button.js";
import { element } from "./element.js";
import { createUploadProgress } from "./upload-progress.js";

const statusText = { new: "new", same: "already there, skipped", differs: "other size there, not replaced" };

/**
 * The value is cleared so the same files can be picked again.
 */
function fileInput({ accept = "", multiple = false, folder = false }, onPick) {
  const input = element("input");
  input.type = "file";
  input.webkitdirectory = folder;
  input.accept = accept;
  input.multiple = multiple;
  input.addEventListener("change", () => {
    onPick(Array.from(input.files));
    input.value = "";
  });
  return input;
}

/**
 * Uses the picker that remembers the last folder, and the file input where the
 * browser has none.
 */
function pickButton(label, options, { native, onPick }) {
  const input = fileInput(options, onPick);
  input.hidden = true;
  const open = async () => {
    if (!remembersFolder()) {
      input.click();
      return;
    }
    const picked = await native();
    if (picked) {
      onPick(picked);
    }
  };
  return element("div", "add-pick", createButton({ label, name: "add-pick-button", icon: label === "Add files" ? "plus" : "folder", onClick: open }), input);
}

function count(number) {
  return number === 1 ? "1 file" : `${number} files`;
}

const pathOf = (file) => file.webkitRelativePath || file.name;

const listed = (lead, files) => (files.length ? `${lead}: ${files.map(pathOf).join(", ")}.` : "");

function unusedText(plan, unused) {
  const lead = listed("Not used", unused);
  if (!lead) {
    return "";
  }
  if (!plan.length) {
    return `${lead} Pick a cover together with its music.`;
  }
  if (plan.some((entry) => entry.cover)) {
    return `${lead} A folder takes one cover.`;
  }
  return `${lead} More than one folder was picked, so its album is unknown. Add it as the cover of the right folder below.`;
}

function treeText({ plan, unused, left }) {
  return [
    plan.length ? "" : "No songs in that folder.",
    listed("Not used", unused),
    unused.length ? "A cover goes to the songs in its own directory, one per folder." : "",
    listed("Left out, not a song", left),
  ].filter(Boolean).join(" ");
}

function lineTexts(files, present) {
  const taken = new Set();
  return files.map((file) => {
    const text = taken.has(file.name) ? `${pathOf(file)}, ${sameName}` : `${file.name}, ${statusText[fileStatus(file, present)]}`;
    taken.add(file.name);
    return text;
  });
}

function coverLine(entry, found) {
  const fate = found?.cover ? "the folder has a cover, not replaced" : `uploads as ${coverName(entry.cover)}`;
  return element("p", "", `Cover: ${entry.cover.name}, ${fate}`);
}

/**
 * Picks files, shows the folders they go to, and uploads them.
 */
export function createAddMusic({ api, onDone, attempt }) {
  let plan = [];
  const list = element("div", "plan-list");
  const status = element("p", "plan-status");
  status.setAttribute("role", "status");
  const note = element("p", "plan-note");
  note.setAttribute("role", "alert");
  const report = element("ul", "plan-report");
  const progress = createUploadProgress();
  const send = createButton({ label: "Upload", name: "plan-send primary", onClick: () => upload() });
  const files = pickButton("Add files", { multiple: true },
    { native: () => pickFiles(), onPick: (picked) => attempt(() => read(picked, planFiles)) });
  const folder = pickButton("Add a folder", { folder: true },
    { native: () => pickFolder(), onPick: (picked) => attempt(() => readFolder(picked)) });
  folder.hidden = !canPickFolders(navigator, HTMLInputElement.prototype);
  const controls = element("div", "add-music",
    element("p", "", "Any file can be added. The player shows only FLAC."), element("div", "add-actions", files, folder), note, send, progress.element, status, report);
  send.hidden = true;

  async function describe(entry, box) {
    const name = folderName(entry.folder);
    const found = existingFolder(name, await api.albums());
    const present = found ? await filesOf(api, found.folder) : [];
    if (name !== folderName(entry.folder)) {
      return;
    }
    const lines = lineTexts(entry.files, present).map((text) => element("li", "", text));
    box.replaceChildren(
      element("p", "", `${found ? "Existing folder" : "New folder"}, ${count(entry.files.length)}`),
      element("ul", "", ...lines),
      ...(entry.cover ? [coverLine(entry, found)] : []));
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
    const chooser = fileInput({ accept: "image/jpeg,image/png" }, ([file]) => {
      entry.cover = file ?? null;
      attempt(() => describe(entry, box));
    });
    const cover = element("label", "picker", element("span", "", "Cover, optional"), chooser);
    list.append(element("div", "plan", input, box, cover));
    await describe(entry, box);
  }

  function planFiles(items) {
    const { plan: planned, unused } = planFolders(items);
    return { plan: planned, text: unusedText(planned, unused) };
  }

  function readFolder(picked) {
    if (picked.length && !picked[0].webkitRelativePath) {
      note.textContent = "This browser cannot pick folders. Use Add files.";
      return null;
    }
    return read(picked, (items) => {
      const tree = planTree(items);
      return { plan: tree.plan, text: treeText(tree) };
    });
  }

  async function read(picked, planner) {
    status.textContent = "Reading the files";
    report.replaceChildren();
    list.replaceChildren();
    note.textContent = "";
    send.hidden = true;
    const items = [];
    for (const file of picked) {
      items.push({ file, name: file.name, tags: await flacTags(file) });
    }
    const planned = planner(items);
    plan = planned.plan;
    note.textContent = planned.text;
    for (const entry of plan) {
      await card(entry);
    }
    status.textContent = "";
    setLabel(send, `Upload ${count(plan.reduce((sum, entry) => sum + entry.files.length, 0))}`);
    send.hidden = !plan.length;
  }

  function upload() {
    send.disabled = true;
    attempt(async () => {
      const tracker = createProgress(plan);
      const show = () => progress.update(tracker.view());
      status.textContent = "";
      report.replaceChildren();
      show();
      const timer = setInterval(show, 500);
      try {
        const result = await sendPlan(api, plan, tracker);
        status.textContent = `Uploaded ${count(result.sent)}, skipped ${result.skipped}. New songs show up in a few seconds.`;
        report.replaceChildren(...result.failed.map((text) => element("li", "", text)));
        list.replaceChildren();
        note.textContent = "";
        send.hidden = true;
        await onDone();
      } catch (error) {
        const where = error.file ? ` at ${error.file}` : "";
        status.textContent = `The upload stopped${where}: ${error.message.trim()} Upload again, files already there are skipped.`;
        throw error;
      } finally {
        clearInterval(timer);
        progress.update(null);
        send.disabled = false;
      }
    });
  }

  return { controls, plan: list };
}

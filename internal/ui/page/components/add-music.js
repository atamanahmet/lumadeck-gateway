import { coverName, deckFolder, deckName, existingFolder, fileStatus, filesOf, folderName, hasSong, isLyrics, mergePlan, planFolders, planTree, sameName, sendPlan } from "../state/upload-plan.js";
import { pickFiles, pickFolder, remembersFolder } from "../state/file-picker.js";
import { canPickFolders } from "../state/platform.js";
import { flacTags } from "../state/tags.js";
import { resolveDuplicates } from "../state/upload-duplicates.js";
import { lyricsToReplace, matchDeck } from "../state/upload-lyrics.js";
import { splitAllowed } from "../state/upload-types.js";
import { createProgress } from "../state/upload-progress.js";
import { createButton, setLabel } from "./button.js";
import { createChoices } from "./choices.js";
import { askDuplicate, askReplaceLyrics, confirmAction } from "./dialog.js";
import { element } from "./element.js";
import { createFileButton } from "./file-button.js";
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

/**
 * Lyrics are not counted, like the cover, unless there is nothing else.
 */
const countedFiles = (files) => count(files.filter((file) => !isLyrics(file)).length || files.length);

const pathOf = (file) => file.webkitRelativePath || file.name;

const listed = (lead, files) => (files.length ? `${lead}: ${files.map(pathOf).join(", ")}.` : "");

const lyricsText = ({ none, many, unreachable }) => [
  listed("No song with this name, not uploaded", none),
  listed("Songs with this name are in more than one folder, not uploaded", many),
  listed("The song is in a folder the upload cannot reach, not uploaded", unreachable),
].filter(Boolean).join(" ");

function coverText(plan, unused) {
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

function treeText({ plan, unused, left, loose }) {
  return [
    plan.length || loose.length ? "" : "No songs in that folder.",
    listed("Not used", unused),
    unused.length ? "A cover goes to the songs in its own directory, one per folder." : "",
    listed("Left out, not a song", left),
  ].filter(Boolean).join(" ");
}

function lineTexts(files, present, matched) {
  const taken = new Set();
  const names = [...files, ...present].map(({ name }) => name);
  return files.map((file) => {
    const status = fileStatus(file, present);
    const lost = status === "new" && isLyrics(file) && !matched && !hasSong(file, names) ? ", no song with this name" : "";
    const fate = status === "differs" && isLyrics(file) ? "other size there, asks before replacing" : statusText[status];
    const text = taken.has(deckName(file)) ? `${pathOf(file)}, ${sameName}` : `${file.name}, ${fate}${lost}`;
    taken.add(deckName(file));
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
export function createAddMusic({ api, loadTypes, onNamed, onDone, onUpload, attempt }) {
  let plan = [];
  let planned = [];
  let shared = "";
  const list = element("div", "plan-list");
  const status = element("p", "plan-status");
  status.setAttribute("role", "status");
  const note = element("p", "plan-note");
  note.setAttribute("role", "alert");
  const report = element("ul", "plan-report");
  const progress = createUploadProgress();
  const send = createButton({ label: "Upload", name: "plan-send primary", onClick: () => confirmUpload() });
  const cancel = createButton({ label: "Cancel", onClick: () => clear() });
  const files = pickButton("Add files", { multiple: true },
    { native: () => pickFiles(), onPick: (picked) => attempt(() => read(picked, planFiles)) });
  const folder = pickButton("Add a folder", { folder: true },
    { native: () => pickFolder(), onPick: (picked) => attempt(() => readFolder(picked)) });
  folder.hidden = !canPickFolders(navigator, HTMLInputElement.prototype);
  const naming = createChoices("Folder names", [["tags", "From tags"], ["own", "My own name, all in one folder"]], (value) => {
    shared = value === "tags" ? plan[0].folder : shared;
    plan = value === "own"
      ? [mergePlan(planned.filter((entry) => !entry.deck), shared), ...planned.filter((entry) => entry.deck)] : planned;
    attempt(showCards);
  });
  const intro = element("p");
  const controls = element("div", "add-music",
    intro, element("div", "add-actions", files, folder), note, naming.element, send, cancel, progress.element, status, report);
  naming.element.hidden = send.hidden = cancel.hidden = true;

  function setTypes(types) {
    intro.textContent = types ? `Upload types: ${types.join(", ").toUpperCase()}. JPG and PNG pictures and LRC lyrics too.`
      : "Any file can be added. The player plays FLAC, MP3 and WAV.";
  }

  /**
   * Drops the picked files that are not uploading.
   */
  function clear() {
    plan = planned = [];
    naming.select("tags");
    list.replaceChildren();
    report.replaceChildren();
    status.textContent = "";
    note.textContent = "";
    naming.element.hidden = send.hidden = cancel.hidden = true;
  }

  async function describe(entry, box) {
    const wanted = entry.folder;
    const folders = await api.albums();
    const found = existingFolder(deckFolder(entry, folders), folders);
    const present = await filesOf(api, deckFolder(entry, folders));
    if (wanted !== entry.folder) {
      return;
    }
    const lines = lineTexts(entry.files, present, entry.deck).map((text) => element("li", "", text));
    box.replaceChildren(
      element("p", "", `${found || entry.deck ? "Existing folder" : "New folder"}, ${countedFiles(entry.files)}`),
      element("ul", "", ...lines),
      ...(entry.cover ? [coverLine(entry, found)] : []));
  }

  function card(entry) {
    const input = element("input");
    input.value = entry.folder;
    input.setAttribute("aria-label", "Folder name");
    const box = element("div");
    if (entry.deck) {
      input.readOnly = true;
      list.append(element("div", "plan", input, box));
      return describe(entry, box);
    }
    input.addEventListener("change", () => {
      entry.folder = input.value;
      attempt(() => describe(entry, box));
    });
    const cover = createFileButton({ label: "Choose cover, optional", accept: "image/jpeg,image/png", onPick: ([file]) => {
      entry.cover = file;
      attempt(() => describe(entry, box));
    } });
    list.append(element("div", "plan", input, box, cover));
    return describe(entry, box);
  }

  function showCards() {
    list.replaceChildren();
    return Promise.all(plan.map(card));
  }

  function planFiles(items) {
    const { plan: planned, unused, loose } = planFolders(items);
    return { plan: planned, loose, text: coverText(planned, unused) };
  }

  function readFolder(picked) {
    if (picked.length && !picked[0].webkitRelativePath) {
      note.textContent = "This browser cannot pick folders. Use Add files.";
      return null;
    }
    return read(picked, (items, types) => {
      const tree = planTree(items, types);
      return { plan: tree.plan, loose: tree.loose, text: treeText(tree) };
    });
  }

  async function read(picked, planner) {
    clear();
    status.textContent = "Reading the files";
    const types = await loadTypes();
    const { accepted, refused } = splitAllowed(picked, types);
    const items = [];
    for (const file of accepted) {
      items.push({ file, name: file.name, tags: await flacTags(file) });
    }
    const result = planner(items, types);
    const deck = matchDeck(result.loose, result.loose.length ? await api.songs() : []);
    plan = planned = [...result.plan, ...deck.entries];
    shared = picked[0]?.webkitRelativePath?.split("/")[0] || plan[0]?.folder || "";
    note.textContent = [result.text, lyricsText(deck), listed("Not an upload type, skipped", refused)].filter(Boolean).join(" ");
    await showCards();
    status.textContent = "";
    setLabel(send, `Upload ${countedFiles(plan.flatMap((entry) => entry.files))}`);
    send.hidden = cancel.hidden = !plan.length;
    naming.element.hidden = !result.plan.length;
  }

  function lock(on) {
    send.disabled = cancel.disabled = naming.element.disabled = on;
  }

  /**
   * Starts the upload. Asks first about albums on the deck and about MP3 files.
   */
  async function confirmUpload() {
    lock(true);
    const target = await resolveDuplicates(api, plan, askDuplicate);
    const mp3 = target?.some((entry) => entry.files.some((file) => /\.mp3$/i.test(file.name)));
    if (target && !target.length) {
      clear();
      status.textContent = "Already on the deck, nothing uploaded.";
    } else if (target && (!mp3 || await confirmAction({ title: "Ewww, is that an MP3? 🤮", text: "Your DAC just filed a complaint. Upload anyway?",
      action: "Upload anyway", name: "centered" }))) {
      const changed = await lyricsToReplace(api, target);
      const replace = changed.length ? await askReplaceLyrics(changed.map(({ name }) => name)) : false;
      if (replace !== null) {
        upload(target, new Set(replace ? changed : []));
        return;
      }
    }
    lock(false);
  }

  function upload(target, replace) {
    lock(true);
    attempt(async () => {
      const tracker = createProgress(target);
      const show = () => {
        const view = tracker.view();
        progress.update(view);
        onUpload({ percent: view.totalPercent });
      };
      let failed = true;
      status.textContent = "";
      report.replaceChildren();
      show();
      const timer = setInterval(show, 500);
      try {
        const result = await sendPlan(api, target, tracker, replace);
        failed = result.failed.length > 0;
        status.textContent = `Uploaded ${count(result.sent)}, skipped ${result.skipped}. New songs show up in a few seconds.`;
        report.replaceChildren(...[...result.present, ...result.failed].map((text) => element("li", "", text)));
        list.replaceChildren();
        note.textContent = "";
        const named = target.find((entry) => !entry.deck);
        if (naming.value() === "own" && named) {
          onNamed(folderName(named.folder));
        }
        naming.element.hidden = send.hidden = cancel.hidden = true;
        await onDone();
      } catch (error) {
        const where = error.file ? ` at ${error.file}` : "";
        status.textContent = `The upload stopped${where}: ${error.message.trim()} Upload again, files already there are skipped.`;
        throw error;
      } finally {
        clearInterval(timer);
        progress.update(null);
        onUpload(failed ? { failed } : null);
        lock(false);
      }
    });
  }

  return { controls, plan: list, setTypes };
}

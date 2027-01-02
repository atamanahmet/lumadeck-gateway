import { createButton } from "./button.js";
import { createChoices } from "./choices.js";
import { element } from "./element.js";

/**
 * Shows a dialog. Resolves "yes" for the action, "no" for the other button and
 * "" on Escape.
 */
function openDialog({ title, action, tone, body, name = "", other = "Cancel" }) {
  const heading = element("h2", "", title);
  heading.id = "dialog-title";
  const cancel = createButton({ label: other, onClick: () => dialog.close("no") });
  const accept = createButton({ label: action, name: tone, onClick: () => dialog.close("yes") });
  const dialog = element("dialog", `dialog card ${name}`,
    heading, body, element("div", "dialog-buttons", cancel, accept));
  dialog.setAttribute("aria-labelledby", heading.id);
  cancel.autofocus = true;
  document.body.append(dialog);
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(dialog.returnValue);
    });
  });
}

/**
 * Asks before an action that deletes or stops something.
 */
export async function confirmAction({ title, text, action, name, tone = "danger" }) {
  return await openDialog({ title, action, name, tone, body: element("p", "", text) }) === "yes";
}

/**
 * Asks what to do with unsaved changes. Resolves "save", "revert", or null to
 * go on editing.
 */
export async function askKeepChanges({ title, text }) {
  const answer = await openDialog({ title, action: "Save", tone: "primary", other: "Revert", body: element("p", "", text) });
  return { yes: "save", no: "revert" }[answer] ?? null;
}

/**
 * Asks before lyrics on the deck are replaced. Resolves true, false to skip
 * them, or null on Escape.
 */
export async function askReplaceLyrics(names) {
  const answer = await openDialog({ title: "Replace lyrics?", action: "Replace", tone: "danger", other: "Skip",
    body: element("p", "", `The deck has other lyrics with these names: ${names.join(", ")}`) });
  return { yes: true, no: false }[answer] ?? null;
}

/**
 * Asks for a name. selected is how much of the value starts selected. Resolves
 * the trimmed text, or null on Cancel or Escape.
 */
export async function askText({ title, label, action, value = "", selected = value.length }) {
  const input = element("input");
  input.value = value;
  input.setAttribute("aria-label", label);
  input.addEventListener("keydown", (event) => event.key === "Enter" && input.closest("dialog").close("yes"));
  const answer = openDialog({ title, action, tone: "primary", body: input });
  input.focus();
  input.setSelectionRange(0, selected);
  return await answer === "yes" ? input.value.trim() : null;
}

/**
 * Asks what to do with an album that is on the deck. Resolves "missing",
 * "copy", "skip", or null on Cancel or Escape.
 */
export async function askDuplicate({ folder, copy, same, missing, differs, cover }) {
  const names = (lead, files) => (files.length ? [element("p", "", `${lead}: ${files.map(({ name }) => name).join(", ")}`)] : []);
  const toSend = cover ? [...missing, cover] : missing;
  const complete = !toSend.length && !differs.length;
  const choices = createChoices("What to do", [
    ...(toSend.length ? [["missing", "Upload the missing files only"]] : []),
    ["skip", "Skip"],
    ["copy", `Upload as a copy, into "${copy}"`],
  ]);
  choices.select(toSend.length ? "missing" : "skip");
  const lists = complete ? [] : [
    ...names("On the deck", same),
    ...names("Missing", toSend),
    ...names("Different file of the same name, goes only into a copy", differs),
  ];
  const answer = await openDialog({ title: complete ? "Already on the deck" : "Album is on the deck", action: "Continue", tone: "primary",
    body: element("div", "choices-body", element("p", "", folder), ...lists, choices.element) });
  return answer === "yes" ? choices.value() : null;
}

/**
 * Asks where the title of an album comes from. tag is the shared album tag or
 * null. Resolves { from, name }, or null on Cancel or Escape.
 */
export async function askAlbumName({ tag, name, from, canRename }) {
  const input = element("input");
  input.value = name;
  input.readOnly = !canRename;
  input.setAttribute("aria-label", "Album name");
  const choices = createChoices("Show as title", [
    ["tag", tag ? `From tags: ${tag}` : "From tags: the songs share no album tag", !tag],
    ["folder", canRename ? "My own name" : "Folder name"],
  ]);
  choices.select(tag ? from : "folder");
  input.addEventListener("input", () => choices.select("folder"));
  const answer = await openDialog({ title: "Album name", action: "Save", tone: "primary", body: element("div", "choices-body", choices.element, input) });
  return answer === "yes" ? { from: choices.value(), name: input.value } : null;
}

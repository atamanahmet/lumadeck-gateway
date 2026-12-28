import { send } from "./api.js";
import { attempt } from "./notice.js";

const element = (id) => document.getElementById(id);
const list = element("animations");
const mode = element("mode");

let selected = null;
let current = "auto";

export function screenEvent({ event, data }) {
  if (event === "screen") {
    selected = data.animation;
    current = data.mode;
    mode.value = current;
    element("screen-status").textContent = data.error?.message ?? "";
    markSelected();
  } else if (event === "animations") {
    render(data.animations);
  }
}

export function resetScreen() {
  selected = null;
  render([]);
}

function command(cmd, args) {
  attempt(async () => {
    try {
      await send("screen", cmd, args);
    } catch (error) {
      mode.value = current;
      throw error;
    }
  });
}

function button(text, label, action) {
  const made = document.createElement("button");
  made.type = "button";
  made.textContent = text;
  made.setAttribute("aria-label", label);
  made.addEventListener("click", action);
  return made;
}

function render(animations) {
  const focused = list.contains(document.activeElement);
  list.replaceChildren(...animations.map(({ name }) => {
    const item = document.createElement("li");
    const title = document.createElement("span");
    title.textContent = name;
    const use = button("Use", `Use ${name}`, () => command("anim.select", { name }));
    use.dataset.name = name;
    const remove = button("Remove", `Remove ${name}`, () => {
      if (confirm(`Remove ${name}?`)) {
        command("anim.remove", { name });
      }
    });
    remove.className = "admin-only";
    item.append(title, use, remove);
    return item;
  }));
  markSelected();
  if (focused) {
    element("animations-title").focus();
  }
}

function markSelected() {
  for (const use of list.querySelectorAll("button[data-name]")) {
    use.setAttribute("aria-pressed", String(use.dataset.name === selected));
  }
}

/**
 * The file name without its ending, limited to what the screen service accepts.
 */
function animationName(file) {
  const name = file.replace(/\.[^.]*$/, "").toLowerCase().replace(/[^a-z0-9_-]+/g, "-");
  return name.replace(/^[-_]+/, "").slice(0, 64) || "animation";
}

function base64(bytes) {
  let binary = "";
  for (let start = 0; start < bytes.length; start += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
  }
  return btoa(binary);
}

/**
 * Sends a file in the chunk size the screen service asks for.
 */
async function upload(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const sha256 = Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
  const begun = await send("screen", "anim.upload_begin", { name: animationName(file.name), size: bytes.length, sha256 });
  for (let offset = 0; offset < bytes.length; offset += begun.chunk_size) {
    element("progress").textContent = `Uploading, ${Math.floor((offset / bytes.length) * 100)} percent`;
    const data = base64(bytes.subarray(offset, offset + begun.chunk_size));
    await send("screen", "anim.upload_chunk", { upload: begun.upload, offset, data });
  }
  await send("screen", "anim.upload_end", { upload: begun.upload });
}

mode.addEventListener("change", () => command("screen.set_mode", { mode: mode.value }));
element("upload-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.target;
  element("upload").disabled = true;
  attempt(async () => {
    try {
      await upload(element("file").files[0]);
      element("progress").textContent = "Uploaded";
      form.reset();
    } catch (error) {
      element("progress").textContent = "";
      throw error;
    } finally {
      element("upload").disabled = false;
    }
  });
});

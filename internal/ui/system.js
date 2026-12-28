import { call, post } from "./api.js";
import { attempt } from "./notice.js";

const element = (id) => document.getElementById(id);
const questions = {
  restart: "Restart the Pi?",
  shutdown: "Shut down the Pi? It can only be started again at the deck.",
};

for (const button of document.querySelectorAll("[data-power]")) {
  button.addEventListener("click", () => {
    const action = button.dataset.power;
    if (!questions[action] || confirm(questions[action])) {
      attempt(() => post("api/system", { action }));
    }
  });
}

async function upload(files) {
  const progress = element("music-progress");
  for (const [index, file] of files.entries()) {
    progress.textContent = `Uploading ${index + 1} of ${files.length}, ${file.name}`;
    await call(`api/music/${encodeURIComponent(file.name)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/octet-stream" },
      body: file,
    });
  }
  progress.textContent = "Uploaded";
}

element("music-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.target;
  element("send").disabled = true;
  attempt(async () => {
    try {
      await upload(Array.from(element("songs").files));
      form.reset();
    } catch (error) {
      element("music-progress").textContent = "";
      throw error;
    } finally {
      element("send").disabled = false;
    }
  });
});

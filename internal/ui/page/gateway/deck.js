import { call, post } from "./request.js";

export const power = (action) => post("api/system", { action });

export async function uploadMusic(files, report) {
  for (const [index, file] of files.entries()) {
    report(`Uploading ${index + 1} of ${files.length}, ${file.name}`);
    await call(`api/music/${encodeURIComponent(file.name)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/octet-stream" },
      body: file,
    });
  }
}

export async function pendingRequest() {
  const response = await call("api/admin/request");
  return response.status === 204 ? null : response.json();
}

export const accept = (number, role) => post("api/admin/accept", { number, role });
export const reject = (number) => post("api/admin/reject", { number });
export const devices = async () => (await call("api/admin/devices")).json();
export const removeDevice = (name) => post("api/admin/remove", { name });

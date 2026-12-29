import { errorText } from "../messages.js";

let last = 0;

/**
 * Calls the gateway and returns the response. Fires "unpaired" on the document
 * when the login is gone, and throws the reason of any refusal.
 */
export async function call(path, options) {
  const response = await fetch(path, options);
  if (!response.ok) {
    throw refusal(response.status, response.status === 401 ? "" : await response.text());
  }
  return response;
}

function refusal(status, text) {
  if (status === 401) {
    document.dispatchEvent(new Event("unpaired"));
    return new Error("This device is not paired.");
  }
  return Object.assign(new Error(text || `The gateway refused the request (${status}).`), { status });
}

/**
 * Sends a file and reports the bytes sent, which fetch cannot do. Fails like
 * call does.
 */
export function putFile(path, file, onProgress) {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", path);
    request.setRequestHeader("Content-Type", "application/octet-stream");
    request.upload.onprogress = (event) => onProgress?.(event.loaded);
    request.onload = () =>
      (request.status >= 200 && request.status < 300 ? resolve() : reject(refusal(request.status, request.responseText)));
    request.onerror = () => reject(new Error("The connection to the gateway was lost."));
    request.send(file);
  });
}

export function post(path, body) {
  return call(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

/**
 * Sends one request to "player" or "screen" and returns its result.
 */
export async function send(service, cmd, args) {
  const response = await post(`api/${service}`, { v: 1, id: String(++last), cmd, args });
  const reply = await response.json();
  if (!reply.ok) {
    throw Object.assign(new Error(errorText(service, reply.error, cmd)), { code: reply.error.code });
  }
  return reply.result;
}

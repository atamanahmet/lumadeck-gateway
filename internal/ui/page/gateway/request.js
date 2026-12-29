import { errorText } from "../messages.js";

let last = 0;

/**
 * Calls the gateway and returns the response. Fires "unpaired" on the document
 * when the login is gone, and throws the reason of any refusal.
 */
export async function call(path, options) {
  const response = await fetch(path, options);
  if (response.status === 401) {
    document.dispatchEvent(new Event("unpaired"));
    throw new Error("This device is not paired.");
  }
  if (!response.ok) {
    const message = (await response.text()) || `The gateway refused the request (${response.status}).`;
    throw Object.assign(new Error(message), { status: response.status });
  }
  return response;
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

import { post } from "./request.js";

/**
 * Returns the session, or null when this device is not paired.
 */
export async function getSession() {
  const response = await fetch("api/session");
  if (response.status === 401) {
    return null;
  }
  if (!response.ok) {
    throw new Error("Cannot reach the gateway");
  }
  return response.json();
}

export async function join(name) {
  const response = await post("api/join", { name });
  return (await response.json()).number;
}

export function openEvents() {
  return new EventSource("api/events");
}

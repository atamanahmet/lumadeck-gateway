const message = document.getElementById("message");

export function show(text) {
  message.textContent = text;
}

/**
 * Runs action and shows why it failed.
 */
export async function attempt(action) {
  show("");
  try {
    await action();
  } catch (error) {
    show(error instanceof TypeError ? "Cannot reach the gateway." : error.message);
  }
}

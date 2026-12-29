export function createNotice() {
  const element = document.createElement("div");
  element.className = "notice";
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  const error = document.createElement("p");
  error.className = "notice-error";
  error.setAttribute("role", "alert");
  element.append(status, error);

  /**
   * Writes only on change, so a screen reader does not repeat itself.
   */
  function update(text) {
    if (status.textContent !== text) {
      status.textContent = text;
    }
  }

  /**
   * Runs action and shows why it failed.
   */
  async function attempt(action) {
    error.textContent = "";
    try {
      await action();
    } catch (reason) {
      error.textContent = reason instanceof TypeError ? "Cannot reach the gateway." : reason.message;
    }
  }

  function clear() {
    error.textContent = "";
  }

  return { element, update, attempt, clear };
}

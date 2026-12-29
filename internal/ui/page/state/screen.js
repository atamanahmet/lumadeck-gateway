export const emptyScreen = { up: null, screen: null, animations: null };

export function applyEvent(model, { event, data }) {
  if (event === "screen") {
    return { ...model, screen: data };
  }
  if (event === "animations") {
    return { ...model, animations: data.animations };
  }
  return model;
}

export function applyLink(model, up) {
  return up ? { ...model, up } : { ...emptyScreen, up };
}

/**
 * Turns the screen events into what the panel view shows. Animations are null
 * until the list has arrived.
 */
export function describeScreen({ up, screen, animations }) {
  return {
    notice: up === false ? "The screen is not running on the deck." : screen?.error?.message ?? "",
    up: up === true,
    mode: screen?.mode ?? null,
    selected: screen?.animation ?? null,
    animations,
  };
}

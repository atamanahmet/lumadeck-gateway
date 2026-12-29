import { errorText, outdatedScreen } from "../messages.js";

export const emptyScreen = { up: null, screen: null, animations: null };

const panelShows = {
  off: "The panel is off.",
  now_playing: "The panel shows now playing.",
  message: "The panel shows a message.",
};

/**
 * Says why the selected animation is not on the panel, or nothing when it is.
 */
function hiddenAnimation(screen) {
  if (!screen?.animation || screen.showing === "animation") {
    return "";
  }
  const reason = panelShows[screen.showing] ?? "The panel does not show it.";
  return `${screen.animation} is selected. ${reason} The "Animation" mode shows it now.`;
}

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
 * Shows the picture values before the screen reports them.
 */
export function withPicture(model, picture) {
  return model.screen ? { ...model, screen: { ...model.screen, picture } } : model;
}

/**
 * Remembers that the screen is too old for picture settings.
 */
export function withoutPicture(model) {
  return { ...model, outdated: true };
}

function pictureNote(up, screen, outdated) {
  if (up === false) {
    return "The screen is not running on the deck.";
  }
  return screen && (outdated || !screen.picture) ? outdatedScreen : "";
}

/**
 * Turns the screen events into what the panel view shows. Animations are null
 * until the list has arrived.
 */
export function describeScreen({ up, screen, animations, outdated }) {
  return {
    notice: up === false ? "The screen is not running on the deck." : screen?.error ? errorText("screen", screen.error) : "",
    up: up === true,
    mode: screen?.mode ?? null,
    selected: screen?.animation ?? null,
    note: hiddenAnimation(screen),
    picture: outdated ? null : (screen?.picture ?? null),
    pictureNote: pictureNote(up, screen, outdated),
    animations,
  };
}

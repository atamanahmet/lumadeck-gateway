const errors = {
  player: {
    busy: "Still loading the track. Try again in a moment.",
    no_disc: "No disc. Put one in and press play.",
    no_such_track: "There is no track that way.",
    drive_lost: "The drive is gone. Check its cable, then press play.",
    drive_not_answering: "The drive does not answer. Unplug it and plug it in again.",
    player_unavailable: "The audio output does not work. Restart the deck.",
    unavailable: "Cannot reach the player. Try again in a moment.",
    not_allowed: "Your role does not allow this.",
    internal: "Something went wrong on the deck. Try again.",
    no_such_file: "That file is gone or cannot be played.",
    not_seekable: "Only a song that plays or is paused can jump.",
    playlist_full: "The playlist is full.",
    no_network: "The deck cannot reach the internet.",
    service_busy: "The online service is busy. Try again later.",
    name_taken: "That name is already used. Pick another.",
    invalid_args: "The player did not accept that.",
    unknown_command: "The player needs an update for this.",
  },
  screen: {
    busy: "Another upload is running. Try again when it ends.",
    not_found: "That animation is no longer there.",
    already_exists: "An animation with this name exists. Rename the file.",
    too_large: "The file is too large. Pick a smaller GIF.",
    no_space: "No room for more animations. Remove one first.",
    bad_animation: "The screen cannot show this file. It takes a GIF of up to 480 x 480 and 4 MiB after shrinking, without plain text blocks. Long animations may be refused.",
    unavailable: "The screen cannot do that now. Check that the screen and the player run on the deck.",
    not_allowed: "Your role does not allow this.",
    internal: "Something went wrong on the deck. Try again.",
  },
};

const uploadStopped = { not_found: "The upload stopped. Try again." };

export const outdatedScreen = "The screen needs an update for picture settings.";

const fileErrors = {
  no_such_file: "It is no longer there.",
  invalid_args: "The deck does not accept that name or place.",
};

const commandErrors = {
  "library.files": fileErrors,
  "library.move": fileErrors,
  "library.mkdir": fileErrors,
  "screen.set_picture": { unknown_command: outdatedScreen },
  "anim.upload_chunk": uploadStopped,
  "anim.upload_end": uploadStopped,
};

export const driveText = {
  no_disc: "No disc",
  reading: "Reading the disc",
  lost: errors.player.drive_lost,
  not_answering: errors.player.drive_not_answering,
};

/**
 * The words of the page for an error of "player" or "screen". A command can have
 * its own words. An unknown code keeps the words of the service.
 */
export function errorText(service, { code, message }, cmd) {
  return commandErrors[cmd]?.[code] ?? errors[service][code] ?? message;
}

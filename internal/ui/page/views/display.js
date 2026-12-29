import { createPage, createSection } from "../components/card.js";
import { createPicture } from "../components/picture.js";
import { createGallery } from "./gallery.js";
import { createPanel } from "./panel.js";

/**
 * Everything about the screen of the deck: mode, animations and, for an admin,
 * the picture.
 */
export function createDisplay(actions) {
  const panel = createPanel(actions);
  const gallery = createGallery(actions);
  const picture = createPicture({ onChange: actions.onPicture, name: "display-picture-fit" });
  const pictureSection = createSection({ title: "Picture", name: "display-picture" }, picture.element);
  const page = createPage("display",
    [...panel.side, pictureSection, ...gallery.side],
    [...panel.main, ...gallery.main]);

  function update(view) {
    panel.update(view);
    gallery.update(view);
    pictureSection.hidden = !view.can("picture");
    picture.update(view);
  }

  return { element: page, update };
}

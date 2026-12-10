/**
 * The pasture (非稼働グラフ): a book's days a tuft each, GitHub's way, for a person
 * to see the days they did not play and to say which they walked away on
 * (`logs/walk-aways.jsonl`, `core/walk-away`). It is a guest in this app,
 * kept whole in this folder so that it can be taken out again in one go.
 * Nothing here is imported by anything but the lines that put it on
 * screen:
 *
 * - `"pasture"` among `BOOK_VIEWS` in `ui/navigation/place.ts`;
 * - its case in `bookViewFor`, in `ui/features/shell/PLensScreen.tsx`;
 * - its line in `BookSpaceSide`, after the breakdown, where `pastureShown`;
 * - `"pasture"` among the settings' sections, its line in `SettingsSide`
 *   and its case in `PLensScreen`'s settings.
 *
 * Taking it out is deleting this folder, `core/pasture`,
 * `application/pasture.ts`, the `pasture-…` colours of the theme, the
 * device's `pastureSeen`, `pastureShown` and `pastureBegan`, those lines and its section of
 * `ARCHITECTURE.md`; a book's walk-aways are its data and stay.
 */
export { PastureIcon } from "./icons"
export { PastureSettings } from "./PastureSettings"
export { PastureView } from "./PastureView"
export { pastureShown } from "./shown"
export { PASTURE } from "./wording"

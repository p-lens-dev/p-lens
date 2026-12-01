/** A part of a tally's screen, as it is marked there (`data-image-part`) for its image: its machine's name, which every image is headed with, or one of those a person chooses among. */
export type ImagePart = "machine" | ChosenPart

/** The parts of a tally's screen a person chooses among for its image. */
export type ChosenPart = "amounts" | "log" | "figures" | "notes"

/** What is marked, within a part, as being for the screen alone — a way to do something, or room left to scroll to — and no thing to read: never in an image (`data-not-in-image`). */
const SCREEN_ONLY = "[data-not-in-image]"

/** What a person has folded within a part is drawn unfolded: they chose the part to be seen. */
const FOLDED = "[data-unfolding]"

const unfold = (folded: HTMLElement): void => {
  folded.style.gridTemplateRows = "1fr"
  folded.style.marginTop = "0"
  folded.style.opacity = "1"
}

/** Leave a copy of a tally's screen with the parts chosen, under its machine's name, and nothing else. */
export const arrangedFor =
  (chosen: ReadonlySet<ChosenPart>) =>
  (copy: HTMLElement): void => {
    const kept = new Set<string | undefined>(["machine", ...chosen] satisfies readonly ImagePart[])
    for (const part of [...copy.children]) {
      if (!(part instanceof HTMLElement) || !kept.has(part.dataset["imagePart"])) part.remove()
    }
    for (const left of copy.querySelectorAll(SCREEN_ONLY)) left.remove()
    for (const folded of copy.querySelectorAll<HTMLElement>(FOLDED)) unfold(folded)
  }

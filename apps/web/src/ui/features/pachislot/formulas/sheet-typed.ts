import type { SheetCorner } from "../../../../core/pachislot/theoretical-value"
import { tidyTyped } from "../../../../core/text/tidy"

/** The play the sheet starts at: 3,000 games, 65% of them with the player's own medals, 750 games an hour. */
export const USUAL_PLAY = { games: "3000", ownShare: "65", gamesPerHour: "750" } as const

const numberOf = (text: string): number | undefined => (tidyTyped(text) === "" ? undefined : ((value) => (Number.isFinite(value) ? value : undefined))(Number(tidyTyped(text))))

/** What was typed as a number above zero; none where it is no such number. */
export const positiveOf = (text: string): number | undefined => ((value) => (value !== undefined && value > 0 ? value : undefined))(numberOf(text))

/** A share typed in percent, as a fraction from 0 to 1; none outside it. */
export const shareOf = (text: string): number | undefined => ((value) => (value !== undefined && value >= 0 && value <= 100 ? value / 100 : undefined))(numberOf(text))

/** A corner as typed, once all of it reads. */
export const cornerOf = (rented: string, exchanged: string, ownShare: string): SheetCorner | undefined => {
  const rentedPerThousand = positiveOf(rented)
  const exchangedPerHundred = positiveOf(exchanged)
  const share = shareOf(ownShare)
  return rentedPerThousand === undefined || exchangedPerHundred === undefined || share === undefined ? undefined : { rentedPerThousand, exchangedPerHundred, ownShare: share }
}

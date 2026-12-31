import type { SheetBorders, SheetCorner } from "../../../../core/pachinko/theoretical-value"
import { tidyTyped } from "../../../../core/text/tidy"

/** The play the sheet starts at: 1,000 regular spins, 200 spins an hour where the formula says none. */
export const USUAL_PLAY = { regularSpins: "1000", spinsPerHour: "200" } as const

const numberOf = (text: string): number | undefined => (tidyTyped(text) === "" ? undefined : ((value) => (Number.isFinite(value) ? value : undefined))(Number(tidyTyped(text))))

/** What was typed as a number above zero; none where it is no such number. */
export const positiveOf = (text: string): number | undefined => ((value) => (value !== undefined && value > 0 ? value : undefined))(numberOf(text))

/** A count typed, from nothing up; none where it is no such count. */
export const countOf = (text: string): number | undefined => ((value) => (value !== undefined && Number.isInteger(value) && value >= 0 ? value : undefined))(numberOf(text))

/** A share typed in percent, as a fraction from 0 to 1; none outside it. */
export const shareOf = (text: string): number | undefined => ((value) => (value !== undefined && value >= 0 && value <= 100 ? value / 100 : undefined))(numberOf(text))

/** Whether no share is typed, and the one measured is gone by. */
export const unsaidShare = (text: string): boolean => tidyTyped(text) === ""

/** A share as a field shows it, in percent; in dashes until it is measured. */
export const shareText = (measured: number | undefined): string => (measured === undefined ? "--" : String(Math.round(measured * 100)))

/** The share gone by, as typed or, until one is, as measured. */
export const shareGoneBy = (text: string, measured: number | undefined): string => (unsaidShare(text) ? shareText(measured) : text)

/** A corner as typed, once all of it reads. */
export const cornerOf = (rented: string, exchanged: string, ownShare: string): SheetCorner | undefined => {
  const rentedPerThousand = positiveOf(rented)
  const exchangedPerHundred = positiveOf(exchanged)
  const share = shareOf(ownShare)
  return rentedPerThousand === undefined || exchangedPerHundred === undefined || share === undefined ? undefined : { rentedPerThousand, exchangedPerHundred, ownShare: share }
}

/** The spin performance shown where none is typed, and played at: the cash border at the corner as it stands, to the place it is shown to. */
export const shownPerformanceOf = (borders: SheetBorders | undefined): number | undefined => (borders === undefined ? undefined : Number(borders.cash.toFixed(1)))

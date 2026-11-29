/** What one press of a live play's buttons adds at a corner, where the person has set it: yen rented, tokens drawn. */
export interface PressAmounts {
  readonly rental?: number
  readonly draw?: number
}

/** The most digits a press's amount has: ¥10,000 at a press is how some rent. */
export const PRESS_DIGITS = 5

/** What a press adds at each corner, by what the corner is called (`cornerOf`: `4円パチ`). */
export type Presses = Readonly<Record<string, PressAmounts>>

type Fields = Readonly<Record<string, unknown>>

const isFields = (value: unknown): value is Fields => typeof value === "object" && value !== null && !Array.isArray(value)

const isPressAmount = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value > 0 && value < 10 ** PRESS_DIGITS

const amountsOf = (value: unknown): PressAmounts =>
  isFields(value) ? { ...(isPressAmount(value["rental"]) ? { rental: value["rental"] } : {}), ...(isPressAmount(value["draw"]) ? { draw: value["draw"] } : {}) } : {}

const parsed = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

/** The presses a device keeps, as they were written: none of what does not read as an amount. */
export const pressesOf = (written: string | undefined): Presses => {
  const kept = written === undefined ? undefined : parsed(written)
  return isFields(kept) ? Object.fromEntries(Object.entries(kept).map(([corner, amounts]) => [corner, amountsOf(amounts)])) : {}
}

/** The presses as they are written, with one corner's set. */
export const withPress = (written: string | undefined, corner: string, amounts: PressAmounts): string => JSON.stringify({ ...pressesOf(written), [corner]: amounts })

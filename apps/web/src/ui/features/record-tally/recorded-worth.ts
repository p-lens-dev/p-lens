import { loadRecordedValue } from "../../../application/pachislot/recorded-value"
import type { Services } from "../../../application/services"
import type { BookId } from "../../../core/book/book"
import { toPlainString, type Decimal } from "../../../core/decimal/decimal"
import type { PlayId } from "../../../core/play/play"
import type { YenTally } from "../../../core/tally/tally"
import type { YenTallyEditingGiven } from "./yen-tally-editing"

const numberOf = (value: Decimal): number => Number(toPlainString(value))

/** What a play at no parlor is worth, its cash the outlay less what it drew from savings the book does not keep and was begun with. */
export const recordedWorthOf = (services: Pick<Services, "session" | "catalog" | "pachislot">, bookId: BookId, playId: PlayId, tally: YenTally): NonNullable<YenTallyEditingGiven["recordedWorth"]> => {
  const beside = tally.settlement === undefined || tally.settlement.type === "cash-and-prizes" ? 0 : numberOf(tally.outlay) - numberOf(tally.settlement.cash)
  const cashOf = (outlay: number): number => Math.max(0, outlay - beside)
  return {
    cashOf,
    recorded: () =>
      tally.gameKind === "pachislot"
        ? loadRecordedValue(services.session, services.catalog, services.pachislot, bookId, { id: playId, theoreticalValue: tally.theoreticalValue, spent: { outlay: cashOf(numberOf(tally.outlay)) } })
        : Promise.resolve(undefined),
  }
}

import type { IsoDate } from "../calendar/calendar"
import { renderCommodity, tokenCommodity, type TokenKind } from "../commodity/commodity"
import { compare, isNegative, isZero, type Decimal } from "../decimal/decimal"
import { parlorAccount, savingsAccount } from "../journal/accounts"
import { Err, Ok, type Result } from "../result/result"
import { rateOn, renderPricePoint, workedOut, type PricePoint } from "../valuation/valuation"
import { identityTags, sameIdentity, sameNamed, samePool, type Parlor, type ParlorIdentity, type SavingsPool } from "./parlor"
import { asParlorId, keptIn } from "./kept"
import { sameParlorName } from "./search"
import { EMPTY_PARLOR_LIST, isWritableParlorName, type Merged, type SharedParlor } from "./shared"

/**
 * A play about to start at a parlor's pool: the parlor — listed, or submitted
 * and waiting — the pool its terms make, and the exchange rate those terms
 * state for the day.
 */
export interface PoolOpening {
  readonly identity: ParlorIdentity
  readonly parlorName: string
  readonly pool: SavingsPool
  readonly rate: Decimal
  readonly date: IsoDate
}

export type OpeningProblem =
  | { readonly type: "name-unwritable"; readonly name: string }
  /** Another parlor the book keeps has this name, widths, case, spaces and marks aside, and their accounts would be the same or told apart by nobody. */
  | { readonly type: "name-taken"; readonly name: string }
  | { readonly type: "rate-not-positive" }

/** An opening under the name a book that keeps these has the pool under, or has its parlor under where it lacks the pool: as it was given where it keeps none of it. */
export const openingIn = (opening: PoolOpening, parlors: readonly Parlor[]): PoolOpening => ({
  ...opening,
  parlorName: keptIn(parlors, EMPTY_PARLOR_LIST)({ identity: opening.identity, name: opening.parlorName, pools: [] }, opening.pool).name,
})

/** An opening that can be written into a book with these parlors, or the first reason it cannot. */
export const checkOpening = (opening: PoolOpening, parlors: readonly Parlor[]): Result<PoolOpening, OpeningProblem> => {
  if (!isWritableParlorName(opening.parlorName)) return Err({ type: "name-unwritable", name: opening.parlorName })
  if (parlors.some((parlor) => sameParlorName(parlor.name, opening.parlorName) && !sameIdentity(parlor.identity, opening.identity))) return Err({ type: "name-taken", name: opening.parlorName })
  return isNegative(opening.rate) || isZero(opening.rate) ? Err({ type: "rate-not-positive" }) : Ok(opening)
}

const commodityOf = (opening: PoolOpening): string => tokenCommodity(opening.pool.kind, opening.parlorName, opening.pool.tier)

const isOpened = (opening: PoolOpening, parlor: Parlor): boolean => sameNamed(parlor, { identity: opening.identity, name: opening.parlorName })

const kept = (opening: PoolOpening, parlors: readonly Parlor[]): boolean =>
  parlors.some((parlor) => isOpened(opening, parlor) && parlor.pools.some((pool) => samePool(pool, opening.pool)))

/**
 * What opening a pool writes into a book: its commodity and account, if the
 * book does not keep that pool yet, and the day's rate, if the rate in force
 * on the day is not already that, whichever day it was set. Either may be
 * nothing.
 */
export interface OpeningText {
  readonly declarations: string | undefined
  readonly price: string | undefined
}

export const openingText = (opening: PoolOpening, parlors: readonly Parlor[], prices: readonly PricePoint[]): OpeningText => {
  const commodity = commodityOf(opening)
  const current = rateOn(prices, commodity, opening.date)
  return {
    declarations: kept(opening, parlors)
      ? undefined
      : [
          `commodity 1. ${renderCommodity(commodity)}`,
          `account ${savingsAccount(opening.pool.kind, opening.parlorName, opening.pool.tier)}  ; ${identityTags(opening.identity).map(([tag, value]) => `${tag}: ${value}`).join(", ")}`,
          "",
        ].join("\n"),
    price:
      current !== undefined && compare(current.rate, opening.rate) === 0
        ? undefined
        : renderPricePoint({ date: opening.date, commodity, ...workedOut(opening.rate) }),
  }
}

/** The parlor as the book keeps it once the pool is open. */
export const parlorOpened = (opening: PoolOpening, parlors: readonly Parlor[]): Parlor => {
  const existing = parlors.find((parlor) => isOpened(opening, parlor))
  const pools = existing?.pools ?? []
  return {
    identity: opening.identity,
    name: opening.parlorName,
    pools: pools.some((pool) => samePool(pool, opening.pool)) ? pools : [...pools, opening.pool],
  }
}

/** The declaration that makes a book know a parlor where nothing is saved at it yet: the branch its savings will stand under, tagged as they will be. */
export const parlorDeclaration = (parlor: Pick<Parlor, "identity" | "name">, kind: TokenKind): string =>
  `account ${parlorAccount(kind, parlor.name)}  ; ${identityTags(parlor.identity).map(([tag, value]) => `${tag}: ${value}`).join(", ")}\n`

/**
 * A listed parlor as a book that keeps these has it: the one it keeps under
 * the list's id, under one merged into it, or under a submission the list
 * took for it; else as the list names it, with no pools. None where the book
 * could not write its name, or keeps another parlor under it.
 */
export const listedParlorIn = (parlors: readonly Parlor[], shared: SharedParlor, merged: readonly Merged[]): Parlor | undefined => {
  const listed: Parlor = { identity: { type: "listed", id: asParlorId(shared.id) }, name: shared.name, pools: [] }
  const kept = keptIn(parlors, { parlors: [shared], merged })(listed)
  if (kept !== listed) return kept
  return isWritableParlorName(shared.name) && !parlors.some((parlor) => sameParlorName(parlor.name, shared.name)) ? listed : undefined
}

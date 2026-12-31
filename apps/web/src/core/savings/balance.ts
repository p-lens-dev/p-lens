import type { IsoDate } from "../calendar/calendar"
import { tokenCommodity } from "../commodity/commodity"
import { negate, toPlainString, type Decimal } from "../decimal/decimal"
import { ACCOUNTS, savingsAccount } from "../journal/accounts"
import { describedBy, type Entry } from "../journal/entry"
import { identityTags, type Parlor, type SavingsPool } from "../parlor/parlor"

/** The tag an entry about savings and no tally carries, saying which it is: an opening balance, an adjustment, a prize exchange, or a forfeiture. */
export const SAVINGS_TAG = "savings"

/** What the tag says an entry about savings is. */
export type SavingsEntryKind = "opening" | "adjustment" | "prize-exchange" | "forfeiture"

/**
 * The tag an entry about savings is known by, as a tally's is by its
 * `play-id`: given once, as it is written, and never again, so that the
 * same entry met in two copies of a book is told from two alike.
 */
const SAVINGS_ID_TAG = "savings-id"

/** The tag an adjustment says the tokens counted by: what the parlor said was there at the end of its day, which stays so whatever else the book comes to hold. */
const SAVINGS_COUNTED_TAG = "savings-counted"

/** The tags every entry about savings and no tally carries: whose they are, which it is, and its id. */
export const savingsTags = (parlor: Parlor, what: SavingsEntryKind, id: string): Entry["tags"] => [...identityTags(parlor.identity), [SAVINGS_TAG, what], [SAVINGS_ID_TAG, id]]

/**
 * The accounts savings are set against, as a book declares them. Neither is
 * revenue nor an expense: savings a person already had, and a count put
 * right, are no tally's result, so they are kept out of every income
 * statement, in equity.
 */
const EQUITY_DECLARATIONS = ["account 純資産                         ; type: E", `account ${ACCOUNTS.openingBalance}`, `account ${ACCOUNTS.balanceAdjustment}`, ""].join("\n")

/** Whether a book's accounts already declare what savings are set against. */
const declaresEquity = (accounts: string): boolean => accounts.split("\n").some((line) => line.startsWith(`account ${ACCOUNTS.openingBalance}`))

/** A book's accounts with what savings are set against declared, once: a book made before savings could be set has none. */
export const withEquityDeclared = (accounts: string): string => (declaresEquity(accounts) ? accounts : `${accounts.replace(/\n*$/, "")}\n\n${EQUITY_DECLARATIONS}`)

/** Savings at one pool of one parlor, on a day: where an entry that sets them writes, and the id it is given. */
export interface SavingsAt {
  readonly id: string
  readonly parlor: Parlor
  readonly pool: SavingsPool
  readonly date: IsoDate
}

const settingEntry = (at: SavingsAt, what: Extract<SavingsEntryKind, "opening" | "adjustment">, title: string, against: string, tokens: Decimal, counted?: Decimal): Entry => {
  const commodity = tokenCommodity(at.pool.kind, at.parlor.name, at.pool.tier)
  return {
    date: at.date,
    description: describedBy(at.parlor.name, title),
    tags: [...savingsTags(at.parlor, what, at.id), ...(counted === undefined ? [] : [[SAVINGS_COUNTED_TAG, toPlainString(counted)] as const])],
    postings: [
      { account: savingsAccount(at.pool.kind, at.parlor.name, at.pool.tier), amount: { quantity: tokens, commodity }, kind: "real" },
      { account: against, amount: { quantity: negate(tokens), commodity }, kind: "real" },
    ],
  }
}

/** The savings a person already had at a pool when they began keeping the book, as one entry. */
export const openingBalanceEntry = (at: SavingsAt, tokens: Decimal): Entry => settingEntry(at, "opening", "開始残高", ACCOUNTS.openingBalance, tokens)

/** A pool's savings put right by so many tokens, more or fewer, as one entry: what the parlor says is there, where the book had drifted from it. */
export const balanceAdjustmentEntry = (at: SavingsAt, difference: Decimal, counted: Decimal): Entry => settingEntry(at, "adjustment", "残高調整", ACCOUNTS.balanceAdjustment, difference, counted)

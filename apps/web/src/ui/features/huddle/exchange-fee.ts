import { compare, decimal, isZero, parseDecimal, toPlainString, ZERO, type Decimal } from "../../../core/decimal/decimal"
import { tidyTyped } from "../../../core/text/tidy"

/** The exchange fee a room is reckoned with until one is typed: none. */
export const NO_EXCHANGE_FEE = "0"

const FEE = /^\d+(\.\d{1,2})?$/

const HUNDRED = decimal(100n, 0)

/** A broker's fee as typed, in percent: to two places at most and below 100, none where the field is empty, or nothing where it does not read. */
export const readExchangeFee = (typed: string): Decimal | undefined => {
  const tidied = tidyTyped(typed)
  if (tidied === "") return ZERO
  const parsed = FEE.test(tidied) ? parseDecimal(tidied) : undefined
  return parsed?.ok === true && compare(parsed.value, HUNDRED) < 0 ? parsed.value : undefined
}

/** The fee a room is reckoned with: the one typed, or none where it does not read. */
export const exchangeFeeReckoned = (typed: string): Decimal => readExchangeFee(typed) ?? ZERO

/** What is said of the fee beside the step tokens are counted out in: nothing where there is none. */
export const exchangeFeeText = (feePercent: Decimal): string => (isZero(feePercent) ? "" : `（交換手数料${toPlainString(feePercent)}%を引いた額）`)

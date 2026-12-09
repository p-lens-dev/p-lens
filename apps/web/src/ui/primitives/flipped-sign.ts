/** A minus a person may have typed before a number: the plain one, the full-width one, or the true minus sign. */
const LEADING_MINUS = /^\s*[-－−]\s*/

/** Whether a number as typed has a minus before it. */
export const typedNegative = (typed: string): boolean => LEADING_MINUS.test(typed)

/** A number as typed without its sign, so the sign can be drawn beside the field and never be typed over. */
export const unsignedOf = (typed: string): string => typed.replace(LEADING_MINUS, "").replace(/^\s*[+＋]\s*/, "")

/**
 * What a field showing a number without its sign comes to once retyped: the
 * sign it had kept, unless a minus was typed with the digits.
 */
export const retypedKeepingSign = (signed: string, typed: string): string =>
  typedNegative(typed) ? typed : typedNegative(signed) ? `-${unsignedOf(typed)}` : unsignedOf(typed)

/** A minus drawn before a field showing a number without its sign, where the number has one. */
export const minusShownOf = (typed: string): { readonly prefix?: string } => (typedNegative(typed) ? { prefix: "−" } : {})

/** A number as typed with its sign turned over: a minus taken off where it has one, put before it where not. */
export const flippedSign = (typed: string): string => (LEADING_MINUS.test(typed) ? typed.replace(LEADING_MINUS, "") : `-${typed.trimStart()}`)

import { rankOf, type Stance } from "./stance"

/** A sample book's title: the rank of the stance it was made in, then サンプル帳簿, as Sサンプル帳簿 — no picture before it, as a book a person keeps has, so that among them it is plainly a sample. */
export const sampleTitleOf = (stance: Stance): string => `${rankOf(stance)}サンプル帳簿`

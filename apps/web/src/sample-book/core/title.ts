import { rankOf, type Stance } from "./stance"

const SAMPLE = "サンプル帳簿"

/** A sample book's title: the rank of the stance it was made in, then サンプル帳簿, as Sサンプル帳簿 — no picture before it, as a book a person keeps has, so that among them it is plainly a sample. */
export const sampleTitleOf = (stance: Stance): string => `${rankOf(stance)}${SAMPLE}`

/** The letters a sample book's title may open with: the ranks, S and A to F. */
const SAMPLE_TITLE = new RegExp(`^[SA-F]${SAMPLE}$`)

/** Whether a title is a sample book's as it was made, a rank before サンプル帳簿, a book renamed by its person being theirs: what neither the top bar nor the backup settings offer a backup of. */
export const isSampleTitle = (title: string | undefined): boolean => title !== undefined && SAMPLE_TITLE.test(title)

import { createSignal, type Accessor } from "solid-js"

/** Which of a tally's two figures is drawn in colour: what it made, until the person says what it was worth. Never both, which would be four colours side by side. */
export type Emphasis = "actual" | "theoretical"

export const EMPHASES: readonly Emphasis[] = ["actual", "theoretical"]

export const DEFAULT_EMPHASIS: Emphasis = "actual"

export const readEmphasis = (stored: string | undefined): Emphasis => EMPHASES.find((each) => each === stored) ?? DEFAULT_EMPHASIS

/** Which way a figure went, as `toneOf` tells it. */
type Way = "positive" | "negative" | "neutral"

const COLOURS: Readonly<Record<Emphasis, Readonly<Record<Exclude<Way, "neutral">, string>>>> = {
  actual: { positive: "text-positive", negative: "text-negative" },
  theoretical: { positive: "text-theoretical-positive", negative: "text-theoretical-negative" },
}

/** The class a figure is drawn in under an emphasis: the colour of the way it went where it is the one emphasised, and otherwise, or where it went neither way, the one of these it wears plain. */
export const lookUnder = (emphasised: Emphasis, figure: Emphasis, way: Way, plain: { readonly unmarked: string; readonly neutral: string }): string =>
  way === "neutral" ? plain.neutral : emphasised === figure ? COLOURS[figure][way] : plain.unmarked

const STORAGE_KEY = "p-lens.emphasis"

/** localStorage may be absent or refuse; neither is a reason to fail to draw. */
const storedEmphasis = (): string | undefined => {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? undefined
  } catch {
    return undefined
  }
}

const keepEmphasis = (chosen: Emphasis): void => {
  try {
    localStorage.setItem(STORAGE_KEY, chosen)
  } catch {
    return
  }
}

const [emphasised, setEmphasised] = createSignal<Emphasis>(readEmphasis(storedEmphasis()))

/** The figure drawn in colour: how the app looks, so kept on the device beside the theme. */
export const emphasis: Accessor<Emphasis> = emphasised

/** Draw this figure in colour and the other plain, from now and on this device's later visits. */
export const chooseEmphasis = (chosen: Emphasis): void => {
  setEmphasised(chosen)
  keepEmphasis(chosen)
}

/** The class of the colour in use for a figure that went this way, for showing the colours themselves. */
export const colourInUse = (way: Exclude<Way, "neutral">): string => COLOURS[emphasised()][way]

/** The class what was made is drawn in, `neutral` being what nothing made wears where it is not the text's own colour. */
export const actualLook = (way: Way, neutral = "text-text-primary"): string => lookUnder(emphasised(), "actual", way, { unmarked: "text-text-primary", neutral })

/** The class what it was worth is drawn in, `plain` being what it wears while it is not emphasised. */
export const theoreticalLook = (way: Way, plain = "text-text-primary"): string => lookUnder(emphasised(), "theoretical", way, { unmarked: plain, neutral: plain })

import { createSignal, Index, onCleanup, type JSX } from "solid-js"

/** How many dots follow the words at most. */
const DOTS = 4

/** How long each count of dots is shown, in milliseconds. */
const STEP = 400

/**
 * Words saying something is under way, followed by dots that count up to
 * four and start again. Every dot keeps its room while hidden, so the line
 * never changes width; the dots are not read out.
 */
export function BusyWords(props: { readonly words: string }): JSX.Element {
  const [shown, setShown] = createSignal(1)
  const ticking = setInterval(() => setShown((count) => (count % DOTS) + 1), STEP)
  onCleanup(() => clearInterval(ticking))
  return (
    <>
      {props.words}
      <span aria-hidden="true">
        <Index each={Array.from({ length: DOTS })}>{(_, at) => <span class={at < shown() ? undefined : "invisible"}>.</span>}</Index>
      </span>
    </>
  )
}

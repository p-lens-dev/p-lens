/**
 * Where a wait stands on screen.
 *
 * - `over`: the answer is there to be shown.
 * - `quiet`: waiting, and saying nothing yet.
 * - `shown`: the sign of waiting is up, and stays until the answer has come
 *   and the sign has been up long enough to be read.
 */
export type Wait = { readonly type: "over" } | { readonly type: "quiet" } | { readonly type: "shown"; readonly answered: boolean; readonly longEnough: boolean }

/**
 * What moves a wait on: the wait beginning, its answer coming, the quiet
 * running out, and the sign having been up long enough.
 */
export type WaitEvent = "began" | "answered" | "quiet-over" | "shown-long-enough"

/** A sign whose wait is answered, taken down once it has been up long enough. */
const settled = (wait: Wait & { readonly type: "shown" }): Wait => (wait.answered && wait.longEnough ? { type: "over" } : wait)

/** A wait after something happened to it. What cannot happen where it stands leaves it as it is. */
export const waitAfter = (wait: Wait, event: WaitEvent): Wait => {
  switch (event) {
    case "began":
      return wait.type === "over" ? { type: "quiet" } : wait.type === "shown" ? { ...wait, answered: false } : wait
    case "answered":
      return wait.type === "quiet" ? { type: "over" } : wait.type === "shown" ? settled({ ...wait, answered: true }) : wait
    case "quiet-over":
      return wait.type === "quiet" ? { type: "shown", answered: false, longEnough: false } : wait
    case "shown-long-enough":
      return wait.type === "shown" ? settled({ ...wait, longEnough: true }) : wait
  }
}

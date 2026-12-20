import { Err, Ok, type Result } from "../../core/result/result"

/** Why text could not be put on the clipboard, or read off it: no clipboard here, or the browser said no. */
export type ClipboardError = { readonly type: "no-clipboard" } | { readonly type: "refused"; readonly detail: string }

/**
 * Put text on the clipboard. Browsers refuse it outside a secure page or
 * without a press behind it, so a refusal is an answer, not a surprise.
 */
export const copyText = async (text: string): Promise<Result<void, ClipboardError>> => {
  if (typeof navigator === "undefined" || navigator.clipboard === undefined) return Err({ type: "no-clipboard" })
  return navigator.clipboard.writeText(text).then(
    () => Ok(undefined),
    (reason: unknown) => Err({ type: "refused", detail: String(reason) }),
  )
}

/** Read the text on the clipboard, which a browser gives only on a press, and may ask the person about first: on an iPhone, by a ペースト to tap. */
export const pastedText = async (): Promise<Result<string, ClipboardError>> => {
  if (typeof navigator === "undefined" || navigator.clipboard?.readText === undefined) return Err({ type: "no-clipboard" })
  return navigator.clipboard.readText().then(
    (text) => Ok(text),
    (reason: unknown) => Err({ type: "refused", detail: String(reason) }),
  )
}

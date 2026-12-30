import { Err, Ok, type Result } from "../../core/result/result"
import type { HandedFile, Handover, HandoverFailure } from "../port/handover"

/** A place the person said to keep a file at: a file made there, or one that was there already for this to be written over. */
export interface KeptPlace {
  readonly createWritable: () => Promise<{ readonly write: (part: Blob) => Promise<void>; readonly close: () => Promise<void> }>
}

interface PlaceAsked {
  readonly suggestedName: string
  readonly types: readonly { readonly accept: Readonly<Record<string, readonly string[]>> }[]
}

/** The browser's `showSaveFilePicker`: the device's own screen of where to keep a file. */
export type AskPlace = (asked: PlaceAsked) => Promise<KeptPlace>

/** The browser's own, or none where it has none. */
export const browserAskPlace = (): AskPlace | undefined => (window as { readonly showSaveFilePicker?: AskPlace }).showSaveFilePicker?.bind(window)

const endingOf = (name: string): string => name.slice(name.lastIndexOf("."))

const isClosed = (cause: unknown): boolean => cause instanceof DOMException && cause.name === "AbortError"

const written = async (place: KeptPlace, { type, bytes }: HandedFile): Promise<Result<void, HandoverFailure>> => {
  try {
    const writing = await place.createWritable()
    await writing.write(new Blob([bytes], { type }))
    await writing.close()
    return Ok(undefined)
  } catch (cause) {
    return Err({ type: "handover-unwritten", detail: String(cause) })
  }
}

/**
 * A file handed over by asking where it is to be kept, on the device's own
 * screen: on Android it offers Google Drive among the rest, with no sign-in
 * and nothing of Google's asked by the app, where the share sheet refuses a
 * zip and a download goes to one folder unasked. A screen that could not be
 * opened — a press gone by, a browser that will not — leaves the file to be
 * handed over the `otherwise` way. One that was opened and closed is the
 * person's answer; and a place chosen that could not be written to is said,
 * never made up for by a file somewhere they did not choose. What stands at
 * that place is never taken away then: it may be the backup before this one.
 */
export const createPlaceAskingHandover = (ask: AskPlace, otherwise: Handover): Handover => ({
  ...otherwise,
  give: async (file) => {
    try {
      return await written(await ask({ suggestedName: file.name, types: [{ accept: { [file.type]: [endingOf(file.name)] } }] }), file)
    } catch (cause) {
      return isClosed(cause) ? Err({ type: "handover-cancelled" }) : otherwise.give(file)
    }
  },
})

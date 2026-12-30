import type { Result } from "../../core/result/result"

/**
 * Why a file did not reach the person.
 *
 * - `handover-cancelled`: they were asked where to put it, and closed the question.
 * - `handover-unwritten`: they said where, and it could not be written there.
 */
export type HandoverFailure =
  | { readonly type: "handover-cancelled" }
  | { readonly type: "handover-unwritten"; readonly detail: string }
  | { readonly type: "handover-unavailable"; readonly detail: string }

/** A drive away from the device that the device's own screens of files reach, with nothing asked of it by the app. */
export type CloudDrive = "icloud" | "google"

/** A file as it is handed over: what it is named, what kind it is as a media type, and its bytes. */
export interface HandedFile {
  readonly name: string
  readonly type: string
  readonly bytes: Uint8Array<ArrayBuffer>
}

/**
 * A file handed to the person, to save wherever they choose — a folder on
 * the device, iCloud Drive, anything the device offers. Where it ends up is
 * theirs to decide and is never learned.
 */
export interface Handover {
  /** The drive a person is likeliest to reach by it on this device, for a button to name; none where there is none to name. */
  readonly cloudDrive: CloudDrive | undefined
  readonly give: (file: HandedFile) => Promise<Result<void, HandoverFailure>>
  /**
   * Whether a file given now reaches the person with no press of its own:
   * a device that asks where a file goes takes it only on a press, and
   * a press counts for a moment only, so a file made after it has gone by
   * waits for another.
   */
  readonly givesNow: () => boolean
}

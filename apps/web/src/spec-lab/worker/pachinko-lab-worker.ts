/// <reference lib="webworker" />

import type { Envelope } from "@p-lens/contracts/pachinko"
import instantiate, { layOut, workBack } from "@p-lens/pachinko-lab/pachinko_lab.js"
import wasmAddress from "@p-lens/pachinko-lab/pachinko_lab_bg.wasm?url"

import { fetchUnlessStalled } from "../../download/unless-stalled"
import type { LabCall } from "../port/spec-lab"
import type { LabQuestion, LabReply } from "../protocol/messages"

/**
 * The lab's engine runs here, never on the page's thread, and its wasm is
 * fetched as the first question comes: by nobody who does not open a lab.
 */

/** How long the wasm may go without a byte arriving, in milliseconds. */
const STALLED_AFTER = 30_000

const CALLS: Readonly<Record<LabCall, (request: string) => string>> = { layOut, workBack }

const held: { ready: Promise<unknown> | undefined } = { ready: undefined }

const ready = (): Promise<unknown> => {
  const pending = held.ready ?? WebAssembly.compileStreaming(fetchUnlessStalled(wasmAddress, STALLED_AFTER)).then((module) => instantiate({ module_or_path: module }))
  held.ready = pending
  pending.catch(() => {
    held.ready = undefined
  })
  return pending
}

const answerTo = ({ id, call, request }: LabQuestion): LabReply => {
  const envelope = JSON.parse(CALLS[call](JSON.stringify(request))) as Envelope<unknown>
  return envelope.ok ? { type: "answered", id, answer: envelope.value } : { type: "refused", id, failure: { type: "engine", error: envelope.error } }
}

self.onmessage = (event: MessageEvent<LabQuestion>): void => {
  void ready()
    .then(() => answerTo(event.data))
    .catch((cause: unknown): LabReply => ({ type: "refused", id: event.data.id, failure: { type: "engine-unavailable", detail: String(cause) } }))
    .then((reply) => self.postMessage(reply))
}

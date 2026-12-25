import { Err, Ok } from "../../core/result/result"
import type { LabCalls, SpecLab } from "../port/spec-lab"
import type { LabQuestion, LabReply } from "../protocol/messages"

/** What went wrong with the worker: a script that never loaded fires a plain event with no message at all, whatever the type says. */
const detailOf = (event: ErrorEvent): string => (typeof event.message === "string" && event.message !== "" ? event.message : "the spec lab's worker could not be loaded")

/**
 * The only way to the lab's engine. The worker — and with it the engine's
 * wasm — is not started until a lab is opened; one that breaks is let go,
 * whoever waits on it hears so, and the next question starts another.
 */
export const createSpecLabClient = (spawn: () => Worker): SpecLab => {
  const waiting = new Map<number, (reply: LabReply) => void>()
  const held: { worker: Worker | undefined; next: number } = { worker: undefined, next: 1 }
  const abandon = (detail: string): void => {
    const stranded = [...waiting]
    waiting.clear()
    held.worker?.terminate()
    held.worker = undefined
    stranded.forEach(([id, hear]) => hear({ type: "refused", id, failure: { type: "engine-unavailable", detail } }))
  }
  const started = (): Worker => {
    const worker = spawn()
    worker.onmessage = (event: MessageEvent<LabReply>) => {
      const hear = waiting.get(event.data.id)
      waiting.delete(event.data.id)
      hear?.(event.data)
    }
    worker.onerror = (event) => abandon(detailOf(event))
    held.worker = worker
    return worker
  }
  return {
    ask: (call, request) =>
      new Promise((settle) => {
        const id = held.next++
        waiting.set(id, (reply) => settle(reply.type === "answered" ? Ok(reply.answer as LabCalls[typeof call]["answer"]) : Err(reply.failure)))
        const question: LabQuestion = { id, call, request }
        ;(held.worker ?? started()).postMessage(question)
      }),
  }
}

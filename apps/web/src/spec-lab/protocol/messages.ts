import type { EngineFailure } from "../../pachinko-engine/protocol/messages"
import type { LabCall, LabCalls } from "../port/spec-lab"

/** What the page asks the lab's worker, by an id its answer carries. */
export interface LabQuestion {
  readonly id: number
  readonly call: LabCall
  readonly request: LabCalls[LabCall]["request"]
}

/** What the worker says back. */
export type LabReply =
  | { readonly type: "answered"; readonly id: number; readonly answer: unknown }
  | { readonly type: "refused"; readonly id: number; readonly failure: EngineFailure }

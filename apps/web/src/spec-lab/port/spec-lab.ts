import type { BenchDto, LayOutRequest, WorkBackDto, WorkBackRequest } from "@p-lens/contracts/pachinko"

import type { Result } from "../../core/result/result"
import type { EngineFailure } from "../../pachinko-engine/protocol/messages"

/** The lab's calls, each with its request and its answer. */
export interface LabCalls {
  /** A machine laid out: its chances, its 継続率 and its figures. */
  readonly layOut: { readonly request: LayOutRequest; readonly answer: BenchDto }
  /** What a machine comes to with its chances set and its 継続率 worked back. */
  readonly workBack: { readonly request: WorkBackRequest; readonly answer: WorkBackDto }
}

export type LabCall = keyof LabCalls

/** Where a machine is moved. */
export interface SpecLab {
  readonly ask: <C extends LabCall>(call: C, request: LabCalls[C]["request"]) => Promise<Result<LabCalls[C]["answer"], EngineFailure>>
}

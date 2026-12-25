import type { LabFiguresDto } from "@p-lens/contracts/pachinko"

import { borderOf } from "../../core/pachinko/theoretical-value"

/** The border of a machine's figures at a ball's value. */
export const borderAt =
  (ballValue: number) =>
  ({ roundChanceOneIn, ballsPerRound }: LabFiguresDto): number =>
    borderOf({ roundChanceOneIn, payoutPerRound: ballsPerRound }, ballValue)

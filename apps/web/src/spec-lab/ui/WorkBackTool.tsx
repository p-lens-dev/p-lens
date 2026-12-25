import type { ProbabilityDto } from "@p-lens/contracts/pachinko"
import { createMemo, createResource, createSignal, Show, type JSX } from "solid-js"

import { EVEN_BALL_VALUE } from "../../core/pachinko/theoretical-value"
import type { Result } from "../../core/result/result"
import { useApp } from "../../ui/context"
import { Button } from "../../ui/primitives/button"
import { createNudge, redText } from "../../ui/primitives/nudge"
import { ButtonPopover } from "../../ui/primitives/popover"
import { TextField } from "../../ui/primitives/text-field"
import { describeError } from "../../ui/wording/errors"
import { probabilityText } from "../../ui/features/pachinko/formulas/spec-text"
import { chanceOfRate, type Machine, type WorkedChance } from "../application/lab"
import { borderAt } from "./border"
import { borderFigure, describeProblem, EVEN_BORDER, spanText, UNREACHABLE, UNTOLD, WORK_BACK } from "./wording"

/** A machine still being made, its mode's chance not known yet: the spec with one put in its place to be moved. */
export interface Unfinished {
  readonly machine: Machine
  /** Whether every other chance is there, without which the border is nobody's. */
  readonly bordered: boolean
}

interface Props {
  /** The mode, as the spec names it. */
  readonly modeId: string
  /** The 残保留 play goes on to from the mode, by name; none where there is none. */
  readonly leftover: readonly string[]
  /** Whether that 残保留 is likelier drawn at the mode's own chance, as it opens. */
  readonly startsAlike: boolean
  /** The machine as it stands, its 残保留 at the mode's own chance or not; or what has to be typed first, in words. */
  readonly machineWhen: (alike: boolean) => Result<Unfinished, string>
  readonly onTaken: (chance: ProbabilityDto, alike: boolean) => void
}

function WorkBack(props: Props & { readonly onDone: () => void }): JSX.Element {
  const app = useApp()
  const [percent, setPercent] = createSignal("")
  const [alike, setAlike] = createSignal(props.leftover.length > 0 && props.startsAlike)
  const unfinished = createMemo(() => props.machineWhen(alike()))
  const [worked] = createResource(
    () => ((found) => (found.ok && percent().trim() !== "" ? { machine: found.value.machine, percent: percent() } : undefined))(unfinished()),
    ({ machine, percent }) => chanceOfRate(app.services.specLab, machine, props.modeId, percent, borderAt(EVEN_BALL_VALUE)),
  )
  const answer = (): WorkedChance | undefined => {
    const outcome = percent().trim() === "" || !unfinished().ok ? undefined : worked.latest
    return outcome?.ok === true ? outcome.value : undefined
  }
  const found = () => ((each) => (each?.type === "found" ? each : undefined))(answer())
  const bordered = () => ((each) => each.ok && each.value.bordered)(unfinished())
  const failing = (): string | undefined => {
    const machine = unfinished()
    if (!machine.ok) return WORK_BACK.first(machine.error)
    const outcome = worked.latest
    if (percent().trim() !== "" && outcome?.ok === false) return describeError(outcome.error)
    const told = answer()
    return told?.type === "wrong" ? describeProblem(told.problem) : told?.type === "unreachable" ? UNREACHABLE : undefined
  }
  const waiting = createNudge()
  const take = (): void => {
    const chance = worked.loading ? undefined : found()?.chance
    if (chance === undefined) return waiting.nudge()
    props.onTaken(chance, alike())
    props.onDone()
  }
  return (
    <div class="flex flex-col gap-3">
      <p class="text-xs text-text-muted">{WORK_BACK.note}</p>
      <div class="w-32">
        <TextField label={WORK_BACK.rate} value={percent()} onChange={setPercent} inputMode="decimal" suffix="%" invalid={waiting.red() || answer()?.type === "wrong"} onFocus={waiting.settle} />
      </div>
      <Show when={props.leftover.length > 0}>
        <label class="flex cursor-pointer items-center gap-2 self-start text-sm text-text-primary">
          <input type="checkbox" checked={alike()} onChange={(event) => setAlike(event.currentTarget.checked)} class="size-5 shrink-0 accent-accent" />
          {WORK_BACK.alike(props.leftover)}
        </label>
      </Show>
      <dl class="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1" aria-live="polite">
        <dt class="text-xs text-text-muted">{WORK_BACK.chance}</dt>
        <dd class="text-right text-lg font-bold tabular-nums text-text-primary">{((each) => (each === undefined ? UNTOLD : probabilityText(each.chance)))(found())}</dd>
        <dt class="text-xs text-text-muted">{EVEN_BORDER}</dt>
        <dd class="text-right tabular-nums text-text-primary">{((each) => (each === undefined || !bordered() ? UNTOLD : borderFigure(borderAt(EVEN_BALL_VALUE)(each.figures))))(found())}</dd>
      </dl>
      <p class="min-h-8 text-xs" classList={failing() === undefined ? { "text-text-muted": true } : redText(waiting.red())}>
        {failing() ?? spanText(bordered() ? found()?.span : undefined)}
      </p>
      <Button class="self-end" size="small" onClick={take}>
        {WORK_BACK.take}
      </Button>
    </div>
  )
}

/**
 * Working a mode's chance back from the 継続率 its maker publishes, beside
 * the field the chance goes in: where a formula is being made, and the
 * chance itself is seldom on the sheet.
 */
export function WorkBackTool(props: Props): JSX.Element {
  return <ButtonPopover label={WORK_BACK.open}>{(close) => <WorkBack {...props} onDone={close} />}</ButtonPopover>
}

import { Show, type JSX } from "solid-js"

import type { FormulaId } from "../../../../core/pachislot/formula"
import type { ChosenPrior, PriorSelection } from "../../../../core/pachislot/prior"
import { playable, type Choice } from "../../../../core/pachislot/selecting"
import type { PachislotMachineDetail } from "../../../../core/catalog/catalog"
import { HeartIcon, MedalIcon, MiddleIcon, PointerIcon, QuestionIcon } from "../../../primitives/icons"
import { redRing, type Nudge } from "../../../primitives/nudge"
import { HintedIconButton } from "../../../primitives/popover"
import { Select, type SelectOption } from "../../../primitives/select"
import { useMoves } from "../../../navigation/moves"
import { formulaChoiceAmong } from "../../../wording/pachislot/formula"
import { KindMark } from "../formulas/KindMark"
import { distributionMeasure } from "../../../../core/pachislot/measure"
import { chosenPriorOf, priorOptions, priorValue } from "../prior-choice"

type Reason = Choice["by"] | PriorSelection["by"]

const REASONS: Readonly<Record<Exclude<Reason, "default">, { readonly icon: () => JSX.Element; readonly label: string }>> = {
  favorite: { icon: () => <HeartIcon filled />, label: "お気に入りから選ばれました" },
  ranking: { icon: () => <MedalIcon />, label: "検証とイチオシの順位で選ばれました" },
  middle: { icon: () => <MiddleIcon />, label: "仮説条件のうち、いちばん平均的なものが選ばれました" },
  person: { icon: () => <PointerIcon />, label: "自分で選びました" },
}

/** Why a formula or a prior is the one chosen, as a small icon that arrives with it, set after the field's label; nothing for an even spread nobody chose. */
export function ChoiceReason(props: { readonly by: Reason }): JSX.Element {
  return (
    <Show when={props.by === "default" ? undefined : REASONS[props.by]} keyed>
      {(reason) => (
        <span
          class="flex size-3.5 shrink-0 items-center justify-center text-accent animate-[arrive_420ms_ease-out] [&_svg]:size-full"
          role="img"
          aria-label={reason.label}
          title={reason.label}
        >
          {reason.icon()}
        </span>
      )}
    </Show>
  )
}

/**
 * The formula a pachislot play will be weighed against, beside its machine:
 * chosen for you — your favourite, the middle of its hypotheses, or else the
 * best ranked — with an icon
 * saying which, or chosen by hand on the machine's page, which pressing it
 * opens: the machine's formulas side by side, one of them taken with
 * 「これを使う」. The question mark opens the one chosen. Before a machine
 * is chosen it is there, waiting: pressing it nudges the machine — or the
 * field itself, while the machine chosen is still being read — and the
 * button says what it is for.
 */
export function FormulaPicker(props: {
  readonly detail: PachislotMachineDetail | undefined
  readonly machineChosen: boolean
  readonly selection: Choice | undefined
  /** Whether which hypothesis is the middle one is still being worked out, and nothing is chosen until it is. */
  readonly finding: boolean
  /** The field's own nudge, for a press on it, or on starting the play, while nothing is chosen yet. */
  readonly nudge: Nudge
  /** Opens the machine's page, where its formulas are chosen from. */
  readonly onOpenMachine: (machineId: string) => void
  readonly onWaitingOnMachine: () => void
}): JSX.Element {
  const moves = useMoves()
  const press = (): void => {
    if (!props.machineChosen) props.onWaitingOnMachine()
    else if (props.detail === undefined) props.nudge.nudge()
    else props.onOpenMachine(props.detail.machine.id)
  }
  const waitingText = (): string => (props.finding ? "仮説条件を計算中" : props.machineChosen ? "算出条件を選ぶ" : "先に機種を選んでください")
  const nameOf = (chosen: Choice): string =>
    formulaChoiceAmong(
      chosen.listing.formula,
      (props.detail === undefined ? [] : playable(props.detail)).map((listing) => listing.formula),
    )
  const open = (formulaId: FormulaId): void => {
    if (props.detail !== undefined) moves.go({ kind: "pachislot-formula", machineId: props.detail.machine.id, formulaId })
  }
  const openSelected = (): void => {
    if (props.selection !== undefined) open(props.selection.listing.formula.id)
  }
  return (
    <div class="flex items-end gap-1">
      <div class="flex min-w-0 flex-1 flex-col gap-1.5">
        <span class="flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-text-secondary" id="pachislot-formula-field-label">
          算出条件
          <Show when={props.selection} keyed>
            {(selected) => <ChoiceReason by={selected.by} />}
          </Show>
        </span>
        <button
          type="button"
          aria-labelledby="pachislot-formula-field-label"
          aria-invalid={props.nudge.red()}
          onClick={press}
          onFocus={props.nudge.settle}
          classList={redRing(props.nudge.red())}
          class="flex h-10 items-center justify-between gap-2 rounded-[3px] bg-surface-input px-3 text-left focus:outline-2 focus:outline-offset-0 focus:outline-focus-ring"
        >
          <Show when={props.selection} keyed fallback={<span class="truncate text-text-placeholder">{waitingText()}</span>}>
            {(selected) => (
              <span class="flex min-w-0 items-center gap-2 text-text-primary">
                <KindMark kind={selected.listing.formula.kind} />
                <span class="truncate">{nameOf(selected)}</span>
              </span>
            )}
          </Show>
          <span class="text-text-muted" aria-hidden="true">
            ›
          </span>
        </button>
      </div>
      <HintedIconButton label="算出条件を見る" hint="算出条件の根拠が見れます" ready={props.selection !== undefined} onPress={openSelected} semipro>
        <QuestionIcon />
      </HintedIconButton>
    </div>
  )
}

/**
 * The prior a pachislot play's setting level is inferred from: an ordinary
 * day's stock spread unless a 設定配分 is kept as the favourite or one is chosen
 * here by hand. It is there from the first, like the formula beside it:
 * before a machine is chosen it waits, and pressing it nudges the machine.
 */
export function PriorPicker(props: {
  /** The machine chosen, with its 設定配分; none until one is, and the field then waits on it. */
  readonly detail: PachislotMachineDetail | undefined
  readonly selection: PriorSelection | undefined
  readonly onChoose: (prior: ChosenPrior) => void
  readonly onWaitingOnMachine: () => void
}): JSX.Element {
  const options = (): readonly SelectOption[] => {
    const detail = props.detail
    return detail === undefined || props.selection === undefined ? [] : priorOptions(detail.distributions, distributionMeasure)
  }
  const chosen = (): string | undefined => ((selection) => (selection === undefined ? undefined : priorValue(selection.prior)))(props.selection)
  return (
    <div class="flex items-end gap-1">
      <div class="min-w-0 flex-1">
        <Select
          label="設定配分"
          placeholder="先に機種を選んでください"
          options={options()}
          value={chosen()}
          onChange={(value) => props.onChoose(chosenPriorOf(value))}
          onEmptyPress={props.onWaitingOnMachine}
          labelMark={() => (
            <Show when={props.selection} keyed>
              {(selected) => <ChoiceReason by={selected.by} />}
            </Show>
          )}
        />
      </div>
    </div>
  )
}

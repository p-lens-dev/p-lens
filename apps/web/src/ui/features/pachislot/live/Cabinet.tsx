import { createMemo, createResource, createSignal, Show, type JSX } from "solid-js"
import { MainContent } from "solid-gathering-shell"

import { findMachines } from "../../../../application/catalog"
import type { ApplicationError } from "../../../../application/errors"
import { changeCabinet } from "../../../../application/live-play"
import { loadMachine } from "../../../../application/pachislot/formulas"
import { bookNameOf, shownNameOf, type MachineSummary } from "../../../../core/catalog/catalog"
import { machineMatches } from "../../../../core/catalog/description"
import { autoSelect, selectById, type Selection } from "../../../../core/formula/standing"
import type { MachineChange, PachislotDraft } from "../../../../core/live-play/draft"
import type { Formula } from "../../../../core/pachislot/formula"
import { selectPrior, type Prior } from "../../../../core/pachislot/prior"
import { snapshotOf } from "../../../../core/pachislot/snapshot"
import { readableBy, settingLevelsOf, type Weighing } from "../../../../core/pachislot/weighing"
import { parsePlayLog } from "../../../../core/play-log/checkpoint"
import { isWritableText } from "../../../../core/tally/validate"
import { useApp } from "../../../context"
import { useMoves } from "../../../navigation/moves"
import type { Place } from "../../../navigation/place"
import { Button } from "../../../primitives/button"
import { Combobox, holdsTypedOnly } from "../../../primitives/combobox"
import { QuestionIcon } from "../../../primitives/icons"
import { createNudge } from "../../../primitives/nudge"
import { HintedIconButton } from "../../../primitives/popover"
import { Select } from "../../../primitives/select"
import { settleTyping } from "../../../primitives/text-field"
import { toast } from "../../../primitives/toast"
import { InlineNumberInput } from "../../../primitives/inline-number-input"
import { modelNamesText } from "../../../wording/catalog"
import { describeError } from "../../../wording/errors"
import { UNWRITABLE_TEXT } from "../../../wording/fields"
import { diagnosisText, formulaChoiceAmong, UNDIAGNOSED } from "../../../wording/pachislot/formula"
import { useBookFavorites } from "../../live/book-favorites"
import { useStartForm, type CabinetChoice, type PachislotCabinetChoice } from "../../live/start-form"
import { ViewHeader } from "../../shell/ViewHeader"
import { ChoiceReason } from "../start/ChoiceFields"
import { cabinetFieldMasked } from "../../../wording/cabinet"
import { seal } from "../../../../mummer"
import { distributionMeasureOf, measureOf } from "../../../../core/pachislot/measure"
import { chosenPriorOf, priorOptions, priorValue, samePrior } from "../prior-choice"

/** What the 設定の自己診断 list holds while no setting level is said: no setting level's number. */
const UNDIAGNOSED_VALUE = "none"

/** Where saying a play's cabinet anew is: being typed, being kept, or failed to be kept. */
type Saving = { readonly type: "typing" } | { readonly type: "keeping" } | { readonly type: "failed"; readonly error: ApplicationError }

/**
 * Where a pachislot play in progress is said anew to be: the cabinet's
 * number, its machine and the formula it is weighed by. A play begun on
 * the wrong model of a machine — its figures unlike what the cabinet
 * feels like — is put on the right one here and not begun again. Nothing
 * of the seat as it was found is asked. The 設定配分 the play was begun
 * with stays while the machine does, until another is chosen here, as one
 * typed wrong at the start is put right; another machine brings its own.
 * A setting level the player has diagnosed the cabinet at (設定の自己診断)
 * is said here too: its setting level is still inferred, and its
 * theoretical value worked out at that level; another machine lets it go. What
 * the play has counted stands where the formula it is now weighed by names
 * it, and is let go of where that formula does not. It is laid out as the
 * start screen's machine is — the machine, its formula beside it with the
 * button that opens its grounds — with the cabinet's number
 * across from the heading, a small field left open, since the number
 * is what the screen is most often come to for. What is chosen is kept with
 * the start form, so a look at a formula's grounds and back does not lose
 * it.
 */
export function Cabinet(props: { readonly place: Place; readonly draft: PachislotDraft }): JSX.Element {
  const app = useApp()
  const moves = useMoves()
  const start = useStartForm()
  /** What is chosen so far: what was being chosen for this play, or the play as it is. */
  const chosen = (): CabinetChoice => {
    const kept = start.form().cabinet
    return kept?.playId === props.draft.id ? kept : { playId: props.draft.id, cabinetNumber: props.draft.cabinetNumber ?? "", machineId: props.draft.pachislot?.formula.machineId, formulaId: props.draft.pachislot?.formula.id }
  }
  const choose = (change: Partial<CabinetChoice>): void => start.update({ cabinet: { ...chosen(), ...change } })
  const weighingChoice = (): PachislotCabinetChoice => chosen().pachislot ?? { prior: undefined, diagnosedSettingLevel: props.draft.pachislot?.diagnosedSettingLevel }
  const chooseWeighing = (change: Partial<PachislotCabinetChoice>): void => choose({ pachislot: { ...weighingChoice(), ...change } })
  const machineId = createMemo(() => chosen().machineId)
  const formulaId = createMemo(() => chosen().formulaId)
  const cabinetNumber = createMemo(() => chosen().cabinetNumber)
  const [machineTyped, setMachineTyped] = createSignal("")
  const [saving, setSaving] = createSignal<Saving>({ type: "typing" })
  const nudge = createNudge()
  const [catalogued] = createResource(() => findMachines(app.services.catalog, "", "pachislot"))
  const machines = (): readonly MachineSummary[] => {
    const found = catalogued()
    return found?.ok === true && found.value.type === "found" ? found.value.machines : []
  }
  const [detail] = createResource(machineId, (id) => loadMachine(app.services.catalog, id))
  const favorites = useBookFavorites()
  /** The formula the play is to be weighed by: the one chosen, or — a machine just chosen — the one the machine's own standing gives. */
  const selection = createMemo((): Selection<Formula> | undefined => {
    const found = detail()
    const kept = found?.ok === true ? favorites.keptAmong(found.value.formulas.map((listing) => listing.formula.id)) : undefined
    if (found?.ok !== true || kept === undefined || found.value.machine.id !== machineId()) return undefined
    const byHand = formulaId()
    return (byHand === undefined ? undefined : selectById(found.value.formulas, byHand)) ?? autoSelect(found.value.formulas, measureOf(found.value.machine.releasedOn, app.services.now()), kept)
  })
  const formulas = (): readonly Formula[] => {
    const found = detail()
    return found?.ok === true && found.value.machine.id === machineId() ? found.value.formulas.map((listing) => listing.formula) : []
  }
  /** The 設定配分 the play is to be weighed by: the one chosen here by hand; else, on the machine it is on, the one it was begun with; on another, a book's favourite or the ordinary day's. */
  const prior = createMemo(
    (): Prior | undefined => {
      const found = detail()
      if (found?.ok !== true || found.value.machine.id !== machineId()) return undefined
      const byHand = weighingChoice().prior
      const before = props.draft.pachislot
      if (byHand === undefined && before !== undefined && before.formula.machineId === found.value.machine.id) return before.prior
      const kept = favorites.keptAmong(found.value.distributions.map((listing) => listing.formula.id))
      return kept === undefined ? undefined : selectPrior(found.value.distributions, distributionMeasureOf(found.value.machine.releasedOn, app.services.now()), byHand, kept).prior
    },
    undefined,
    { equals: samePrior },
  )
  const priorChoices = () => ((found) => (found?.ok === true && found.value.machine.id === machineId() ? priorOptions(found.value.distributions, distributionMeasureOf(found.value.machine.releasedOn, app.services.now())) : []))(detail())
  /** The setting levels of the formula chosen, which a diagnosis may name. */
  const settingLevels = (): readonly number[] => ((formula) => (formula === undefined ? [] : settingLevelsOf(snapshotOf(formula))))(selection()?.listing.formula)
  /** The setting level diagnosed, where the formula chosen has it. */
  const diagnosed = (): number | undefined => ((level) => (level !== undefined && settingLevels().includes(level) ? level : undefined))(weighingChoice().diagnosedSettingLevel)
  const formulaChanged = (): boolean => ((formula) => formula !== undefined && formula.id !== props.draft.pachislot?.formula.id)(selection()?.listing.formula)
  const chosenMachineLabel = (): string | undefined => machines().find((machine) => machine.id === machineId())?.name
  const machineTypedOnly = (): boolean => holdsTypedOnly(machineTyped(), chosenMachineLabel())
  const unwritable = (): boolean => !isWritableText(cabinetNumber())
  /**
   * The machine the play is put on, where it is another than it is on, or
   * the same one weighed by another formula, another 設定配分 or another
   * diagnosis; none where nothing of it changed. Its readings are read
   * again only for another formula.
   */
  const machineChange = (): MachineChange | undefined => {
    const found = detail()
    const formula = selection()?.listing.formula
    const weighed = prior()
    const before = props.draft.pachislot
    if (found?.ok !== true || formula === undefined || weighed === undefined) return undefined
    const level = diagnosed()
    const weighing: Weighing = { formula: before !== undefined && !formulaChanged() ? before.formula : snapshotOf(formula), prior: weighed, ...(level === undefined ? {} : { diagnosedSettingLevel: level }) }
    if (before !== undefined && !formulaChanged() && samePrior(before.prior, weighed) && before.diagnosedSettingLevel === level) return undefined
    const read = parsePlayLog(props.draft.log)
    return { type: "pachislot", name: bookNameOf(found.value.machine), weighing, readings: formulaChanged() && read.ok ? readableBy(weighing.formula, read.value) : undefined }
  }
  /** A machine chosen whose formula is not yet known: its formulas are still being read, or it has none to weigh a play by. */
  const waitingOnFormula = (): boolean => machineId() !== undefined && selection() === undefined
  const openSelected = (): void => {
    const formula = selection()?.listing.formula
    if (formula !== undefined) moves.go({ kind: "pachislot-formula", machineId: formula.machineId, formulaId: formula.id })
  }
  const save = async (): Promise<void> => {
    settleTyping()
    if (saving().type === "keeping") return
    if (unwritable() || machineTypedOnly() || waitingOnFormula()) {
      nudge.nudge()
      return
    }
    setSaving({ type: "keeping" })
    const changed = await changeCabinet(app.services.drafts, props.draft, { cabinetNumber: cabinetNumber().trim() === "" ? undefined : cabinetNumber().trim(), machine: machineChange() })
    if (!changed.ok) {
      setSaving({ type: "failed", error: changed.error })
      return
    }
    start.update({ cabinet: undefined })
    toast({ title: "保存しました", stays: "blink" })
    app.played()
    moves.replace({ kind: "live-play", playId: props.draft.id })
  }
  return (
    <MainContent header={<ViewHeader place={props.place} title="台・機種の変更" />}>
      <form
        autocomplete="off"
        class="flex max-w-5xl flex-col gap-5 p-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        <section class="flex flex-col gap-4" aria-labelledby="cabinet-machine">
          <div class="flex items-center justify-between gap-2 border-b border-border pb-1">
            <h2 id="cabinet-machine" class="text-sm font-bold text-text-primary">
              機種設定
            </h2>
            <div class="flex h-6 shrink-0 items-center gap-1 text-xs font-bold" classList={{ "text-text-primary": !unwritable(), "text-negative": unwritable() }}>
              <InlineNumberInput label="台番号" value={cabinetNumber()} onInput={(cabinetNumber) => choose({ cabinetNumber })} onFocus={nudge.settle} invalid={unwritable()} title={unwritable() ? UNWRITABLE_TEXT : undefined} masked={cabinetFieldMasked(seal.cabinet(cabinetNumber()))} />
              番台
            </div>
          </div>
          <div class="grid grid-cols-1 items-start gap-5 @roomy:grid-cols-2 @roomy:gap-2">
            <Combobox
              label="機種"
              placeholder={props.draft.machine === "" ? "機種選択" : shownNameOf(app.machineNames(), props.draft.machine)}
              options={machines().map((machine) => ({ value: machine.id, label: machine.name, ...(machine.modelName === undefined ? {} : { note: modelNamesText(machine) }) }))}
              value={machineId()}
              onChange={(id) => {
                if (id !== undefined && id !== machineId()) choose({ machineId: id, formulaId: undefined, pachislot: { prior: undefined, diagnosedSettingLevel: undefined } })
              }}
              matches={(id, typed) => ((machine) => machine !== undefined && machineMatches(machine, typed))(machines().find((candidate) => candidate.id === id))}
              invalid={nudge.red() && machineTypedOnly()}
              onFocus={nudge.settle}
              onTyped={setMachineTyped}
            />
            <div class="flex min-w-0 flex-col gap-1.5">
              <div class="flex items-end gap-1">
                <div class="min-w-0 flex-1">
                  <Select
                    label="算出条件"
                    placeholder={machineId() === undefined ? "先に機種を選んでください" : "算出条件を選ぶ"}
                    options={formulas().map((formula) => ({ value: formula.id, label: formulaChoiceAmong(formula, formulas()) }))}
                    value={selection()?.listing.formula.id}
                    onChange={(id) => choose({ formulaId: id })}
                    invalid={nudge.red() && waitingOnFormula()}
                    onFocus={nudge.settle}
                    labelMark={() => (
                      <Show when={selection()} keyed>
                        {(selected) => <ChoiceReason by={selected.by} />}
                      </Show>
                    )}
                  />
                </div>
                <HintedIconButton label="算出条件を見る" hint="算出条件の根拠が見れます" ready={selection() !== undefined} onPress={openSelected} semipro>
                  <QuestionIcon />
                </HintedIconButton>
              </div>
              <Show when={machineId() !== undefined && detail()?.ok === true && formulas().length === 0}>
                <p class="text-xs text-text-muted">この機種には算出条件がありません。</p>
              </Show>
            </div>
            <Select
              label="設定配分"
              placeholder={machineId() === undefined ? "先に機種を選んでください" : "設定配分を選ぶ"}
              options={priorChoices()}
              value={((weighed) => (weighed === undefined ? undefined : priorValue(weighed)))(prior())}
              onChange={(value) => chooseWeighing({ prior: chosenPriorOf(value) })}
            />
          </div>
          <hr class="border-border" />
          <div class="flex flex-col gap-1">
            <div class="w-48">
              <Select
                label="設定の自己診断"
                placeholder={UNDIAGNOSED}
                options={[{ value: UNDIAGNOSED_VALUE, label: UNDIAGNOSED }, ...settingLevels().map((level) => ({ value: String(level), label: diagnosisText(level) }))]}
                value={((level) => (level === undefined ? UNDIAGNOSED_VALUE : String(level)))(diagnosed())}
                onChange={(value) => chooseWeighing({ diagnosedSettingLevel: value === UNDIAGNOSED_VALUE ? undefined : Number(value) })}
              />
            </div>
            <p class="text-xs leading-5 text-text-muted">設定を確定にすると、設定の推測は続けつつ、期待値は自己診断の設定をもとに算出します。</p>
          </div>
        </section>
        <Show when={machineChange() !== undefined}>
          <p class="text-xs leading-5 text-text-muted">
            {formulaChanged()
              ? "機種や算出条件を変えると、設定の推測と期待値をその内容で計算し直します。数えた小役やボーナスは、変更後の算出条件にある項目だけが残ります。"
              : "設定配分や設定の自己診断を変えると、設定の推測と期待値をその内容で計算し直します。"}
          </p>
        </Show>
        <Show when={((current) => (current.type === "failed" ? current.error : undefined))(saving())} keyed>
          {(error) => (
            <div role="alert" class="rounded-md border border-negative/40 bg-negative/10 px-3 py-2 text-sm text-text-primary">
              {describeError(error)}
            </div>
          )}
        </Show>
        <div class="flex justify-end">
          <Button type="submit">保存</Button>
        </div>
      </form>
    </MainContent>
  )
}

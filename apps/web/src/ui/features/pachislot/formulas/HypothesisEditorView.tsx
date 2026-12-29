import { createMemo, createResource, createSignal, For, Index, Match, Show, Switch, type JSX } from "solid-js"
import { MainContent } from "solid-gathering-shell"

import { dropDraft, keepDraft, keptDraft } from "../../../../application/catalog"
import { addFormula, analyzeBasis, loadMachine } from "../../../../application/pachislot/formulas"
import { bookNameOf, type NewPachislotFormula, type PachislotMachineDetail } from "../../../../core/catalog/catalog"
import { readContributorName } from "../../../../core/catalog/contributor"
import type { Formula, FormulaId } from "../../../../core/pachislot/formula"
import { baseIn } from "../../../../core/pachislot/hanging"
import { readHypothesisName, typedHypothesisName } from "../../../../core/pachislot/hypothesis"
import { tidyTyped } from "../../../../core/text/tidy"
import { useApp } from "../../../context"
import { useMoves } from "../../../navigation/moves"
import type { Place } from "../../../navigation/place"
import { Button } from "../../../primitives/button"
import { QuestionIcon } from "../../../primitives/icons"
import { createNudge, redText } from "../../../primitives/nudge"
import { EmptyState, Loaded } from "../../../primitives/states"
import { settleTyping, TextField } from "../../../primitives/text-field"
import { toast } from "../../../primitives/toast"
import { ToggleGroup, ToggleGroupItem } from "../../../primitives/toggle-group"
import { formulaIdLabel, REGISTRATION_SENDING } from "../../../wording/catalog"
import { describeHypothesisNameProblem, formulaText, SHARED_UNCHECKED } from "../../../wording/pachislot/formula"
import { missingUndelivered } from "../../catalog/undelivered"
import { useStartForm } from "../../live/start-form"
import { ViewHeader } from "../../shell/ViewHeader"
import { ContributorField } from "./ContributorField"
import { FiguresTable } from "./FiguresTable"
import {
  addedRows,
  differs,
  type HypothesisForm,
  hypothesisFormOf,
  opened,
  type Part,
  partsOf,
  readHypothesisForm,
  restored,
  samePart,
  supposesOtherwise,
  withWorld,
  zoned,
} from "./hypothesis-form"
import { Problems } from "./Problems"
import { createSharing } from "./sharing"
import { SharingLines } from "./SharingLines"
import { trailTo } from "./trail"
import { AtDepths, Additions, CountedIn, LevelBases, LevelRates, RowEditor, Zones } from "./WorldEditor"
import { type EntityRow, hasCz, type ReadWorld, type WorldForm } from "./world-form"

const SECTION_TITLE = "text-sm font-bold text-text-primary"

const HYPOTHESIS_CONTRIBUTOR_NOTE = "機種ページに「情報提供: ◯◯様」とまとめて載ります。どの仮説条件を送った人かは表示されません。"

const rowName = (row: EntityRow): string => (row.label.trim() === "" ? "名前のない行" : row.label.trim())

/** A part of the formula it is of, as the button that opens it says. */
const partName = (base: HypothesisForm, part: Part): string => {
  switch (part.type) {
    case "row":
      return ((row) => (row === undefined ? "" : `「${rowName(row)}」`))(base.form.world.rows.find((each) => each.key === part.key))
    case "counted-in":
      return "ベース・天井の数え方"
    case "gains":
      return "ATの獲得・有利区間"
    case "rates":
      return "機械割"
  }
}

/** The zones a guess is made of: one thing's alone, or, on a machine of modes, a mode's at a time. */
function ZoneGuesses(props: { readonly world: WorldForm; readonly onChange: (world: WorldForm) => void }): JSX.Element {
  const [chosen, setChosen] = createSignal<string | undefined>(undefined)
  const rows = (): readonly EntityRow[] => zoned(props.world)
  const row = (): EntityRow | undefined => rows().find((each) => each.key === chosen()) ?? rows()[0]
  const changed = (key: string, gates: EntityRow["gates"]): void => props.onChange({ ...props.world, rows: props.world.rows.map((each) => (each.key === key ? { ...each, gates } : each)) })
  return (
    <Show when={rows().length > 0}>
      <section class="flex flex-col gap-3" aria-labelledby="hypothesis-zones">
        <h2 id="hypothesis-zones" class={SECTION_TITLE}>
          ゾーン（AT後）
        </h2>
        <Show when={rows().length > 1}>
          <ToggleGroup class="flex-wrap" value={row()?.key ?? ""} onChange={(value: string | null) => value !== null && setChosen(value)}>
            <Index each={rows()}>{(each) => <ToggleGroupItem value={each().key}>{rowName(each())}</ToggleGroupItem>}</Index>
          </ToggleGroup>
        </Show>
        <Show when={row()?.key} keyed>
          {(key) => (
            <Zones
              name={((each) => (each === undefined ? "" : rowName(each)))(row())}
              brings={hasCz(props.world) ? "cz" : "at"}
              levels={props.world.settingLevels}
              gates={row()?.gates ?? []}
              onChange={(gates) => changed(key, gates)}
            />
          )}
        </Show>
      </section>
    </Show>
  )
}

/** A part of the formula it is of opened to be guessed at otherwise, with the way back to what that formula says. */
function OpenedPart(props: { readonly name: string; readonly onRestore: () => void; readonly children: JSX.Element }): JSX.Element {
  return (
    <div class="flex flex-col gap-1">
      <div class="flex items-center justify-between gap-2">
        <span class="text-xs font-bold text-text-secondary">{props.name}</span>
        <Button variant="ghost" size="small" onClick={() => props.onRestore()}>
          算出条件に戻す
        </Button>
      </div>
      {props.children}
    </div>
  )
}

/** A row of the machine typed over, whether the formula it is of has it or it was added: its zones are typed on their own above. */
function RowGuess(props: { readonly typed: HypothesisForm; readonly row: EntityRow; readonly onChange: (typed: HypothesisForm) => void }): JSX.Element {
  const world = (): WorldForm => props.typed.form.world
  return (
    <RowEditor
      row={props.row}
      form={world()}
      manual={props.typed.manual}
      zonesApart
      onChange={(changed) => props.onChange(withWorld(props.typed, { ...world(), rows: world().rows.map((each) => (each.key === changed.key ? changed : each)) }))}
      onRemove={() => props.onChange(withWorld(props.typed, { ...world(), rows: world().rows.filter((each) => each.key !== props.row.key) }))}
    />
  )
}

/**
 * Whatever else is guessed at: a part of the formula it is of opened with
 * its figures in it, or something added to it. Folded, for a guess is
 * mostly of zones, and open from the first where one it is begun from
 * already guesses at more.
 */
function OtherGuesses(props: { readonly typed: HypothesisForm; readonly base: HypothesisForm; readonly onChange: (typed: HypothesisForm) => void }): JSX.Element {
  const parts = partsOf(props.base)
  const [open, setOpen] = createSignal<readonly Part[]>(parts.filter((part) => differs(props.typed, props.base, part)))
  const isOpen = (part: Part): boolean => open().some((each) => samePart(each, part))
  const world = (): WorldForm => props.typed.form.world
  const setWorld = (changed: WorldForm): void => props.onChange(withWorld(props.typed, changed))
  const rowOf = (part: Part): EntityRow | undefined => (part.type === "row" ? world().rows.find((row) => row.key === part.key) : undefined)
  const restore = (part: Part): void => {
    props.onChange(restored(props.typed, props.base, part))
    setOpen(open().filter((each) => !samePart(each, part)))
  }
  const added = (): readonly EntityRow[] => addedRows(props.typed, props.base)
  const startsOpen = open().length > 0 || added().length > 0 || zoned(world()).length === 0
  return (
    <details class="rounded-lg border border-border not-open:border-text-secondary/80 px-4 py-3" open={startsOpen}>
      <summary class="cursor-pointer text-sm font-semibold text-text-secondary">ほかに予想するところ</summary>
      <div class="mt-3 flex flex-col gap-4">
        <div class="flex flex-col gap-2">
          <p class="text-xs text-text-muted">算出条件にあるものを変える（押すと、今の数字が入った欄が開きます）</p>
          <div class="flex flex-wrap gap-2">
            <For each={parts.filter((part) => !isOpen(part))}>
              {(part) => (
                <Button variant="secondary" size="small" onClick={() => setOpen([...open(), part])}>
                  {partName(props.base, part)}
                </Button>
              )}
            </For>
          </div>
        </div>
        <div class="flex flex-col gap-2">
          <p class="text-xs text-text-muted">算出条件にないものを足す</p>
          <Additions form={world()} manual={props.typed.manual} onChange={setWorld} />
        </div>
        <For each={open()}>
          {(part) => (
            <OpenedPart name={partName(props.base, part)} onRestore={() => restore(part)}>
              <Switch>
                <Match when={part.type === "row"}>
                  <Show when={rowOf(part)} fallback={<p class="text-sm text-text-muted">この仮説条件では、無いものとして計算します。</p>}>
                    {(row) => <RowGuess typed={props.typed} row={row()} onChange={props.onChange} />}
                  </Show>
                </Match>
                <Match when={part.type === "counted-in"}>
                  <div class="flex flex-col gap-3">
                    <div class="flex flex-wrap items-end gap-4">
                      <CountedIn world={world()} onChange={setWorld} />
                    </div>
                    <LevelBases world={world()} onChange={setWorld} />
                  </div>
                </Match>
                <Match when={part.type === "gains"}>
                  <AtDepths world={world()} opened onChange={setWorld} />
                </Match>
                <Match when={part.type === "rates"}>
                  <LevelRates form={props.typed.form} onChange={(form) => props.onChange({ ...props.typed, form })} />
                </Match>
              </Switch>
            </OpenedPart>
          )}
        </For>
        <Index each={added()}>{(row) => <RowGuess typed={props.typed} row={row()} onChange={props.onChange} />}</Index>
      </div>
    </details>
  )
}

/** What the editor opens with: the formula it is a hypothesis of, and what is typed over it so far. */
interface Start {
  readonly base: Formula
  readonly typed: HypothesisForm
  readonly name: string
  readonly derivedFrom: FormulaId | undefined
  readonly contributorName: string
}

function Editor(props: { readonly detail: PachislotMachineDetail; readonly start: Start }): JSX.Element {
  const app = useApp()
  const moves = useMoves()
  const startForm = useStartForm()
  const base = hypothesisFormOf(props.start.base.basis)
  const [typed, setTyped] = createSignal(props.start.typed)
  const [nameTyped, setNameTyped] = createSignal(props.start.name)
  const [contributorTyped, setContributorTyped] = createSignal(props.start.contributorName)
  const name = createMemo(() => readHypothesisName(nameTyped()))
  const nameWording = (): string | undefined => ((read) => (read.ok ? undefined : describeHypothesisNameProblem(read.error)))(name())
  const shownName = (): string => ((read) => (read.ok && read.value !== undefined ? read.value : "◯◯説"))(name())
  const contributorName = createMemo(() => readContributorName(contributorTyped()))
  const sharing = createSharing(() => "addition")
  const nudge = createNudge()
  const read = createMemo(() => readHypothesisForm(typed()))
  const otherwise = createMemo(() => supposesOtherwise(typed(), base))
  const [analyzed] = createResource(
    () => ((current) => (current.ok && otherwise() ? current.value : undefined))(read()),
    (made: ReadWorld) => analyzeBasis(app.services.pachislot, made.spec, made.conditions),
  )

  /** The hypothesis as typed, solved as it stands, or none while it cannot be one: it supposes nothing, does not read, or the engine refuses it. */
  const proposed = async (): Promise<NewPachislotFormula | undefined> => {
    const world = read()
    const called = name()
    const signed = contributorName()
    if (!world.ok || !otherwise() || !called.ok || !signed.ok) return undefined
    const made = await analyzeBasis(app.services.pachislot, world.value.spec, world.value.conditions)
    if (!made.ok) return undefined
    return {
      kind: typed().manual ? "manual" : "simulated",
      figures: made.value.figures,
      basis: made.value.basis,
      derivedFrom: props.start.derivedFrom,
      hypothesis: { of: props.start.base.id, name: called.value },
      contributorName: signed.value,
    }
  }

  const save = async (): Promise<void> => {
    settleTyping()
    if (sharing.sending() !== "idle") return
    const formula = await proposed()
    if (formula === undefined) {
      nudge.nudge()
      return
    }
    const { machine } = props.detail
    const sent = await sharing.share((onResending) => addFormula(app.services.catalog, machine.id, formula, onResending))
    if (sent === undefined) return
    if (!sent.ok) {
      keepDraft(app.services.preferences, { target: { type: "catalog", machineId: machine.id, name: bookNameOf(machine) }, formula: { gameKind: "pachislot", formula } })
      return
    }
    dropDraft(app.services.preferences, "pachislot-hypothesis")
    if (sent.value.unchecked) toast({ ...SHARED_UNCHECKED, stays: "read" })
    app.delivery.awaitShared()
    startForm.updatePachislot({ machine: { type: "catalog", machineId: machine.id, name: bookNameOf(machine) }, formulaId: sent.value.id as FormulaId })
    moves.go({ kind: "pachislot-machine", machineId: machine.id })
  }

  return (
    <div class="flex flex-col gap-6 p-4">
      <section class="flex flex-col gap-3">
        <h2 class="text-lg font-bold text-text-primary">{props.detail.machine.name}</h2>
        <p class="text-sm text-text-secondary">算出条件と違うと思うところだけ入れます。入れなかったところは、算出条件の数字で計算します。</p>
        <div class="flex flex-col gap-1.5">
          <span class="text-xs font-bold text-text-secondary">元にする算出条件</span>
          <div class="flex items-center gap-1">
            <p class="min-w-0 flex-1 text-sm font-semibold tabular-nums text-text-primary">
              {formulaText(props.start.base.figures)} <span class="text-[11px] font-normal text-text-muted">{formulaIdLabel(props.start.base.id)}</span>
            </p>
            <button
              type="button"
              aria-label="算出条件を見る"
              title="算出条件を見る"
              onClick={() => moves.go({ kind: "pachislot-formula", machineId: props.detail.machine.id, formulaId: props.start.base.id })}
              class="flex size-10 shrink-0 items-center justify-center rounded text-semipro-ink hover:bg-surface-3 hover:text-semipro-ink-hover [&_svg]:size-5"
            >
              <QuestionIcon />
            </button>
          </div>
        </div>
        <div class="flex max-w-md flex-col gap-1">
          <TextField label="仮説条件の名前（任意）" value={nameTyped()} onChange={setNameTyped} tidied={(text) => typedHypothesisName(tidyTyped(text))} placeholder={zoned(base.form.world).length > 0 ? "350Gで約25%" : ""} suffix="説" invalid={nameWording() !== undefined} error={nameWording()} />
          <p class="text-xs text-text-muted">一覧には「{shownName()}」と出ます。</p>
        </div>
      </section>
      <ZoneGuesses world={typed().form.world} onChange={(world) => setTyped(withWorld(typed(), world))} />
      <OtherGuesses typed={typed()} base={base} onChange={setTyped} />
      <section class="flex flex-col gap-2">
        <Show
          when={otherwise()}
          fallback={
            <>
              <h2 class={SECTION_TITLE}>算出条件のまま（公表値）</h2>
              <FiguresTable figures={props.start.base.figures} sampling={undefined} />
              <p class="text-sm" classList={redText(nudge.red())}>
                まだ算出条件と同じです。違うと思うところを入れてください。
              </p>
            </>
          }
        >
          <h2 class={SECTION_TITLE}>この仮説条件の数字</h2>
          <Show when={((current) => (current.ok ? undefined : current.error))(read())} fallback={<Loaded outcome={analyzed()}>{(made) => <FiguresTable figures={made.figures} sampling={undefined} />}</Loaded>}>
            {(problems) => <Problems problems={problems()} nudged={nudge.red()} />}
          </Show>
        </Show>
      </section>
      <ContributorField typed={contributorTyped()} note={HYPOTHESIS_CONTRIBUTOR_NOTE} onChange={setContributorTyped} />
      <SharingLines sharing={sharing} kind="hypothesis" />
      <div>
        <Button variant="semipro" onClick={() => void save()} aria-busy={sharing.sending() !== "idle"}>
          {sharing.sending() !== "idle" ? REGISTRATION_SENDING : "この仮説条件を追加する"}
        </Button>
      </div>
    </div>
  )
}

/** The hypothesis a machine lists under an id, where one is named and listed. */
const hypothesisIn = (detail: PachislotMachineDetail, id: string | undefined): Formula | undefined => detail.hypotheses.find((listing) => listing.formula.id === id)?.formula

/** A new hypothesis, begun from the machine's formula as it stands or from another hypothesis, whose figures it opens with. */
const startOf = (base: Formula, from: Formula | undefined): Start => ({
  base,
  typed: opened(hypothesisFormOf((from ?? base).basis)),
  name: "",
  derivedFrom: from?.id,
  contributorName: "",
})

const startOfDraft = (base: Formula, formula: NewPachislotFormula): Start => ({
  base,
  typed: opened(hypothesisFormOf(formula.basis)),
  name: typedHypothesisName(formula.hypothesis?.name),
  derivedFrom: formula.derivedFrom,
  contributorName: formula.contributorName ?? "",
})

/**
 * Making a 仮説条件 of a machine: what a person supposes otherwise than its
 * formula says, typed over that formula and nothing else. Which formula it
 * is of is the one the person came from, only shown here, or the machine's best where they came from none. One that could not be sent is
 * offered back here, on the machine it is for.
 */
export function HypothesisEditorView(props: { readonly place: Place; readonly machineId: string; readonly from: string | undefined }): JSX.Element {
  const app = useApp()
  const moves = useMoves()
  const [detail] = createResource(
    () => props.machineId,
    (machineId) => loadMachine(app.services.catalog, machineId),
  )
  const trail = () => {
    const found = detail()
    return found?.ok === true ? [...trailTo(moves, "machine", found.value.machine, undefined), { label: "仮説条件を作る" }] : undefined
  }
  const [draft, setDraft] = createSignal(keptDraft(app.services.preferences, "pachislot-hypothesis"))
  const [taken, setTaken] = createSignal<NewPachislotFormula | undefined>(undefined)
  /** What could not be sent of this machine's, offered back. */
  const waiting = (): NewPachislotFormula | undefined => {
    const found = draft()
    if (found.type !== "kept" || found.draft.target.type !== "catalog" || found.draft.target.machineId !== props.machineId) return undefined
    return found.draft.formula.gameKind === "pachislot" ? found.draft.formula.formula : undefined
  }
  const discard = (): void => {
    dropDraft(app.services.preferences, "pachislot-hypothesis")
    setDraft({ type: "none" })
  }
  const restore = (formula: NewPachislotFormula): void => {
    setTaken(() => formula)
    setDraft({ type: "none" })
  }
  const startIn = (found: PachislotMachineDetail, kept: NewPachislotFormula | undefined): Start | undefined => {
    const from = hypothesisIn(found, props.from)
    const base = baseIn(found.formulas, kept?.hypothesis?.of ?? from?.hypothesis?.of ?? (props.from as FormulaId | undefined))
    return base === undefined ? undefined : kept === undefined ? startOf(base, from) : startOfDraft(base, kept)
  }
  return (
    <MainContent header={<ViewHeader place={props.place} title="仮説条件を作る" trail={trail()} />}>
      <div class="flex max-w-5xl flex-col">
        <Show when={waiting()} keyed>
          {(formula) => (
            <div class="mx-4 mt-3 flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
              <div class="flex min-w-0 flex-1 flex-col">
                <span class="text-text-secondary">未送信の入力があります</span>
                <span class="truncate text-xs text-text-muted">{formula.hypothesis?.name ?? "名前のない仮説条件"}</span>
              </div>
              <Button variant="outline" size="small" onClick={() => restore(formula)}>
                戻す
              </Button>
              <Button variant="ghost" size="small" onClick={discard}>
                捨てる
              </Button>
            </div>
          )}
        </Show>
        <Show when={draft().type === "unreadable"}>
          <div role="alert" class="mx-4 mt-3 flex items-center gap-2 rounded-lg border border-negative/40 px-3 py-2 text-sm">
            <span class="min-w-0 flex-1 text-text-secondary">未送信の入力が壊れていて読めません</span>
            <Button variant="ghost" size="small" onClick={discard}>
              捨てる
            </Button>
          </div>
        </Show>
        <Loaded outcome={missingUndelivered(detail, app.delivery.state())}>
          {(found) => (
            <Show when={[startIn(found, taken())]} keyed>
              {([start]) => (
                <Show when={start} keyed fallback={<EmptyState title="算出条件がまだありません">仮説条件は、算出条件ができてから作れます。</EmptyState>}>
                  {(begun) => <Editor detail={found} start={begun} />}
                </Show>
              )}
            </Show>
          )}
        </Loaded>
      </div>
    </MainContent>
  )
}

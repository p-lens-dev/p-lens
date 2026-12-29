import { namesSettingLevel } from "@p-lens/contracts"
import { createMemo, createResource, createSignal, Show, type JSX } from "solid-js"
import { MainContent } from "solid-gathering-shell"

import { dropDraft, keepDraft, keptDraft } from "../../../../application/catalog"
import type { Outcome } from "../../../../application/errors"
import { addFormula, analyzeBasis, loadMachine, registerMachine } from "../../../../application/pachislot/formulas"
import { bookNameOf, shownNameOf } from "../../../../core/catalog/catalog"
import { readKeywords, readModelName, readName } from "../../../../core/catalog/description"
import { readContributorName } from "../../../../core/catalog/contributor"
import type { DraftTarget, FormulaDraft } from "../../../../core/catalog/draft"
import type { RegistrationKind } from "../../../../core/catalog/quota"
import { readReleaseDate } from "../../../../core/catalog/release"
import type { MachineId } from "../../../../core/machine/machine"
import type { Formula } from "../../../../core/pachislot/formula"
import { baseIn, hangingOn } from "../../../../core/pachislot/hanging"
import { playable } from "../../../../core/pachislot/selecting"
import { Err, Ok } from "../../../../core/result/result"
import type { NewMachine, NewPachislotFormula, PachislotMachineDetail } from "../../../../core/catalog/catalog"
import { useApp } from "../../../context"
import { Button } from "../../../primitives/button"
import { createNudge } from "../../../primitives/nudge"
import { Loaded } from "../../../primitives/states"
import { CalculatorIcon, FistIcon } from "../../../primitives/icons"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../primitives/tabs"
import { settleTyping, TextField } from "../../../primitives/text-field"
import { toast } from "../../../primitives/toast"
import { useMoves } from "../../../navigation/moves"
import type { FormulaTab, Place } from "../../../navigation/place"
import {
  describeDescriptionProblem,
  describeReleaseDateError,
  REGISTRATION_SENDING,
  SETTING_LEVEL_IN_NAME,
} from "../../../wording/catalog"
import { SHARED_UNCHECKED } from "../../../wording/pachislot/formula"
import { useStartForm } from "../../live/start-form"
import { ViewHeader } from "../../shell/ViewHeader"
import { CarriedHypotheses, createCarriedHypotheses } from "./CarriedHypotheses"
import { CopyFromMachine } from "./CopyFromMachine"
import { FiguresTable } from "./FiguresTable"
import { remadeIn } from "./remaking"
import { ContributorField } from "./ContributorField"
import { Problems } from "./Problems"
import { SamplingRun } from "./SamplingRun"
import { createSharing } from "./sharing"
import { SharingLines } from "./SharingLines"
import { ManualEditor, WorldEditor } from "./WorldEditor"
import {
  type FormProblem,
  type ManualForm,
  type ReadWorld,
  STARTING_MANUAL,
  STARTING_WORLD,
  type WorldForm,
  manualFormOf,
  statesRate,
  readManualForm,
  readWorldForm,
  worldFormOf,
} from "./world-form"

const isTab = (value: string): value is FormulaTab => value === "manual" || value === "basis"

/** The machine and the formula each sit behind a bar of their own. */
const PART = "flex flex-col gap-5 border-l-2 border-border pl-3"

/** Where an editor starts: from nothing, or from the formula being remade. */
interface Start {
  readonly manual: ManualForm
  readonly world: WorldForm
  /** The handle typed to sign it with: a formula remade is signed afresh, by whoever remakes it. */
  readonly contributorName: string
}

const startFrom = (formula: Formula | undefined): Start =>
  formula === undefined
    ? { manual: STARTING_MANUAL, world: STARTING_WORLD, contributorName: "" }
    : formula.kind === "manual" || statesRate(formula.basis.spec, formula.basis.conditions)
      ? { manual: manualFormOf(formula.basis.spec, formula.basis.conditions), world: STARTING_WORLD, contributorName: "" }
      : { manual: STARTING_MANUAL, world: worldFormOf(formula.basis.spec), contributorName: "" }

/** The pachislot formula a draft holds, or none where it is the other game's. */
const draftFormula = (draft: FormulaDraft): NewPachislotFormula | undefined => (draft.formula.gameKind === "pachislot" ? draft.formula.formula : undefined)

/** Where an editor starts from a formula that could not be sent: typed in by hand, or worked out from 解析値, as it was. */
const startFromDraft = (formula: NewPachislotFormula): Start =>
  formula.kind === "manual" || statesRate(formula.basis.spec, formula.basis.conditions)
    ? { manual: manualFormOf(formula.basis.spec, formula.basis.conditions), world: STARTING_WORLD, contributorName: formula.contributorName ?? "" }
    : { manual: STARTING_MANUAL, world: worldFormOf(formula.basis.spec), contributorName: formula.contributorName ?? "" }

/** The machine a formula is made for, where the catalog has it, and the formula of it being remade. */
interface MadeFor {
  readonly detail: PachislotMachineDetail | undefined
  readonly from: Formula | undefined
}

const NOTHING_YET: MadeFor = { detail: undefined, from: undefined }

function Editor(props: { readonly place: Place & { readonly kind: "pachislot-formula-new" }; readonly start: Start; readonly madeFor: MadeFor }): JSX.Element {
  const app = useApp()
  const moves = useMoves()
  const startForm = useStartForm()
  const pachislot = () => startForm.form().pachislot
  const catalogMachine = (): string | undefined => {
    const machine = pachislot().machine
    return machine.type === "catalog" ? shownNameOf(app.machineNames(), machine.name) : undefined
  }
  const releaseDate = createMemo(() => readReleaseDate(pachislot().newMachineReleasedOn, app.services.businessDay()))
  const releaseDateWording = (): string | undefined => {
    const read = releaseDate()
    return read.ok ? undefined : describeReleaseDateError(read.error)
  }
  const keywords = createMemo(() => readKeywords(pachislot().newMachineKeywords))
  const keywordsWording = (): string | undefined => {
    const read = keywords()
    return read.ok ? undefined : describeDescriptionProblem(read.error)
  }
  const newMachine = (): NewMachine | undefined => {
    const day = releaseDate()
    const words = keywords()
    const name = readName(pachislot().newMachineName)
    return name === "" || namesSettingLevel(name) || !day.ok || !words.ok ? undefined : { name, modelName: readModelName(pachislot().newMachineModelName), keywords: words.value, releasedOn: day.value }
  }
  const [manual, setManual] = createSignal(props.start.manual)
  const [world, setWorld] = createSignal(props.start.world)
  const [contributorTyped, setContributorTyped] = createSignal(props.start.contributorName)
  const contributorName = createMemo(() => readContributorName(contributorTyped()))
  /** What saving here registers. */
  const registrationKind = (): RegistrationKind => (pachislot().machine.type === "catalog" ? "addition" : "machine")
  const sharing = createSharing(registrationKind)
  /** What the formula on screen is for, as a draft keeps it: the machine chosen, or the new one as typed. */
  const draftTarget = (): DraftTarget => {
    const machine = pachislot().machine
    return machine.type === "catalog"
      ? { type: "catalog", machineId: machine.machineId, name: machine.name }
      : { type: "new", machine: { name: pachislot().newMachineName, modelName: pachislot().newMachineModelName, keywords: pachislot().newMachineKeywords, releasedOn: pachislot().newMachineReleasedOn } }
  }
  const nameNudge = createNudge()
  const dateNudge = createNudge()
  const modelNudge = createNudge()
  const figuresNudge = createNudge()
  const read = createMemo((): ReturnType<typeof readWorldForm> => (props.place.tab === "manual" ? readManualForm(manual()) : readWorldForm(world())))
  const problems = (): readonly FormProblem[] => {
    const current = read()
    return current.ok ? [] : current.error
  }
  const [analyzed] = createResource(
    () => {
      const current = read()
      return current.ok ? current.value : undefined
    },
    (made: ReadWorld) => analyzeBasis(app.services.pachislot, made.spec, made.conditions),
  )

  /** The formula whose hypotheses may come over: the one being remade, or the machine's best where a draft taken back says none. */
  const earlier = ((detail) => (detail === undefined ? undefined : (props.madeFor.from ?? baseIn(detail.formulas, undefined))))(props.madeFor.detail)
  const hypotheses = createCarriedHypotheses(earlier, props.madeFor.detail === undefined || earlier === undefined ? [] : hangingOn(props.madeFor.detail, earlier.id).prominent, () => ((current) => (current.ok ? current.value : undefined))(read()))

  /** The formula the tab on screen would make, or undefined while it cannot make one. */
  const proposed = (): NewPachislotFormula | undefined => {
    const made = analyzed()
    const signed = contributorName()
    if (read().ok !== true || made?.ok !== true || !signed.ok) return undefined
    const derivedFrom = props.madeFor.from?.id
    return { kind: props.place.tab === "manual" ? "manual" : "simulated", figures: made.value.figures, basis: made.value.basis, derivedFrom, hypothesis: undefined, contributorName: signed.value }
  }

  /** Where a formula is shared: added to the machine chosen, or registered with a new one — or nowhere yet, if the new one is not filled in. */
  type Saved = Outcome<{ readonly machineId: MachineId; readonly name: string; readonly formulaId: string; readonly unchecked: boolean }>
  const saveTo = async (formula: NewPachislotFormula, onResending: () => void): Promise<Saved | undefined> => {
    const machine = pachislot().machine
    if (machine.type === "catalog") {
      const { carried, refused } = await hypotheses.taken()
      const done = await addFormula(app.services.catalog, machine.machineId, formula, onResending, carried)
      if (done.ok && refused.length > 0) toast({ title: "連れていけなかった仮説条件があります", description: `${refused.join("、")}。前の算出条件に残っています。`, stays: "read" })
      return done.ok ? Ok({ machineId: machine.machineId, name: machine.name, formulaId: done.value.id, unchecked: done.value.unchecked }) : done
    }
    const registering = newMachine()
    if (registering === undefined) return undefined
    return registerMachine(app.services.catalog, registering, formula, onResending).then((done) =>
      done.ok ? Ok({ machineId: done.value.machineId, name: bookNameOf(registering), formulaId: done.value.id, unchecked: done.value.unchecked }) : done,
    )
  }

  const nudgeWhatIsMissing = (): boolean => {
    const registering = pachislot().machine.type === "none"
    const nameMissing = registering && (pachislot().newMachineName.trim() === "" || namesSettingLevel(pachislot().newMachineName))
    const dateMissing = registering && !releaseDate().ok
    const modelMissing = registering && readModelName(pachislot().newMachineModelName) === undefined
    const descriptionWrong = registering && !keywords().ok
    const signatureWrong = !contributorName().ok
    const figuresMissing = !signatureWrong && proposed() === undefined
    if (nameMissing) nameNudge.nudge()
    if (dateMissing) dateNudge.nudge()
    if (modelMissing) modelNudge.nudge()
    if (figuresMissing) figuresNudge.nudge()
    return nameMissing || dateMissing || modelMissing || descriptionWrong || signatureWrong || figuresMissing
  }

  const save = async (): Promise<void> => {
    settleTyping()
    if (sharing.sending() !== "idle" || nudgeWhatIsMissing()) return
    const formula = proposed()
    if (formula === undefined) return
    const saved = await sharing.share((onResending) => saveTo(formula, onResending))
    if (saved === undefined) return
    if (!saved.ok) {
      keepDraft(app.services.preferences, { target: draftTarget(), formula: { gameKind: "pachislot", formula } })
      return
    }
    dropDraft(app.services.preferences, "pachislot")
    if (saved.value.unchecked) toast({ ...SHARED_UNCHECKED, stays: "read" })
    app.delivery.awaitShared()
    startForm.updatePachislot({
      machine: { type: "catalog", machineId: saved.value.machineId, name: saved.value.name },
      formulaId: saved.value.formulaId as Formula["id"],
      remakeFrom: undefined,
      newMachineName: "",
      newMachineModelName: "",
      newMachineKeywords: "",
      newMachineReleasedOn: "",
    })
    moves.go({ kind: "pachislot-machine", machineId: saved.value.machineId })
  }

  const Preview = (): JSX.Element => (
    <Show when={read().ok} fallback={<Problems problems={problems()} nudged={figuresNudge.red()} />}>
      <Loaded outcome={analyzed()}>
        {(made) => (
          <>
            <FiguresTable figures={made.figures} sampling={undefined} />
            <Show when={props.place.tab === "basis"}>
              <section aria-label="確認用シミュレーション" class="flex flex-col gap-2">
                <p class="text-sm text-text-muted">確認用：同じ解析値でこの端末がゲームを回して、上の機械割を推定で確かめます。算出条件にはなりません。</p>
                <SamplingRun basis={made.basis} settingLevels={made.figures.length} />
              </section>
            </Show>
          </>
        )}
      </Loaded>
    </Show>
  )

  return (
    <Tabs
      value={props.place.tab}
      onChange={(value) => {
        if (isTab(value)) moves.refine({ kind: "pachislot-formula-new", tab: value }, "")
      }}
      label="作り方"
    >
      <TabsList>
        <TabsTrigger value="manual" icon={<FistIcon />}>
          手入力
        </TabsTrigger>
        <TabsTrigger value="basis" icon={<CalculatorIcon />}>
          解析値から計算
        </TabsTrigger>
      </TabsList>
      <div class="flex flex-col gap-5 p-4">
        <section aria-label="機種" class={PART}>
          <Show
            when={catalogMachine()}
            keyed
            fallback={
              <div class="flex max-w-md flex-col gap-2">
                <div class="grid grid-cols-[minmax(0,1fr)_9rem] gap-2">
                  <TextField
                    label="機種名"
                    placeholder="ホールでの掲載名"
                    value={pachislot().newMachineName}
                    onChange={(newMachineName) => startForm.updatePachislot({ newMachineName })}
                    tidied={readName}
                    required
                    invalid={nameNudge.red()}
                    error={namesSettingLevel(pachislot().newMachineName) ? SETTING_LEVEL_IN_NAME : undefined}
                    onFocus={nameNudge.settle}
                  />
                  <TextField
                    label="導入開始日"
                    type="date"
                    value={pachislot().newMachineReleasedOn}
                    onChange={(newMachineReleasedOn) => startForm.updatePachislot({ newMachineReleasedOn })}
                    required
                    invalid={dateNudge.red()}
                    error={releaseDateWording()}
                    onFocus={dateNudge.settle}
                  />
                </div>
                <TextField
                  label="型式名"
                  value={pachislot().newMachineModelName}
                  onChange={(newMachineModelName) => startForm.updatePachislot({ newMachineModelName })}
                  tidied={readName}
                  required
                  invalid={modelNudge.red()}
                  onFocus={modelNudge.settle}
                />
                <TextField
                  label="検索ワード（任意）"
                  value={pachislot().newMachineKeywords}
                  onChange={(newMachineKeywords) => startForm.updatePachislot({ newMachineKeywords })}
                  placeholder="略称やよみを「、」で区切って"
                  invalid={!keywords().ok}
                  error={keywordsWording()}
                />
              </div>
            }
          >
            {(name) => (
              <p class="text-sm text-text-secondary">
                機種: <span class="font-semibold text-text-primary">{name}</span>
              </p>
            )}
          </Show>
        </section>
        <section aria-label="算出条件" class={PART}>
          <TabsContent value="manual" class="flex flex-col gap-5">
            <p class="text-sm text-text-muted">メーカー公表や解析サイトの、設定ごとのボーナス確率と機械割をそのまま入れます。</p>
            <ManualEditor form={manual()} onChange={setManual} />
            <Preview />
          </TabsContent>
          <TabsContent value="basis" class="flex flex-col gap-5">
            <p class="text-sm text-text-muted">解析値（ボーナス・小役・リプレイの確率と払い出し）を入れると、計算エンジンが設定ごとの機械割を厳密に出します。</p>
            <WorldEditor form={world()} onChange={setWorld} />
            <Preview />
          </TabsContent>
        </section>
        <Show when={pachislot().machine.type === "catalog"}>
          <CarriedHypotheses state={hypotheses} base={earlier} />
        </Show>
        <section aria-label="情報提供" class={PART}>
          <ContributorField typed={contributorTyped()} onChange={setContributorTyped} />
        </section>
        <SharingLines sharing={sharing} kind={registrationKind()} />
        <div>
          <Button variant="semipro" onClick={() => void save()} aria-busy={sharing.sending() !== "idle"}>
            {sharing.sending() !== "idle" ? REGISTRATION_SENDING : pachislot().machine.type === "catalog" ? "この算出条件を追加する" : "機種と算出条件を登録する"}
          </Button>
        </div>
      </div>
    </Tabs>
  )
}

/**
 * Making a pachislot formula: typed in from published figures, worked out
 * exactly from 解析値, or sampled from them on the device. For a machine not
 * yet in the catalog, the machine is registered with it, in one step.
 */
export function FormulaEditorView(props: { readonly place: Place & { readonly kind: "pachislot-formula-new" } }): JSX.Element {
  const app = useApp()
  const moves = useMoves()
  const startForm = useStartForm()
  const machineId = createMemo((): string | undefined => {
    const machine = startForm.form().pachislot.machine
    return machine.type === "catalog" ? machine.machineId : undefined
  })
  const remakeFrom = createMemo(() => startForm.form().pachislot.remakeFrom)
  const [madeFor] = createResource(
    () => ({ machineId: machineId(), remakeFrom: remakeFrom() }),
    async (source): Promise<Outcome<MadeFor>> => {
      if (source.machineId === undefined) return Ok(NOTHING_YET)
      const detail = await loadMachine(app.services.catalog, source.machineId)
      if (!detail.ok) return detail
      const from = playable(detail.value).find((listing) => listing.formula.id === source.remakeFrom)?.formula
      return from === undefined && source.remakeFrom !== undefined ? Err({ type: "catalog", error: { type: "formula-missing", id: source.remakeFrom } }) : Ok({ detail: detail.value, from })
    },
  )
  /** The machine as a value of its own, so the trail stands while the rest of the form is typed into. */
  const machine = createMemo(() => startForm.form().pachislot.machine)
  const trail = createMemo(() => {
    const chosen = machine()
    return [
      { label: "スロット開始", onSelect: () => moves.go({ kind: "live-new", game: "pachislot" }) },
      chosen.type === "catalog" ? { label: shownNameOf(app.machineNames(), chosen.name), onSelect: () => moves.go({ kind: "pachislot-machine", machineId: chosen.machineId }) } : { label: "新しい機種" },
      { label: "算出条件を作る" },
    ]
  })
  /** A formula that could not be sent last time, offered back unless one is being remade; and the editor's start once it is taken back. */
  const [draft, setDraft] = createSignal(keptDraft(app.services.preferences, "pachislot"))
  const [restored, setRestored] = createSignal<Start | undefined>(undefined)
  const restore = (kept: FormulaDraft): void => {
    const formula = draftFormula(kept)
    if (formula === undefined) return
    startForm.updatePachislot(
      kept.target.type === "catalog"
        ? { machine: { type: "catalog", machineId: kept.target.machineId, name: kept.target.name }, remakeFrom: undefined }
        : {
            machine: { type: "none" },
            remakeFrom: undefined,
            newMachineName: kept.target.machine.name,
            newMachineModelName: kept.target.machine.modelName,
            newMachineKeywords: kept.target.machine.keywords,
            newMachineReleasedOn: kept.target.machine.releasedOn,
          },
    )
    setRestored(startFromDraft(formula))
    setDraft({ type: "none" })
  }
  const discard = (): void => {
    dropDraft(app.services.preferences, "pachislot")
    setDraft({ type: "none" })
  }
  /** Starts the editor over from another machine's formula, in the tab it was made in: what is typed after is this machine's own, derived from none. */
  const copy = (formula: Formula, from: string): void => {
    setRestored(startFrom(formula))
    moves.refine({ kind: "pachislot-formula-new", tab: remadeIn(formula) }, "")
    toast({ title: `「${from}」の算出条件を入れました`, description: "機種名や導入開始日はそのままです。数値を直して登録してください。" })
  }
  return (
    <MainContent header={<ViewHeader place={props.place} title="算出条件を作る" trail={trail()} />}>
      <div class="flex max-w-5xl flex-col gap-3">
        <Show when={((found) => (found.type === "kept" ? found.draft : undefined))(draft())} keyed>
          {(kept) => (
            <div class="mx-4 mt-3 flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
              <div class="flex min-w-0 flex-1 flex-col">
                <span class="text-text-secondary">未送信の入力があります</span>
                <span class="truncate text-xs text-text-muted">{kept.target.type === "catalog" ? kept.target.name : kept.target.machine.name}</span>
              </div>
              <Button variant="outline" size="small" onClick={() => restore(kept)}>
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
        <Show when={machine().type === "none"}>
          <div class="px-4 pt-3">
            <CopyFromMachine onCopied={copy} />
          </div>
        </Show>
        <Loaded outcome={madeFor()}>
          {(found) => (
            <Show when={[restored()]} keyed>
              {([start]) => <Editor place={props.place} start={start ?? startFrom(found.from)} madeFor={found} />}
            </Show>
          )}
        </Loaded>
      </div>
    </MainContent>
  )
}

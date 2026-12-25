import { For, Index, Show, type JSX } from "solid-js"

import { Button } from "../../../primitives/button"
import { CloseIcon, PlusIcon, TrashIcon } from "../../../primitives/icons"
import { HelpPopover } from "../../../primitives/popover"
import { Select, type SelectOption } from "../../../primitives/select"
import { TextField } from "../../../primitives/text-field"
import { ToggleGroup, ToggleGroupItem } from "../../../primitives/toggle-group"
import { WorkBackTool } from "../../../../spec-lab"
import { mapErr } from "../../../../core/result/result"
import { modeTitle } from "../../../wording/pachinko/formula"
import { type AllotmentRow, type BasisForm, type EarlyEndForm, type EarlyEndRow, EMPTY_ROUNDS, EMPTY_ROW, type ModeForm, type ModeKindName, NEW_EARLY_END, NEW_RELIEF_DRIVE, REGULAR, type ReliefCounting, type ReliefDriveForm, type RoundsRow, countsToward, freshModeKey, mayBeQueued, newMode, runsOut } from "./formula-form"
import { describeFormProblem } from "./form-problems"
import { leftoverOf, leftoverStartsAlike, readUnfinished, withWorkedBack } from "./working-back"

const KINDS: readonly { readonly kind: ModeKindName; readonly label: string }[] = [
  { kind: "rushing", label: "継続率" },
  { kind: "special-time", label: "ST" },
  { kind: "rapid", label: "時短" },
  { kind: "leftover-queue", label: "残保留" },
  { kind: "until-hit", label: "次回まで" },
]

const isKind = (value: string | null): value is ModeKindName => KINDS.some((entry) => entry.kind === value)

/** The modes as choices, each named by its title: `all` is every mode of the form, so one not yet named keeps its place's number wherever it is listed. */
const modeOptions = (modes: readonly ModeForm[], all: readonly ModeForm[]): readonly SelectOption[] =>
  modes.map((mode) => ({ value: mode.key, label: modeTitle(mode.label, all.findIndex((each) => each.key === mode.key) + 1) }))

const destinations = (modes: readonly ModeForm[], all: readonly ModeForm[]): readonly SelectOption[] => [{ value: REGULAR, label: "通常" }, ...modeOptions(modes, all)]

const replaced = <T,>(items: readonly T[], index: number, item: T): readonly T[] => items.map((existing, at) => (at === index ? item : existing))

/** The rounds a jackpot opens through one attacker: how many, and that attacker's prize and count where they are not the machine's. */
function RoundsFields(props: {
  readonly row: RoundsRow
  readonly labelHidden: boolean
  readonly prizeBalls: string
  readonly count: string
  readonly onChange: (row: RoundsRow) => void
  readonly children: JSX.Element
}): JSX.Element {
  return (
    <div class="grid grid-cols-[repeat(3,minmax(0,1fr))_2.25rem] items-end gap-1.5 [&>*]:min-w-0">
      <TextField label="R数" labelHidden={props.labelHidden} value={props.row.rounds} onChange={(rounds) => props.onChange({ ...props.row, rounds })} inputMode="numeric" suffix="R" compact />
      <TextField label="賞球" labelHidden={props.labelHidden} value={props.row.prize} onChange={(prize) => props.onChange({ ...props.row, prize })} inputMode="numeric" placeholder={props.prizeBalls} suffix="個" compact />
      <TextField label="カウント" labelHidden={props.labelHidden} value={props.row.count} onChange={(count) => props.onChange({ ...props.row, count })} inputMode="numeric" placeholder={props.count} suffix="C" compact />
      {props.children}
    </div>
  )
}

/** How rounds and shares are written where a spec sheet counts them its own way: the V round, short rounds, rounds that differ by attacker, a 時短 entered without a jackpot, and 直撃 in a 電サポ. */
function RoundsHelp(): JSX.Element {
  return (
    <HelpPopover label="ラウンドと振分の書き方" title="ラウンドと振分の書き方">
      <p>V入賞のための1玉だけのラウンドは、R数に入れません。「実4R」なら4Rと書きます。</p>
      <p>出玉がほとんどないショートラウンドや突確は、0Rと書きます。</p>
      <p>アタッカーごとに賞球やカウントが違うラウンドは、＋で別アタッカーのラウンドを足して分けます。</p>
      <p>大当りなしで時短に入る突サポは、0Rの振分で時短へ行くか、時短や通常時のc時短で書きます。</p>
      <p>電サポ中に電チューの直撃で振分が変わる機種は、小当りVと直撃の割合で混ぜた振分を書きます。V 1/7.0・直撃 1/300なら、直撃の振分を約2.3%、Vの振分を約97.7%の重みで足し合わせます。</p>
    </HelpPopover>
  )
}

/** How the modes are chosen where a machine's 電サポ, 残保留 or 遊タイム does not fit them at first sight. */
function ModesHelp(): JSX.Element {
  return (
    <HelpPopover label="続き方の選び方" title="続き方の選び方">
      <p>ST・時短・残保留は、決まった回転数で終わるモードの書き始めの形です。保留で消化するか、c時短があるかは、下のチェックや欄で変えられます。遊タイムまでの回転に数えるかは、遊タイムの「数える回転」で選びます。</p>
      <p>電サポの1回転目がヘソの保留で抽選される機種は、モードを2つに分けます。1つ目は1回転で、確率はそのモードと同じ、振分は初当りの振分（ヘソ）にして、終了後を2つ目へ。2つ目は残りの回転数で、そのモード本来の振分です。一種二種混合機なら、1つ目の確率は通常時の確率にします。ラッキートリガーは2つ目に付け、1つ目の「連の数え方」を2つ目の続きにします。</p>
      <p>「連の数え方」は、ラッキートリガーの何連目を、どのモードと通して数えるかです。ふつうはそのモードの中だけで数え、別のモードへ移ると1連目からになります。続きにしたモードの間では、大当りでもハズレで移っても連が途切れず、数える側のモードのラッキートリガーがどちらでも効きます。CZを挟んでも連が続く機種にも使えます。</p>
      <p>電サポ後の残保留は、高確率のまま消化するならSTの回転数に含め、通常時の確率で電チューの振分なら残保留で書きます。一種二種混合機の残保留は電チューの確率で抽選されるので、時短中と同じ確率の時短4回転にして「保留で消化」にチェックを入れます。</p>
    </HelpPopover>
  )
}

function AllotmentEditor(props: {
  readonly title: string
  /** An explanation beside the title, given where the rows are first met. */
  readonly help?: JSX.Element
  readonly rows: readonly AllotmentRow[]
  readonly modes: readonly ModeForm[]
  /** The machine's own prize and count, shown waiting in rounds that name none. */
  readonly prizeBalls: string
  readonly count: string
  readonly onChange: (rows: readonly AllotmentRow[]) => void
}): JSX.Element {
  const set = (index: number, row: AllotmentRow): void => props.onChange(replaced(props.rows, index, row))
  return (
    <div class="flex flex-col gap-2">
      <div class="flex items-center gap-1">
        <span class="text-xs font-bold uppercase tracking-wide text-text-secondary">{props.title}</span>
        {props.help}
      </div>
      <Index each={props.rows}>
        {(row, index) => (
          <div class="flex flex-col gap-1.5">
            <div class="grid grid-cols-[4.5rem_minmax(0,1fr)_4.75rem_2.25rem] items-end gap-1.5 [&>*]:min-w-0">
              <TextField label="振分" labelHidden={index > 0} value={row().share} onChange={(share) => set(index, { ...row(), share })} inputMode="decimal" suffix="%" compact />
              <Select label="その後" labelHidden={index > 0} placeholder="行き先" options={destinations(props.modes, props.modes)} value={row().next} onChange={(next) => set(index, { ...row(), next })} />
              <TextField label="大当り回数" labelHidden={index > 0} value={row().jackpots} onChange={(jackpots) => set(index, { ...row(), jackpots })} inputMode="numeric" placeholder="1" suffix="回" compact />
              <Show when={props.rows.length > 1} fallback={<span />}>
                <Button variant="outline" size="icon" aria-label={`${index + 1}行目の振分を削除`} title="この振分を削除" onClick={() => props.onChange(props.rows.filter((_, at) => at !== index))}>
                  <TrashIcon />
                </Button>
              </Show>
            </div>
            <div class="ml-2 flex flex-col gap-1.5 border-l border-border pl-2">
              <RoundsFields row={row()} labelHidden={index > 0} prizeBalls={props.prizeBalls} count={props.count} onChange={(rounds) => set(index, { ...row(), ...rounds })}>
                <Button variant="outline" size="icon" aria-label={`${index + 1}行目に別アタッカーのラウンドを追加`} title="別アタッカーのラウンドを追加" onClick={() => set(index, { ...row(), others: [...row().others, EMPTY_ROUNDS] })}>
                  <PlusIcon />
                </Button>
              </RoundsFields>
              <Index each={row().others}>
                {(other, at) => (
                  <RoundsFields row={other()} labelHidden prizeBalls={props.prizeBalls} count={props.count} onChange={(rounds) => set(index, { ...row(), others: replaced(row().others, at, rounds) })}>
                    <Button variant="outline" size="icon" aria-label={`${index + 1}行目の別アタッカー${at + 1}を削除`} title="この別アタッカーのラウンドを削除" onClick={() => set(index, { ...row(), others: row().others.filter((_, each) => each !== at) })}>
                      <TrashIcon />
                    </Button>
                  </RoundsFields>
                )}
              </Index>
            </div>
          </div>
        )}
      </Index>
      <div>
        <Button variant="outline" size="small" onClick={() => props.onChange([...props.rows, EMPTY_ROW])}>
          <PlusIcon />
          振分
        </Button>
      </div>
    </div>
  )
}

/**
 * What a machine, or a mode of it, may have or not, while it is said not to: なし until said
 * otherwise, as most machines are, so that its fields are in nobody's way;
 * あり brings them up, and their cross (`BackToNone`) goes back.
 */
function SaidNone(props: { readonly label: string; readonly help?: JSX.Element; readonly onSome: () => void }): JSX.Element {
  return (
    <div class="flex flex-col gap-1.5 self-start">
      <div class="flex items-center gap-1">
        <span class="text-xs font-bold tracking-wide text-text-secondary">{props.label}</span>
        {props.help}
      </div>
      <ToggleGroup
        value="none"
        onChange={(value: string | null) => {
          if (value === "some") props.onSome()
        }}
        aria-label={props.label}
      >
        <ToggleGroupItem value="none">なし</ToggleGroupItem>
        <ToggleGroupItem value="some">あり</ToggleGroupItem>
      </ToggleGroup>
    </div>
  )
}

/** The cross beside the fields of what was said to be there, taking them away again. */
function BackToNone(props: { readonly of: string; readonly onNone: () => void }): JSX.Element {
  return (
    <button type="button" onClick={() => props.onNone()} class="flex h-10 w-5 shrink-0 items-center justify-center rounded-[3px] text-text-secondary hover:bg-surface-3 hover:text-text-primary">
      <CloseIcon label={`${props.of}をなしにする`} />
    </button>
  )
}

/**
 * An early end, a c時短, of a mode whose spins run out or of the regular
 * game, if it has one: its chance on each spin, and the shares of where play
 * goes then — a 時短 most often.
 */
function EarlyEndEditor(props: {
  readonly label: string
  readonly earlyEnd: EarlyEndForm | undefined
  readonly destinations: readonly SelectOption[]
  readonly explained: string
  readonly onChange: (earlyEnd: EarlyEndForm | undefined) => void
}): JSX.Element {
  return (
    <Show when={props.earlyEnd} fallback={<SaidNone label={props.label} onSome={() => props.onChange(NEW_EARLY_END)} />}>
      {(typed) => {
        const setRows = (to: readonly EarlyEndRow[]): void => props.onChange({ ...typed(), to })
        return (
          <div class="flex flex-col gap-2">
            <span class="text-xs font-bold tracking-wide text-text-secondary">{props.label}</span>
            <div class="flex items-end gap-1">
              <div class="w-40">
                <TextField label="確率 1/" value={typed().chance} onChange={(chance) => props.onChange({ ...typed(), chance })} inputMode="decimal" />
              </div>
              <BackToNone of={props.label} onNone={() => props.onChange(undefined)} />
            </div>
            <Index each={typed().to}>
              {(row, index) => (
                <div class="grid max-w-md grid-cols-[4.5rem_minmax(0,1fr)_2.25rem] items-end gap-1.5 [&>*]:min-w-0">
                  <TextField label="振分" labelHidden={index > 0} value={row().share} onChange={(share) => setRows(replaced(typed().to, index, { ...row(), share }))} inputMode="decimal" suffix="%" compact />
                  <Select label="行き先" labelHidden={index > 0} placeholder="行き先" options={props.destinations} value={row().next} onChange={(next) => setRows(replaced(typed().to, index, { ...row(), next }))} />
                  <Show when={typed().to.length > 1} fallback={<span />}>
                    <Button variant="outline" size="icon" aria-label={`${props.label}の${index + 1}行目の行き先を削除`} title="この行き先を削除" onClick={() => setRows(typed().to.filter((_, at) => at !== index))}>
                      <TrashIcon />
                    </Button>
                  </Show>
                </div>
              )}
            </Index>
            <div>
              <Button variant="outline" size="small" onClick={() => setRows([...typed().to, { share: "", next: REGULAR }])}>
                <PlusIcon />
                行き先
              </Button>
            </div>
            <p class="text-xs text-text-muted">{props.explained}</p>
          </div>
        )
      }}
    </Show>
  )
}

/** Working a mode's chance back from its published 継続率, over the form as it stands. */
function ModeWorkBack(props: { readonly form: BasisForm; readonly mode: ModeForm; readonly onChange: (form: BasisForm) => void }): JSX.Element {
  const leftover = (): readonly string[] =>
    leftoverOf(props.form.modes, props.mode.key).map((mode) => modeTitle(mode.label, props.form.modes.indexOf(mode) + 1))
  return (
    <div class="self-start">
      <WorkBackTool
        modeId={props.mode.key}
        leftover={leftover()}
        startsAlike={leftoverStartsAlike(props.form.modes, props.mode.key)}
        machineWhen={(alike) => mapErr(readUnfinished(props.form, props.mode.key, alike), (problems) => problems.slice(0, 1).map(describeFormProblem).join(""))}
        onTaken={(chance, alike) => props.onChange(withWorkedBack(props.form, props.mode.key, alike, chance))}
      />
    </div>
  )
}

/** Whether a mode's spins count toward the 遊タイム, in words: dashes where there is no 遊タイム to count toward, or it is not said which it counts. */
const reliefCountedText = (kind: ModeKindName, reliefDrive: ReliefDriveForm | undefined): string => {
  if (reliefDrive === undefined) return "--（遊タイムなし）"
  if (reliefDrive.counting === undefined) return "--"
  return countsToward(reliefDrive.counting, kind) ? "数える" : "数えない"
}

function ModeEditor(props: {
  readonly mode: ModeForm
  /** The machine's 遊タイム, which says whether the mode's spins count toward it. */
  readonly reliefDrive: ReliefDriveForm | undefined
  /** What works the mode's chance back, stood by the chance of the kinds that have one to work back. */
  readonly workBack: JSX.Element
  readonly modes: readonly ModeForm[]
  readonly prizeBalls: string
  readonly count: string
  readonly onChange: (mode: ModeForm) => void
  readonly onRemove: () => void
}): JSX.Element {
  const set =
    <K extends keyof ModeForm>(key: K) =>
    (value: ModeForm[K]): void =>
      props.onChange({ ...props.mode, [key]: value })
  const others = (): readonly ModeForm[] => props.modes.filter((mode) => mode.key !== props.mode.key)
  return (
    <section class="flex flex-col gap-3 rounded-lg border border-border px-4 py-3">
      <div class="flex items-end gap-2">
        <div class="min-w-0 flex-1">
          <TextField label="モード名" value={props.mode.label} onChange={set("label")} placeholder="RUSH・LT・時短…" />
        </div>
        <ModesHelp />
        <Button variant="outline" size="icon" aria-label="このモードを削除" title="このモードを削除" onClick={() => props.onRemove()}>
          <TrashIcon />
        </Button>
      </div>
      <ToggleGroup
        value={props.mode.kind}
        onChange={(value: string | null) => {
          if (isKind(value)) set("kind")(value)
        }}
        aria-label="続き方"
      >
        <For each={KINDS}>
          {(entry) => (
            <ToggleGroupItem value={entry.kind} class="px-2 @roomy:px-3">
              {entry.label}
            </ToggleGroupItem>
          )}
        </For>
      </ToggleGroup>
      <Show when={props.mode.kind === "rushing"}>
        <div class="grid max-w-md grid-cols-2 gap-3">
          <TextField label="継続率" value={props.mode.continuationRate} onChange={set("continuationRate")} inputMode="decimal" suffix="%" />
          <TextField label="電サポ回数" value={props.mode.spins} onChange={set("spins")} inputMode="numeric" suffix="回転" />
        </div>
        <p class="text-xs text-text-muted">電サポ回数は、電サポ中の増減を入れるときに使います。継続率はこの回転数の中で取れる割合として、平均の電サポ回転数を出します。</p>
      </Show>
      <Show when={props.mode.kind === "until-hit"}>
        <div class="w-40">
          <TextField label="大当り確率 1/" value={props.mode.chance} onChange={set("chance")} inputMode="decimal" />
        </div>
        <p class="text-xs text-text-muted">大当り確率は、電サポ中の増減を入れるときに使います。次の大当りまでの平均の電サポ回転数を出します。</p>
      </Show>
      <Show when={props.mode.kind === "special-time"}>
        <div class="grid max-w-md grid-cols-2 gap-3">
          <TextField label="回転数" value={props.mode.spins} onChange={set("spins")} inputMode="numeric" suffix="回転" />
          <TextField label="大当り確率 1/" value={props.mode.chance} onChange={set("chance")} inputMode="decimal" />
        </div>
        {props.workBack}
      </Show>
      <Show when={props.mode.kind === "rapid"}>
        <div class="grid max-w-md grid-cols-2 gap-3">
          <TextField label="回転数" value={props.mode.spins} onChange={set("spins")} inputMode="numeric" suffix="回転" />
          <TextField label="大当り確率 1/" value={props.mode.chance} onChange={set("chance")} inputMode="decimal" />
        </div>
        {props.workBack}
        <p class="text-xs text-text-muted">大当り確率が空欄なら通常時と同じです。一種二種混合機で、時短中は小当りも合わせた確率になる機種は、小当りVと直撃を合わせた確率を入れてください（V 1/6.7・直撃 1/219なら1/6.5）。</p>
      </Show>
      <Show when={props.mode.kind === "leftover-queue"}>
        <div class="w-40">
          <TextField label="残保留" value={props.mode.draws} onChange={set("draws")} inputMode="numeric" suffix="個" />
        </div>
        <p class="text-xs text-text-muted">通常時の確率で抽選します。高確率のまま消化する機種は、STの回転数に含めてください。</p>
      </Show>
      <Show when={runsOut(props.mode.kind)}>
        <EarlyEndEditor
          label="c時短"
          earlyEnd={props.mode.earlyEnd}
          destinations={destinations(others(), props.modes)}
          explained="1回転ごとに、この確率で大当りなしに終わり、行き先へ移ります。終わるまでの回転は、遊タイムまでの回転に数えるモードなら数えます。"
          onChange={set("earlyEnd")}
        />
        <p class="text-sm text-text-secondary">遊タイムまでの回転：{reliefCountedText(props.mode.kind, props.reliefDrive)}</p>
      </Show>
      <Show when={mayBeQueued(props.mode.kind)}>
        <label class="flex cursor-pointer items-center gap-2 self-start text-sm text-text-primary">
          <input type="checkbox" checked={props.mode.queued} onChange={(event) => set("queued")(event.currentTarget.checked)} class="size-5 shrink-0 accent-accent" />
          保留で消化（玉を使わず電サポもなし。残保留と同じ）
        </label>
      </Show>
      <AllotmentEditor title="このモード中の大当り振分" rows={props.mode.allotment} modes={props.modes} prizeBalls={props.prizeBalls} count={props.count} onChange={set("allotment")} />
      <div class="grid max-w-xl grid-cols-2 gap-2 @roomy:grid-cols-3 [&>*]:min-w-0">
        <Select label="終了後" placeholder="行き先" options={destinations(others(), props.modes)} value={props.mode.onMiss} onChange={set("onMiss")} />
        <Select
          label="ラッキートリガー先"
          placeholder="なし"
          options={[{ value: "", label: "なし" }, ...modeOptions(others(), props.modes)]}
          value={props.mode.triggerTo}
          onChange={set("triggerTo")}
        />
        <Show when={props.mode.triggerTo !== ""}>
          <TextField label="何連目で移行" value={props.mode.triggerCombo} onChange={set("triggerCombo")} inputMode="numeric" suffix="連目" />
        </Show>
        <Select
          label="連の数え方"
          placeholder="このモードで数える"
          options={[{ value: "", label: "このモードで数える" }, ...modeOptions(others(), props.modes).map((option) => ({ ...option, label: `${option.label}の続き` }))]}
          value={props.mode.comboOf}
          onChange={set("comboOf")}
        />
      </div>
      <label class="flex cursor-pointer items-center gap-2 self-start text-sm text-text-primary">
        <input type="checkbox" checked={props.mode.withoutSupport} onChange={(event) => set("withoutSupport")(event.currentTarget.checked)} class="size-5 shrink-0 accent-accent" />
        電サポなし・ヘソで打つ（CZ・潜確など。回数のあるモードは通常時と同じく玉を使う。残保留はいつも電サポなし）
      </label>
    </section>
  )
}

/** A machine's setting levels as choices: a formula is made for one of them, and another for the next. */
const SETTING_LEVELS: readonly SelectOption[] = [1, 2, 3, 4, 5, 6].map((settingLevel) => ({ value: String(settingLevel), label: `設定${settingLevel}` }))

/** The setting level the formula is for, on a machine that has them. */
function SettingLevelEditor(props: { readonly form: BasisForm; readonly onChange: (form: BasisForm) => void }): JSX.Element {
  const say = (assumedSettingLevel: number | undefined): void => props.onChange({ ...props.form, assumedSettingLevel })
  return (
    <Show when={props.form.assumedSettingLevel} keyed fallback={<SaidNone label="設定" onSome={() => say(1)} />}>
      {(settingLevel) => (
        <div class="flex flex-col gap-1.5">
          <div class="grid max-w-xs grid-cols-[minmax(0,1fr)_auto] items-end gap-x-1">
            <Select label="設定" placeholder="選ぶ" options={SETTING_LEVELS} value={String(settingLevel)} onChange={(value) => say(Number(value))} />
            <BackToNone of="設定" onNone={() => say(undefined)} />
          </div>
          <p class="text-xs text-text-muted">この算出条件の数値が、どの設定のものかを書きます。設定ごとに算出条件を登録してください。計算には使いません。</p>
        </div>
      )}
    </Show>
  )
}

/** Which spins count toward the 遊タイム, as choices. */
const RELIEF_COUNTINGS: readonly { readonly counting: ReliefCounting; readonly label: string }[] = [
  { counting: "regular-alone", label: "通常だけ" },
  { counting: "by-kind", label: "時短・残保留も" },
  { counting: "all", label: "STも全部" },
]

const isReliefCounting = (value: string | null): value is ReliefCounting => RELIEF_COUNTINGS.some((entry) => entry.counting === value)

/** Which spins the way to the 遊タイム counts, by how a spec sheet says it. */
function ReliefDriveHelp(): JSX.Element {
  return (
    <HelpPopover label="遊タイムまでの回転数" title="遊タイムまでの回転数">
      <p>数える回転は、ふつうは「時短・残保留も」です。STの回転は数えません。</p>
      <p>電サポ中の回転も数える機種（「総回転数で」など）は、「STも全部」を選びます。</p>
      <p>通常時の回転だけを数える機種（「時短は含まない」など）は、「通常だけ」を選びます。</p>
    </HelpPopover>
  )
}

/** The choice that makes a new 時短 for the 遊タイム rather than naming a mode. */
const NEW_RAPID_MODE = "new-rapid-mode"

/**
 * The 遊タイム, if the machine has one: its count, the mode it leads to, and
 * which spins it counts, said once here as a spec sheet says it and shown at
 * each mode. The last mode to choose is always a new one — a 時短 — made and
 * chosen at once.
 */
function ReliefDriveEditor(props: { readonly form: BasisForm; readonly onChange: (form: BasisForm) => void }): JSX.Element {
  const say = (reliefDrive: ReliefDriveForm | undefined): void => props.onChange({ ...props.form, reliefDrive })
  const leadToRapidMode = (typed: ReliefDriveForm): void => {
    const key = freshModeKey(props.form.modes)
    const rapidMode: ModeForm = { ...newMode(key, "遊タイム"), kind: "rapid", allotment: [{ ...EMPTY_ROW, share: "100", rounds: "10" }] }
    props.onChange({ ...props.form, modes: [...props.form.modes, rapidMode], reliefDrive: { ...typed, to: key } })
  }
  return (
    <Show when={props.form.reliefDrive} fallback={<SaidNone label="遊タイム" help={<ReliefDriveHelp />} onSome={() => say(NEW_RELIEF_DRIVE)} />}>
      {(typed) => (
        <div class="flex flex-col gap-1.5">
          <div class="flex items-center gap-1">
            <span class="text-xs font-bold tracking-wide text-text-secondary">遊タイム</span>
            <ReliefDriveHelp />
          </div>
          <div class="grid max-w-md grid-cols-[8rem_minmax(0,1fr)_auto] items-end gap-x-2">
            <TextField label="発動まで" value={typed().gauge} onChange={(gauge) => say({ ...typed(), gauge })} inputMode="numeric" suffix="回転" />
            <Select
              label="移行先"
              placeholder="選ぶ"
              options={[...modeOptions(props.form.modes, props.form.modes), { value: NEW_RAPID_MODE, label: "＋ 時短モードを作る" }]}
              value={typed().to === "" ? undefined : typed().to}
              onChange={(to) => (to === NEW_RAPID_MODE ? leadToRapidMode(typed()) : say({ ...typed(), to }))}
            />
            <BackToNone of="遊タイム" onNone={() => say(undefined)} />
          </div>
          <div class="flex flex-col gap-1">
            <span class="text-xs font-bold tracking-wide text-text-secondary">数える回転</span>
            <ToggleGroup
              value={typed().counting ?? null}
              onChange={(value: string | null) => {
                if (isReliefCounting(value)) say({ ...typed(), counting: value })
              }}
              aria-label="遊タイムまでに数える回転"
            >
              <For each={RELIEF_COUNTINGS}>
                {(entry) => (
                  <ToggleGroupItem value={entry.counting} class="px-2 @roomy:px-3">
                    {entry.label}
                  </ToggleGroupItem>
                )}
              </For>
            </ToggleGroup>
          </div>
          <p class="text-xs text-text-muted">大当り後、この回転数ハマると移行先のモードへ。大当りで0に戻り、遊タイムは大当り間に1回だけです。</p>
        </div>
      )}
    </Show>
  )
}

/**
 * The 期待値基礎値 being entered, in the words of a spec sheet: the regular
 * game, the first jackpot's allotment, each mode, and how a round pays.
 */
export function BasisEditor(props: { readonly form: BasisForm; readonly onChange: (form: BasisForm) => void }): JSX.Element {
  const set =
    <K extends keyof BasisForm>(key: K) =>
    (value: BasisForm[K]): void =>
      props.onChange({ ...props.form, [key]: value })
  return (
    <div class="flex flex-col gap-5">
      <div class="w-48">
        <TextField label="通常時の大当り確率 1/" value={props.form.regularOneIn} onChange={set("regularOneIn")} inputMode="decimal" />
      </div>
      <AllotmentEditor title="初当りの振分" help={<RoundsHelp />} rows={props.form.firstHit} modes={props.form.modes} prizeBalls={props.form.prizeBalls} count={props.form.count} onChange={set("firstHit")} />
      <Index each={props.form.modes}>
        {(mode, index) => (
          <ModeEditor
            mode={mode()}
            workBack={<ModeWorkBack form={props.form} mode={mode()} onChange={props.onChange} />}
            reliefDrive={props.form.reliefDrive}
            modes={props.form.modes}
            prizeBalls={props.form.prizeBalls}
            count={props.form.count}
            onChange={(changed) => set("modes")(replaced(props.form.modes, index, changed))}
            onRemove={() => set("modes")(props.form.modes.filter((_, at) => at !== index))}
          />
        )}
      </Index>
      <div>
        <Button variant="outline" size="small" onClick={() => set("modes")([...props.form.modes, newMode(freshModeKey(props.form.modes), "")])}>
          <PlusIcon />
          モード
        </Button>
      </div>
      <SettingLevelEditor form={props.form} onChange={props.onChange} />
      <ReliefDriveEditor form={props.form} onChange={props.onChange} />
      <EarlyEndEditor
        label="通常時のc時短"
        earlyEnd={props.form.regularEarlyEnd}
        destinations={destinations(props.form.modes, props.form.modes)}
        explained="通常時のハズレから、1回転ごとにこの確率で、大当りなしに行き先へ移ります。遊タイムまでの回転数はリセットされず、数え続けます。"
        onChange={set("regularEarlyEnd")}
      />
      <div class="grid max-w-2xl grid-cols-2 gap-3 @roomy:grid-cols-4">
        <TextField label="賞球（機種）" value={props.form.prizeBalls} onChange={set("prizeBalls")} inputMode="numeric" suffix="個" />
        <TextField label="カウント" value={props.form.count} onChange={set("count")} inputMode="numeric" />
        <TextField label="実測の1R出玉" value={props.form.measuredPayout} onChange={set("measuredPayout")} inputMode="decimal" suffix="玉" placeholder="スペック通り" />
        <TextField label="電サポ中の増減" value={props.form.supportDrift} onChange={set("supportDrift")} inputMode="text" suffix="玉/回転" placeholder="0" />
        <TextField label="1時間の回転数" value={props.form.spinsPerHour} onChange={set("spinsPerHour")} inputMode="numeric" />
      </div>
      <p class="text-xs text-text-muted">電サポ中の増減は、右打ちで電サポを1回転回すごとに増えたり減ったりする玉の数です（120回転で6玉減るなら-0.05）。大当りの出玉と、電サポなしのモード（残保留・潜確など）の回転は変わりません。継続率のモードには電サポ回数、次回までのモードには大当り確率が要ります。</p>
    </div>
  )
}

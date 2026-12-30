import { For, Index, Show, type JSX } from "solid-js"

import * as Pachislot from "../../../core/pachislot"
import { Button } from "../../primitives/button"
import { DetailButton } from "../../primitives/detail-button"
import { minusShownOf, retypedKeepingSign, unsignedOf } from "../../primitives/flipped-sign"
import { SignFlip } from "../../primitives/sign-flip"
import { PlusIcon, TrashIcon } from "../../primitives/icons"
import { TextField } from "../../primitives/text-field"
import { ToggleGroup, ToggleGroupItem } from "../../primitives/toggle-group"
import * as PachinkoWording from "../../wording/pachinko/inference"
import * as PachinkoViews from "../pachinko"
import * as PachislotViews from "../pachislot"
import * as PachislotWording from "../../wording/pachislot/inference"
import { SETTING_CHANGE, SETTING_CHANGE_ASIDE, SETTING_CHANGE_TEXT } from "../../wording/pachislot/setting-change"
import { triggerWordsOf } from "../../wording/pachislot/trigger"
import type { YenTallyEditing } from "./yen-tally-editing"
import { NEW_AT_WON, type AtHistoryForm, type AtWonForm } from "./yen-tally-form"
import { HALF_ON_A_WIDE_SCREEN } from "./half-width"

/** The theoretical value a person may type in, beside what an inference of it is read from. */
function TheoreticalValueButton(props: { readonly editing: YenTallyEditing }): JSX.Element {
  const editing = props.editing
  return (
    <DetailButton
      label="期待値"
      says={editing.form().theoreticalValue.trim() === "" ? "期待値を入力する" : `期待値 ${editing.form().theoreticalValue.trim()}円`}
      marked={editing.form().theoreticalValue.trim() !== ""}
      invalid={editing.problemAt("theoretical-value") !== undefined || editing.lacked("theoretical")}
      tone="semipro"
      placement="bottom-end"
      onOpen={editing.weighNudge.settle}
    >
      <SignFlip value={editing.form().theoreticalValue} onChange={editing.set("theoreticalValue")} label="期待値の符号を切り替える" />
      <div class="min-w-0 flex-1">
        <TextField label="期待値" value={unsignedOf(editing.form().theoreticalValue)} onChange={(typed) => editing.set("theoreticalValue")(retypedKeepingSign(editing.form().theoreticalValue, typed))} {...minusShownOf(editing.form().theoreticalValue)} inputMode="decimal" suffix="円" invalid={editing.problemAt("theoretical-value") !== undefined} onFocus={editing.nudge.settle} compact />
      </div>
    </DetailButton>
  )
}

/** What a pachinko play is weighed on beside its form: the jackpots, and the balls its corner rents for ¥1,000 and exchanges for ¥100. */
function WeighingTermsButton(props: { readonly editing: YenTallyEditing }): JSX.Element {
  const editing = props.editing
  return (
    <DetailButton
      label="条件"
      says="推定の条件（大当り回数・貸玉と交換率）"
      marked={editing.weighingSet()}
      invalid={editing.problemAt("jackpots") !== undefined || editing.lacked("terms")}
      beckoning={editing.jackpotsAsked()}
      glimmering={editing.jackpotsWouldSharpen()}
      placement="bottom-end"
      fitted
    >
      <div class="flex min-w-0 flex-1 flex-col gap-2">
        <div class="grid grid-cols-[5.25rem_5.25rem] gap-2">
          <TextField label="大当り回数" value={editing.form().jackpots} onChange={editing.set("jackpots")} inputMode="numeric" suffix="回" invalid={editing.problemAt("jackpots") !== undefined} onFocus={editing.nudge.settle} compact />
        </div>
        <div class="grid grid-cols-[5.25rem_5.25rem] gap-2">
          <TextField label="貸玉(千円)" value={editing.form().weighingTerms.rentedPerThousand} onChange={(rentedPerThousand) => editing.set("weighingTerms")({ ...editing.form().weighingTerms, rentedPerThousand })} inputMode="numeric" suffix="玉" invalid={editing.lacked("terms")} onFocus={editing.weighNudge.settle} compact />
          <TextField label="交換(100円)" value={editing.form().weighingTerms.exchangedPerHundred} onChange={(exchangedPerHundred) => editing.set("weighingTerms")({ ...editing.form().weighingTerms, exchangedPerHundred })} inputMode="decimal" suffix="玉" invalid={editing.lacked("terms")} onFocus={editing.weighNudge.settle} compact />
        </div>
      </div>
    </DetailButton>
  )
}

/** An AT machine's history as its data counter gives it: the games since the last AT when sat down at, whether the settings were changed before then, each AT won in order — its games, and the CZs missed on the way where the machine has them — and the games since the last when play stopped. */
function AtHistoryFields(props: { readonly editing: YenTallyEditing }): JSX.Element {
  const editing = props.editing
  const history = () => editing.form().atHistory
  const put = (change: Partial<AtHistoryForm>): void => editing.set("atHistory")({ ...history(), ...change })
  const putAt = (index: number, change: Partial<AtWonForm>): void => put({ ats: history().ats.map((at, place) => (place === index ? { ...at, ...change } : at)) })
  const cz = (): boolean => ((found) => found?.type === "inferable" && found.formula.normalized.atRules?.trigger !== undefined)(editing.inferable())
  const trigger = () => ((found) => triggerWordsOf(found?.type === "inferable" ? found.formula.normalized : undefined))(editing.inferable())
  return (
    <>
      <p class="text-xs text-text-muted">データカウンターの履歴</p>
      <div class="flex flex-col gap-1.5">
        <span class="text-xs text-text-muted">着席前の{SETTING_CHANGE}</span>
        <ToggleGroup class="flex-nowrap gap-0" value={history().settingChange} onChange={(value: string | null) => ((said) => said !== undefined && put({ settingChange: said }))(Pachislot.settingChangeOf(value))} aria-label={`着席前の${SETTING_CHANGE}`}>
          <For each={Pachislot.SETTING_CHANGES}>{(change) => <ToggleGroupItem value={change} class="px-1.5 max-[22rem]:px-1 @roomy:px-2.5">{SETTING_CHANGE_TEXT[change]}<span class="text-[0.625rem] @roomy:text-xs">{SETTING_CHANGE_ASIDE[change]}</span></ToggleGroupItem>}</For>
        </ToggleGroup>
      </div>
      <TextField label="着席時のAT間ゲーム数" value={history().sinceAt} onChange={(sinceAt) => put({ sinceAt })} inputMode="numeric" suffix="G" invalid={editing.lacked("counter")} onFocus={editing.weighNudge.settle} compact />
      <Index each={history().ats}>
        {(at, index) => (
          <div class="flex flex-col gap-1">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-text-secondary">{index + 1}回目のAT</span>
              <button type="button" aria-label={`${index + 1}回目のATを消す`} title="消す" onClick={() => put({ ats: history().ats.filter((_, place) => place !== index) })} class="flex size-7 shrink-0 items-center justify-center rounded-[3px] text-text-muted hover:bg-surface-3 hover:text-text-primary [&_svg]:size-4">
                <TrashIcon />
              </button>
            </div>
            <div class="grid gap-2" classList={{ "grid-cols-2": cz(), "grid-cols-1": !cz() }}>
              <TextField label="ゲーム数" value={at().games} onChange={(games) => putAt(index, { games })} inputMode="numeric" suffix="G" onFocus={editing.weighNudge.settle} compact />
              <Show when={cz()}>
                <TextField label={`${trigger().name}スルー`} value={at().misses} onChange={(misses) => putAt(index, { misses })} inputMode="numeric" suffix="回" onFocus={editing.weighNudge.settle} compact />
              </Show>
            </div>
          </div>
        )}
      </Index>
      <div class="flex justify-end">
        <Button type="button" variant="outline" size="small" onClick={() => put({ ats: [...history().ats, NEW_AT_WON] })}>
          <PlusIcon />
          ATを足す
        </Button>
      </div>
      <TextField label="最後のATからのゲーム数" value={history().since} onChange={(since) => put({ since })} inputMode="numeric" suffix="G" onFocus={editing.weighNudge.settle} compact />
    </>
  )
}

/** What a pachislot play's setting level is read from beside its form: a bonus machine's data counter at the finish, or an AT machine's history, and the rental and exchange of its corner. */
function CounterButton(props: { readonly editing: YenTallyEditing }): JSX.Element {
  const editing = props.editing
  return (
    <DetailButton
      label="条件"
      says="推定の条件（データカウンターとレート・交換率）"
      marked={editing.counterSet()}
      invalid={editing.lacked("counter") || editing.lacked("terms")}
      glimmering={editing.missesWouldSharpen()}
      placement="bottom-end"
      fitted
      onOpen={editing.weighNudge.settle}
    >
      <div class="flex min-w-0 flex-1 flex-col gap-2">
        <Show when={!editing.atMachine()} fallback={<AtHistoryFields editing={editing} />}>
        <p class="text-xs text-text-muted">遊技終了時のデータカウンター</p>
        <div class="grid grid-cols-[5.25rem_5.25rem] gap-2">
          <TextField label="総ゲーム数" value={editing.form().counterGames} onChange={editing.set("counterGames")} inputMode="numeric" suffix="G" invalid={editing.lacked("counter")} onFocus={editing.weighNudge.settle} compact />
          <Index each={editing.counterBonuses()}>
            {(bonus) => (
              <TextField
                label={bonus().label}
                value={editing.form().counterBonuses[bonus().id] ?? ""}
                onChange={(count) => editing.set("counterBonuses")({ ...editing.form().counterBonuses, [bonus().id]: count })}
                inputMode="numeric"
                suffix="回"
                onFocus={editing.weighNudge.settle}
                compact
              />
            )}
          </Index>
        </div>
        </Show>
        <div class="grid grid-cols-[5.25rem_5.25rem] gap-2">
          <TextField label="貸枚(千円)" value={editing.form().medalTerms.rentedPerThousand} onChange={(rentedPerThousand) => editing.set("medalTerms")({ ...editing.form().medalTerms, rentedPerThousand })} inputMode="numeric" suffix="枚" invalid={editing.lacked("terms")} onFocus={editing.weighNudge.settle} compact />
          <TextField label="交換(100円)" value={editing.form().medalTerms.exchangedPerHundred} onChange={(exchangedPerHundred) => editing.set("medalTerms")({ ...editing.form().medalTerms, exchangedPerHundred })} inputMode="decimal" suffix="枚" invalid={editing.lacked("terms")} onFocus={editing.weighNudge.settle} compact />
        </div>
      </div>
    </DetailButton>
  )
}

/** The press that infers what a pachinko play was worth, or the press that reads a pachislot play's setting level by Bayes at a bonus machine, each with what it is read from and what it came to, and the theoretical value a person may type in instead. */
export function Weighing(props: { readonly editing: YenTallyEditing }): JSX.Element {
  const editing = props.editing
  return (
    <>
      <div class={`flex items-end justify-end gap-2 ${HALF_ON_A_WIDE_SCREEN}`}>
        <Show when={editing.form().gameKind === "pachinko"}>
          <Show
            when={editing.weighing().type !== "weighing"}
            fallback={
              <output aria-live="polite" class="flex h-9 shrink-0 items-center whitespace-nowrap px-4 text-sm font-medium text-amateur">
                {PachinkoWording.weighButtonText(editing.weighing())}
              </output>
            }
          >
            <Button type="button" variant="outline" class="shrink-0 text-amateur hover:text-amateur" onClick={() => editing.weigh()}>
              {PachinkoWording.weighButtonText(editing.weighing())}
            </Button>
          </Show>
          <WeighingTermsButton editing={editing} />
          <TheoreticalValueButton editing={editing} />
        </Show>
        <Show when={editing.form().gameKind === "pachislot"}>
          <Show
            when={editing.settingInference().type !== "inferring"}
            fallback={
              <output aria-live="polite" class="flex h-9 shrink-0 items-center whitespace-nowrap px-4 text-sm font-medium text-amateur">
                {PachislotWording.settingInferenceButtonText(editing.settingInference())}
              </output>
            }
          >
            <Button type="button" variant="outline" class="shrink-0 text-amateur hover:text-amateur" onClick={() => editing.weigh()}>
              {PachislotWording.settingInferenceButtonText(editing.settingInference())}
            </Button>
          </Show>
          <CounterButton editing={editing} />
          <TheoreticalValueButton editing={editing} />
        </Show>
      </div>
      <Show when={editing.form().gameKind === "pachinko" && editing.weighing().type !== "resting"}>
        <div class={HALF_ON_A_WIDE_SCREEN}>
          <PachinkoViews.WeighingLine weighing={editing.weighing()} />
          <Show when={editing.jackpotsWouldSharpen()}>
            <p class="mt-1.5 animate-[emerge_1.6s_ease-out] text-xs text-warning">{PachinkoWording.JACKPOTS_SHARPEN}</p>
          </Show>
        </div>
      </Show>
      <Show when={editing.form().gameKind === "pachislot" && editing.settingInference().type !== "resting"}>
        <div class={HALF_ON_A_WIDE_SCREEN}>
          <PachislotViews.SettingInferenceLine inference={editing.settingInference()} />
          <Show when={editing.missesWouldSharpen()}>
            <p class="mt-1.5 animate-[emerge_1.6s_ease-out] text-xs text-warning">{PachislotWording.missesSharpen(((found) => triggerWordsOf(found?.type === "inferable" ? found.formula.normalized : undefined))(editing.inferable()))}</p>
          </Show>
        </div>
      </Show>
    </>
  )
}

import { Show, type JSX } from "solid-js"

import { Button } from "../../primitives/button"
import { redText } from "../../primitives/nudge"
import { describeError } from "../../wording/errors"
import type { SubmitWords } from "./form"
import type { YenTallyEditing } from "./yen-tally-editing"
import { savingsTypedAny } from "./yen-tally-form"
import { seal } from "../../../mummer"
import { Unhatched } from "../../../unhatched-egg"
import { JournalText } from "../mummer/JournalText"

/** The foot of the form: whether the parlor's savings move — where savings are typed at a parlor — the entry it writes, why it was refused, and the press that records it. */
export function EntryAndSubmit(props: { readonly editing: YenTallyEditing; readonly words: SubmitWords }): JSX.Element {
  const editing = props.editing
  const moves = (): boolean => editing.form().parlorKey !== "" && savingsTypedAny(editing.form())
  return (
    <>
      <p class="text-xs" classList={{ "text-warning": moves(), "text-text-muted": !moves() }}>
        {moves() ? "貯玉・貯メダルの残高が動きます。" : "貯玉・貯メダルの残高は動きません。"}
      </p>
      <Unhatched>
        <section class="flex flex-col gap-2">
          <h2 class="text-xs font-bold uppercase tracking-wide text-text-muted">書き込まれる仕訳</h2>
          <Show when={editing.previewText()} fallback={<p class="text-sm text-text-muted">入力を直すと、ここに仕訳が表示されます。</p>}>
            {(text) => <JournalText text={seal.journal(text())} />}
          </Show>
        </section>
      </Unhatched>
      <Show when={editing.previewProblem()} keyed>
        {(problem) => (
          <p class="text-sm" classList={redText(editing.nudge.red())}>
            {problem}
          </p>
        )}
      </Show>
      <Show when={editing.failure()} keyed>
        {(error) => (
          <div role="alert" class="rounded-md border border-negative/40 bg-negative/10 px-4 py-3 text-sm text-text-primary">
            {describeError(error)}
          </div>
        )}
      </Show>
      <div>
        <Button type="submit">
          {editing.saving() ? props.words.busy : editing.weighing().type === "weighing" || editing.settingInference().type === "inferring" ? "推定中…" : props.words.idle}
        </Button>
      </div>
    </>
  )
}

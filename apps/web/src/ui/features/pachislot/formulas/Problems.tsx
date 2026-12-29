import { For, Show, type JSX } from "solid-js"

import { redText } from "../../../primitives/nudge"
import type { FormProblem } from "./world-form"

const REASONS: Readonly<Record<FormProblem["reason"], string>> = {
  required: "未入力",
  "not-a-number": "数字ではありません",
  "too-fine": "小数は2桁までです",
  "out-of-range": "範囲外です",
  "no-bonus": "ボーナスが1つもありません",
  "not-whole": "合計が100%ではありません",
}

/** How many problems are listed by name; a fresh 解析値 table would otherwise list every one of its cells. */
const PROBLEMS_SHOWN = 5

/** What keeps what is typed from being a machine, field by field, red once it was asked for. */
export function Problems(props: { readonly problems: readonly FormProblem[]; readonly nudged: boolean }): JSX.Element {
  const hidden = (): number => props.problems.length - PROBLEMS_SHOWN
  return (
    <ul class="flex flex-col gap-0.5 text-sm" classList={redText(props.nudged)}>
      <For each={props.problems.slice(0, PROBLEMS_SHOWN)}>{(problem) => <li>{problem.field}: {REASONS[problem.reason]}</li>}</For>
      <Show when={hidden() > 0}>
        <li>ほか {hidden()} 件</li>
      </Show>
    </ul>
  )
}

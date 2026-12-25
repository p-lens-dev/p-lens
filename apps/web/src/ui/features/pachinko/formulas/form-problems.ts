import type { FormProblem } from "./formula-form"

const REASONS: Readonly<Record<FormProblem["reason"], string>> = {
  required: "未入力",
  "not-a-number": "数字ではありません",
  "too-fine": "小数は2桁までです",
  "too-fine-chance": "小数は4桁までです",
  "not-whole": "整数で入れてください",
  "out-of-range": "範囲外です",
  "no-attacker": "0Rには付けられません",
  "queued-at-heso": "電サポなし・ヘソで打つとは同時に選べません",
  "trigger-on-part": "連を別のモードで数えるモードには付けられません（数える側のモードに付けてください）",
}

/** A field that could not be read, in words: the field, and why. */
export const describeFormProblem = ({ field, reason }: FormProblem): string => `${field}: ${REASONS[reason]}`

import { type EntityKindName, type EntityRow, hasCz, hasSideBonus, isAtMachine, newRow, type WorldForm } from "./world-form"

/** Something that may be added to a machine as typed: what its button says, and the machine with it. */
export interface Addition {
  readonly label: string
  readonly added: (form: WorldForm) => WorldForm
}

const rowOf =
  (kind: EntityKindName) =>
  (form: WorldForm): WorldForm => ({ ...form, rows: [...form.rows, newRow(form.rows, kind)] })

/**
 * A machine whose AT a CZ now brings: a CZ row, placed after the AT, and the
 * AT's own 初当たり and ceilings let go — the CZ's figures give them.
 */
const withCz = (form: WorldForm): WorldForm => {
  const cz: EntityRow = { ...newRow(form.rows, "cz"), label: "CZ" }
  const rows = form.rows.flatMap((each) => (each.kind === "at" ? [{ ...each, chances: {}, ceiling: "", resetCeiling: "" }, cz] : [each]))
  return { ...form, rows }
}

const BONUS: Addition = { label: "ボーナスを追加", added: rowOf("bonus") }
const ROLE: Addition = { label: "小役を追加", added: rowOf("role") }

/** What is counted beside a machine's games, on a machine of bonuses or of an AT alike. */
const COUNTED_BESIDE: readonly Addition[] = [
  { label: "出来事を追加", added: rowOf("moment") },
  { label: "見る場面を追加", added: rowOf("watch") },
  { label: "示唆を追加", added: rowOf("cue") },
  { label: "確定演出を追加", added: rowOf("sign") },
]

const IN_BASIS: readonly Addition[] = [BONUS, { label: "内訳を追加", added: rowOf("part") }, ROLE, { label: "リプレイを追加", added: rowOf("replay") }, ...COUNTED_BESIDE]

/** What may be added to a machine as it stands: one worked out from its 解析値, or one typed in by hand, of bonuses or of an AT. */
export const additionsTo = (form: WorldForm, manual: boolean): readonly Addition[] => {
  if (!manual) return IN_BASIS
  if (!isAtMachine(form)) return [BONUS, ...COUNTED_BESIDE]
  return [
    ...(hasCz(form) ? [] : [{ label: "CZを追加", added: withCz }]),
    ROLE,
    ...(hasSideBonus(form) ? [] : [{ label: "別枠ボーナスを追加", added: rowOf("side") }]),
    { label: "モードを追加", added: rowOf("mode") },
    ...COUNTED_BESIDE,
  ]
}

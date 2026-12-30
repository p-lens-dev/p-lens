import type { NormalizedSpecDto } from "@p-lens/contracts/pachislot"

/** One mode of the machine, by its id and as its sheet names it. */
export interface AtMode {
  readonly id: string
  readonly label: string
}

/** Whether a mode is the one the engine makes of a ceiling that a setting change shortens: said by 設定変更, and no mode anyone knows by name. */
const isResetMode = (id: string): boolean => id.endsWith(":reset")

/** The modes a person may know play to be in, where the machine has more than one, in the engine's order and named as the spec's labels name them; none where it has one or none. */
export const atModesOf = (normalized: NormalizedSpecDto, labels: Readonly<Record<string, string>>): readonly AtMode[] =>
  ((modes) => (modes.length > 1 ? modes.map(({ id }) => ({ id, label: labels[id]?.trim() || id })) : []))((normalized.atRules?.modes ?? []).filter(({ id }) => !isResetMode(id)))

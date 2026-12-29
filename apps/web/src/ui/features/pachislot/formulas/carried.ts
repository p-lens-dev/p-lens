import type { GateDto } from "@p-lens/contracts/pachislot"

import { carriedOver, type Carrying, type Clash, type World } from "../../../../core/pachislot/carrying"
import type { Formula } from "../../../../core/pachislot/formula"
import { spreadOf } from "./guesses"
import { hypothesisFormOf, readHypothesisForm } from "./hypothesis-form"

/** A stored formula's world written as the forms write one, for it to be set against what is being typed. */
export const typedAgain = (formula: Pick<Formula, "basis">): World => ((read) => (read.ok ? read.value : formula.basis))(readHypothesisForm(hypothesisFormOf(formula.basis)))

/** What becomes of a hypothesis of a formula over the one being typed. */
export const carryingOf = (hypothesis: Formula, base: Formula, next: World): Carrying => carriedOver(typedAgain(hypothesis), typedAgain(base), next)

const shareText = (shares: GateDto["trigger"]): string => `約${spreadOf(shares.map((share) => String(share.value / 100)))}%`

/** What a zone brings, or that there is none. */
const zoneSaid = (zone: GateDto | undefined): string => (zone === undefined ? "なし" : [shareText(zone.trigger), ...(zone.at === undefined ? [] : [`AT直撃 ${shareText(zone.at)}`])].join("・"))

const zoneOf = (said: unknown): GateDto | undefined => said as GateDto | undefined

/** What one clash is, in a line: a zone by both its figures, anything else by the row it is on. */
const clashText = (clash: Clash, world: World): string => {
  const { spot } = clash
  switch (spot.type) {
    case "zone":
      return `${spot.game}Gは解析で${zoneSaid(zoneOf(clash.analysed))}、この説では${zoneSaid(zoneOf(clash.guessed))}です。`
    case "entity":
    case "component":
      return `「${world.spec.components.label?.[spot.entity] ?? spot.entity}」の数字が、新しい解析でも変わりました。`
    case "resource":
    case "conditions":
      return "ベースや機械割などの数字が、新しい解析でも変わりました。"
  }
}

export const clashTexts = (clashes: readonly Clash[], world: World): readonly string[] => [...new Set(clashes.map((clash) => clashText(clash, world)))]

/** What the press that lets the analysis stand does: the one zone it sets right, or all of what clashes. */
export const settleText = (clashes: readonly Clash[]): string => {
  const [only, ...others] = clashes
  if (only?.spot.type !== "zone" || others.length > 0) return "解析の数字に合わせる"
  const zone = zoneOf(only.analysed)
  return zone === undefined ? `${only.spot.game}Gのゾーンをなしにする` : `${only.spot.game}Gを${zoneSaid(zone)}に直す`
}

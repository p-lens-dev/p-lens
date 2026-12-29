/**
 * What neither game owns: the shared catalog, a device's presence for
 * counting devices, how a machine's name is compared and when it may have
 * come out. The pachinko engine's shapes are
 * `./pachinko/engine`, the pachislot engine's `./pachislot/engine`.
 */

export type * from "./catalog.ts"
export { comparableName, CONTRIBUTOR_NAME, HYPOTHESES_CARRIED, HYPOTHESIS_NAME, isHypothesisName, readableContributorName, isHitChanceText, keptName, MACHINE_BONUSES, MACHINE_KEYWORDS, namesSettingLevel } from "./names.ts"
export { isPresence, PRESENCE_BUCKETS, PRESENCE_HIGHEST_RANK, PRESENCE_PRECISION, presenceOf, type PresenceCountDto, type PresenceDto } from "./presence.ts"
export { EARLIEST_RELEASE, RELEASE_DAYS_AHEAD, releaseDateProblem, type ReleaseDateProblem } from "./release-date.ts"

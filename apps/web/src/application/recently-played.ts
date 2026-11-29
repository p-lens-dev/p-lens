import type { MachineSummary } from "../core/catalog/catalog"
import { playedFirst, recentlyPlayedAmong } from "../core/catalog/recently-played"
import type { MachineId } from "../core/machine/machine"
import type { PlayGameKind } from "../core/play/play"
import type { Preferences } from "../preferences/port/preferences"

/** A play of a game started on a machine, put at the head of the machines the device keeps as played lately. */
export const rememberPlayed = (preferences: Pick<Preferences, "recentlyPlayed" | "setRecentlyPlayed">, game: PlayGameKind, machineId: MachineId): void =>
  preferences.setRecentlyPlayed(game, playedFirst(preferences.recentlyPlayed(game), machineId))

/** The machines of a game played lately on this device, latest first, among those a search found. */
export const recentlyPlayedIn = (preferences: Pick<Preferences, "recentlyPlayed">, game: PlayGameKind, machines: readonly MachineSummary[]): readonly MachineSummary[] => recentlyPlayedAmong(machines, preferences.recentlyPlayed(game))

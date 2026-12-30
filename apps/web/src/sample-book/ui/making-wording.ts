import { formatCount } from "../../ui/wording/numbers"

export const makingText = "日目を作成中…"

export const ofDaysText = (of: number): string => `/ ${formatCount(of)}日`

/** The machines of a day left unnamed as it goes by, by their count. */
export const moreMachinesText = (more: number): string => `ほか${formatCount(more)}台`

export const RESULT_LABEL = "収支"

export const THEORETICAL_LABEL = "期待値"

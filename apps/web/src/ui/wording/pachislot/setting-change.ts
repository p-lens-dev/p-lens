import type { SettingChange } from "../../../core/pachislot/setting-change"

/** What the choice of whether an AT machine's settings were changed is called. */
export const SETTING_CHANGE = "設定変更"

/** What each answer to it is called. */
export const SETTING_CHANGE_TEXT: Readonly<Record<SettingChange, string>> = { unknown: "わからない", none: "なし", changed: "あり" }

/** What a change not known of is taken for, said by the choice. */
export const UNKNOWN_CHANGE_SAYS = "設定変更がわからないときは、変更なしとして計算します。"

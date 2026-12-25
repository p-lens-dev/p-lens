/**
 * What a person says of an AT machine's settings: that they do not know
 * whether they were changed since its last AT, as it is until they say, that
 * they were not, or that they were.
 */
export type SettingChange = "unknown" | "none" | "changed"

/** What may be said of it, in the order it is offered. */
export const SETTING_CHANGES: readonly SettingChange[] = ["unknown", "none", "changed"]

/** A choice's value read as what was said of it; none where it is no answer. */
export const settingChangeOf = (value: string | null): SettingChange | undefined => SETTING_CHANGES.find((change) => change === value)

/**
 * Whether play is taken to start after a change. One not known of is taken
 * for none, which shows a machine worth no more than it is as long as a
 * change only ever brings a ceiling nearer, as on every machine so far.
 */
export const isAfterReset = (change: SettingChange): boolean => change === "changed"

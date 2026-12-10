import { createSignal } from "solid-js"

import type { IsoDate } from "../../../core/calendar/calendar"
import type { Preferences } from "../../../preferences/port/preferences"

/** What the person chose on this page, until the page is opened again and the device's preferences are read afresh. */
const [shownChosen, setShownChosen] = createSignal<boolean | undefined>(undefined)
const [beganChosen, setBeganChosen] = createSignal<{ readonly day: IsoDate | undefined } | undefined>(undefined)

/**
 * Whether the pasture is among a book's views. It is shown until a person
 * hides it: its name in the list, seen each time a book is opened, is what
 * says that stopping is a choice. The choice is the device's.
 */
export const pastureShown = (preferences: Preferences): boolean => shownChosen() ?? preferences.pastureShown()

/** Show the pasture among a book's views, or hide it, from now and on this device's later visits. */
export const showPasture = (preferences: Preferences, shown: boolean): void => {
  preferences.setPastureShown(shown)
  setShownChosen(shown)
}

/** The day every pasture on this device begins on, as the person chose it; none, where each book's own beginning stands. */
export const pastureBegan = (preferences: Preferences): IsoDate | undefined => ((chosen) => (chosen === undefined ? preferences.pastureBegan() : chosen.day))(beganChosen())

/** Choose the day the pastures begin on, which may be yet to come, or take it away. */
export const beginPasture = (preferences: Preferences, day: IsoDate | undefined): void => {
  preferences.setPastureBegan(day)
  setBeganChosen({ day })
}

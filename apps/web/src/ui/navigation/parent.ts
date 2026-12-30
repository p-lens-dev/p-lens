import type { Place } from "./place"

/**
 * The place one step back up from here: a tally's list, a view's book, a
 * section's settings, a consolidated view's list. The top of each space has
 * none.
 */
export const parentOf = (place: Place): Place | undefined => {
  switch (place.kind) {
    case "tally":
    case "tally-new":
      return { kind: "book-view", bookId: place.bookId, view: "tallies" }
    case "tally-days":
      return { kind: "book-view", bookId: place.bookId, view: "result-calendar" }
    case "tally-revise":
      return { kind: "tally", bookId: place.bookId, playId: place.playId }
    case "tally-new-machines":
      return { kind: "tally-new", bookId: place.bookId }
    case "tally-revise-machines":
      return { kind: "tally-revise", bookId: place.bookId, playId: place.playId }
    case "book-file":
      return { kind: "book-view", bookId: place.bookId, view: "files" }
    case "pasture-day":
      return { kind: "book-view", bookId: place.bookId, view: "pasture", layout: place.layout }
    case "passbook":
    case "parlor-passbook":
    case "opening-balance-new":
      return { kind: "book-view", bookId: place.bookId, view: "holdings" }
    case "book-view":
    case "book-breakdown":
      return { kind: "book", bookId: place.bookId }
    case "settings-section":
    case "document":
      return { kind: "settings" }
    case "live-new":
    case "live-play":
      return { kind: "live" }
    case "huddle-total":
    case "huddle-play":
      return { kind: "huddle" }
    case "huddle-settlement":
      return { kind: "huddle-total" }
    case "live-record":
    case "live-cabinet":
      return { kind: "live-play", playId: place.playId }
    case "pachinko-machine-search":
    case "parlor-submitted":
    case "pachinko-machine":
    case "pachinko-formula-new":
      return { kind: "live-new", game: "pachinko" }
    case "pachinko-formula":
      return { kind: "pachinko-machine", machineId: place.machineId }
    case "pachinko-formula-grounds":
    case "pachinko-formula-value":
    case "pachinko-formula-hunt":
    case "pachinko-formula-lab":
      return { kind: "pachinko-formula", machineId: place.machineId, formulaId: place.formulaId }
    case "pachinko-machine-value":
    case "pachinko-machine-hunt":
    case "pachinko-machine-lab":
    case "pachinko-machine-lineage":
    case "pachinko-machine-sunk":
      return { kind: "pachinko-machine", machineId: place.machineId }
    case "pachinko-formula-basis":
      return { kind: "pachinko-formula-grounds", machineId: place.machineId, formulaId: place.formulaId }
    case "pachislot-machine-search":
    case "pachislot-machine":
    case "pachislot-formula-new":
      return { kind: "live-new", game: "pachislot" }
    case "pachislot-formula":
    case "pachislot-distribution-new":
    case "pachislot-hypotheses":
    case "pachislot-hypothesis-new":
      return { kind: "pachislot-machine", machineId: place.machineId }
    case "pachislot-formula-grounds":
    case "pachislot-formula-value":
    case "pachislot-formula-hunt":
      return { kind: "pachislot-formula", machineId: place.machineId, formulaId: place.formulaId }
    case "pachislot-machine-value":
    case "pachislot-machine-hunt":
    case "pachislot-machine-lineage":
      return { kind: "pachislot-machine", machineId: place.machineId }
    case "pachislot-formula-basis":
      return { kind: "pachislot-formula-grounds", machineId: place.machineId, formulaId: place.formulaId }
    case "consolidated-holdings":
    case "consolidated-result-calendar":
    case "consolidated-breakdown":
      return { kind: "consolidated" }
    case "odd-prize-calculator-game":
      return { kind: "odd-prize-calculator" }
    case "live":
    case "huddle-join":
    case "connect":
    case "huddle":
    case "book":
    case "odd-prize-calculator":
    case "consolidated":
    case "settings":
    case "not-found":
      return undefined
  }
}

/** How a sign of waiting comes and goes, in milliseconds. */
export interface Pace {
  /** How long a wait is passed over in silence: an answer that comes within it never shows it was waited for. */
  readonly quietFor: number
  /** How long the sign stays at least once it is up, the answer come or not. */
  readonly shownFor: number
}

/** The longest a wait goes unnoticed. */
const UNNOTICED = 200

/** The least a sign takes to be read: up for less, it is a flicker. */
const READ_IN = 500

/** How long a page turned may stand empty before it has to say why. */
const EMPTY_UNEXPLAINED = 500

/** For a page standing empty as it is turned: empty says already that something is coming, so the sign is later, and gives way the moment it comes. */
export const ON_AN_EMPTY_PAGE: Pace = { quietFor: EMPTY_UNEXPLAINED, shownFor: 0 }

/** For what is read off the device itself: it is there in a moment, and is let in the moment it comes. */
export const GIVES_WAY_AT_ONCE: Pace = { quietFor: UNNOTICED, shownFor: 0 }

/** For what goes over the network, mostly, and what the device itself may be long working out: the sign, once up, is left up long enough to be read rather than flicker. */
export const STAYS_TO_BE_READ: Pace = { quietFor: UNNOTICED, shownFor: READ_IN }

const LABEL_DIGITS = 2

/** A relay's address for something new on it: followed by a label drawn at random where the relay gives its lines labels (PROTOCOL.md §10). */
export const newAddressOn = (relayUrl: string, labels: number): string =>
  labels === 0 ? relayUrl : `${relayUrl.replace(/\/+$/, "")}/${Math.floor(Math.random() * labels).toString(16).padStart(LABEL_DIGITS, "0")}`

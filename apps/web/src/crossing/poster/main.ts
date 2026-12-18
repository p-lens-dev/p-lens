import { appendFile, readFile, rm, writeFile } from "node:fs/promises"
import { text } from "node:stream/consumers"

import { freshUuidV7, uuidV7On } from "../../app/composition/ids"
import type { PlayId } from "../../core/play/play"
import { createWebCryptoKeys } from "../browser/web-crypto-keys"
import { createWebSocketRelays } from "../browser/websocket-relays"
import { readMachineNames, readParlorNames } from "./names"
import { posted } from "./poster"
import { proxiedWebSocket } from "./proxied-web-socket"
import type { Source, Sources } from "./wording"

/** Where this build's lists are, written in as it is built. */
declare const POSTER_MACHINES_ADDRESS: string
declare const POSTER_PARLORS_ADDRESS: string
declare const POSTER_UNPLACED_PARLORS_ADDRESS: string
declare const POSTER_RELAY_ADDRESS: string
declare const POSTER_APP_ADDRESS: string

const SOURCES: Sources = {
  machines: [{ address: POSTER_MACHINES_ADDRESS, file: "p-lens-machines.json" }],
  parlors: [
    { address: POSTER_PARLORS_ADDRESS, file: "p-lens-parlors.jsonl" },
    { address: POSTER_UNPLACED_PARLORS_ADDRESS, file: "p-lens-unplaced-parlors.jsonl" },
  ],
}

/** Where what was posted is noted, beside the poster. */
const NOTEBOOK = "p-lens-posted.jsonl"

/** Where the postbox the program was handed is kept, and the reply box it waits to be handed one in. */
const CONNECTION = "p-lens-connection.json"
const REQUEST = "p-lens-connecting.json"

/** A file kept beside the poster, read by nobody else. */
const keptBeside = (file: string) => ({
  read: () => beside(file),
  write: (text: string) => writeFile(new URL(file, import.meta.url), text, { mode: 0o600 }),
  remove: () => rm(new URL(file, import.meta.url), { force: true }),
})

/** How long the form is waited for: one that never comes is answered as none. */
const FORM_WAITED_MS = 5_000

const beside = (file: string): Promise<string | undefined> =>
  readFile(new URL(file, import.meta.url), "utf8").then(
    (read) => read,
    () => undefined,
  )

/** A list read out of its files together: none unless every one is there, so that no name is said to be unlisted for want of a file. */
const listIn = async <T>(sources: readonly Source[], read: (text: string) => T | undefined): Promise<T | undefined> => {
  const held = await Promise.all(sources.map(({ file }) => beside(file)))
  return held.includes(undefined) ? undefined : read(held.join("\n"))
}

const typedIn = async (): Promise<unknown> => {
  const late = new Promise<string>((resolve) => setTimeout(resolve, FORM_WAITED_MS, "").unref())
  try {
    return JSON.parse(await Promise.race([text(process.stdin), late]))
  } catch {
    return undefined
  }
}

const [typed, machines, parlors] = await Promise.all([typedIn(), listIn(SOURCES.machines, readMachineNames), listIn(SOURCES.parlors, readParlorNames)])

const answer = await posted(
  {
    keys: createWebCryptoKeys(),
    relays: createWebSocketRelays(proxiedWebSocket(process.env["https_proxy"] ?? process.env["HTTPS_PROXY"])),
    clock: () => Date.now(),
    lists: { machines, parlors },
    sources: SOURCES,
    notebook: {
      read: async () => (await beside(NOTEBOOK)) ?? "",
      note: (line) => appendFile(new URL(NOTEBOOK, import.meta.url), line, { mode: 0o600 }).catch(() => undefined),
    },
    newIdOn: (date) => uuidV7On(freshUuidV7(), date) as string as PlayId,
    relay: POSTER_RELAY_ADDRESS,
    app: POSTER_APP_ADDRESS,
    connection: keptBeside(CONNECTION),
    request: keptBeside(REQUEST),
  },
  typed,
)

process.stdout.write(`${JSON.stringify(answer, undefined, 2)}\n`, () => process.exit(0))

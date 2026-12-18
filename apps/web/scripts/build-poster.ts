/**
 * Build what an AI posts a tally with (`src/crossing/poster`): one file run
 * by Node, with everything it needs in it and nothing to install, and the
 * page that tells an AI how to use it, and what lets an AI find that page
 * on the site (`src/crossing/poster/discovery.ts`). All are written to
 * `src/generated/poster/`, and vite puts them at the app's root.
 *
 * The protected resource metadata has no extension to be typed by, so a
 * `_headers` beside them gives it its type where the site is served by
 * Cloudflare Pages, and is a file nobody reads anywhere else.
 *
 * A build that names no relay, no catalog or no parlor list has no postbox
 * to post to or no names to settle, and is given neither.
 *
 * Run by `bun run dev` and `bun run build`, after `bun run licenses`.
 *
 *   bun scripts/build-poster.ts
 */
import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { dirname } from "node:path"
import { fileURLToPath } from "node:url"

import { loadEnv } from "vite"

import { given, givenAddress } from "../src/app/composition/build-environment"
import { brandingOf } from "../src/branding/brandings"
import { DISCOVERY_PATHS, discoveryFiles, skillMarkdown } from "../src/crossing/poster/discovery"

const WEB = fileURLToPath(new URL("../", import.meta.url))
const OUT = `${WEB}src/generated/poster/`

interface Credited {
  readonly name: string
  readonly version: string
  readonly license: string
  readonly text: string | undefined
}

/** The npm packages a bundle took in, by the paths of its modules. */
const packagesIn = (modules: readonly string[]): ReadonlySet<string> => new Set(modules.flatMap((path) => /.*node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(path)?.[1] ?? []))

/** The credits of the packages a bundle took in, as the licences screen has them: each its own terms, which ask to go with it. */
const creditsOf = (modules: readonly string[]): string => {
  const { groups } = JSON.parse(readFileSync(`${WEB}src/generated/licenses.json`, "utf8")) as { readonly groups: readonly { readonly id: string; readonly packages: readonly Credited[] }[] }
  const credited = groups.find((group) => group.id === "web")?.packages ?? []
  return [...packagesIn(modules)]
    .toSorted()
    .map((name) => credited.find((each) => each.name === name) ?? { name, version: "", license: "", text: undefined })
    .map((each) => {
      if (each.text === undefined) throw new Error(`${each.name} is in the poster and has no licence to credit`)
      return `${each.name} ${each.version} (${each.license})\n\n${each.text}`
    })
    .join("\n\n----\n\n")
    .replaceAll("*/", "* /")
}

const env = loadEnv("production", WEB, "")
const { deployment } = brandingOf(env["BRANDING"])
const [relay, catalog, parlors] = [given(env["VITE_RELAY_URL"]), given(env["VITE_CATALOG_URL"]), givenAddress(env["VITE_PARLORS_URL"])]

rmSync(OUT, { recursive: true, force: true })

if (relay === undefined || catalog === undefined || parlors === undefined) {
  console.log("no poster: the build names no relay, no catalog or no parlor list")
  process.exit(0)
}

const machinesAddress = new URL(`${catalog.replace(/\/+$/, "")}/names`, deployment.address).href
const parlorsAddress = new URL("parlors.jsonl", parlors).href
const unplacedParlorsAddress = new URL("unplaced.jsonl", parlors).href

/** What a package would use were it installed beside the poster, and does without: it never is. */
const DONE_WITHOUT = ["supports-color", "bufferutil", "utf-8-validate"]

const built = await Bun.build({
  entrypoints: [`${WEB}src/crossing/poster/main.ts`],
  target: "node",
  format: "esm",
  metafile: true,
  external: DONE_WITHOUT,
  define: {
    POSTER_MACHINES_ADDRESS: JSON.stringify(machinesAddress),
    POSTER_PARLORS_ADDRESS: JSON.stringify(parlorsAddress),
    POSTER_UNPLACED_PARLORS_ADDRESS: JSON.stringify(unplacedParlorsAddress),
    POSTER_RELAY_ADDRESS: JSON.stringify(relay.replace(/\/+$/, "")),
    POSTER_APP_ADDRESS: JSON.stringify(deployment.address),
  },
})
const [script] = built.outputs
if (!built.success || script === undefined) throw new Error(`the poster could not be built: ${built.logs.map(String).join("\n")}`)

const banner = `#!/usr/bin/env node
// ${deployment.name}: posts one tally to a postbox. How to use it: ${deployment.address}postbox.md
// GPL-3.0-or-later. What it is built with is credited at its end.
`
/** Says the page is UTF-8 to whoever reads it, since a host may serve it naming no charset. */
const BYTE_ORDER_MARK = "\uFEFF"

const modules = Object.keys(built.metafile?.inputs ?? {})
const guide = readFileSync(`${WEB}src/crossing/poster/guide.md`, "utf8")
  .replaceAll("%DEPLOYMENT_NAME_IN_JAPANESE%", deployment.nameInJapanese)
  .replaceAll("%DEPLOYMENT_ADDRESS%", deployment.address)
  .replaceAll("%MACHINES_ADDRESS%", machinesAddress)
  .replaceAll("%PARLORS_ADDRESS%", parlorsAddress)
  .replaceAll("%UNPLACED_PARLORS_ADDRESS%", unplacedParlorsAddress)

mkdirSync(OUT, { recursive: true })
writeFileSync(`${OUT}postbox.mjs`, `${banner}${await script.text()}\n/*\n${creditsOf(modules)}\n*/\n`)
writeFileSync(`${OUT}postbox.md`, `${BYTE_ORDER_MARK}${guide}`)
const skill = skillMarkdown(deployment, guide)
discoveryFiles(deployment, skill, createHash("sha256").update(skill).digest("hex")).forEach((text, path) => {
  mkdirSync(dirname(`${OUT}${path}`), { recursive: true })
  writeFileSync(`${OUT}${path}`, text)
})
writeFileSync(`${OUT}_headers`, `/${DISCOVERY_PATHS.protectedResource}\n  Content-Type: application/json; charset=utf-8\n`)
console.log(`poster -> ${OUT} (${[...packagesIn(modules)].toSorted().join(", ")})`)

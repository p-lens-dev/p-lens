import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { basename, extname, join, sep } from "node:path"
import { fileURLToPath } from "node:url"

import tailwindcss from "@tailwindcss/vite"
import { defineConfig, loadEnv, type Plugin, type ServerOptions } from "vite"
import { VitePWA } from "vite-plugin-pwa"
import solid from "vite-plugin-solid"

import { brandingOf } from "./src/branding/brandings"
import type { Deployment } from "./src/branding/deployment"

/**
 * How large a file the service worker will keep for offline use. The hledger
 * engine is one ~7 MB file; Workbox skips anything over 2 MiB by default,
 * which would leave the app unable to work offline with nothing to say why.
 */
const LARGEST_PRECACHED_FILE = 16 * 1024 * 1024

/**
 * The card a link to the app is shown as where it is shared: read by
 * whoever draws the link, never by the app, so it is left out of the
 * precache.
 */
const SHARING_CARD = "og.png"

/**
 * The pachinko engine — its worker, its glue and its wasm — is not part of
 * starting the app. It is left out of the precache and kept the first time
 * a pachinko formula or play needs it, so it works offline from then on
 * without being downloaded by everyone who never needs it. The service
 * worker claims the page that installed it (`clientsClaim`), so a first visit
 * that needs it caches it too. The pattern is written inside the function
 * because Workbox copies the function's text into the service worker, where
 * nothing from this file exists.
 */
const PACHINKO_ASSETS = "**/pachinko*"

/**
 * The reasoner — its worker and Trealla Prolog with its wasm, over five
 * megabytes — is kept the same way: left out of the precache, and cached the
 * first time a formula's grounds are opened.
 */
const REASONER_ASSETS = ["**/reasoner*", "**/trealla*"]

/**
 * The pachislot engine is kept the same way: left out of the precache, and
 * cached the first time a pachislot formula or play needs it.
 */
const PACHISLOT_ASSETS = "**/pachislot*"

/**
 * The app's version, as its package says it: what a person reads in the
 * app is what was built, never a number typed a second time.
 */
const VERSION = (JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { readonly version: string }).version

const SERVED_TYPES: Readonly<Record<string, string>> = { ".png": "image/png", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8", ".md": "text/markdown; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8" }

/** Files served with no extension to be typed by, by name: the protected resource metadata, as `_headers` types it where the app is served. */
const SERVED_TYPES_BY_NAME: Readonly<Record<string, string>> = { "oauth-protected-resource": "application/json; charset=utf-8" }

/**
 * The branding's files served at the root, by name: those in its `served/`,
 * and its documents (`terms.md`, `privacy.md`) as they are written, so that
 * what reads a page without running it reads them too.
 */
const servedFiles = (folder: string): ReadonlyMap<string, string> =>
  new Map([
    ...readdirSync(join(folder, "served")).map((name) => [name, join(folder, "served", name)] as const),
    ...readdirSync(folder)
      .filter((name) => extname(name) === ".md")
      .map((name) => [name, join(folder, name)] as const),
  ])

/** Files served at the root by name, read from where they are: while the app is developed, and put there in what is built. */
const servedAtRoot = (name: string, served: ReadonlyMap<string, string>): Plugin => ({
  name,
  configureServer(server) {
    server.middlewares.use((request, response, next) => {
      const asked = decodeURIComponent((request.url ?? "").split("?")[0] ?? "").slice(1)
      const path = served.get(asked)
      if (path === undefined) {
        next()
        return
      }
      response.setHeader("Content-Type", SERVED_TYPES[extname(asked)] ?? SERVED_TYPES_BY_NAME[basename(asked)] ?? "application/octet-stream")
      response.end(readFileSync(path))
    })
  },
  generateBundle() {
    served.forEach((path, fileName) => this.emitFile({ type: "asset", fileName, source: readFileSync(path) }))
  },
})

/** Where `scripts/build-poster.ts` writes what an AI posts a tally with, and nothing where the build has no postbox. */
const POSTER = fileURLToPath(new URL("./src/generated/poster/", import.meta.url))

/** Every file written there, by its path from there: the discovery files under `.well-known/` too. */
const posterFiles = (): ReadonlyMap<string, string> =>
  new Map(
    existsSync(POSTER)
      ? readdirSync(POSTER, { recursive: true, encoding: "utf8" })
          .filter((path) => statSync(join(POSTER, path)).isFile())
          .map((path) => [path.split(sep).join("/"), join(POSTER, path)] as const)
      : [],
  )

/**
 * Serves the branding's own files — its icons, the card a link to it is
 * shown as and its robots.txt, kept in its `served/`, and its documents — at
 * the root while the app is developed, puts them at the root of what is
 * built, and writes the deployment's name, what it says of itself, its
 * address and whether it is to be indexed into the page where the page
 * names them.
 */
const branding = (folder: string, deployment: Deployment): Plugin => ({
  ...servedAtRoot("p-lens-branding", servedFiles(folder)),
  transformIndexHtml: (html) =>
    html
      .replaceAll("%DEPLOYMENT_PAGE_TITLE%", deployment.pageTitle)
      .replaceAll("%DEPLOYMENT_NAME_IN_JAPANESE%", deployment.nameInJapanese)
      .replaceAll("%DEPLOYMENT_NAME%", deployment.name)
      .replaceAll("%DEPLOYMENT_DESCRIPTION%", deployment.description)
      .replaceAll("%DEPLOYMENT_TAGLINE%", deployment.tagline)
      .replaceAll("%DEPLOYMENT_ROBOTS%", deployment.indexed ? "index, follow" : "noindex, nofollow")
      .replaceAll("%DEPLOYMENT_THEME_COLOR%", deployment.themeColor)
      .replaceAll("%DEPLOYMENT_ADDRESS%", deployment.address),
})

/**
 * The version built, put beside the app as `version.json` for an app already
 * on a device to read what is published now. It is left out of the precache,
 * where it would say the version kept.
 */
const publishedVersion = (): Plugin => ({
  name: "p-lens-published-version",
  generateBundle() {
    this.emitFile({ type: "asset", fileName: "version.json", source: `${JSON.stringify({ version: VERSION })}\n` })
  },
})

/**
 * Options for the dev server that are this machine's alone: where
 * `vite.local.json` is beside this file — it is kept out of git, so a copy
 * of the repository has none — what it says is laid over the server's
 * options while the app is developed. Nothing is built from it.
 */
const LOCAL_SERVER = fileURLToPath(new URL("./vite.local.json", import.meta.url))

const localServer = (): ServerOptions => (existsSync(LOCAL_SERVER) ? (JSON.parse(readFileSync(LOCAL_SERVER, "utf8")) as ServerOptions) : {})

/**
 * The colour an installed app's bars are drawn in where the page cannot reach
 * them — Android's navigation bar, the splash — read once from the manifest,
 * whatever theme a person has chosen. Black, so that it sits as well under
 * every theme as a phone's own bars do.
 */
const INSTALLED_BARS = "#000000"

export default defineConfig(({ mode }) => {
  const { folder, deployment: DEPLOYMENT } = brandingOf(loadEnv(mode, fileURLToPath(new URL(".", import.meta.url)), "").BRANDING)
  return {
    define: { "import.meta.env.VITE_APP_VERSION": JSON.stringify(VERSION) },
    resolve: { alias: { "@branding": folder } },
    server: { ...localServer(), port: 8136, strictPort: true },
    preview: { port: 8136, strictPort: true },
    plugins: [
      solid(),
      tailwindcss(),
      branding(folder, DEPLOYMENT),
      servedAtRoot("p-lens-poster", posterFiles()),
      publishedVersion(),
      VitePWA({
        registerType: "prompt",
        injectRegister: null,
        manifest: {
          name: DEPLOYMENT.nameInJapanese,
          short_name: DEPLOYMENT.nameInJapanese,
          description: DEPLOYMENT.description,
          lang: "ja",
          theme_color: INSTALLED_BARS,
          background_color: INSTALLED_BARS,
          display: "standalone",
          start_url: "/",
          icons: [
            { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
            { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
            { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: LARGEST_PRECACHED_FILE,
          globPatterns: ["**/*.{js,css,html,svg,png,ico,wasm,webmanifest}"],
          globIgnores: [PACHINKO_ASSETS, ...REASONER_ASSETS, PACHISLOT_ASSETS, SHARING_CARD],
          runtimeCaching: [
            { urlPattern: ({ url }) => /\/assets\/pachinko[^/]*$/.test(url.pathname), handler: "CacheFirst", options: { cacheName: "pachinko" } },
            { urlPattern: ({ url }) => /\/assets\/(reasoner|trealla)[^/]*$/.test(url.pathname), handler: "CacheFirst", options: { cacheName: "reasoner" } },
            { urlPattern: ({ url }) => /\/assets\/pachislot[^/]*$/.test(url.pathname), handler: "CacheFirst", options: { cacheName: "pachislot" } },
            { urlPattern: ({ url }) => /\/assets\/model[^/]*\.bin$/.test(url.pathname), handler: "CacheFirst", options: { cacheName: "parlor-reading" } },
          ],
          importScripts: ["/push-worker.js"],
          navigateFallback: "/index.html",
          navigateFallbackDenylist: [/\.(md|txt|mjs)$/, /^\/(\.well-known|agent-api|api)\//],
          clientsClaim: true,
        },
      }),
    ],
    build: { rollupOptions: { input: ["index.html", "copy-link.html"].map((page) => fileURLToPath(new URL(`./${page}`, import.meta.url))) } },
    worker: { format: "es" },
    optimizeDeps: { exclude: ["@p-lens/pachinko-engine", "@p-lens/pachislot-engine"] },
  }
})

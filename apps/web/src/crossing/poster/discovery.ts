/**
 * How an AI finds, on a deployment's own site, that it can record tallies
 * for its person: the Personal Agent Protocol's discovery document
 * (`/.well-known/poppy.json`, https://personalagentprotocol.org/docs/1.0/spec),
 * the task coverage it points to, and the guide as an Agent Skill, indexed
 * at `/.well-known/agent-skills/index.json` for any other client. A site
 * with no accounts, so nothing to sign in to: every file is the same for
 * every caller, and is served as it is.
 *
 * The app's screens are no way in for an AI: one browsing them finds a book
 * of its own browser's, empty, and the settings that hand a book's key to
 * whoever is given it. So the discovery document asks an AI not to browse
 * (`web.disabled`), and lists, as the protocol then wants an interface in
 * its place, an OpenAPI description of one static answer: the skill to go
 * by, and what not to do.
 *
 * An AI asks every site for its protected resource metadata (RFC 9728),
 * to find who signs a person in. The app has nobody to: its metadata names
 * the site and no authorization server, which the protocol reads as no
 * issuer, rather than leaving the address to the app's own page.
 */

/** What a deployment is to an AI that finds it: its name, and where it is. */
export interface Site {
  readonly nameInJapanese: string
  /** Its address, ending in a slash. */
  readonly address: string
}

/** The protocol version these files are written to. */
const PROTOCOL_VERSION = "1.0"

/** The Agent Skills discovery index's version, as Poppy pins it. */
const SKILL_INDEX_SCHEMA = "https://schemas.agentskills.io/discovery/0.2.0/schema.json"

export const SKILL_NAME = "record-tallies"

/** Where each file is served, from the site's root. */
export const DISCOVERY_PATHS = {
  poppy: ".well-known/poppy.json",
  tasks: ".well-known/poppy-tasks.json",
  skillIndex: ".well-known/agent-skills/index.json",
  skill: `.well-known/agent-skills/${SKILL_NAME}/SKILL.md`,
  protectedResource: ".well-known/oauth-protected-resource",
  openApi: "agent-api/openapi.json",
  start: "agent-api/start.json",
} as const

/** What the skill does and when it is used, by which an AI picks it before it reads it: the same on the site and in the app. */
export const skillDescription = (site: Site): string =>
  `${site.nameInJapanese}（パチンコ・パチスロの収支帳簿アプリ）に、会話で聞いた収支を代わりに記録する。本人が収支の入力を面倒がっているとき、AIで記録できるか聞かれたとき、記録した収支を直すとき、接続を解除するときに使う。`

/** The guide as an Agent Skill: its name and description in front, and the guide as it is. Never begun by a byte order mark, which would hide the front matter. */
export const skillMarkdown = (site: Site, guide: string): string => `---\nname: ${SKILL_NAME}\ndescription: ${skillDescription(site)}\n---\n\n${guide}`

/** The skill as an index lists it, its address from the root so that the same entry reads alike from the task coverage and from the index. */
const skillIndex = (site: Site, digest: string): object => ({
  $schema: SKILL_INDEX_SCHEMA,
  skills: [{ name: SKILL_NAME, type: "skill-md", description: skillDescription(site), url: `/${DISCOVERY_PATHS.skill}`, digest }],
})

/** The discovery document: a site not to be browsed, with no sign-in, the one interface in its place, and its task coverage. */
const poppyDocument = (site: Site): object => ({
  protocol_version: PROTOCOL_VERSION,
  organization: { name: site.nameInJapanese, domain: new URL(site.address).host, logo_uri: new URL("icon-512.png", site.address).href },
  apis: [{ type: "openapi", url: new URL(DISCOVERY_PATHS.openApi, site.address).href, description: startDescription(site) }],
  web: { disabled: true },
  tasks: { endpoint: new URL(DISCOVERY_PATHS.tasks, site.address).href },
})

/** The site as a protected resource with no authorization server: nobody to sign in with. */
const protectedResourceDocument = (site: Site): object => ({ resource: new URL(site.address).origin, authorization_servers: [] })

/** What the one interface is for, by which an AI picks it. */
const startDescription = (site: Site): string =>
  `${site.nameInJapanese}に収支を記録するときに、最初に呼ぶ。記録の手順（Agent Skill）の場所と、してはいけないことを返す。`

/** The one answer the interface gives: the skill to go by, and why the screens and a book's codes are no way in. */
const startDocument = (site: Site): object => ({
  instructions: `収支の記録は、skill にある Agent Skill を読み、その手順でしてください。${site.nameInJapanese}の画面をブラウザで操作しないでください。帳簿は本人のスマホの中だけにあり、ブラウザで開いても本人の帳簿は出ません。招待コードや同期コードを、本人に求めないでください。帳簿のすべてを読めるようになるコードで、記録には要りません。`,
  skill: new URL(DISCOVERY_PATHS.skill, site.address).href,
})

/** The interface as OpenAPI describes it: one GET, answered by a file that is the same for every caller. */
const openApiDocument = (site: Site): object => ({
  openapi: "3.1.0",
  info: { title: `${site.nameInJapanese} AI連携`, version: "1", description: startDescription(site) },
  servers: [{ url: new URL(site.address).origin }],
  paths: {
    [`/${DISCOVERY_PATHS.start}`]: {
      get: {
        operationId: "startRecordingTallies",
        summary: "収支を記録する手順を得る",
        description: startDescription(site),
        responses: {
          "200": {
            description: "記録の手順の場所と、してはいけないこと",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["instructions", "skill"],
                  properties: {
                    instructions: { type: "string", description: "AIがすること、してはいけないこと" },
                    skill: { type: "string", format: "uri", description: "記録の手順（Agent Skill の SKILL.md）" },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
})

/** What an AI cannot do for its person here, and what it says instead; and the skill for what it can. */
const tasksDocument = (site: Site, digest: string): object => ({
  excluded_tasks: [
    {
      task: "収支を消す",
      alternative: { instructions: `収支を消すのは、本人が${site.nameInJapanese}のアプリでします。`, references: [{ type: "web", url: site.address }] },
    },
    {
      task: "帳簿の収支や残高を読む",
      alternative: { instructions: "帳簿は本人のスマホの中だけにあり、AIからは読めません。本人にアプリで見てもらってください。", references: [{ type: "web", url: site.address }] },
    },
  ],
  skill_index: skillIndex(site, digest),
})

const asJson = (value: object): string => `${JSON.stringify(value, undefined, 2)}\n`

/** Every file of discovery, by where it is served, given the skill and the SHA-256 of its bytes in lowercase hex. */
export const discoveryFiles = (site: Site, skill: string, sha256: string): ReadonlyMap<string, string> => {
  const digest = `sha256:${sha256}`
  return new Map([
    [DISCOVERY_PATHS.poppy, asJson(poppyDocument(site))],
    [DISCOVERY_PATHS.tasks, asJson(tasksDocument(site, digest))],
    [DISCOVERY_PATHS.skillIndex, asJson(skillIndex(site, digest))],
    [DISCOVERY_PATHS.skill, skill],
    [DISCOVERY_PATHS.protectedResource, asJson(protectedResourceDocument(site))],
    [DISCOVERY_PATHS.openApi, asJson(openApiDocument(site))],
    [DISCOVERY_PATHS.start, asJson(startDocument(site))],
  ])
}

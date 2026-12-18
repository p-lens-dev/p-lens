import { describe, expect, test } from "bun:test"
import { createHash } from "node:crypto"

import { DISCOVERY_PATHS, discoveryFiles, skillDescription, skillMarkdown } from "../../src/crossing/poster/discovery"

const SITE = { nameInJapanese: "Pレンズ", address: "https://app.p-lens.jp/" }
const skill = skillMarkdown(SITE, "# 使い方\n\n本文\n")
const sha256 = createHash("sha256").update(skill).digest("hex")
const files = discoveryFiles(SITE, skill, sha256)
const json = (path: string): Record<string, unknown> => JSON.parse(files.get(path) ?? "null") as Record<string, unknown>

describe("what lets an AI find the guide on the site", () => {
  test("is a discovery document naming the host it is served from, with no sign-in, asking not to be browsed, its one interface and its task coverage beside it", () => {
    const poppy = json(DISCOVERY_PATHS.poppy)
    expect(poppy["organization"]).toEqual({ name: "Pレンズ", domain: "app.p-lens.jp", logo_uri: "https://app.p-lens.jp/icon-512.png" })
    expect(poppy["protocol_version"]).toBe("1.0")
    expect(poppy["web"]).toEqual({ disabled: true })
    expect(poppy["auth"]).toBeUndefined()
    expect((poppy["apis"] as readonly Record<string, unknown>[]).map(({ type, url }) => ({ type, url }))).toEqual([{ type: "openapi", url: "https://app.p-lens.jp/agent-api/openapi.json" }])
    expect(poppy["tasks"]).toEqual({ endpoint: "https://app.p-lens.jp/.well-known/poppy-tasks.json" })
  })

  test("answers for the protected resource it is with no authorization server, so no issuer to sign in with", () => {
    expect(json(DISCOVERY_PATHS.protectedResource)).toEqual({ resource: "https://app.p-lens.jp", authorization_servers: [] })
  })

  test("describes, as its one interface, a GET answered by the skill to go by and what not to do", () => {
    const openApi = json(DISCOVERY_PATHS.openApi)
    expect(openApi["openapi"]).toBe("3.1.0")
    expect(openApi["servers"]).toEqual([{ url: "https://app.p-lens.jp" }])
    expect(Object.keys(openApi["paths"] as object)).toEqual(["/agent-api/start.json"])
    const start = json(DISCOVERY_PATHS.start)
    expect(start["skill"]).toBe("https://app.p-lens.jp/.well-known/agent-skills/record-tallies/SKILL.md")
    expect(start["instructions"]).toContain("ブラウザで操作しないでください")
    expect(start["instructions"]).toContain("招待コードや同期コード")
  })

  test("lists the skill alike in the task coverage and the index, by its digest and its address from the root", () => {
    const index = json(DISCOVERY_PATHS.skillIndex)
    expect(json(DISCOVERY_PATHS.tasks)["skill_index"]).toEqual(index)
    expect(index).toEqual({
      $schema: "https://schemas.agentskills.io/discovery/0.2.0/schema.json",
      skills: [{ name: "record-tallies", type: "skill-md", description: skillDescription(SITE), url: "/.well-known/agent-skills/record-tallies/SKILL.md", digest: `sha256:${sha256}` }],
    })
  })

  test("serves the skill as given, its front matter first, with the description the index gives", () => {
    expect(files.get(DISCOVERY_PATHS.skill)).toBe(skill)
    expect(skill.startsWith("---\nname: record-tallies\n")).toBe(true)
    expect(skill).toContain(`\ndescription: ${skillDescription(SITE)}\n---\n\n# 使い方`)
  })

  test("says what an AI cannot do here, and sends the person to the app for it", () => {
    const tasks = json(DISCOVERY_PATHS.tasks)["excluded_tasks"] as readonly { readonly task: string; readonly alternative: { readonly references: readonly unknown[] } }[]
    expect(tasks.map(({ task }) => task)).toEqual(["収支を消す", "帳簿の収支や残高を読む"])
    for (const { alternative } of tasks) expect(alternative.references).toEqual([{ type: "web", url: "https://app.p-lens.jp/" }])
  })
})

import { describe, expect, test } from "bun:test"
import { createHash } from "node:crypto"

import { DISCOVERY_PATHS, discoveryFiles, skillDescription, skillMarkdown } from "../../src/crossing/poster/discovery"

const SITE = { nameInJapanese: "Pレンズ", address: "https://app.p-lens.jp/" }
const skill = skillMarkdown(SITE, "# 使い方\n\n本文\n")
const sha256 = createHash("sha256").update(skill).digest("hex")
const files = discoveryFiles(SITE, skill, sha256)
const json = (path: string): Record<string, unknown> => JSON.parse(files.get(path) ?? "null") as Record<string, unknown>

describe("what lets an AI find the guide on the site", () => {
  test("is a discovery document naming the host it is served from, with no sign-in, and its task coverage beside it", () => {
    expect(json(DISCOVERY_PATHS.poppy)).toEqual({
      protocol_version: "1.0",
      organization: { name: "Pレンズ", domain: "app.p-lens.jp", logo_uri: "https://app.p-lens.jp/icon-512.png" },
      web: {},
      tasks: { endpoint: "https://app.p-lens.jp/.well-known/poppy-tasks.json" },
    })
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

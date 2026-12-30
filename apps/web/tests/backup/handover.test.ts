import { describe, expect, test } from "bun:test"

import { cloudDriveOf } from "../../src/backup/browser/cloud-drive"
import { createPlaceAskingHandover, type KeptPlace } from "../../src/backup/browser/place-asking-handover"
import { restoreFromZipText, writeOutText } from "../../src/ui/wording/backup"
import { memoryHandover } from "../support/backup"

const FILE = { name: "P-Lens_帳簿.zip", type: "application/zip", bytes: new Uint8Array([80, 75, 3, 4]) }

const placeKeeping = (kept: string[], failing = false): KeptPlace => ({
  createWritable: async () => ({
    write: async (part) => {
      if (failing) throw new DOMException("no room", "QuotaExceededError")
      kept.push(`${part.type} ${part.size}`)
    },
    close: async () => void kept.push("closed"),
  }),
})

describe("the drive a device reaches", () => {
  const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15"
  test.each([
    ["an iPhone", { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", maxTouchPoints: 5, standalone: true }, "icloud"],
    ["an iPad calling itself a Mac", { userAgent: MAC, maxTouchPoints: 5, standalone: false }, "icloud"],
    ["Android", { userAgent: "Mozilla/5.0 (Linux; Android 10; K) Chrome/159.0.0.0 Mobile", maxTouchPoints: 5 }, "google"],
    ["a Mac", { userAgent: MAC, maxTouchPoints: 0 }, undefined],
    ["a Windows machine with a touch screen", { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", maxTouchPoints: 10 }, undefined],
  ] as const)("%s", (_, device, drive) => {
    expect(cloudDriveOf(device)).toBe(drive)
  })

  test("is what the buttons name", () => {
    expect((["icloud", "google", undefined] as const).map((drive) => [writeOutText(drive), restoreFromZipText(drive)])).toEqual([
      ["iCloudドライブなど zipで書き出す", "iCloudドライブなど zipから復元"],
      ["zipで書き出し（Googleドライブなど）", "zipから復元（Googleドライブなど）"],
      ["zipで書き出し", "zipから復元"],
    ])
  })
})

describe("a backup kept where the person says", () => {
  test("is written there whole, under its own name", async () => {
    const kept: string[] = []
    const asked: unknown[] = []
    const otherwise = memoryHandover()
    const given = await createPlaceAskingHandover(async (place) => (asked.push(place), placeKeeping(kept)), otherwise).give(FILE)
    expect(given).toEqual({ ok: true, value: undefined })
    expect(asked).toEqual([{ suggestedName: "P-Lens_帳簿.zip", types: [{ accept: { "application/zip": [".zip"] } }] }])
    expect(kept).toEqual(["application/zip 4", "closed"])
    expect(otherwise.given()).toEqual([])
  })

  test("is given up where they close the question, and nothing is downloaded behind it", async () => {
    const otherwise = memoryHandover()
    expect(await createPlaceAskingHandover(() => Promise.reject(new DOMException("closed", "AbortError")), otherwise).give(FILE)).toEqual({ ok: false, error: { type: "handover-cancelled" } })
    expect(otherwise.given()).toEqual([])
  })

  test("is handed over the other way where the question could not be asked", async () => {
    const otherwise = memoryHandover()
    expect((await createPlaceAskingHandover(() => Promise.reject(new DOMException("no press", "SecurityError")), otherwise).give(FILE)).ok).toBe(true)
    expect(otherwise.given()).toEqual([FILE])
  })

  test("says so where it could not be written, and is put nowhere else", async () => {
    const kept: string[] = []
    const otherwise = memoryHandover()
    expect(await createPlaceAskingHandover(async () => placeKeeping(kept, true), otherwise).give(FILE)).toMatchObject({ ok: false, error: { type: "handover-unwritten" } })
    expect(kept).toEqual([])
    expect(otherwise.given()).toEqual([])
  })
})

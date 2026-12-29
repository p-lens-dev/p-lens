import { describe, expect, test } from "bun:test"

import { appendCheckpoint, parsePlayLog, type Checkpoint } from "../../../src/core/play-log/checkpoint"
import { withFinish, withSpent } from "../../../src/core/play-log/finish"
import { outlayToldOf } from "../../../src/core/play-log/outlay-told"

const seat: Checkpoint = { spins: 0, outlay: 0 }

describe("the outlay a person has said", () => {
  test("is none while only the seat's nothing stands, and nothing said later is nothing spent", () => {
    expect(outlayToldOf([])).toBeUndefined()
    expect(outlayToldOf([seat, { spins: 200 }])).toBeUndefined()
    expect(outlayToldOf([seat, { spins: 200, outlay: 0 }])).toBe(0)
    expect(outlayToldOf([seat, { spins: 100, outlay: 3000 }, { spins: 200 }])).toBe(3000)
  })

  test("is on a pachislot play's last line as its recording said it, and never on a pachinko play's", () => {
    const log = appendCheckpoint(appendCheckpoint("", seat), { spins: 200 })
    const finished = (gameKind: "pachinko" | "pachislot") => ((parsed) => (parsed.ok ? parsed.value.at(-1) : undefined))(parsePlayLog(withFinish(log, { at: undefined, counter: undefined, outlay: 10_000, replay: 50 }, gameKind, 30)))
    expect(finished("pachislot")).toMatchObject({ spins: 200, outlay: 10_000, replay: 50, held: 30, event: { kind: "finished" } })
    expect(finished("pachinko")).not.toHaveProperty("outlay")
  })

  test("is set right on the last line, where it is said", () => {
    expect(withSpent([seat, { spins: 200, outlay: 1000 }], { outlay: 5000 })).toEqual([seat, { spins: 200, outlay: 5000 }])
    expect(withSpent([seat, { spins: 200 }], {})).toEqual([seat, { spins: 200 }])
  })
})

import { describe, expect, test } from "bun:test"

import { machineLinker, type CatalogMachine } from "../src"

const machine = (id: string, gameKind: string, name: string, keywords: readonly string[] = [], modelName?: string): CatalogMachine => ({ id, gameKind, name, modelName, otherModelNames: [], keywords })

const links = machineLinker([
  machine("1", "pachinko", "e大航海物語5", ["だいこうかいものがたり"]),
  machine("2", "pachinko", "P大航海物語5", ["だいこうかいものがたり"]),
  machine("3", "pachinko", "P大航海物語4"),
  machine("4", "pachislot", "スマスロ 大航海", []),
  machine("6", "pachislot", "マイクラウンV"),
  machine("7", "pachislot", "マイクラウンVI"),
  machine("5", "pachislot", "L月面兎兵器", ["げつめんうさぎ"], "Lムーンラビットウェポン2RX"),
])
const link = (name: string, gameKind: string | undefined): string | undefined => links(name, gameKind).likeliest

describe("a machine's name linked to a catalog's", () => {
  test("stands without what says its sort, and a character put in, left out or wrong", () => {
    for (const name of ["月面兎兵器", "L 月面兎兵器", "スマスロ月面兎兵器", "月面兎平器", "げつめんうさぎ"]) expect(link(name, "pachislot")).toBe("5")
  })

  test("is the one whose sort and numbers it says, else the first the catalog gives", () => {
    expect(link("P大航海物語5", "pachinko")).toBe("2")
    expect(link("大航海物語5", "pachinko")).toBe("1")
    expect(link("大航海物語4", "pachinko")).toBe("3")
    for (const name of ["マイクラウン5", "マイクラウンⅤ", "マイクラウンV"]) expect(link(name, "pachislot")).toBe("6")
    expect(link("マイクラウン6", "pachislot")).toBe("7")
  })

  test("is found by its name and its model name alike, whichever an app keeps", () => {
    for (const name of ["Lムーンラビットウェポン2RX", "ムーンラビットウェポン", "ムーンラビトウェポン2RX", "L月面兎兵器"]) expect(link(name, "pachislot")).toBe("5")
  })

  test("is among its game's alone where the game is known, and none where nothing is like it", () => {
    expect(link("大航海", "pachislot")).toBe("4")
    expect(link("まったく別の機種", undefined)).toBeUndefined()
    expect(link("", undefined)).toBeUndefined()
  })

  test("has the nearest beside it, its other specs among them", () => {
    expect(links("大航海物語5", "pachinko").nearest).toEqual(["1", "2", "3"])
  })
})

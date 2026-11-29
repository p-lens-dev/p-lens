import { createMemo, createResource } from "solid-js"

import type { ApplicationError } from "../../../application/errors"
import { loadMarks, pressMark } from "../../../application/marks"
import type { CatalogTarget } from "../../../core/catalog/catalog"
import type { MyMarks } from "../../../core/formula/standing"
import { NO_MARKS, deedOf, type PressedMark } from "../../../core/marks/marks"
import { useApp } from "../../context"

export interface BookMarks {
  /** What this member holds on a formula or a 設定配分, as their own books say between them; nothing, while the books are still being read. */
  readonly of: (id: string) => MyMarks
  /** A mark set or cleared on a formula or a 設定配分 of a machine; `done` is told once the catalog and the book have it. */
  readonly press: (target: CatalogTarget, machineId: string, mark: PressedMark, on: boolean, failed: (error: ApplicationError) => void, done?: () => void) => void
}

const NONE: ReadonlyMap<string, MyMarks> = new Map()

/**
 * This member's marks in their own books, for the screens that show and
 * set them: whatever order the books are in, and the same on every device
 * the books reach. With no book this member may write, nothing is held and a
 * press is refused as any write would be.
 */
export const useBookMarks = (): BookMarks => {
  const app = useApp()
  const [read] = createResource(() => app.revision(), () => loadMarks(app.services.session, app.services.member))
  const held = createMemo((): ReadonlyMap<string, MyMarks> => {
    const found = read()
    return found?.ok === true ? found.value : NONE
  })
  return {
    of: (id) => held().get(id) ?? NO_MARKS,
    press: (target, machineId, mark, on, failed, done) => {
      const did = deedOf(mark, on)
      if (did === undefined) {
        failed({ type: "catalog", error: { type: "check-stands" } })
        return
      }
      void pressMark(
        { session: app.services.session, catalog: app.services.catalog, voterOf: app.services.voter, newId: () => crypto.randomUUID() },
        { at: new Date().toISOString(), by: app.services.member, did, target, machineId },
      ).then((pressed) => {
        if (!pressed.ok) {
          failed(pressed.error)
          return
        }
        app.wrote()
        app.delivery.refresh()
        done?.()
      })
    },
  }
}

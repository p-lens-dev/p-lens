import { createMemo, createResource } from "solid-js"

import type { ApplicationError } from "../../../application/errors"
import { loadFavorites, pressFavorite, type Favorites } from "../../../application/favorites"
import type { CatalogTarget } from "../../../core/catalog/catalog"
import { keptAmong } from "../../../core/favorites/favorites"
import { useApp } from "../../context"

export interface BookFavorites {
  /**
   * The favourites that choose among these formulas or 設定配分: the
   * person's own books' between them, else those of the first other book,
   * from the top, that keeps any of them. Undefined until the books have
   * been read, so nothing is chosen from a guess.
   */
  readonly keptAmong: (ids: readonly string[]) => ReadonlySet<string> | undefined
  /** Whether the person's own books keep this one; not, while the books are still being read. */
  readonly keeps: (id: string) => boolean
  /** A press of the heart on a formula or a 設定配分: kept if it was not, let go if it was. */
  readonly press: (target: CatalogTarget, failed: (error: ApplicationError) => void) => void
}

const NONE: Favorites = { own: new Set(), others: [] }

/**
 * The favourites of the device's books, for the screens that show a heart
 * or open a machine with one. A heart shows what the person's own books
 * keep between them, whatever order the books are in. With no book this
 * member may write, a press is refused as any write would be.
 */
export const useBookFavorites = (): BookFavorites => {
  const app = useApp()
  const [read] = createResource(() => app.revision(), () => loadFavorites(app.services.session, app.services.member))
  const favorites = createMemo((): Favorites | undefined => ((found) => (found === undefined ? undefined : found.ok ? found.value : NONE))(read()))
  const keeps = (id: string): boolean => favorites()?.own.has(id) ?? false
  return {
    keptAmong: (ids) => ((all) => (all === undefined ? undefined : keptAmong([all.own, ...all.others], ids)))(favorites()),
    keeps,
    press: (target, failed) => {
      void pressFavorite(
        { session: app.services.session, catalog: app.services.catalog, voterOf: app.services.voter, newId: () => crypto.randomUUID() },
        { at: new Date().toISOString(), by: app.services.member, did: keeps(target.id) ? "favorite-let-go" : "favorite-kept", target },
      ).then((done) => {
        if (!done.ok) {
          failed(done.error)
          return
        }
        app.wrote()
        app.delivery.refresh()
      })
    },
  }
}

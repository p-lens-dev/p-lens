import { createMemo, createResource, Show, untrack, type JSX } from "solid-js"
import { MainContent } from "solid-gathering-shell"

import type { Outcome } from "../../../application/errors"
import { loadFinishing, loadSentFinishing } from "../../../application/live-play"
import type { PlayDraft } from "../../../core/live-play/draft"
import type { PlayId } from "../../../core/play/play"
import { Ok } from "../../../core/result/result"
import { useApp } from "../../context"
import { Loaded } from "../../primitives/states"
import type { Place } from "../../navigation/place"
import * as PachinkoViews from "../pachinko"
import * as PachislotViews from "../pachislot"
import { createOffered } from "../parlor-offers/offered"
import { ViewHeader } from "../shell/ViewHeader"
import { ContinueBar } from "./ContinueBar"
import { createElsewhereHold, type PlayHold } from "./play-hold"
import type { Opened } from "./PlayFinishing"

/**
 * Recording a play that was followed live into a book, which is when a book
 * first hears of it: the book asked for where there is more than one, the
 * form filled in from the play — in tokens at its parlor, or by its totals
 * in yen when it had none — its log written beside the entry and finished at the
 * moment given here, now unless the person says otherwise, the draft let go
 * of once the book has it. Each game has its own form (`FinishPlay`), and
 * what is read here is what both are opened with. A play another of the
 * owner's devices holds is recorded there: here it has, in place of the
 * form, the way to continue it on this device. A play someone sent to one
 * of the owner's books is recorded into that book, as it last came, naming
 * who sent it; nothing of it is kept here, and what was left in hand is the
 * sender's.
 */
export function FinishPlayView(props: { readonly place: Place; readonly playId: PlayId }): JSX.Element {
  const app = useApp()
  const offered = createOffered()
  const held = createElsewhereHold(() => props.playId)
  /** The play someone sent, as it came when the form opened: what it comes as afterwards never rebuilds the form under the person. */
  const arrived = (): { readonly draft: PlayDraft; readonly hold: Extract<PlayHold, { readonly type: "arrived" }> } | undefined =>
    ((found) => (found?.hold.type === "arrived" ? { draft: found.draft, hold: found.hold } : undefined))(held())
  /** The play as the form opened on it, read again only as where it is held changes — continued here from another device: what the book or the day's plays become otherwise — a change arriving from another device — never rebuilds the form under the person, nor works it out again. */
  const holding = createMemo((): PlayHold["type"] => held()?.hold.type ?? "held")
  const [loaded] = createResource(
    () => ({ playId: props.playId, holding: holding() }),
    async (source): Promise<Outcome<Opened<PlayDraft>>> => {
      const sent = source.holding === "arrived" ? untrack(arrived) : undefined
      const finishing =
        sent === undefined ? await loadFinishing(app.services.session, app.services.drafts, source.playId, app.services.member) : await loadSentFinishing(app.services.session, sent.draft, sent.hold.bookId, app.services.member)
      if (!finishing.ok) return finishing
      return Ok({ ...finishing.value, sender: sent?.hold.sender, list: offered.list, submissions: offered.submissions })
    },
  )
  /** The play another device holds, where this device keeps none of its own to record. */
  const elsewhere = (): Extract<PlayHold, { readonly type: "followed" }> | undefined =>
    ((found, copy) => (found?.ok === false && copy?.hold.type === "followed" ? copy.hold : undefined))(loaded(), held())
  return (
    <MainContent header={<ViewHeader place={props.place} title="収支を記帳" />}>
      <div class="max-w-5xl">
        <Show when={elsewhere()}>
          {(hold) => (
            <div class="p-4">
              <ContinueBar shownAt={hold().shownAt} unreached={hold().unreached} onContinue={() => hold().onContinue()} />
            </div>
          )}
        </Show>
        <Show when={elsewhere() === undefined}>
          <Loaded outcome={offered.read() ? loaded() : undefined}>
            {(found) => {
              const { draft } = found
              return draft.gameKind === "pachinko" ? <PachinkoViews.FinishPlay opened={{ ...found, draft }} /> : <PachislotViews.FinishPlay opened={{ ...found, draft }} />
            }}
          </Loaded>
        </Show>
      </div>
    </MainContent>
  )
}

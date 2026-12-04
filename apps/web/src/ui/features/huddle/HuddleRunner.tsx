import { createEffect, createMemo, on, onCleanup, type JSX } from "solid-js"

import { keepHuddlePush } from "../../../application/huddle"
import { loadTodaysPlays } from "../../../application/live-play"
import type { Huddle } from "../../../core/huddle/huddle"
import { ofHuddleDay } from "../../../core/huddle/room"
import { givenUp, huddleArrivalOf, huddlePushOf, huddlePostOf, huddleWithdrawalOf, latestEntries, othersPushReaches, type HuddleEntry } from "../../../core/huddle/post"
import { huddleTurnOf, louderTurn, winsOf, wonNow, type HuddleWin } from "../../../core/huddle/standing"
import type { PlayDraft } from "../../../core/live-play/draft"
import type { PlayId } from "../../../core/play/play"
import { openHuddleLine, showingEvery, type CrossingServices, type HuddleLine, type HuddleProblem } from "../../../crossing"
import { isMumming } from "../../../mummer"
import { useApp } from "../../context"
import type { Place } from "../../navigation/place"
import { onShownAgain } from "../../primitives/shown-again"
import { reachAfter } from "../../primitives/reach"
import { huddleWinPush } from "../../wording/huddle"

/** How long a line's socket is kept open after the page goes out of sight, or the huddle is left, in milliseconds: long enough for what was just put on it to be heard kept. */
const CLOSED_AFTER = 3_000

/** An entry to put on the line, and what is noted once it is there. */
type Putting = { readonly entry: HuddleEntry; readonly done: () => void }

/** Whether the page is out of sight: another app or tab before it, or the screen off. */
const away = (): boolean => document.visibilityState === "hidden"

/** One's own plays of the day that changed since they were last shown. */
const changedSince = (drafts: readonly PlayDraft[], shown: ReadonlyMap<string, string>): readonly PlayDraft[] => drafts.filter((draft) => shown.get(draft.id) !== draft.log)

/**
 * The huddle kept up for as long as the app is open, wherever it is: its
 * line kept open on its relay while the page is in sight — the others'
 * plays coming as they are shown, into the page's `HuddleLine` — its socket
 * let rest a moment after the page goes away, everything read kept, and
 * opened again as it comes back, to read only what came since; that
 * this device came in, said once the line is open and again under a new
 * name, so the others have it in the room before it plays anything; and each
 * of the day's own plays shown to the others when it changes — at once, or
 * as soon after the last showing as the room's size allows, the latest of
 * each then — every one again under a new name the person goes by, and
 * each it showed and has since given up taken back, so the others let it go
 * too, whichever screen gave it up. What failed to be shown is tried again
 * at each look. Nothing is opened or shown where the device is in no
 * huddle, and nothing is drawn. Where a push reaches the device, that is
 * put on the line with the rest; and each win its own plays come to is
 * pushed to the others.
 *
 * It also says when the way back to the day's list is urged: as who of the
 * others has won changes — one wins a jackpot or a bonus or reaches a
 * 遊タイム, one's jackpot or 遊タイム ends — and not while one goes on, until the list is looked at, which is anywhere but one's
 * own play.
 */
export function HuddleRunner(props: { readonly place: Place; readonly crossing: CrossingServices }): JSX.Element {
  const app = useApp()
  const line = app.huddle.line
  const held = line.held
  const timers: { showing: ReturnType<typeof setTimeout> | undefined; closing: ReturnType<typeof setTimeout> | undefined } = { showing: undefined, closing: undefined }

  const letGo = (open: HuddleLine | undefined, after: number): void => {
    if (open === undefined) return
    clearTimeout(timers.closing)
    timers.closing = setTimeout(() => open.close(), after)
  }

  const letRest = (open: HuddleLine, after: number): void => {
    clearTimeout(timers.closing)
    timers.closing = setTimeout(() => open.pause(), after)
  }

  const heardOf = (huddle: Huddle) => (problem: HuddleProblem | undefined): void => {
    if (huddle.secret === held.secret) line.setHeard((was) => reachAfter(was, problem, app.services.now()))
  }

  const open = async (huddle: Huddle): Promise<void> => {
    const opened = await openHuddleLine(props.crossing.huddle.keys, props.crossing.huddle.relays, huddle, {
      onEntries: (entries) => {
        if (huddle.secret === held.secret) line.setEntries(latestEntries(entries))
      },
      onHeard: heardOf(huddle),
    })
    if (huddle.secret !== held.secret || held.line !== undefined) return opened.close()
    held.line = opened
    if (away()) opened.pause()
    showSoon()
  }

  const joined = (): Huddle | undefined => {
    const huddle = app.huddle.now()
    if (huddle?.secret !== held.secret) {
      letGo(held.line, CLOSED_AFTER)
      held.secret = huddle?.secret
      held.line = undefined
      held.shownAt = 0
      held.shown = new Map()
      held.arrived = false
      held.pushReach = undefined
      held.wins = undefined
      line.setEntries([])
      line.setHeard({ type: "not-yet" })
      line.setTold({ type: "not-yet" })
      line.setUrged(undefined)
      line.setKeptUp(huddle?.secret)
      if (huddle !== undefined && !away()) void open(huddle)
    }
    return huddle
  }

  const told = (huddle: Huddle, problem: HuddleProblem | undefined): boolean => {
    if (huddle.secret !== held.secret) return false
    line.setTold((was) => reachAfter(was, problem, app.services.now()))
    return problem === undefined
  }

  const putEach = async (huddle: Huddle, open: HuddleLine, entries: readonly Putting[]): Promise<void> => {
    const [next, ...rest] = entries
    if (next === undefined) return
    const put = await open.put(next.entry)
    if (!told(huddle, put.ok ? undefined : put.error)) return
    next.done()
    await putEach(huddle, open, rest)
  }

  /** A push sent to each of the others for each win of one's own plays come since the last showing: none at the first, whatever stands then having been won before. */
  const pushWins = (huddle: Huddle, wins: readonly HuddleWin[]): void => {
    const before = held.wins
    held.wins = new Set(wins.map((win) => win.key))
    if (before === undefined) return
    const come = wins.filter((win) => !before.has(win.key))
    for (const reach of come.length === 0 ? [] : othersPushReaches(line.entries(), huddle.member))
      for (const win of come) void props.crossing.pushes.send(reach, { ...huddleWinPush(huddle.name, win, reach.veiled), tag: reach.veiled ? "huddle-win" : `${huddle.member} ${win.key}` })
  }

  /** Where a push reaches this device, put on the line where it has not been since the line was taken up. */
  const reaching = (huddle: Huddle): readonly Putting[] => {
    const reach = huddle.push
    const text = reach === undefined ? undefined : JSON.stringify(reach)
    if (reach === undefined || text === held.pushReach) return []
    return [
      {
        entry: huddlePushOf(huddle, reach, app.services.now()),
        done: () => {
          held.pushReach = text
        },
      },
    ]
  }

  const show = async (): Promise<void> => {
    timers.showing = undefined
    const huddle = joined()
    const open = held.line
    if (huddle === undefined || open === undefined) return
    const found = await loadTodaysPlays(app.services.drafts, app.services.businessDay())
    if (!found.ok) return
    held.shownAt = Date.now()
    const shown = found.value.filter((draft) => ofHuddleDay(huddle, draft))
    pushWins(huddle, winsOf(shown))
    const arrival: readonly Putting[] = held.arrived
      ? []
      : [
          {
            entry: huddleArrivalOf(huddle, app.services.now()),
            done: () => {
              held.arrived = true
            },
          },
        ]
    const withdrawn = givenUp(line.entries(), huddle.member, new Set(shown.map((draft) => draft.id))).map((playId: PlayId): Putting => ({
      entry: huddleWithdrawalOf(playId, huddle, app.services.now()),
      done: () => undefined,
    }))
    const changed = changedSince(shown, held.shown).map((draft): Putting => ({
      entry: huddlePostOf(draft, huddle, app.services.now()),
      done: () => {
        held.shown = new Map(held.shown).set(draft.id, draft.log)
      },
    }))
    await putEach(huddle, open, [...arrival, ...reaching(huddle), ...withdrawn, ...changed])
  }

  const members = (): number => new Set(line.entries().map((entry) => entry.member)).size + 1

  const showSoon = (): void => {
    if (timers.showing !== undefined) return
    timers.showing = setTimeout(() => void show(), Math.max(0, held.shownAt + showingEvery(members()) - Date.now()))
  }

  createEffect(on([() => app.huddle.now()?.secret, () => app.revision()], ([secret]) => {
    joined()
    if (secret !== undefined) showSoon()
  }))
  createEffect(on(() => app.huddle.now()?.name, (name, before) => {
    if (before === undefined || name === undefined || name === before) return
    held.shown = new Map()
    held.arrived = false
    showSoon()
  }, { defer: true }))
  const won = createMemo(() => wonNow(app.huddle.others()))
  const onOwnPlay = (): boolean => props.place.kind === "live-play" || props.place.kind === "live-record" || props.place.kind === "live-cabinet"
  createEffect(on(won, (now, before) => {
    if (before !== undefined && onOwnPlay()) line.setUrged((so) => louderTurn(so, huddleTurnOf(before, now)))
  }))
  createEffect(() => {
    if (!onOwnPlay()) line.setUrged(undefined)
  })

  /** Subscribed once a huddle and a way of showing, so that a subscription that fails is not tried again and again. */
  const subscribing: { tried: string | undefined } = { tried: undefined }

  /** Subscribed for the others' wins, where notifications are allowed and this device has not stopped them, and kept with the huddle it still is. */
  const subscribe = async (huddle: Huddle, mumming: boolean): Promise<void> => {
    const tried = `${huddle.secret} ${String(mumming)}`
    const pushes = props.crossing.pushes
    if (subscribing.tried === tried || app.services.preferences.huddlePushDeclined() || !pushes.allowed()) return
    subscribing.tried = tried
    const made = await pushes.subscribe(mumming)
    const now = app.huddle.now()
    if (!made.ok || now?.secret !== huddle.secret || now.push !== undefined) return
    keepHuddlePush(app.services.preferences, now, made.value)
    app.huddle.changed()
  }

  /**
   * Told of the others' wins from joining; no longer once the huddle is
   * left, or its day turns; and subscribed again as the device starts or
   * stops being shown to an audience, the last subscription let go of
   * first, so that no push names anyone on a device mumming.
   */
  createEffect(on([() => app.huddle.now(), isMumming], ([huddle, mumming], before) => {
    if (huddle === undefined) {
      if (before?.[0]?.push !== undefined) void props.crossing.pushes.unsubscribe()
      return
    }
    if (huddle.push !== undefined && huddle.push.veiled !== mumming) {
      void props.crossing.pushes.unsubscribe()
      keepHuddlePush(app.services.preferences, huddle, undefined)
      app.huddle.changed()
      return
    }
    if (huddle.push === undefined) void subscribe(huddle, mumming)
  }))

  /** Back in sight: the line opened again, and what has not reached it tried again. */
  const back = (): void => {
    const huddle = joined()
    if (huddle === undefined || away()) return
    clearTimeout(timers.closing)
    if (held.line === undefined) void open(huddle)
    else held.line.reopen()
    showSoon()
  }
  /** Gone from sight: what changed shown at once, and the line's socket let rest a moment after, so that a phone's radio rests. */
  const hidden = (): void => {
    if (!away() || held.line === undefined) return
    void show()
    letRest(held.line, CLOSED_AFTER)
  }
  const stopListening = onShownAgain(back)
  document.addEventListener("visibilitychange", hidden)
  window.addEventListener("online", back)
  onCleanup(() => {
    stopListening()
    document.removeEventListener("visibilitychange", hidden)
    window.removeEventListener("online", back)
    line.setKeptUp(undefined)
    clearTimeout(timers.showing)
    held.line?.close()
    held.line = undefined
    held.secret = undefined
  })
  return undefined
}

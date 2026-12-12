import type { PresenceCountDto } from "@p-lens/contracts"

import { type Body, day, oneOf, optionalReleaseDay, text } from "../domain/body"
import type { ApiError } from "../domain/errors"
import { daysBefore, devicesOf, presenceDayOf } from "../domain/presence"
import { Err, Ok, type Result } from "../domain/result"
import { describeMachine } from "../repositories/machines"
import { HIDDEN_TARGETS, hideAllBy, recentlyRegistered, setHidden } from "../repositories/moderation"
import { ranksAcross, ranksByDay } from "../repositories/presence"
import { descriptionOf, type Handler, noContent, ok, param, readBody } from "./handlers"
import type { Route } from "./router"

const RECENT_DEFAULT = 100

const RECENT_MOST = 1000

/** Why it is hidden, if the administrator said; a reason is for them, never shown to anyone else. */
const reasonOf = (body: Body): string | undefined => {
  const read = text(body, "reason")
  return read.ok ? read.value : undefined
}

const limitOf = (url: URL): number => {
  const asked = Number(url.searchParams.get("limit") ?? RECENT_DEFAULT)
  return Number.isInteger(asked) && asked > 0 ? Math.min(asked, RECENT_MOST) : RECENT_DEFAULT
}

const getRecent: Handler = async (context) => {
  const found = await recentlyRegistered(context.database, limitOf(context.url))
  return found.ok ? ok(found.value) : found
}

const hiding =
  (hidden: boolean): Handler =>
  async (context) => {
    const target = oneOf({ target: param(context, "target") }, "target", HIDDEN_TARGETS)
    if (!target.ok) return target
    const body = await readBody(context.request)
    if (!body.ok) return body
    return noContent(await setHidden(context.database, context.effects, target.value, param(context, "id"), reasonOf(body.value), hidden))
  }

const hideDevice: Handler = async (context) => {
  const body = await readBody(context.request)
  if (!body.ok) return body
  const hidden = await hideAllBy(context.database, context.effects, param(context, "device"), reasonOf(body.value))
  return hidden.ok ? ok(hidden.value) : hidden
}

const describe: Handler = async (context) => {
  const body = await readBody(context.request)
  if (!body.ok) return body
  const described = descriptionOf(body.value)
  if (!described.ok) return described
  const releasedOn = optionalReleaseDay(body.value, "releasedOn", context.effects.now().slice(0, 10))
  if (!releasedOn.ok) return releasedOn
  return noContent(await describeMachine(context.database, context.effects, param(context, "id"), described.value, releasedOn.value))
}

/** The days counted when none are asked for: the last 30, today among them. */
const PRESENCE_DAYS_DEFAULT = 30

/** The longest span counted at once. */
const PRESENCE_DAYS_MOST = 400

const dayAsked = (url: URL, name: string, unasked: string): Result<string, ApiError> => {
  const asked = url.searchParams.get(name) ?? undefined
  return asked === undefined ? Ok(unasked) : day({ [name]: asked }, name)
}

const spanAsked = (url: URL, today: string): Result<{ readonly from: string; readonly to: string }, ApiError> => {
  const to = dayAsked(url, "to", today)
  if (!to.ok) return to
  const from = dayAsked(url, "from", daysBefore(to.value, PRESENCE_DAYS_DEFAULT - 1))
  if (!from.ok) return from
  if (from.value > to.value) return Err({ type: "invalid-body", field: "from", reason: "too-far-ahead" })
  return from.value < daysBefore(to.value, PRESENCE_DAYS_MOST - 1) ? Err({ type: "invalid-body", field: "from", reason: "too-early" }) : Ok({ from: from.value, to: to.value })
}

/** How many devices each business day from `from` to `to` saw, by estimate, and the whole span: by default, the last 30 days. */
const getPresence: Handler = async (context) => {
  const span = spanAsked(context.url, presenceDayOf(context.effects.now()))
  if (!span.ok) return span
  const days = await ranksByDay(context.statistics, span.value.from, span.value.to)
  if (!days.ok) return days
  const whole = await ranksAcross(context.statistics, span.value.from, span.value.to)
  if (!whole.ok) return whole
  return ok({
    ...span.value,
    days: [...days.value.entries()].toSorted(([one], [other]) => one.localeCompare(other)).map(([day, ranks]) => ({ day, devices: devicesOf(ranks) })),
    devices: devicesOf(whole.value),
  } satisfies PresenceCountDto)
}

/**
 * What an administrator does, with the deployment's admin token: look over
 * what was registered lately, hide what vandals registered — one thing, or
 * everything one device registered — and set right how a machine is
 * described, when someone writes in: its name, its model name, its
 * 大当り確率, the words it is searched by and, where one is given, its
 * release date — and see how many devices came, day by day. Nothing is
 * ever deleted; whatever is hidden can be shown again, and a formula is never changed. A
 * device's route comes first, as its path also fits the one for a single
 * thing.
 */
export const ADMIN_ROUTES: readonly Route<Handler>[] = [
  { method: "GET", path: "/admin/recent", handler: getRecent },
  { method: "GET", path: "/admin/presence", handler: getPresence },
  { method: "PUT", path: "/admin/devices/:device/hidden", handler: hideDevice },
  { method: "PUT", path: "/admin/machines/:id/description", handler: describe },
  { method: "PUT", path: "/admin/:target/:id/hidden", handler: hiding(true) },
  { method: "DELETE", path: "/admin/:target/:id/hidden", handler: hiding(false) },
]

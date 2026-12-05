import type { PresenceDto } from "@p-lens/contracts"

import type { ApiError } from "../domain/errors"
import type { RankCounts } from "../domain/presence"
import { Err, Ok, type Result } from "../domain/result"
import { allRows, type Database, execute, unexpected } from "../infrastructure/database"

/** A register raised to the rank sent, where that is higher than it holds: a rank no higher writes nothing. */
export const recordPresence = async (database: Database, day: string, presence: PresenceDto): Promise<Result<void, ApiError>> => {
  const done = await execute(
    database
      .prepare("INSERT INTO presence (day, bucket, rank) VALUES (?1, ?2, ?3) ON CONFLICT (day, bucket) DO UPDATE SET rank = excluded.rank WHERE excluded.rank > presence.rank")
      .bind(day, presence.bucket, presence.rank),
  )
  return done.ok ? Ok(undefined) : Err(unexpected(done.error))
}

interface RankRow {
  readonly day: string
  readonly rank: number
  readonly count: number
}

const countsOf = (rows: readonly Omit<RankRow, "day">[]): RankCounts => new Map(rows.map((row) => [row.rank, row.count]))

/** How many registers hold each rank, for each day from `from` to `to` that has any. */
export const ranksByDay = async (database: Database, from: string, to: string): Promise<Result<ReadonlyMap<string, RankCounts>, ApiError>> => {
  const rows = await allRows<RankRow>(database.prepare("SELECT day, rank, COUNT(*) AS count FROM presence WHERE day BETWEEN ?1 AND ?2 GROUP BY day, rank").bind(from, to))
  if (!rows.ok) return Err(unexpected(rows.error))
  const days = [...new Set(rows.value.map((row) => row.day))]
  return Ok(new Map(days.map((day) => [day, countsOf(rows.value.filter((row) => row.day === day))])))
}

/** How many registers hold each rank in the sketch of the days from `from` to `to` merged: each bucket at its highest rank across them. */
export const ranksAcross = async (database: Database, from: string, to: string): Promise<Result<RankCounts, ApiError>> => {
  const rows = await allRows<Omit<RankRow, "day">>(
    database.prepare("SELECT rank, COUNT(*) AS count FROM (SELECT MAX(rank) AS rank FROM presence WHERE day BETWEEN ?1 AND ?2 GROUP BY bucket) GROUP BY rank").bind(from, to),
  )
  return rows.ok ? Ok(countsOf(rows.value)) : Err(unexpected(rows.error))
}

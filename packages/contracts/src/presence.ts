/**
 * A device's presence on a business day, as one register of a HyperLogLog
 * sketch. The device hashes an id it keeps for this alone and sends only
 * which bucket the hash falls in and the rank of its first one bit after
 * the bucket's bits. The API never sees an id: it keeps, for each day and
 * bucket, the highest rank sent, and how many devices a day saw is
 * estimated from those, to about ±1.6%.
 */

/** How many of a hash's leading bits name its bucket. */
export const PRESENCE_PRECISION = 12

export const PRESENCE_BUCKETS = 2 ** PRESENCE_PRECISION

/** The bits of the 64-bit hash after the bucket's that a rank is counted over. */
const RANKED_BITS = 64 - PRESENCE_PRECISION

/** The highest rank: every ranked bit zero, and one past them. */
export const PRESENCE_HIGHEST_RANK = RANKED_BITS + 1

export interface PresenceDto {
  readonly bucket: number
  readonly rank: number
}

/** What the administrator is told: each business day's devices, and those of the whole span, each counted once however many of its days they came. */
export interface PresenceCountDto {
  readonly from: string
  readonly to: string
  readonly days: readonly { readonly day: string; readonly devices: number }[]
  readonly devices: number
}

const bitAt = (hash: Uint8Array, position: number): number => ((hash[Math.floor(position / 8)] ?? 0) >> (7 - (position % 8))) & 1

const rankFrom = (hash: Uint8Array, offset: number): number =>
  offset === RANKED_BITS || bitAt(hash, PRESENCE_PRECISION + offset) === 1 ? offset + 1 : rankFrom(hash, offset + 1)

/** The register a hash of at least eight bytes sets: its first 12 bits as the bucket, and the rank of its first one bit among the 52 after them. */
export const presenceOf = (hash: Uint8Array): PresenceDto => ({
  bucket: ((hash[0] ?? 0) << 4) | ((hash[1] ?? 0) >> 4),
  rank: rankFrom(hash, 0),
})

/** Whether a body is a register the sketch can hold. */
export const isPresence = (bucket: unknown, rank: unknown): boolean =>
  Number.isInteger(bucket) && Number.isInteger(rank) && (bucket as number) >= 0 && (bucket as number) < PRESENCE_BUCKETS && (rank as number) >= 1 && (rank as number) <= PRESENCE_HIGHEST_RANK

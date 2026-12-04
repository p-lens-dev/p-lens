/**
 * JSON with object keys in sorted order and no whitespace: one text for one
 * value, whatever order it was built in. What a content hash is taken over,
 * so a version's hash is the same however its JSON arrived.
 */
export const canonicalJson = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`
  if (typeof value === "object" && value !== null)
    return `{${Object.keys(value)
      .toSorted()
      .filter((key) => (value as Record<string, unknown>)[key] !== undefined)
      .map((key) => `${JSON.stringify(key)}:${canonicalJson((value as Record<string, unknown>)[key])}`)
      .join(",")}}`
  return JSON.stringify(value) ?? "null"
}

const holdsNothing = (value: unknown): boolean =>
  value === undefined || (Array.isArray(value) ? value.length === 0 : typeof value === "object" && value !== null && Object.keys(value).length === 0)

/**
 * A value with every object member that holds nothing left out — an empty
 * object, an empty array, or one that is left empty once its own are — so
 * that a member written empty and one not written read alike. An array's
 * elements are kept, empty or not: their places count.
 */
export const withoutEmptyMembers = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(withoutEmptyMembers)
  if (typeof value !== "object" || value === null) return value
  return Object.fromEntries(
    Object.entries(value)
      .map(([key, member]) => [key, withoutEmptyMembers(member)] as const)
      .filter(([, member]) => !holdsNothing(member)),
  )
}

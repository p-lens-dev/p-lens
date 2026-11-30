/** A version as it is numbered: major, minor and patch. */
type Version = readonly [number, number, number]

const versionOf = (text: string): Version | undefined => {
  const read = /^(\d+)\.(\d+)\.(\d+)$/.exec(text)
  return read === null ? undefined : [Number(read[1]), Number(read[2]), Number(read[3])]
}

/** Whether a version published is later than an app's own, number by number from the first. */
export const isLater = (published: string, own: string): boolean => {
  const [later, now] = [versionOf(published), versionOf(own)]
  if (later === undefined || now === undefined) return false
  const [major, minor, patch] = [later[0] - now[0], later[1] - now[1], later[2] - now[2]]
  return (major || minor || patch) > 0
}

/** The version a `version.json` says, where it reads as one: a page served in its place says none. */
export const versionSaid = (text: string): string | undefined => {
  try {
    const value: unknown = JSON.parse(text)
    const said = typeof value === "object" && value !== null && "version" in value ? value.version : undefined
    return typeof said === "string" ? said : undefined
  } catch {
    return undefined
  }
}

/**
 * 利用者数: how many devices open the app, counted by a HyperLogLog sketch
 * kept by the API, a sketch to a business day. A device says it is present
 * once a day, as the bucket and rank a hash of an id it keeps for this
 * alone sets, never the id itself, so nothing it sends ties it to anything
 * else it sends. It is said only where the build names a catalog, and a
 * failure is let go silently: nothing of playing waits on it. The app
 * reaches it only through this index, from the composition and the entry.
 */
export { type PresencePorts, startPresence } from "./browser/browser-presence"

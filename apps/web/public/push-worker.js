/*
 * Imported into the service worker (vite.config.ts, workbox's importScripts):
 * a huddle's push shown as it came, the browser having opened
 * its seal (p-lens-relay's PROTOCOL.md §8.1), and a press on it bringing
 * the app forward at the huddle's room.
 */
const shownPush = (data) => {
  const told = data === null ? undefined : data.json()
  return typeof told === "object" && told !== null && typeof told.title === "string" && typeof told.body === "string" && typeof told.tag === "string" ? told : undefined
}

const show = async (data) => {
  const told = shownPush(data)
  if (told !== undefined) await self.registration.showNotification(told.title, { body: told.body, tag: told.tag, icon: "/icon-192.png" })
}

const openRoom = async () => {
  const opened = await self.clients.matchAll({ type: "window", includeUncontrolled: true })
  const page = opened[0]
  if (page === undefined) return self.clients.openWindow("/huddle")
  await page.focus()
  return page.navigate("/huddle").catch(() => page)
}

self.addEventListener("push", (event) => event.waitUntil(show(event.data).catch(() => undefined)))

self.addEventListener("notificationclick", (event) => {
  event.notification.close()
  event.waitUntil(openRoom())
})

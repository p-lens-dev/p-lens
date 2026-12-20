/**
 * Whether the app was opened from the home screen, where no address bar
 * shows: as the manifest asks (`standalone`), or full screen; and on iOS,
 * which says so of its own.
 */
export const isInstalled = (): boolean =>
  window.matchMedia("(display-mode: standalone)").matches || window.matchMedia("(display-mode: fullscreen)").matches || ("standalone" in navigator && navigator.standalone === true)

/**
 * Whether the app is open in a browser on an iPhone or an iPad, which alone
 * say whether they are `standalone`: a browser's books there are not those
 * of the app on the home screen, and no link opens that app.
 */
export const inBrowserOnIos = (): boolean => "standalone" in navigator && navigator.standalone === false

import "../ui/theme/theme.css"

import { render } from "solid-js/web"

import { App } from "./App"
import { crossingOf } from "./composition/crossing"
import { createServices } from "./composition/services"

/**
 * The services, made once for the whole app. Made inside the JSX they would
 * be made again on every read of the prop, Solid's props being getters.
 */
const services = createServices()
const crossing = crossingOf(services)

const root = document.getElementById("root")

/** Whether the page is being left for the one a program's link is copied at (`index.html`): the app is not begun in a browser it is not used in. */
const leaving = document.documentElement.dataset["leaving"] !== undefined

if (root !== null && !leaving) {
  // The heading the page is served with, for crawlers, goes before the app's own.
  root.replaceChildren()
  render(() => <App services={services} crossing={crossing} />, root)
  services.startPresence()
}

import type { JSX } from "solid-js"

/** A sprout, drawn as the app's stroke icons are; kept here so that the pasture brings its own. */
export const PastureIcon = (): JSX.Element => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M12 21v-9" />
    <path d="M12 13c0-3.5-2.5-6-7-6 0 3.5 2.5 6 7 6z" />
    <path d="M12 11c0-3.5 2.5-6 7-6 0 3.5-2.5 6-7 6z" />
  </svg>
)

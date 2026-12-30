import type { JSX } from "solid-js"

import type { Place } from "../../navigation/place"
import { ViewHeader } from "../shell/ViewHeader"

export function TalliesHeader(props: { readonly place: Place }): JSX.Element {
  return <ViewHeader place={props.place} title="最近の収支" />
}

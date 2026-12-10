import { Show, type JSX } from "solid-js"

import { MOODS, type Mood } from "../../../core/walk-away/walk-away"
import { NO_MOOD, MOOD_EMPTY, MOOD_FILLED, moodLabel } from "./wording"

/** How loudly a mood's filled marks are drawn: in the theme's accent where it is what is asked, quietly where it stands beside what matters more. */
export type MoodTone = "accent" | "quiet"

const FILLED_TONES: Readonly<Record<MoodTone, string>> = { accent: "text-accent", quiet: "text-text-secondary" }

/** A person's mood on a day, drawn as how much: so many of five marks filled, the rest left faint, read out as its step; `--` where none was said. */
export function MoodMeter(props: { readonly mood: Mood | undefined; readonly tone: MoodTone }): JSX.Element {
  return (
    <Show when={props.mood} keyed fallback={<span class="text-text-muted">{NO_MOOD}</span>}>
      {(mood) => (
        <span role="img" aria-label={moodLabel(mood)} class="tracking-[0.15em]">
          <span class={FILLED_TONES[props.tone]}>{MOOD_FILLED.repeat(mood)}</span>
          <span class="text-text-muted">{MOOD_EMPTY.repeat(MOODS.length - mood)}</span>
        </span>
      )}
    </Show>
  )
}

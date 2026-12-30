import { createSignal, For, Show, type JSX } from "solid-js"

import { seal } from "../../../mummer"
import { ChevronDownIcon } from "../../primitives/icons"
import { Unfolding } from "../../primitives/unfolding"
import { NOTES_HEADING, USER_TAGS_LABEL, userMemoText } from "../../wording/user-tags"

/**
 * The words a tally is tagged with, a chip each, and the note it was
 * written down with under them, above the entry, where it has either. Its heading is pressed to fold them away
 * and unfold them again, the arrow head at its right end turning with it;
 * it opens unfolded.
 */
export function Notes(props: { readonly tags: readonly string[]; readonly memo: string | undefined }): JSX.Element {
  const [open, setOpen] = createSignal(true)
  return (
    <Show when={props.tags.length > 0 || props.memo !== undefined}>
      <section data-image-part="notes" class="flex flex-col gap-2">
        <h3>
          <button
            type="button"
            aria-expanded={open()}
            onClick={() => setOpen((shown) => !shown)}
            class="flex w-full items-center justify-between gap-2 rounded text-left text-xs font-bold uppercase tracking-wide text-text-muted hover:text-text-primary focus-visible:outline-2 focus-visible:outline-focus-ring [&_svg]:size-4"
          >
            {NOTES_HEADING}
            <span data-not-in-image="" class="shrink-0 text-text-secondary transition-transform motion-reduce:transition-none" classList={{ "-rotate-90": !open() }}>
              <ChevronDownIcon />
            </span>
          </button>
        </h3>
        <Unfolding open={open()} gap="-mt-2">
          <div class="flex flex-col gap-2">
            <Show when={props.tags.length > 0}>
              <ul class="flex flex-wrap gap-1" aria-label={USER_TAGS_LABEL}>
                <For each={props.tags}>{(tag) => <li class="flex h-7 items-center rounded bg-surface-3 px-2 text-sm text-text-primary">{tag}</li>}</For>
              </ul>
            </Show>
            <Show when={props.memo} keyed>
              {(memo) => <p class="break-words text-sm text-text-primary">{userMemoText(seal.memo(memo))}</p>}
            </Show>
          </div>
        </Unfolding>
      </section>
    </Show>
  )
}

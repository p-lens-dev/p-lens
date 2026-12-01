import { createSignal, For, type JSX } from "solid-js"

import { saveImage } from "../../../application/save-image"
import { useApp } from "../../context"
import { Button } from "../../primitives/button"
import { imageOf } from "../../primitives/image-of"
import { createNudge, redRing } from "../../primitives/nudge"
import { ButtonPopover } from "../../primitives/popover"
import { toast } from "../../primitives/toast"
import { describeError } from "../../wording/errors"
import { IMAGE_PART_NAMES, IMAGE_UNDRAWABLE, IMAGE_UNSAVED, SAVE_AS_IMAGE } from "../../wording/tally-image"
import { arrangedFor, type ChosenPart } from "./tally-image"

/** Where saving an image stands: not asked, or the image being made and handed over, which a second press waits out. */
type Saving = { readonly type: "idle" } | { readonly type: "saving" }

/** What an image has until a person says otherwise: all but their tags and memo, which are written for themselves. */
const AT_FIRST: ReadonlySet<ChosenPart> = new Set<ChosenPart>(["amounts", "log", "figures"])

const flipped = (chosen: ReadonlySet<ChosenPart>, part: ChosenPart): ReadonlySet<ChosenPart> =>
  chosen.has(part) ? new Set([...chosen].filter((each) => each !== part)) : new Set([...chosen, part])

/**
 * A button saving a tally's screen as one tall image, the parts chosen in
 * a bubble it opens. Saving with none chosen turns them red for a moment,
 * and says nothing.
 */
export function SaveAsImage(props: {
  /** The screen, its parts marked. */
  readonly screen: () => HTMLElement | undefined
  readonly parts: readonly ChosenPart[]
  /** What the image's file is named. */
  readonly named: string
}): JSX.Element {
  const app = useApp()
  const [saving, setSaving] = createSignal<Saving>({ type: "idle" })
  const [chosen, setChosen] = createSignal(AT_FIRST)
  const none = createNudge()
  const choose = (part: ChosenPart): void => {
    none.settle()
    setChosen((before) => flipped(before, part))
  }
  const failed = (description: string): void => {
    toast({ title: IMAGE_UNSAVED, description, tone: "error" })
  }
  /** Make the image and hand it over, and say whether it was: one the person thought better of says nothing. */
  const made = async (screen: HTMLElement): Promise<boolean> => {
    const image = await imageOf(screen, arrangedFor(chosen()))
    if (!image.ok) {
      failed(IMAGE_UNDRAWABLE)
      return false
    }
    const saved = await saveImage(app.services.images, props.named, image.value)
    const cancelled = !saved.ok && saved.error.type === "handover" && saved.error.failure.type === "handover-cancelled"
    if (!saved.ok && !cancelled) failed(describeError(saved.error))
    return saved.ok
  }
  const save = async (close: () => void): Promise<void> => {
    const screen = props.screen()
    if (saving().type === "saving" || screen === undefined) return
    if (!props.parts.some((part) => chosen().has(part))) {
      none.nudge()
      return
    }
    setSaving({ type: "saving" })
    if (await made(screen)) close()
    setSaving({ type: "idle" })
  }
  return (
    <ButtonPopover label={SAVE_AS_IMAGE}>
      {(close) => (
        <>
          <ul class="flex flex-col gap-1 rounded-md" classList={redRing(none.red())}>
            <For each={props.parts}>
              {(part) => (
                <li>
                  <label class="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1.5">
                    <input type="checkbox" checked={chosen().has(part)} onChange={() => choose(part)} class="size-5 shrink-0 accent-accent" />
                    <span class="text-sm font-medium text-text-primary">{IMAGE_PART_NAMES[part]}</span>
                  </label>
                </li>
              )}
            </For>
          </ul>
          <div class="flex justify-end">
            <Button onClick={() => void save(close)}>保存</Button>
          </div>
        </>
      )}
    </ButtonPopover>
  )
}

import type { HandedFile, Handover } from "../backup/port/handover"
import { fileNameSafe } from "../core/book/file-name"
import { mapErr } from "../core/result/result"
import type { Outcome } from "./errors"

/** What saving an image reaches: the handing over of a file. */
export interface SaveImagePorts {
  readonly handover: Handover
}

/** Hand the person an image, named in their words, to keep where the device keeps images. */
export const saveImage = async (ports: SaveImagePorts, named: string, image: Omit<HandedFile, "name">): Promise<Outcome<void>> =>
  mapErr(await ports.handover.give({ ...image, name: `${fileNameSafe(named)}.png` }), (failure) => ({ type: "handover", failure }) as const)

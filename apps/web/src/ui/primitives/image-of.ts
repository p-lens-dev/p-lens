import { Err, Ok, type Result } from "../../core/result/result"

/** An image could not be drawn of what is on screen; `detail` is the browser's own word on why. */
export type ImageFailure = { readonly type: "undrawable"; readonly detail: string }

/** An image as a file would hold it. */
export interface DrawnImage {
  readonly type: string
  readonly bytes: Uint8Array<ArrayBuffer>
}

const IMAGE_TYPE = "image/png"

/** How wide an image is laid out, in pixels: a phone held upright, whatever the pane on screen is. */
const LAID_OUT_WIDTH = 375

/** How many of an image's dots stand for a pixel of its layout, where it is short enough to be drawn so. */
const SHARPEST = 3

/** The most dots an image is drawn with, and the most along a side: an iPhone's canvas holds no more than 16,777,216, and draws nothing at all past them. */
const MOST_DOTS = 16_000_000
const MOST_ALONG_A_SIDE = 16_000

/** How sharp an image so wide and so tall is drawn: as sharp as it may be, and less where it is too long to be. */
export const sharpnessOf = (width: number, height: number): number => Math.min(SHARPEST, MOST_ALONG_A_SIDE / Math.max(width, height), Math.sqrt(MOST_DOTS / (width * height)))

/** Nothing moves in an image: what would arrive is already there. */
const STILL = "*, ::before, ::after { animation: none !important; transition: none !important; }"

const textOf = (sheet: CSSStyleSheet): string => {
  try {
    return [...sheet.cssRules].map((rule) => rule.cssText).join("\n")
  } catch {
    return ""
  }
}

/** Every rule the page is styled by, as text: an image is drawn in a document of its own, which has none. */
const pageStyles = (): string => [...[...document.styleSheets].map(textOf), STILL].join("\n")

const isSeeThrough = (colour: string): boolean => colour === "transparent" || /^rgba\(.*, 0\)$/.test(colour)

/** The colour an element is seen on: its own, or the nearest behind it that has one. */
const groundOf = (element: Element): string => {
  const colour = getComputedStyle(element).backgroundColor
  const behind = element.parentElement ?? undefined
  return isSeeThrough(colour) && behind !== undefined ? groundOf(behind) : colour
}

/** A line's height as a share of its text's size, so that smaller text within takes a smaller line, as it does on the page. */
const leadingOf = (look: CSSStyleDeclaration): string => {
  const share = Number.parseFloat(look.lineHeight) / Number.parseFloat(look.fontSize)
  return Number.isFinite(share) ? String(share) : look.lineHeight
}

/** The copy, in a block as wide as the image that says what the copy had of whatever it stood in: the ground, the text's own look, and a width for its content to be laid out by. */
const framed = (element: HTMLElement, copy: HTMLElement): HTMLElement => {
  const look = getComputedStyle(element)
  const frame = document.createElement("div")
  frame.className = "@container"
  frame.lang = document.documentElement.lang
  frame.style.width = `${String(LAID_OUT_WIDTH)}px`
  frame.style.backgroundColor = groundOf(element)
  frame.style.color = look.color
  frame.style.fontFamily = look.fontFamily
  frame.style.fontSize = look.fontSize
  frame.style.lineHeight = leadingOf(look)
  frame.append(copy)
  return frame
}

/** How tall a frame is laid out, learned by laying it out for a moment where nobody sees it. */
const heightOf = (frame: HTMLElement): number => {
  const unseen = document.createElement("div")
  unseen.setAttribute("aria-hidden", "true")
  unseen.inert = true
  unseen.style.cssText = "position: fixed; left: 0; top: 0; visibility: hidden; pointer-events: none;"
  unseen.append(frame)
  document.body.append(unseen)
  const height = Math.ceil(frame.getBoundingClientRect().height)
  unseen.remove()
  return height
}

const SVG = "http://www.w3.org/2000/svg"

/** The frame as a drawing, styled as the page is: what the page's root says of itself, the theme it shows among it, said by the drawing's. */
const drawingOf = (frame: HTMLElement, height: number): string => {
  const drawing = document.createElementNS(SVG, "svg")
  for (const said of document.documentElement.attributes) {
    if (said.name !== "style") drawing.setAttribute(said.name, said.value)
  }
  drawing.setAttribute("width", String(LAID_OUT_WIDTH))
  drawing.setAttribute("height", String(height))
  drawing.style.fontSize = getComputedStyle(document.documentElement).fontSize
  const styles = document.createElement("style")
  styles.textContent = pageStyles()
  const page = document.createElementNS(SVG, "foreignObject")
  page.setAttribute("width", "100%")
  page.setAttribute("height", "100%")
  page.append(styles, frame)
  drawing.append(page)
  return new XMLSerializer().serializeToString(drawing)
}

const dotsOf = async (drawing: string, height: number): Promise<HTMLCanvasElement | undefined> => {
  const image = new Image()
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(drawing)}`
  await image.decode()
  const sharpness = sharpnessOf(LAID_OUT_WIDTH, height)
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(LAID_OUT_WIDTH * sharpness)
  canvas.height = Math.round(height * sharpness)
  const drawn = canvas.getContext("2d") ?? undefined
  drawn?.drawImage(image, 0, 0, canvas.width, canvas.height)
  return drawn === undefined ? undefined : canvas
}

const fileOf = (canvas: HTMLCanvasElement): Promise<Blob | undefined> => new Promise((resolve) => canvas.toBlob((blob) => resolve(blob ?? undefined), IMAGE_TYPE))

/**
 * An image of an element as it stands on screen, whole, however far it is
 * scrolled: laid out as wide as a phone and as tall as it comes to. It is
 * drawn of a copy, which `arranged` may take from what the image is not to
 * have; what is on screen is never touched. The browser draws the copy
 * itself, by the page's own styles, so that nothing of how a screen looks
 * is said twice.
 */
export const imageOf = async (element: HTMLElement, arranged: (copy: HTMLElement) => void): Promise<Result<DrawnImage, ImageFailure>> => {
  try {
    const copy = element.cloneNode(true) as HTMLElement
    arranged(copy)
    const frame = framed(element, copy)
    const height = heightOf(frame)
    const canvas = await dotsOf(drawingOf(frame, height), height)
    const file = canvas === undefined ? undefined : await fileOf(canvas)
    return file === undefined ? Err({ type: "undrawable", detail: "no canvas" }) : Ok({ type: IMAGE_TYPE, bytes: new Uint8Array(await file.arrayBuffer()) })
  } catch (cause) {
    return Err({ type: "undrawable", detail: String(cause) })
  }
}

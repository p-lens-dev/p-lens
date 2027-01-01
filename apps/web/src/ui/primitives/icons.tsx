import type { JSX } from "solid-js"

/**
 * The few icons the app draws, as strokes in the current text colour. Drawn
 * here rather than taken from a set, because a set brings hundreds to use six.
 */
const Icon = (props: { readonly children: JSX.Element; readonly label?: string | undefined }): JSX.Element => (
  <svg
    viewBox="0 0 24 24"
    width="24"
    height="24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    role={props.label === undefined ? undefined : "img"}
    aria-hidden={props.label === undefined ? "true" : undefined}
    aria-label={props.label}
  >
    {props.children}
  </svg>
)

export const HeartIcon = (props: { readonly filled: boolean }) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill={props.filled ? "currentColor" : "none"} stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true">
    <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
  </svg>
)

/**
 * The colour an icon is painted in, as classes naming one colour token:
 * its inside (`fill-verification`), drawn as a shape of its own beneath the
 * strokes, and its rim (`stroke-verification`), the outermost outline drawn
 * again over them, so that the icon is one shape in the colour and what
 * is drawn inside it — a tick, a cross, the lines between fingers — stays
 * as it is.
 */
export interface Paint {
  readonly inside: string
  readonly rim: string
}

type Painted = { readonly paint?: Paint | undefined }

/** An icon's inside in the paint's colour, and nothing where it has none: always drawn, so that only its colour follows the paint. */
const Inside = (props: { readonly d: string } & Painted): JSX.Element => <path d={props.d} class={props.paint?.inside} stroke="none" />

/** An icon's outermost outline in the paint's colour, over the strokes it is drawn with, and nothing where it has none. */
const Rim = (props: { readonly d: string } & Painted): JSX.Element => <path d={props.d} class={props.paint?.rim} stroke="none" />

const SHIELD = "M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"

/** Verified: a shield with a tick. */
export const ShieldIcon = (props: Painted) => (
  <Icon>
    <Inside d={SHIELD} paint={props.paint} />
    <path d={SHIELD} />
    <Rim d={SHIELD} paint={props.paint} />
    <path d="M9 12l2 2 4-4" />
  </Icon>
)

/** Refuted: a shield with a cross. */
export const ShieldOffIcon = (props: Painted) => (
  <Icon>
    <Inside d={SHIELD} paint={props.paint} />
    <path d={SHIELD} />
    <Rim d={SHIELD} paint={props.paint} />
    <path d="M9.5 9.5l5 5M14.5 9.5l-5 5" />
  </Icon>
)

/** Refresh: an arrow come round to its start. */
export const RefreshIcon = () => (
  <Icon>
    <path d="M20 12a8 8 0 1 1-2.3-5.7" />
    <path d="M20 4v5h-5" />
  </Icon>
)

/** Offline: a cloud struck through from its top left, as a backslash is drawn. */
export const CloudOffIcon = () => (
  <Icon>
    <path d="M7 18a4 4 0 0 1-.6-7.95A6 6 0 0 1 17.6 9.1 4.5 4.5 0 0 1 17.5 18Z" />
    <path d="M4 4l16 16" />
  </Icon>
)

/** Something set right where it stands: a pencil over the sheet it writes on. */
export const EditIcon = (props: { readonly label: string }) => (
  <Icon label={props.label}>
    <path d="M11 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-6" />
    <path d="M17 3l4 4-9 9-4 1 1-4z" />
  </Icon>
)

/** Worked out from a machine's figures, or the odd-prize calculator: a calculator. */
export const CalculatorIcon = (props: { readonly label?: string }) => (
  <Icon label={props.label}>
    <rect x="5" y="3" width="14" height="18" rx="2" />
    <path d="M8.500 7h7" />
    <path d="M8.500 12h.010M12 12h.010M15.500 12h.010M8.500 16h.010M12 16h.010M15.500 16h.010" />
  </Icon>
)

/** Balls in hand, counted by the box: a box of them, heaped. */
export const BallsInHandIcon = () => (
  <Icon>
    <g stroke-width="1.75">
      <path d="M3.69 12.5A3.05 3.05 0 0 1 5.9 7.35A3.05 3.05 0 0 1 8.11 12.5" />
      <path d="M4.9 10.37A1 1 0 0 1 5.78 9.41" />
      <path d="M9.79 12.5A3.05 3.05 0 0 1 12 7.35A3.05 3.05 0 0 1 14.21 12.5" />
      <path d="M11 10.37A1 1 0 0 1 11.88 9.41" />
      <path d="M15.89 12.5A3.05 3.05 0 0 1 18.1 7.35A3.05 3.05 0 0 1 20.31 12.5" />
      <path d="M17.1 10.37A1 1 0 0 1 17.98 9.41" />
      <path d="M12 5.12A3.05 3.05 0 0 1 5.9 5.12A3.05 3.05 0 0 1 12 5.12" />
      <path d="M7.95 5.09A1 1 0 0 1 8.83 4.13" />
      <path d="M18.1 5.12A3.05 3.05 0 0 1 12 5.12A3.05 3.05 0 0 1 18.1 5.12" />
      <path d="M14.05 5.09A1 1 0 0 1 14.93 4.13" />
      <path d="M2.8 12.5h18.4a.8.8 0 0 1 .8.8v1.4a.8.8 0 0 1-.8.8H2.8a.8.8 0 0 1-.8-.8v-1.4a.8.8 0 0 1 .8-.8z" />
      <path d="M3.4 15.5l.7 5a1.4 1.4 0 0 0 1.4 1.2h13a1.4 1.4 0 0 0 1.4-1.2l.7-5" />
      <path d="M9.8 18.6h4.4" />
    </g>
  </Icon>
)

/** Medals in hand, counted by the box: a box of them, standing on edge. */
export const MedalsInHandIcon = () => (
  <Icon>
    <g stroke-width="1.75">
      <path d="M3.83 12.5A5.5 2.8 -56 0 1 9.36 3.38A5.5 2.8 -56 0 1 6.71 12.5" />
      <path d="M12.18 4.93A5.5 2.8 -56 0 1 10.25 12.5" />
      <path d="M10.28 3.64L12.18 4.93" />
      <path d="M11.95 4.77A5.5 2.8 -46 0 1 16.27 6.29A5.5 2.8 -46 0 1 10.64 12.5" />
      <path d="M17.48 5.94A5.5 2.8 -46 0 1 14.97 12.5" />
      <path d="M15.82 4.34L17.48 5.94" />
      <path d="M17.5 5.96A5.2 2.6 -32 0 1 20.82 7.98A5.2 2.6 -32 0 1 15.57 12.5" />
      <path d="M21.93 8.49A5.2 2.6 -32 0 1 20.18 12.5" />
      <path d="M20.71 6.54L21.93 8.49" />
      <path d="M2.8 12.5h18.4a.8.8 0 0 1 .8.8v1.4a.8.8 0 0 1-.8.8H2.8a.8.8 0 0 1-.8-.8v-1.4a.8.8 0 0 1 .8-.8z" />
      <path d="M3.4 15.5l.7 5a1.4 1.4 0 0 0 1.4 1.2h13a1.4 1.4 0 0 0 1.4-1.2l.7-5" />
      <path d="M9.8 18.6h4.4" />
    </g>
  </Icon>
)

/** Sampled by running it on the device: a computer. */
export const ComputerIcon = (props: { readonly label?: string }) => (
  <Icon label={props.label}>
    <rect x="3" y="4" width="18" height="12" rx="2" />
    <path d="M12 16v4M8 20h8" />
  </Icon>
)

/** Figures typed in by hand: a fist laid sideways, its knuckles leading. */
export const FistIcon = (props: { readonly label?: string }) => (
  <Icon label={props.label}>
    <path d="M2.500 8.500H7V8a3 3 0 0 1 3-3h6.500a1.750 1.750 0 0 1 0 3.500a1.750 1.750 0 0 1 0 3.500a1.750 1.750 0 0 1 0 3.500a1.750 1.750 0 0 1 0 3.500H10a3 3 0 0 1-3-3v-.500H2.500" />
    <path d="M16.500 8.500H13M16.500 12H13M16.500 15.500H13" />
  </Icon>
)

/** The outermost outline of a raised hand, as one closed shape. */
const HAND_RAISED = "M8 16V5a1.5 1.5 0 0 1 3 0V4a1.5 1.5 0 0 1 3 0V5.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-.5a6 6 0 0 1-5-2.7L3 15.5a1.5 1.5 0 0 1 2.5-1.6z"

/** Adopted: a raised hand. */
export const HandIcon = (props: Painted) => (
  <Icon>
    <Inside d={HAND_RAISED} paint={props.paint} />
    <path d="M8 13V5a1.5 1.5 0 0 1 3 0v6M11 11V4a1.5 1.5 0 0 1 3 0v7M14 11V5.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-.5a6 6 0 0 1-5-2.7L3 15.5a1.5 1.5 0 0 1 2.5-1.6L8 16" />
    <Rim d={HAND_RAISED} paint={props.paint} />
  </Icon>
)

/** Chosen by the ranking: a medal. */
export const MedalIcon = () => (
  <Icon>
    <circle cx="12" cy="15" r="5" />
    <path d="M9 3l3 7 3-7M7 3h10" />
  </Icon>
)

/** Chosen as the one between the others: a point in the middle of a line's two ends. */
export const MiddleIcon = () => (
  <Icon>
    <path d="M3 7v10M21 7v10M3 12h5M16 12h5" />
    <circle cx="12" cy="12" r="4" fill="currentColor" />
  </Icon>
)

/** Chosen by hand: a pointer. */
export const PointerIcon = () => (
  <Icon>
    <path d="M6 3l12 9-5 1 3 6-2 1-3-6-4 3z" />
  </Icon>
)

export const QuestionIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.5 9a2.5 2.5 0 0 1 4.9.7c0 1.7-2.4 2.3-2.4 3.8M12 17h.01" />
  </Icon>
)

export const InfoIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5M12 8h.01" />
  </Icon>
)

export const LiveIcon = () => (
  <Icon>
    <path d="M7 4.5v15l12-7.5z" />
  </Icon>
)

export const SettingsIcon = () => (
  <Icon>
    <path d="M19.42 10.37 L21.92 10.75 L21.92 13.25 L19.42 13.63 L18.40 16.10 L19.90 18.13 L18.13 19.90 L16.10 18.40 L13.63 19.42 L13.25 21.92 L10.75 21.92 L10.37 19.42 L7.90 18.40 L5.87 19.90 L4.10 18.13 L5.60 16.10 L4.58 13.63 L2.08 13.25 L2.08 10.75 L4.58 10.37 L5.60 7.90 L4.10 5.87 L5.87 4.10 L7.90 5.60 L10.37 4.58 L10.75 2.08 L13.25 2.08 L13.63 4.58 L16.10 5.60 L18.13 4.10 L19.90 5.87 L18.40 7.90 Z" />
    <circle cx="12" cy="12" r="3" />
  </Icon>
)

/** Being told of something by a notification: a bell, its clapper below its rim. */
export const BellIcon = () => (
  <Icon>
    <path d="M6 17 V11 A6 6 0 0 1 18 11 V17 L20 19 H4 Z" />
    <path d="M10 21.5 H14" />
  </Icon>
)

/** Something set finer than the fields beside it show: three sliders, each with its knob somewhere else. */
export const SlidersIcon = () => (
  <Icon>
    <path d="M4 6h3M11 6h9M4 12h9M17 12h3M4 18h2M10 18h10" />
    <circle cx="9" cy="6" r="2" />
    <circle cx="15" cy="12" r="2" />
    <circle cx="8" cy="18" r="2" />
  </Icon>
)

/** A pachislot machine's AT, as its two letters side by side. */
export const AtIcon = () => (
  <Icon>
    <path d="M2.5 18 L6.5 6 L10.5 18 M4 14 H9 M13 6 H21.5 M17.25 6 V18" />
  </Icon>
)

/** Something aimed at: a mark at the middle of rings. */
export const AimIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="7" />
    <path d="M12 2v5M12 17v5M2 12h5M17 12h5" />
    <circle cx="12" cy="12" r="1" />
  </Icon>
)

/** What is saved at the parlors: a safe, its dial and its handle apart. In finer strokes than the rest, having more to show in the same box. */
export const SavingsIcon = () => (
  <Icon>
    <g stroke-width="1.75">
      <path d="M5.5 19.5v2M18.5 19.5v2" />
      <path d="M15.5 9v4" />
      <rect x="2" y="2.5" width="20" height="17" rx="2" />
      <rect x="5.2" y="5.7" width="13.6" height="10.6" rx="1" />
      <circle cx="10" cy="11" r="2.2" />
    </g>
  </Icon>
)

/** Two pachinko balls, each with its light. */
export const BallsIcon = () => (
  <Icon>
    <g stroke-width="1.75">
      <path d="M5.36 15.49A2.9 2.9 0 0 1 7.85 12.88" />
      <path d="M10.81 17.11A2.9 2.9 0 0 1 9.79 18.21" />
      <path d="M12.86 8A2.9 2.9 0 0 1 15.34 5.38" />
      <path d="M18.31 9.61A2.9 2.9 0 0 1 17.28 10.71" />
      <circle cx="8.25" cy="15.75" r="5.3" />
      <circle cx="15.75" cy="8.25" r="5.3" />
    </g>
  </Icon>
)

/** Medals as they fall: two leaning, one lying. */
export const MedalsIcon = () => (
  <Icon>
    <g stroke-width="1.75">
      <path d="M10.21 5.29A6.87 3.57 -53 0 1 1.94 16.26A6.87 3.57 -53 0 1 10.21 5.29" />
      <path d="M12.36 6.91A6.87 3.57 -53 0 1 11.08 14.55A6.87 3.57 -53 0 1 4.09 17.89" />
      <path d="M10.21 5.29L12.36 6.91" />
      <path d="M1.94 16.26L4.09 17.89" />
      <path d="M11.95 6.59A6.87 3.57 -42 0 1 16.56 9.42A6.87 3.57 -42 0 1 9.32 16.44" />
      <path d="M17.99 8.77A6.87 3.57 -42 0 1 15.27 16.02A6.87 3.57 -42 0 1 7.78 17.96" />
      <path d="M16.18 6.76L17.99 8.77" />
      <path d="M7.54 17.7L7.78 17.96" />
      <path d="M18.5 10.72A6.87 2.94 0 0 1 14.86 16.37" />
      <path d="M22.95 16.17A6.87 2.94 0 0 1 11.45 18.35" />
      <path d="M22.95 13.47L22.95 16.17" />
    </g>
  </Icon>
)

/** The mark a new driver puts on a car. */
export const BeginnerIcon = () => (
  <Icon>
    <g stroke-width="1.75">
      <path d="M12 7.9L7.15 3.3a1 1 0 0 0-1.65.7V14.4a2 2 0 0 0 .7 1.5L12 21l5.8-5.1a2 2 0 0 0 .7-1.5V4a1 1 0 0 0-1.65-.7z" />
      <path d="M12 7.9V21" />
    </g>
  </Icon>
)

export const TalliesIcon = () => (
  <Icon>
    <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
  </Icon>
)

export const ActivityIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </Icon>
)

export const FileIcon = () => (
  <Icon>
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
    <path d="M14 3v5h5M9 13h6M9 17h6" />
  </Icon>
)

export const PlusIcon = () => (
  <Icon>
    <path d="M12 5v14M5 12h14" />
  </Icon>
)

/** An i with no ring, as tall as the plus, to stand in its place inside the same round button. */
export const InfoMarkIcon = () => (
  <Icon>
    <path d="M12 10.5V19M12 5.5h.01" />
  </Icon>
)

/** Something added to a list: a plus in a ring, drawn as the question mark's ring is, so the two stand alike side by side. */
export const CirclePlusIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 8v8M8 12h8" />
  </Icon>
)

/** Draw again: a die, showing three. */
export const DiceIcon = () => (
  <Icon>
    <rect x="3" y="3" width="18" height="18" rx="4" stroke-width="2.5" />
    <path d="M8 8h.01M12 12h.01M16 16h.01" stroke-width="3.5" />
  </Icon>
)

/** Change places: an arrow up beside an arrow down, between the two rows that swap. */
export const SwapIcon = () => (
  <Icon>
    <path d="M8 19V5" />
    <path d="M4 9l4-4l4 4" />
    <path d="M16 5v14" />
    <path d="M12 15l4 4l4-4" />
  </Icon>
)

const CROWN = "M3 16l1.5-11 5 5L12 3l2.5 7 5-5L21 16z"

/** The crown's inside, set 1.5 in from its outline and wound the other way, so that the outline is filled thick inward and no wider. */
const CROWN_HOLE = "M19.28 14.5 18.42 8.2 13.88 12.74 12 7.46 10.12 12.74 5.58 8.2 4.72 14.5z"

/** A crown in a thick outline over a line: the best a play can stand above its border. */
export const CrownIcon = () => (
  <Icon>
    <path d={CROWN} />
    <path d={`${CROWN}${CROWN_HOLE}`} fill="currentColor" fill-rule="evenodd" stroke="none" />
    <path d="M3.25 21h17.5" stroke-width="2.5" />
  </Icon>
)

/** Far above, as few play without bringing their border down: a magician's six-pointed star, drawn as two triangles in outline, one upside down over the other, as tall as the icon's box allows. */
export const HexagramIcon = () => (
  <Icon>
    <path d="M12 1.25l9.31 16.125H2.69z" />
    <path d="M12 22.75L2.69 6.625h18.62z" />
  </Icon>
)

const FIVE_POINTED_STAR = "M12 2.5l2.9 6.2 6.6.7-5 4.5 1.4 6.6L12 17.2l-5.9 3.3 1.4-6.6-5-4.5 6.6-.7z"

/** Well above: a five-pointed star, filled, as a play far above its border wears. */
export const StarIcon = () => (
  <Icon>
    <path d={FIVE_POINTED_STAR} fill="currentColor" stroke="none" />
  </Icon>
)

/** The star's inside, set 1.5 in from its outline and wound the other way, so that the outline is filled thick inward and no wider. */
const FIVE_POINTED_STAR_HOLE = "M10.1 10.1 6.01 10.54 9.15 13.36 8.25 17.58 12 15.48 15.75 17.58 14.85 13.36 17.99 10.54 13.9 10.1 12 6.04z"

/** Further above: the same five-pointed star in a thick outline. */
export const StarOutlineIcon = () => (
  <Icon>
    <path d={FIVE_POINTED_STAR} />
    <path d={`${FIVE_POINTED_STAR}${FIVE_POINTED_STAR_HOLE}`} fill="currentColor" fill-rule="evenodd" stroke="none" />
  </Icon>
)

/** Above: a triangle pointing up, as a play above its border wears. */
export const TriangleUpIcon = () => (
  <Icon>
    <path d="M12 5.5l8 13H4z" fill="currentColor" stroke="none" />
  </Icon>
)

/** A triangle pointing down as wide as the one pointing up, set so many across from the left of a box of the icons' height. */
const triangleDownAt = (across: number): string => `M${4 + across * 18} 5.5h16l-8 13z`

/** Below, and how far: one to four triangles pointing down side by side, as a play below its border wears; as tall as any icon and as wide as they need. */
export const TrianglesDownIcon = (props: { readonly count: 1 | 2 | 3 | 4 }) => (
  <svg viewBox={`0 0 ${6 + props.count * 18} 24`} width={6 + props.count * 18} height="24" fill="currentColor" aria-hidden="true">
    <path d={Array.from({ length: props.count }, (_, across) => triangleDownAt(across)).join("")} />
  </svg>
)

/** Drag me: six dots in two columns, on what is pulled to fold a part of the screen away and back. */
export const GripIcon = () => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" stroke="none" aria-hidden="true">
    <circle cx="9" cy="6" r="1.6" />
    <circle cx="15" cy="6" r="1.6" />
    <circle cx="9" cy="12" r="1.6" />
    <circle cx="15" cy="12" r="1.6" />
    <circle cx="9" cy="18" r="1.6" />
    <circle cx="15" cy="18" r="1.6" />
  </svg>
)

/** Change: an arrow head pointing down, at what opens a list to choose again from. */
export const ChevronDownIcon = () => (
  <Icon>
    <path d="M6 9l6 6 6-6" />
  </Icon>
)

/** Further in: an arrow head pointing right, at the end of a row pressed to go deeper. */
export const ChevronRightIcon = () => (
  <Icon>
    <path d="M9 6l6 6-6 6" />
  </Icon>
)

/** More this way: an arrow head pointing left, at the start of a strip scrolled past what it holds there. */
export const MoreBeforeIcon = () => (
  <Icon>
    <path d="M15 6l-6 6 6 6" />
  </Icon>
)

/** More this way: an arrow head pointing right, at the end of a strip that holds more than it shows there. */
export const MoreAfterIcon = () => (
  <Icon>
    <path d="M9 6l6 6-6 6" />
  </Icon>
)

/** Open every row: two arrow heads pointing apart. */
export const UnfoldIcon = (props: { readonly label: string }) => (
  <Icon label={props.label}>
    <path d="M7 9l5-5 5 5M7 15l5 5 5-5" />
  </Icon>
)

/** Close every row: two arrow heads pointing together. */
export const FoldIcon = (props: { readonly label: string }) => (
  <Icon label={props.label}>
    <path d="M7 4l5 5 5-5M7 20l5-5 5 5" />
  </Icon>
)

export const BackIcon = (props: { readonly label: string }) => (
  <Icon label={props.label}>
    <path d="M15 18l-6-6 6-6" />
  </Icon>
)

/** The way back, urged on: the back chevron three times over, each as large as the one alone, drawn a little closer together. */
export const UrgedBackIcon = (props: { readonly label: string }) => (
  <svg viewBox="0 0 34 24" width="34" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label={props.label}>
    <path d="M13 18l-6-6 6-6M20 18l-6-6 6-6M27 18l-6-6 6-6" />
  </svg>
)

export const CloseIcon = (props: { readonly label: string }) => (
  <Icon label={props.label}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Icon>
)

/** Kept on the device: a tick over the tray it came down into. */
export const KeptOnDeviceIcon = () => (
  <Icon>
    <path d="M8 9l3 3 5-6" />
    <path d="M5 15v4h14v-4" />
  </Icon>
)

/** A newer version: an arrow up, out of a ring. */
export const NewVersionIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 16V8M8.5 11.5L12 8l3.5 3.5" />
  </Icon>
)

/** A collision: a burst, filled so that it reads small, a mark of alarm cut out of it. */
export const CollisionIcon = () => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" fill-rule="evenodd" aria-hidden="true">
    <path d="M12.0 0.4L14.1 5.8L17.9 4.4L17.4 8.2L23.2 8.4L18.6 11.9L21.0 14.6L17.5 15.6L19.5 20.9L14.1 18.2L11.7 22.0L9.6 18.2L4.4 21.0L6.4 15.5L2.9 14.3L5.4 11.7L1.1 8.0L6.8 7.9L6.5 3.9L10.1 5.7zM11 7.200h2l-.3 5.600h-1.400zM12 14.400a1.250 1.250 0 1 1 0 2.500a1.250 1.250 0 1 1 0-2.500z" />
  </svg>
)

/** Stopped: an octagon as a stop sign is, filled so that it reads small, a pause's two bars cut out of it. */
export const StoppedIcon = () => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" fill-rule="evenodd" aria-hidden="true">
    <path d="M7.9 2h8.200L22 7.900v8.200L16.100 22H7.900L2 16.100V7.900zM8.300 7.500h2.500v9H8.300zM13.200 7.500h2.500v9h-2.500z" />
  </svg>
)

/** Backup: a box with its lid on, kept. */
export const BackupIcon = () => (
  <Icon>
    <path d="M4 4h16v4H4z" />
    <path d="M6 8v11h12V8" />
    <path d="M10 12h4" />
  </Icon>
)

/** The books a device keeps: two standing side by side, a third leaning on them. */
export const BooksIcon = () => (
  <Icon>
    <path d="M5 4v16M9 4v16" />
    <path d="M5 4h4M5 20h4" />
    <path d="M13 6l5.500 13.500" />
    <path d="M13 6l2.800-1.100l5.500 13.500l-2.800 1.100" />
  </Icon>
)

/** A filter: a funnel, what is shown narrowed to what passes through — filled in while something is being held back by it. */
export const FilterIcon = (props: { readonly filled: boolean }) => (
  <Icon>
    <path d="M4 5h16l-6 8v5l-4 2v-7z" fill={props.filled ? "currentColor" : "none"} />
  </Icon>
)

/** A search: a magnifying glass. */
export const SearchIcon = () => (
  <Icon>
    <circle cx="11" cy="11" r="6" />
    <path d="m20 20-4.5-4.5" />
  </Icon>
)

/** A breakdown: a table of one thing by another, headings along the top and the side, nothing where they meet. */
export const BreakdownIcon = () => (
  <Icon>
    <g stroke-width="1.75">
      <path d="M8.5 8.5v-4.5a1.5 1.5 0 0 1 1.5-1.5h9.5a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2v-9.5a1.5 1.5 0 0 1 1.5-1.5z" />
      <path d="M8.5 8.5h13M8.5 8.5v13" />
      <path d="M15 8.5v13M8.5 15h13" />
    </g>
  </Icon>
)

/** Consolidated: books laid one on another, several as one. */
export const ConsolidatedIcon = () => (
  <Icon>
    <path d="M12 4l8 4l-8 4l-8-4z" />
    <path d="M4 12l8 4l8-4" />
    <path d="M4 16l8 4l8-4" />
  </Icon>
)

/** Export: an arrow up out of a tray, a file leaving the app. */
export const ExportIcon = () => (
  <Icon>
    <path d="M12 15V4" />
    <path d="M8 8l4-4l4 4" />
    <path d="M5 14v5h14v-5" />
  </Icon>
)

/** Import: an arrow down into a tray, a file coming into the app. */
export const ImportIcon = () => (
  <Icon>
    <path d="M12 4v11" />
    <path d="M8 11l4 4l4-4" />
    <path d="M5 14v5h14v-5" />
  </Icon>
)

/** Taken off the device for good: a bin, its lid lifted by the handle. */
export const TrashIcon = () => (
  <Icon>
    <path d="M4 7h16" />
    <path d="M9 7V4h6v3" />
    <path d="M6 7l1 13h10l1-13" />
    <path d="M10 11v5M14 11v5" />
  </Icon>
)

/**
 * Where a day is closed and the next begins: 〆, the mark a day's books are
 * closed with, in the two strokes type sets it in — a short stroke down
 * that turns into a long sweep up to the right, and the stroke that
 * crosses it — each with a brush's slight bow. Written in one looping
 * line it reads as an α at this size, and as nothing in particular.
 */
export const ClosingIcon = () => (
  <Icon>
    <path d="M5 13.500c.3 2 .9 4 1.800 6C10 14 14.500 8 20 3.500M7.500 8c4.200 2.200 8.300 5.200 12 9.500" />
  </Icon>
)

/** People a thing is shared with: one nearer, one behind their shoulder. */
export const PeopleIcon = () => (
  <Icon>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.500 20c.5-4 3-6 6.500-6s6 2 6.500 6" />
    <path d="M15.500 4.800a3.500 3.500 0 0 1 0 6.400" />
    <path d="M17.500 14.300c2.300.7 3.700 2.600 4 5.700" />
  </Icon>
)

/** A huddle: two people side by side, as tall as each other, hand in hand. */
export const HuddleIcon = () => (
  <Icon>
    <circle cx="6.500" cy="6" r="2.500" />
    <circle cx="17.500" cy="6" r="2.500" />
    <path d="M3 21v-7a3.500 3.500 0 0 1 7 0v7" />
    <path d="M14 21v-7a3.500 3.500 0 0 1 7 0v7" />
    <path d="M10 15.500h4" />
  </Icon>
)

export const PaletteIcon = () => (
  <Icon>
    <path d="M12 3a9 9 0 1 0 0 18c1 0 1.5-.8 1.5-1.5 0-.9-.7-1.3-.7-2.2 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4c0-4.7-4-8.5-9-8.5z" />
    <circle cx="7.5" cy="11" r="1" />
    <circle cx="10" cy="7" r="1" />
    <circle cx="15" cy="7" r="1" />
  </Icon>
)

/** A notepad held by its spiral at the top: who runs this copy, and how to reach them. */
export const NotepadIcon = () => (
  <Icon>
    <rect x="5" y="5" width="14" height="16" rx="2" />
    <path d="M9 3v4M12 3v4M15 3v4" />
    <path d="M9 12h6M9 16h4" />
  </Icon>
)

/** A banknote, its figure in a round and a mark at either end: the cash put into a play. */
export const BanknoteIcon = () => (
  <Icon>
    <rect x="2.5" y="6" width="19" height="12" rx="2" />
    <circle cx="12" cy="12" r="2.6" />
    <path d="M6 12h.01M18 12h.01" />
  </Icon>
)

/** A balance: the rate tokens are weighed against yen at. */
export const ScaleIcon = () => (
  <Icon>
    <path d="M12 3v18M7 21h10M4 7h16" />
    <path d="M7 7l-3 7a3 3 0 0 0 6 0z" />
    <path d="M17 7l-3 7a3 3 0 0 0 6 0z" />
  </Icon>
)

/** Leaves the app: an arrow out of the corner of a box. */
export const ExternalLinkIcon = () => (
  <Icon>
    <path d="M14 4h6v6" />
    <path d="M20 4l-9 9" />
    <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
  </Icon>
)

/** A domino mask: what a mummer plays behind, the eyes left open. */
export const MaskIcon = () => (
  <Icon>
    <path d="M2.500 8.500c3-1.500 6.500-1.500 9.500.500 3-2 6.500-2 9.500-.500 0 5-2 8.500-5 8.500-2 0-3.500-1.500-4.500-3-1 1.500-2.500 3-4.500 3-3 0-5-3.500-5-8.500z" />
    <path d="M5 11.800c1.300-1.600 3.500-1.600 4.800.200-1.300 1.300-3.500 1.300-4.800-.200z" />
    <path d="M19 11.800c-1.300-1.600-3.500-1.600-4.800.200 1.300 1.300 3.500 1.300 4.800-.200z" />
  </Icon>
)

/** Where something is posted: a pillar box, its mouth and its door. */
export const PostboxIcon = () => (
  <Icon>
    <path d="M6 20V8a6 6 0 0 1 12 0v12" />
    <path d="M4 20h16" />
    <path d="M9 9h6" />
    <path d="M9.500 13h5v4h-5z" />
  </Icon>
)

/** Sent on its way to someone: a paper plane. */
export const SendIcon = (props: { readonly label?: string }) => (
  <Icon label={props.label}>
    <path d="M21 3L10 14" />
    <path d="M21 3l-7 18l-4-7l-7-4z" />
  </Icon>
)

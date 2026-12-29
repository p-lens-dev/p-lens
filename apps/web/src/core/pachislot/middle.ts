/** What a hypothesis makes of a machine, as figures read at the same places of each it is set against. */
export type Outline = readonly number[]

const apart = (left: Outline, right: Outline): number => left.reduce((sum, figure, at) => sum + Math.abs(figure - (right[at] ?? figure)), 0)

/**
 * Which of several outlines lies in the middle: the one least far from all
 * the others together, the earlier where two are as near. One of them, and
 * never a mean of them: a mean is a figure nobody guessed. None of none.
 */
export const middleOf = (outlines: readonly Outline[]): number | undefined => {
  const distances = outlines.map((outline) => outlines.reduce((sum, other) => sum + apart(outline, other), 0))
  return distances.length === 0 ? undefined : distances.indexOf(Math.min(...distances))
}

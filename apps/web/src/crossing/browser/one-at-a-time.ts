/**
 * Work done by one page of the app at a time, over every page of it the
 * browser has open: another waits until it is done. Where the browser has
 * no such lock the work is done at once.
 */
export const oneAtATime =
  (name: string) =>
  <T>(work: () => Promise<T>): Promise<T> =>
    navigator.locks === undefined ? work() : (navigator.locks.request(name, work) as Promise<T>)

import readingModelAddress from "@p-lens/parlor-linker/model.bin?url"

/** The model a parlor's name is read by, as the build put it beside the app; none where it could not be had, offline before it ever was. */
export const readingModelFrom = (request: (address: string) => Promise<Response>) => async (): Promise<Uint8Array | undefined> => {
  try {
    const response = await request(readingModelAddress)
    return response.ok ? new Uint8Array(await response.arrayBuffer()) : undefined
  } catch {
    return undefined
  }
}

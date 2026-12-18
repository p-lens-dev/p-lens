/** What a build was given under a name; one left empty, as `.env.example` leaves every one, is one left out. */
export const given = (value: string | undefined): string | undefined => (value === undefined || value.trim() === "" ? undefined : value.trim())

/** An address a build was given, whole, as pages and files are named under it; one that is no address is one left out, so that nothing finds it out as a screen is drawn. */
export const givenAddress = (value: string | undefined): string | undefined => ((address) => (address !== undefined && /^https?:\/\//.test(address) && URL.canParse(address) ? address : undefined))(given(value))

/**
 * スペックラボ, the spec lab: where a spec is made. A 継続率 as a maker
 * publishes it is worked back, on the device, to the chance it comes of:
 * beside the chance's own field as a formula is made (`WorkBackTool`), and
 * at a formula already there (`SpecLabView`), whose machine is moved beside
 * what the formula comes to and made a new formula of. It changes no
 * formula. The whole of it is here — its core, its use cases, its worker and
 * its screens — and the app reaches it only through this index: the services
 * name it (`SpecLab`), the composition starts it (`createSpecLabClient`, and
 * its worker by URL), and the screens show it. Its engine is a wasm of its
 * own, `@p-lens/pachinko-lab`, fetched the first time something is asked.
 */
export type { SpecLab } from "./port/spec-lab"
export { createSpecLabClient } from "./client/client"
export { SpecLabView } from "./ui/SpecLabView"
export { WorkBackTool, type Unfinished } from "./ui/WorkBackTool"

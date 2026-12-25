// The glue wasm-bindgen generates for crates/pachinko-lab-wasm, written here by
// scripts/build-pachinko.sh. Each call takes and returns JSON text in the
// shapes of @p-lens/contracts.
export default function init(module?: { module_or_path?: URL | string | BufferSource | WebAssembly.Module }): Promise<unknown>
export function initSync(module: { module: BufferSource | WebAssembly.Module }): unknown
export function layOut(request: string): string
export function workBack(request: string): string

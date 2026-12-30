//! The pachinko engine's calls, as JavaScript makes them.

use wasm_bindgen::prelude::wasm_bindgen;

use crate::{api, sunk};

#[wasm_bindgen]
pub fn normalize(request: &str) -> String {
    api::normalize(request)
}

#[wasm_bindgen]
pub fn analyze(request: &str) -> String {
    api::analyze(request)
}

#[wasm_bindgen]
pub fn follow(request: &str) -> String {
    api::follow(request)
}

#[wasm_bindgen(js_name = simulateChunk)]
pub fn simulate_chunk(request: &str) -> String {
    api::simulate_chunk(request)
}

#[wasm_bindgen(js_name = estimateChunk)]
pub fn estimate_chunk(request: &str) -> String {
    api::estimate_chunk(request)
}

#[wasm_bindgen(js_name = hyenaHuntChunk)]
pub fn hyena_hunt_chunk(request: &str) -> String {
    api::hyena_hunt_chunk(request)
}

#[wasm_bindgen(js_name = inferenceChunk)]
pub fn inference_chunk(request: &str) -> String {
    api::inference_chunk(request)
}

#[wasm_bindgen(js_name = hyenaHuntTable)]
pub fn hyena_hunt_table(request: &str) -> String {
    api::hyena_hunt_table(request)
}

#[wasm_bindgen(js_name = sunkChunk)]
pub fn sunk_chunk(request: &str) -> String {
    sunk::sunk_chunk(request)
}

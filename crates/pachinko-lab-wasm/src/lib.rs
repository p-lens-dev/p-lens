//! The JavaScript boundary of スペックラボ: two coarse calls in the
//! engine's own shapes, as a wasm apart from the engine's, fetched when the
//! lab is opened and by nobody else.

pub mod api;

use wasm_bindgen::prelude::wasm_bindgen;

#[wasm_bindgen(js_name = layOut)]
pub fn lay_out(request: &str) -> String {
    api::lay_out(request)
}

#[wasm_bindgen(js_name = workBack)]
pub fn work_back(request: &str) -> String {
    api::work_back(request)
}

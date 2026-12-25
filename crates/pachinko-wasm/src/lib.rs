//! The JavaScript boundary of the pachinko engine: a few coarse calls, JSON
//! text in and out, every failure an `{ ok: false, error }` envelope. No
//! domain logic lives here.

pub mod api;
#[cfg(feature = "calls")]
mod calls;
pub mod convert;
pub mod dto;
pub mod sunk;

//! The engine as a WebAssembly module: three exports over `api::call`, and
//! the only unsafe code of the port (README rule 11).
//!
//! The host writes a request (UTF-8 JSON) into memory it got from `alloc`,
//! calls `call(ptr, len)`, and receives the response's address and length
//! packed in one `u64` (`address << 32 | length`). It reads the response and
//! gives both buffers back with `dealloc(ptr, len)`.

#![allow(
    unsafe_code,
    reason = "rule 11: this crate is the module's memory exports, which need no_mangle and raw pointers"
)]

use calibra_math_engine::api;

/// A buffer of `len` bytes for the host to write a request into.
#[unsafe(no_mangle)]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    Box::into_raw(vec![0u8; len].into_boxed_slice()).cast::<u8>()
}

/// Frees a buffer of `len` bytes that `alloc` or `call` returned.
///
/// # Safety
///
/// `ptr` and `len` must be those of a buffer this module handed out and that
/// has not been freed.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn dealloc(ptr: *mut u8, len: usize) {
    // SAFETY: the caller hands back a boxed slice of exactly `len` bytes that
    // `alloc` or `call` leaked, once.
    drop(unsafe { Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr, len)) });
}

/// Runs the request in `ptr[..len]`; returns the response buffer packed as
/// `address << 32 | length`, or 0 when it does not fit 32 bits (never on
/// wasm32, whose addresses are 32-bit).
///
/// # Safety
///
/// `ptr[..len]` must be readable memory the host wrote the request into.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn call(ptr: *const u8, len: usize) -> u64 {
    // SAFETY: the caller guarantees `len` readable bytes at `ptr`.
    let request = unsafe { std::slice::from_raw_parts(ptr, len) };
    let response = match std::str::from_utf8(request) {
        Ok(text) => api::call(text),
        Err(_) => r#"{"protocolError":"the request is not UTF-8"}"#.to_owned(),
    };
    let bytes = response.into_bytes().into_boxed_slice();
    let length = bytes.len();
    let address = Box::into_raw(bytes).cast::<u8>().expose_provenance();
    match (u32::try_from(address), u32::try_from(length)) {
        (Ok(address), Ok(length)) => (u64::from(address) << 32) | u64::from(length),
        _ => 0,
    }
}

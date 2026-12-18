//! The engine as a WebAssembly module: four functions over `api::call` and the
//! module's memory, and the only unsafe code of the port (README rule 11).
//!
//! # The binary interface
//!
//! The module has no imports. It exports `memory` and:
//!
//! | export                  | returns | what it does                                                  |
//! | ----------------------- | ------- | ------------------------------------------------------------- |
//! | `alloc(len)`            | pointer | a zeroed buffer of `len` bytes, or 0 when memory is exhausted |
//! | `dealloc(ptr, len)`     | 1 or 0  | frees a buffer; 0 when `(ptr, len)` is not a live buffer      |
//! | `call(ptr, len)`        | packed  | runs the request in `ptr[..len]`                              |
//! | `version()`             | packed  | the engine and protocol version, as JSON text                 |
//!
//! A *packed* result is a `u64`: `address << 32 | length` of a response
//! buffer, or 0 when there is no response (a refused call, or memory
//! exhausted). A response is never empty, so its address is never 0.
//!
//! # Ownership
//!
//! Every buffer the module hands out (`alloc`, and the response of `call` and
//! `version`) belongs to the host until the host gives it back to `dealloc`
//! with the same address and length. The module keeps the set of live buffers,
//! so a host that gets it wrong cannot corrupt the allocator:
//!
//! - `call` reads only inside one live buffer; any other `(ptr, len)` is
//!   refused with 0 and nothing is read;
//! - `dealloc` frees only a live buffer, with exactly its length; a second
//!   free, a wrong length or a pointer the module never returned is refused
//!   with 0 and nothing is freed;
//! - a length of 0 names no memory: `alloc(0)` returns a non-null address that
//!   needs no `dealloc`, and `call(_, 0)` runs the empty request.
//!
//! The one thing the module cannot check is that the host does not write into
//! a buffer while `call` is running; a WebAssembly instance is single-threaded,
//! so a host that has no shared memory has no way to.
//!
//! A request that is not UTF-8 is answered with a protocol error, like any
//! other malformed request. The build aborts on a panic (`panic = "abort"`),
//! which is a trap in the host: the engine has no panic path of its own, but a
//! host that sees a trap must discard the instance, since the memory is then in
//! an unknown state.

#![allow(
    unsafe_code,
    reason = "rule 11: this crate is the module's memory exports, which need no_mangle, raw pointers and the allocator"
)]

use std::alloc::{Layout, alloc_zeroed, dealloc as free_memory};
use std::cell::RefCell;
use std::collections::BTreeMap;
use std::ptr::NonNull;

use calibra_math_engine::{REFERENCE_ENGINE_VERSION, api};

/// The version of the wire protocol (README, "Wire protocol") this module
/// speaks. A host checks it against the one it was written for.
pub const PROTOCOL_VERSION: u32 = 1;

const NOT_UTF8: &str = r#"{"protocolError":"the request is not UTF-8"}"#;

thread_local! {
    /// Address and length of every buffer handed out and not yet given back.
    static LIVE: RefCell<BTreeMap<usize, usize>> = const { RefCell::new(BTreeMap::new()) };
}

fn with_live<T>(body: impl FnOnce(&mut BTreeMap<usize, usize>) -> T) -> Option<T> {
    LIVE.try_with(|live| live.try_borrow_mut().ok().map(|mut map| body(&mut map)))
        .ok()
        .flatten()
}

/// A zeroed buffer of `len` bytes, registered as live; `None` when the memory
/// cannot be had (the allocator reports it; nothing aborts).
fn allocate(len: usize) -> Option<NonNull<u8>> {
    if len == 0 {
        return Some(NonNull::dangling());
    }
    let layout = Layout::from_size_align(len, 1).ok()?;
    // SAFETY: `layout` has a non-zero size.
    let raw = unsafe { alloc_zeroed(layout) };
    let pointer = NonNull::new(raw)?;
    let registered = with_live(|live| live.insert(pointer.as_ptr().expose_provenance(), len));
    if registered.is_none() {
        // SAFETY: `raw` was just allocated with `layout` and nothing else holds it.
        unsafe { free_memory(raw, layout) };
        return None;
    }
    Some(pointer)
}

/// Frees the live buffer of exactly `len` bytes at `address`; `false` and
/// nothing freed for anything else.
fn release(address: usize, len: usize) -> bool {
    if len == 0 {
        return true;
    }
    let live = with_live(|live| {
        if live.get(&address) == Some(&len) {
            live.remove(&address);
            true
        } else {
            false
        }
    });
    if live != Some(true) {
        return false;
    }
    let Ok(layout) = Layout::from_size_align(len, 1) else {
        return false;
    };
    // SAFETY: the entry (`address`, `len`) exists only for a buffer `allocate`
    // obtained from the allocator with exactly this layout, and it has just been
    // removed, so this is the only free of it.
    unsafe { free_memory(std::ptr::with_exposed_provenance_mut::<u8>(address), layout) };
    true
}

/// Whether `[address, address + len)` lies inside one live buffer.
fn inside_live_buffer(address: usize, len: usize) -> bool {
    with_live(|live| {
        live.range(..=address)
            .next_back()
            .is_some_and(|(&start, &size)| {
                match (address.checked_add(len), start.checked_add(size)) {
                    (Some(end), Some(stop)) => end <= stop,
                    _ => false,
                }
            })
    })
    .unwrap_or(false)
}

/// Runs `body` on the bytes `[address, address + len)` when they lie inside a
/// live buffer; `None`, and `body` not run, otherwise.
fn with_bytes<T>(address: usize, len: usize, body: impl FnOnce(&[u8]) -> T) -> Option<T> {
    if len == 0 {
        return Some(body(&[]));
    }
    if !inside_live_buffer(address, len) {
        return None;
    }
    // SAFETY: the range lies inside a buffer `allocate` made and `release` has
    // not freed, so it is `len` initialised bytes (zeroed at allocation, written
    // by the host since) of one allocation. The slice lives only for `body`, no
    // `&mut` to these bytes exists in this module, and the host cannot write to
    // them while the module runs (single-threaded instance).
    let bytes = unsafe {
        std::slice::from_raw_parts(std::ptr::with_exposed_provenance::<u8>(address), len)
    };
    Some(body(bytes))
}

/// Copies `bytes` into a new live buffer; its address and length.
fn publish(bytes: &[u8]) -> Option<(usize, usize)> {
    let pointer = allocate(bytes.len())?;
    // SAFETY: `pointer` is a fresh buffer of `bytes.len()` bytes (dangling only
    // when that is 0, which copies nothing), so the two ranges are valid for
    // `bytes.len()` bytes and cannot overlap.
    unsafe { std::ptr::copy_nonoverlapping(bytes.as_ptr(), pointer.as_ptr(), bytes.len()) };
    Some((pointer.as_ptr().expose_provenance(), bytes.len()))
}

/// The response of the request in `[address, address + len)`: where the
/// response buffer is, or `None` when the call is refused or memory is out.
fn respond(address: usize, len: usize) -> Option<(usize, usize)> {
    let response = with_bytes(address, len, |request| match std::str::from_utf8(request) {
        Ok(text) => api::call(text),
        Err(_) => NOT_UTF8.to_owned(),
    })?;
    publish(response.as_bytes())
}

/// The packed `address << 32 | length`; 0 when there is nothing to pack. An
/// address or length beyond 32 bits does not exist on wasm32, but is freed
/// rather than leaked if it ever shows up.
fn pack(buffer: Option<(usize, usize)>) -> u64 {
    let Some((address, len)) = buffer else {
        return 0;
    };
    match (u32::try_from(address), u32::try_from(len)) {
        (Ok(address), Ok(len)) => (u64::from(address) << 32) | u64::from(len),
        _ => {
            release(address, len);
            0
        }
    }
}

/// The text `version` answers: the engine's version, the reference version it
/// reproduces, the wire protocol version, and the areas built in (a build
/// without all three waves answers `pending` for the ops of the others).
fn version_text() -> String {
    let waves: Vec<&str> = [
        (cfg!(feature = "wave-formula"), "\"formula\""),
        (cfg!(feature = "wave-uncertainty"), "\"uncertainty\""),
        (cfg!(feature = "wave-model"), "\"model\""),
    ]
    .into_iter()
    .filter_map(|(built, name)| built.then_some(name))
    .collect();
    format!(
        r#"{{"engine":"{}","reference":"{}","protocol":{PROTOCOL_VERSION},"waves":[{}]}}"#,
        env!("CARGO_PKG_VERSION"),
        REFERENCE_ENGINE_VERSION,
        waves.join(",")
    )
}

/// A zeroed buffer of `len` bytes for the host to write a request into, or 0
/// when the memory cannot be had. Free it with `dealloc`.
#[unsafe(no_mangle)]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    allocate(len).map_or(std::ptr::null_mut(), NonNull::as_ptr)
}

/// Frees the buffer of `len` bytes at `ptr` that `alloc`, `call` or `version`
/// returned. Answers 1 when it was freed and 0 when `(ptr, len)` is not a live
/// buffer: nothing is freed then.
#[unsafe(no_mangle)]
pub extern "C" fn dealloc(ptr: *mut u8, len: usize) -> u32 {
    u32::from(release(ptr.expose_provenance(), len))
}

/// Runs the request in `ptr[..len]`; the response buffer, packed as
/// `address << 32 | length`, or 0 when `(ptr, len)` does not lie inside a live
/// buffer or memory is out. The host frees the response with `dealloc`.
#[unsafe(no_mangle)]
pub extern "C" fn call(ptr: *const u8, len: usize) -> u64 {
    pack(respond(ptr.expose_provenance(), len))
}

/// The engine and protocol version as JSON text, in a buffer to free with
/// `dealloc`, packed like a response.
#[unsafe(no_mangle)]
pub extern "C" fn version() -> u64 {
    pack(publish(version_text().as_bytes()))
}

#[cfg(test)]
#[allow(
    clippy::arithmetic_side_effects,
    reason = "tests offset small addresses by one on purpose"
)]
mod tests {
    use super::*;

    fn text_at(buffer: Option<(usize, usize)>) -> String {
        let (address, len) = buffer.unwrap();
        let text = with_bytes(address, len, |bytes| {
            String::from_utf8(bytes.to_vec()).unwrap()
        })
        .unwrap();
        assert!(release(address, len));
        text
    }

    fn write_request(bytes: &[u8]) -> (usize, usize) {
        let pointer = allocate(bytes.len()).unwrap();
        // SAFETY: a fresh buffer of `bytes.len()` bytes.
        unsafe { std::ptr::copy_nonoverlapping(bytes.as_ptr(), pointer.as_ptr(), bytes.len()) };
        (pointer.as_ptr().expose_provenance(), bytes.len())
    }

    fn live_buffers() -> usize {
        with_live(|live| live.len()).unwrap()
    }

    #[test]
    fn a_request_is_answered_and_both_buffers_are_returned() {
        let before = live_buffers();
        let (address, len) = write_request(br#"{"op":"stableHash","args":["abc"]}"#);
        let response = respond(address, len);
        assert_eq!(live_buffers(), before + 2);
        assert_eq!(
            text_at(response),
            r#"{"ok":true,"value":"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"}"#
        );
        assert!(release(address, len));
        assert_eq!(live_buffers(), before);
    }

    #[test]
    fn a_request_that_is_not_utf8_is_a_protocol_error() {
        for bytes in [
            &b"\xff\xfe{"[..],
            b"{\"op\":\"\xc0\xaf\"}",
            b"\xed\xa0\x80",
            b"{\"op\":\"\xe2\x82",
        ] {
            let (address, len) = write_request(bytes);
            assert_eq!(text_at(respond(address, len)), NOT_UTF8);
            assert!(release(address, len));
        }
    }

    #[test]
    fn a_pointer_or_length_the_module_did_not_hand_out_is_refused() {
        let (address, len) = write_request(b"{}");
        assert!(respond(address, len + 1).is_none());
        assert!(respond(address + 1, len).is_none());
        assert!(respond(address.wrapping_sub(1), len).is_none());
        assert!(respond(1, 1).is_none());
        assert!(respond(address, usize::MAX).is_none());
        assert!(respond(usize::MAX, 2).is_none());
        assert!(respond(0, 1).is_none());
        assert!(text_at(respond(address, 0)).starts_with(r#"{"protocolError":"#));
        assert!(release(address, len));
        assert!(respond(address, len).is_none());
    }

    #[test]
    fn only_a_live_buffer_of_exactly_its_length_is_freed() {
        let before = live_buffers();
        let pointer = allocate(16).unwrap().as_ptr().expose_provenance();
        assert!(!release(pointer, 15));
        assert!(!release(pointer, 17));
        assert!(!release(pointer + 1, 15));
        assert!(!release(0, 16));
        assert_eq!(live_buffers(), before + 1);
        assert!(release(pointer, 16));
        assert!(!release(pointer, 16));
        assert_eq!(live_buffers(), before);
    }

    #[test]
    fn a_length_of_zero_names_no_memory() {
        let before = live_buffers();
        let empty = allocate(0).unwrap();
        assert_eq!(live_buffers(), before);
        assert!(release(empty.as_ptr().expose_provenance(), 0));
        assert!(release(12345, 0));
    }

    #[test]
    fn memory_that_cannot_be_had_is_reported_not_aborted() {
        assert!(allocate(usize::MAX).is_none());
        assert!(allocate(usize::try_from(isize::MAX).unwrap()).is_none());
        assert!(alloc(usize::MAX).is_null());
    }

    #[test]
    fn the_version_says_what_was_built() {
        let text = text_at(publish(version_text().as_bytes()));
        assert!(
            text.starts_with(r#"{"engine":"0.7.0","reference":"0.7.0","protocol":1,"waves":["#)
        );
        assert_eq!(pack(None), 0);
    }
}

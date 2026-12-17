# Divergences

Where this implementation knowingly keeps a defect of the reference (so that it reproduces it), or cannot match the reference at all. Each row names the reference function, what the reference does, what this code does, and the engine version expected to fix it in both.

| Reference function | Reference behaviour | This implementation | Fixed in |
| ------------------ | ------------------- | ------------------- | -------- |
| `describeRejectedInput` (`src/numeric/validation.ts`), and any `slice` of a caller's string into an error detail | Cuts a string at 200 UTF-16 code units; when the cut falls inside a surrogate pair the detail ends in a lone surrogate, which `JSON.stringify` writes as `\udXXX` | A Rust string cannot hold a lone surrogate, and the wire refuses one (rule 4): the cut half is written U+FFFD (`js::utf16_slice`). A recorded case with such a detail cannot be read | — |

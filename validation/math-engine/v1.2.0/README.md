# Validation dossier: math engine 1.2.0

The evidence for the numbers of the measurement-uncertainty engine of Calibra Fácil, version 1.2.0 (the Rust engine compiled to one WebAssembly module, SHA-256 `a4a6364f574f198fdbeee8928de68817b63b84eb10b22615fe88897d7d8e8582`, built from commit `106adb8392a2cf76e758a1879076d87955cf46d4`): what was checked, how, against what, with what result, and how to check it again. It can be an input to the method and software validation a laboratory carries out under ISO/IEC 17025:2017 (7.2.2 and 7.11).

> **Disclaimer.** This is a technical record, not an approval, and it carries no signature. The software is provided as is, without warranty of any kind, under the [MIT license](../../../LICENSE). Each laboratory is solely responsible for validating the software for its own use and for the results it issues.

## Revisions

| Rev. | Date       | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ---- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.0  | 2026-12-21 | First issue for 1.2.0, which follows 1.1.0 (`../v1.1.0/`). Every proof re-run on 2026-12-21 or marked as not re-run, the weekly-seed sweeps included; contract 1.2 against the oracle; the evidence new in 1.2.0 (the ledger of published examples, the comparison with GTC, the big integers at narrow limbs, mutation testing of the new code); the extreme-argument sweep, whose references finished for the first time; the one change to the module made while assembling it (the measurands of a joint evaluation share one second-order work limit); the differences from 1.1.0. |

A document revision records changes that alter no stated result. A change to a result is a new engine version and a new directory.

## Files

| File              | What it is                                                                                                                                                                                                                                                                                                                                          |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dossier.tex`     | The dossier, in English, the single source. The PDF is not committed: build it with `make`.                                                                                                                                                                                                                                                         |
| `manifest.json`   | The machine-readable part: versions, the module's digest and size, the source commit, the toolchain, the lockfile digest, the oracle's case counts per file, the withheld second-order assessments, the published-check counts, the ledger's counts per source, the comparison with GTC, the machine, every proof's command, date, time and result. |
| `verify.sh`       | Re-runs the quick proofs (a few minutes: 137 s on the machine of the dossier, from an empty target directory) and compares them with what the dossier states; stops at the first difference.                                                                                                                                                        |
| `verify.mts`      | Called by `verify.sh`: recomputes from the module every figure of the dossier's tables (each published check, GUM Table G.2, EA-4/02 Table E.1, the three-decimal table) and compares the oracle's reports with `manifest.json`.                                                                                                                    |
| `g2-reference.py` | The independent (mpmath) reference columns of the three-decimal table of coverage factors (`verify.sh --reference`).                                                                                                                                                                                                                                |
| `Makefile`        | `make` builds `dossier.pdf`; `make verify` runs `verify.sh`.                                                                                                                                                                                                                                                                                        |

## Build the PDF

Needs TeX Live with `pdflatex` (and ideally `latexmk`); on Arch, `texlive-basic texlive-latexrecommended texlive-latexextra texlive-fontsrecommended`.

```bash
cd validation/math-engine/v1.2.0
make
```

## Verify

```bash
validation/math-engine/v1.2.0/verify.sh               # manifest test, wasm:check, cargo test, the oracle, every table figure, the ledger
validation/math-engine/v1.2.0/verify.sh --reference   # and the mpmath reference columns (uv or a python3 with mpmath)
validation/math-engine/v1.2.0/verify.sh --runtimes    # and the client's tests and the corpus on Node, Bun and Deno
```

It needs Node 24 or later, `python3` and the Rust toolchain of `packages/math-engine/rust/rust-toolchain.toml` (installed with rustup). The long proofs (the 100 000-argument sweeps, the differentials, the fuzzers, `wasm:reproduce`) are listed with their commands in Appendix B of the dossier and run weekly in the `long-proofs` job of `.github/workflows/math-engine.yml`; the quick ones run on every pull request that touches the engine.

## What reads these files

- `packages/math-engine/test/dossier.test.ts` (part of `pnpm --filter @calibra-facil/math-engine test`) reads `manifest.json` and `dossier.tex` of the package's version: it fails when the module's digest or size, the engine or contract version, the toolchain, `Cargo.lock` or the oracle's case counts differ from the manifest.
- `apps/site/src/app.test.tsx` parses the rows of the three-decimal table of coverage factors in `dossier.tex` (the table labelled `tab:three`) and checks them against the site's GUM comparison. The layout of those rows is fixed for it (a comment at the top of `dossier.tex` says so).
- The documentation site (`apps/docs/lib/engine.ts`) links to this directory by the package's version; it reads no file here.

## A new version

A release that changes a numeric result bumps the version in `packages/math-engine/rust/Cargo.toml` and `packages/math-engine/package.json` together and needs a new directory `validation/math-engine/v<version>/` with its own `dossier.tex` and `manifest.json` before `dossier.test.ts` passes. This directory is then the record of 1.2.0 and is not edited except by a document revision.

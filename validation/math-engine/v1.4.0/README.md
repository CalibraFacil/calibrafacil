# Validation dossier: math engine 1.4.0

The evidence for the numbers of the measurement-uncertainty engine of Calibra Fácil, version 1.4.0 (the Rust engine compiled to one WebAssembly module, SHA-256 `2e0541c83c97994431641d0fb59f008322a5aa7962b1954061d5eeaea097c19e`, built from the sources of SHA-256 `05040e40f51658af78a53924e7f2b61c3a4bda8a4b72368635e770b18efea3c3`, which `source-digest.mjs` computes and finds in the repository's history): what was checked, how, against what, with what result, and how to check it again. It can be an input to the method and software validation a laboratory carries out under ISO/IEC 17025:2017 (7.2.2 and 7.11).

> **Disclaimer.** This is a technical record, not an approval, and it carries no signature. The software is provided as is, without warranty of any kind, under the [MIT license](../../../LICENSE). Each laboratory is solely responsible for validating the software for its own use and for the results it issues.

## Revisions

| Rev. | Date       | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ---- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.0  | 2026-12-22 | First issue for 1.4.0, which follows 1.3.0 (`../v1.3.0/`). Every proof re-run on 2026-12-22 or marked as not re-run; contract 1.4 against the oracle (fitted values, fits with shared influences, the convolution's figures of the dominant contribution, each measurand's coverage); the evidence new in 1.4.0 (the convolution's coverage factor against mpmath and Arb; EURAMET cg-18 C2.2 on H1 against exact fractions and the generalised fit against GTC; JCGM 102 9.2 by the joint run; the estimate of a Monte Carlo run against its work, and the defect it found; the coverage factor's share of the product's requests; mutation testing of the new code); the differences from 1.3.0, which change answers to some requests 1.3 could make. |
| 1.1  | 2026-12-22 | The engine's source is cited by the digest of its files, which survives a rebase, instead of by a commit's hash, which did not; the other commits by their titles. `source-digest.mjs` computes the digest and finds the commits; `verify.sh` and `dossier.test.ts` check it. No result changes.                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

A document revision records changes that alter no stated result. A change to a result is a new engine version and a new directory.

## Files

| File                | What it is                                                                                                                                                                                                                                                                                                                                                  |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dossier.tex`       | The dossier, in English, the single source. The PDF is not committed: build it with `make`.                                                                                                                                                                                                                                                                 |
| `manifest.json`     | The machine-readable part: versions, the module's digest and size, the digest of its sources, the toolchain, the lockfile digest, the oracle's case counts per file, the withheld second-order assessments, the published-check counts, the ledger's counts per source, the comparison with GTC, the machine, every proof's command, date, time and result. |
| `verify.sh`         | Re-runs the quick proofs (a few minutes: 424 s on the machine of the dossier, with both options, from an empty target directory) and compares them with what the dossier states; stops at the first difference.                                                                                                                                             |
| `verify.mts`        | Called by `verify.sh`: recomputes from the module every figure of the dossier's tables (each published check, GUM Table G.2, EA-4/02 Table E.1, the three-decimal table) and compares the oracle's reports with `manifest.json`.                                                                                                                            |
| `g2-reference.py`   | The independent (mpmath) reference columns of the three-decimal table of coverage factors (`verify.sh --reference`).                                                                                                                                                                                                                                        |
| `source-digest.mjs` | The SHA-256 of the listing of the engine's non-test sources and build files, which the dossier cites instead of a commit's hash (a rebase changes the hash and not the files); `--list` prints the listing, `--find` the commits that hold those sources.                                                                                                   |
| `h1_gls.py`         | EURAMET cg-18 C2.2 on example H1 in exact fractions, the 5 × 5 covariance inverted whole: the reference of the generalised fit, checked against the engine by `verify.sh` (standard library only).                                                                                                                                                          |
| `Makefile`          | `make` builds `dossier.pdf`; `make verify` runs `verify.sh`.                                                                                                                                                                                                                                                                                                |

## Build the PDF

Needs TeX Live with `pdflatex` (and ideally `latexmk`); on Arch, `texlive-basic texlive-latexrecommended texlive-latexextra texlive-fontsrecommended`.

```bash
cd validation/math-engine/v1.4.0
make
```

## Verify

```bash
validation/math-engine/v1.4.0/verify.sh               # manifest test, wasm:check, cargo test, the oracle, every table figure, H1 against exact fractions, the ledger
validation/math-engine/v1.4.0/verify.sh --reference   # and the mpmath reference columns (uv or a python3 with mpmath)
validation/math-engine/v1.4.0/verify.sh --runtimes    # and the client's tests and the corpus on Node, Bun and Deno
```

It needs Node 24 or later, `python3` and the Rust toolchain of `packages/math-engine/rust/rust-toolchain.toml` (installed with rustup). The long proofs (the 100 000-argument sweeps, the differentials, the fuzzers, `wasm:reproduce`) are listed with their commands in the proof log appendix of the dossier and run weekly in the `long-proofs` job of `.github/workflows/math-engine.yml`; the quick ones run on every pull request that touches the engine.

## What reads these files

- `packages/math-engine/test/dossier.test.ts` (part of `pnpm --filter @calibra-facil/math-engine test`) reads `manifest.json` and `dossier.tex` of the package's version: it fails when the module's digest or size, the digest of its sources, the engine or contract version, the toolchain, `Cargo.lock` or the oracle's case counts differ from the manifest.
- `apps/site/src/app.test.tsx` parses the rows of the three-decimal table of coverage factors in `dossier.tex` (the table labelled `tab:three`) and checks them against the site's GUM comparison. The layout of those rows is fixed for it (a comment at the top of `dossier.tex` says so).
- The documentation site (`apps/docs/lib/engine.ts`) links to this directory by the package's version; it reads no file here.

## A new version

A release that changes a numeric result bumps the version in `packages/math-engine/rust/Cargo.toml` and `packages/math-engine/package.json` together and needs a new directory `validation/math-engine/v<version>/` with its own `dossier.tex` and `manifest.json` before `dossier.test.ts` passes. This directory is then the record of 1.4.0 and is not edited except by a document revision.

# Conformance data of other projects

Test data that other projects published for the functions the engine computes, used as oracle cases (`../make_conformance.py`) or fetched for a run (`dectest.sh`). Each was checked for its licence before it was used here.

| Source | Licence | Here |
| --- | --- | --- |
| Boost.Math `test/erf_inv_data.ipp`, `erfc_inv_data.ipp`, `erfc_inv_big_data.ipp` (github.com/boostorg/math) | Boost Software License 1.0, which allows redistribution with its text: `LICENSE-boost.txt` | 400 normal quantiles in `../cases/conformance/boost-erf-inv.jsonl`, the expected answers decided by Arb (`../arb_reference.py`) around Boost's values |
| Intel Decimal Floating-Point Math Library 2.0 Update 2, `TESTS/readtest.in` (netlib.org/misc/intel) | BSD-3-Clause (its `eula.txt`): `LICENSE-intel.txt` | 99 arguments of the BID128 transcendental tests in `../cases/conformance/intel-bid128.jsonl`; Intel's own results are not correctly rounded by design, so the expected answers are the oracle's |
| General Decimal Arithmetic test cases, decTest 2.62 (speleotrove.com/decimal/dectest.zip) | "Copyright (c) Mike Cowlishaw, 1981, 2010. All rights reserved. Parts copyright (c) IBM Corporation, 1981, 2008", "offered on an as-is basis"; no licence that grants redistribution is named | not copied: `dectest.sh` fetches the archive, checks its SHA-256 (`b70a224c…`) and runs `dectest.py` against the native driver, in the weekly workflow |

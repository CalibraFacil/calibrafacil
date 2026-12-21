#!/usr/bin/env bash
# Fetches the General Decimal Arithmetic test cases (decTest 2.62), checks
# them against the digest recorded here, and runs them against the native
# driver (dectest.py). The files are fetched rather than committed: their
# notice names a copyright (IBM, Mike Cowlishaw) and offers them "on an as-is
# basis" without naming a licence that allows redistribution (README.md).
#
#   oracle/conformance/dectest.sh <work-dir> <native driver>
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
work="$1"
driver="$2"
url="https://speleotrove.com/decimal/dectest.zip"
digest="b70a224cd52e82b7a8150aedac5efa2d0cb3941696fd829bdbe674f9f65c3926"
mkdir -p "$work"
curl --fail --silent --show-error --location --output "$work/dectest.zip" "$url"
echo "$digest  $work/dectest.zip" | sha256sum --check --strict
rm -rf "$work/dectest"
mkdir -p "$work/dectest"
unzip -q "$work/dectest.zip" -d "$work/dectest"
python3 "$here/dectest.py" "$work/dectest" "$driver"

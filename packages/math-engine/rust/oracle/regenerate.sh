#!/bin/sh
set -e
cd "$(dirname "$0")"
run() { uv run --with mpmath --with sympy python "$@"; }
run make_functions.py
run make_statistics.py
run make_generated.py 3000
run build_published.py
run selfcheck.py 100000

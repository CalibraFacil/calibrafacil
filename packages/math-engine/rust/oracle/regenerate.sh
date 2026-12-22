#!/bin/sh
set -e
cd "$(dirname "$0")"
run() { uv run --with mpmath --with sympy --with python-flint python "$@"; }
run make_functions.py
run make_statistics.py
run make_generated.py 3000
run make_formula_check.py
run make_steps.py
run build_published.py
run make_sources.py
run make_fit.py
run make_convolution.py
run selfcheck.py 100000

import json
import multiprocessing
import random
import time
from decimal import Decimal
from pathlib import Path

import wire

SEED = 20261217
HERE = Path(__file__).resolve().parent
NAMES = ["studentTQuantile", "studentTCdf", "normalQuantile", "welchSatterthwaite", "typeA", "typeB"]



def worker_count():
    """The worker processes: ORACLE_JOBS, 6 by default (the machine is shared
    with other suites; the answers do not depend on it)."""
    import os

    return max(1, int(os.environ.get("ORACLE_JOBS", "6")))

def digits(rng, nd, lo, hi, signed=False):
    mant = rng.randrange(10 ** (nd - 1), 10**nd) if nd > 1 else rng.randrange(1, 10)
    s = f"{mant}e{rng.randrange(lo, hi + 1) - nd + 1}"
    return ("-" + s) if signed and rng.random() < 0.5 else s


def nu_text(rng):
    r = rng.random()
    if r < 0.06:
        return "Infinity"
    if r < 0.5:
        return str(rng.choice([1, 2, 3, 4, 5, 7, 10, 20, 30, 50, 100, 1000, 100000, 10**9]))
    if r < 0.9:
        return f"{rng.randrange(5, 10**rng.choice([2, 3, 5]))}e-{rng.choice([1, 2, 3])}"
    return str(rng.choice([2000, 2001, 12345, 10**12, 10**20]))


def prob(rng):
    r = rng.random()
    if r < 0.3:
        return rng.choice(["0.5", "0.975", "0.995", "0.95", "0.9", "0.99", "0.025", "0.9999", "0.0001", "0.6", "0.84"])
    nd = rng.choice([2, 3, 4, 6, 9, 15])
    return f"0.{rng.randrange(1, 10 ** nd)}"


def student_quantile(rng):
    return {"op": "statistics.studentTQuantile", "input": {"cumulativeProbability": prob(rng), "degreesOfFreedom": nu_text(rng)}}


def student_cdf(rng):
    t = digits(rng, rng.choice([1, 2, 3, 6, 12, 20]), rng.choice([-2, -1, 0, 1]), 1, signed=True) if rng.random() < 0.9 else "0"
    return {"op": "statistics.studentTCdf", "input": {"t": t, "degreesOfFreedom": nu_text(rng)}}


def normal_quantile(rng):
    return {"op": "statistics.normalQuantile", "input": {"cumulativeProbability": prob(rng)}}


def welch(rng):
    n = rng.randrange(1, 7)
    names = ["a", "b", "c", "d", "e", "f"][:n]
    terms = {}
    for s in names:
        t = {"scaledUncertainty": digits(rng, rng.choice([1, 2, 3, 5, 12]), rng.choice([-3, -2, -1, 0]), 1, signed=True)}
        if rng.random() < 0.7:
            t["degreesOfFreedom"] = rng.choice(["Infinity", "1", "2", "3", "5", "10", "24", "50", "2.5", "7.25", "0.8", "100"])
        terms[s] = t
    inp = {"terms": terms}
    if n > 1 and rng.random() < 0.5:
        pairs = [(names[i], names[j]) for i in range(n) for j in range(i + 1, n)]
        rng.shuffle(pairs)
        inp["correlations"] = [{"between": [a, b], "value": rng.choice(["0.3", "-0.4", "0.5", "0.9", "-0.2", "0.1", "0.7", "-0.6", "1", "-1", "0"])} for a, b in pairs[: rng.randrange(1, min(len(pairs), 4) + 1)]]
    return {"op": "statistics.welchSatterthwaite", "input": inp}


def type_a(rng):
    n = rng.choice([2, 3, 4, 5, 6, 8, 10, 15, 25])
    base = digits(rng, rng.choice([1, 2, 3, 5, 8, 15]), rng.choice([-2, 0, 2]), 3, signed=True)
    obs = []
    for _ in range(n):
        d = Decimal(base) + Decimal(rng.randrange(-5000, 5001)) / Decimal(rng.choice([100, 1000, 10**6, 10**9]))
        obs.append(format(d, "f"))
    return {"op": "uncertainty.typeA", "input": {"observations": obs}}


def type_b(rng):
    kind = rng.choice(["standard", "normal", "rectangular", "triangular", "uShaped", "custom", "rectangular", "triangular", "uShaped"])
    if kind == "standard":
        return {"op": "uncertainty.typeB", "input": {"kind": kind, "standardUncertainty": digits(rng, rng.choice([1, 2, 5, 12]), -4, 1)}}
    if kind == "normal":
        return {"op": "uncertainty.typeB", "input": {"kind": kind, "expandedUncertainty": digits(rng, rng.choice([1, 2, 5]), -4, 1), "coverageFactor": rng.choice(["2", "1.96", "2.57", "3", "2.5"])}}
    inp = {"kind": kind}
    if rng.random() < 0.5:
        inp["halfWidth"] = digits(rng, rng.choice([1, 2, 3, 5, 12]), -4, 2)
    else:
        lo = Decimal(digits(rng, rng.choice([1, 2, 4]), -2, 1, signed=True))
        inp["limits"] = {"lower": format(lo, "f"), "upper": format(lo + Decimal(digits(rng, rng.choice([1, 2, 4]), -2, 1)), "f")}
    if kind == "custom":
        inp["divisor"] = rng.choice(["1.5", "2", "2.449489742783178", "3", "1.732", "1"])
    return {"op": "uncertainty.typeB", "input": inp}


GENERATORS = {
    "studentTQuantile": student_quantile,
    "studentTCdf": student_cdf,
    "normalQuantile": normal_quantile,
    "welchSatterthwaite": welch,
    "typeA": type_a,
    "typeB": type_b,
}
COUNTS = {"studentTQuantile": 500, "studentTCdf": 500, "normalQuantile": 300, "welchSatterthwaite": 300, "typeA": 300, "typeB": 300}


def build(name):
    rng = random.Random(f"{SEED}-stat-{name}")
    rows = []
    for i in range(COUNTS[name]):
        line = wire.dumps_request(GENERATORS[name](rng))
        out = wire.handle_text(line)
        rows.append((line, dict({"id": f"{name}-{i:05d}"}, **out)))
    return name, rows


def main():
    t0 = time.time()
    (HERE / "cases" / "statistics").mkdir(parents=True, exist_ok=True)
    (HERE / "expected" / "statistics").mkdir(parents=True, exist_ok=True)
    with multiprocessing.Pool(worker_count()) as pool:
        results = pool.map(build, NAMES, chunksize=1)
    for name, rows in results:
        with open(HERE / "cases" / "statistics" / f"{name}.jsonl", "w") as f, open(HERE / "expected" / "statistics" / f"{name}.jsonl", "w") as g:
            for line, out in rows:
                f.write(line + "\n")
                g.write(json.dumps(out, separators=(",", ":")) + "\n")
        print(name, len(rows), "cases", sum(1 for _, o in rows if not o["ok"]), "refused")
    print(f"{time.time() - t0:.1f}s")


if __name__ == "__main__":
    main()

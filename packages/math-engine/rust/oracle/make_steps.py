import json
import multiprocessing
import random
import time
from pathlib import Path

import wire

SEED = 20261217
HERE = Path(__file__).resolve().parent
COUNT = 600



def worker_count():
    """The worker processes: ORACLE_JOBS, 6 by default (the machine is shared
    with other suites; the answers do not depend on it)."""
    import os

    return max(1, int(os.environ.get("ORACLE_JOBS", "6")))

def number(rng):
    nd = rng.choice([1, 2, 3, 4, 6, 10, 20])
    mant = rng.randrange(10 ** (nd - 1), 10**nd) if nd > 1 else rng.randrange(1, 10)
    exp = rng.choice([-3, -2, -1, 0, 0, 1, 2])
    s = f"{mant}e{exp - nd + 1}"
    return ("-" + s) if rng.random() < 0.25 else s


def good_formula(rng, names):
    a, b = rng.choice(names), rng.choice(names)
    c = rng.choice(names)
    k = rng.randrange(14)
    if k == 0:
        return f"{a}+{b}"
    if k == 1:
        return f"{a}*{b}-{c}"
    if k == 2:
        return f"sqrt({a}^2+{b}^2)"
    if k == 3:
        return f"if_zero({a}-{b}, {c}, {a}+1)"
    if k == 4:
        return f"student_t_inverse_2t(0.05, {rng.choice(['3', '10', '30'])}) * {a}"
    if k == 5:
        return f"{a}^2 + {b}^3"
    if k == 6:
        return f"({a}+{b})/({c}^2+1)"
    if k == 7:
        return f"exp({a}/100)*{b}"
    if k == 8:
        return f"abs({a}) + max({a}, {b}, {c})"
    if k == 9:
        return f"{a}^0.5 * 0 + sqrt({a}*{a}) + {b}"
    if k == 10:
        return f"log(abs({a})+1) + atan({b})"
    if k == 11:
        return f"round({a}*10)/10 + floor({b}) - ceil({c})"
    if k == 12:
        return f"({a}^2+1)^(1/3) + pi()*{b}"
    return f"min({a},{b}) * sin({c})"


def faulty_formula(rng, names, later, failed_names):
    a = rng.choice(names)
    kind = rng.choice(["syntax", "unknown", "later", "domain", "domain2", "div", "dependency", "dependency", "limit", "function", "arity", "range", "tdomain"])
    if kind == "dependency" and not failed_names:
        kind = "div"
    if kind == "later" and not later:
        kind = "unknown"
    return kind, {
        "syntax": f"{a} +",
        "unknown": f"{a} + nothing_called_this",
        "later": f"{a} + {rng.choice(later) if later else 'zz'}",
        "domain": f"sqrt(-1 - {a}*{a})",
        "domain2": "asin(2) + 1",
        "div": f"{a} / ({a} - {a})",
        "dependency": f"{a} + {rng.choice(failed_names) if failed_names else a}",
        "limit": f"{a} + 1e13",
        "function": f"{a} + frobnicate({a})",
        "arity": f"sqrt({a}, {a})",
        "range": "exp(20000)",
        "tdomain": f"student_t_inverse_2t(0.05, 0.5) + {a}",
    }[kind]


def settle(index):
    rng = random.Random(f"{SEED}-steps-{index}")
    nv = rng.randrange(0, 7)
    values = {f"v{i}": number(rng) for i in range(nv)}
    nsteps = rng.choice([1, 2, 3, 5, 8, 12, 20, 30, 40])
    names = [f"s{i}" for i in range(nsteps)]
    fault_rate = rng.choice([0.0, 0.1, 0.25, 0.4])
    steps = []
    ok_names = list(values)
    failed = []
    for i, name in enumerate(names):
        later = names[i + 1 :]
        if rng.random() < fault_rate and (ok_names or failed):
            _, formula = faulty_formula(rng, ok_names or ["1"], later, failed)
        elif ok_names:
            pool = ok_names + (failed if failed and rng.random() < 0.12 else [])
            formula = good_formula(rng, pool)
        else:
            formula = rng.choice(["1+2", "2^10", "sqrt(2)", "pi()", "0.1+0.2", "student_t_inverse_2t(0.05, 7)"])
        steps.append({"name": name, "formula": formula})
        probe = wire.handle_text(json.dumps({"op": "formula.evaluateSteps", "input": {"values": values, "steps": steps}}))
        entry = probe["result"]["steps"][-1]
        if "error" in entry:
            failed.append(name)
        else:
            ok_names.append(name)
    line = json.dumps({"op": "formula.evaluateSteps", "input": {"values": values, "steps": steps}}, separators=(",", ":"))
    return line, wire.handle_text(line)


def edge():
    rows = []

    def add(name, req):
        rows.append((name, json.dumps(req, separators=(",", ":"))))

    st = lambda *pairs: [{"name": n, "formula": f} for n, f in pairs]
    add("edge-readme-example", {"op": "formula.evaluateSteps", "input": {"values": {"m": "2.50", "g": 9.81}, "steps": st(("w", "m*g"), ("half", "w/2"), ("bad", "w +"), ("after", "bad*2"))}})
    add("edge-unknown-before-dependency", {"op": "formula.evaluateSteps", "input": {"values": {}, "steps": st(("p", "1/0"), ("q", "p + zz"))}})
    add("edge-unknown-several-beside-failed", {"op": "formula.evaluateSteps", "input": {"values": {"x": "1"}, "steps": st(("p", "1/0"), ("q", "p + zz + later + Aa + x + zz"), ("later", "2"))}})
    add("edge-unknown-names-utf16-order", {"op": "formula.evaluateSteps", "input": {"values": {}, "steps": st(("a", "zeta + alpha + mid"))}})
    add("edge-dependency-names-utf16-order", {"op": "formula.evaluateSteps", "input": {"values": {}, "steps": st(("p", "1/0"), ("b", "sqrt(-1)"), ("c", "p + b"))}})
    add("edge-dependency-names-utf16-order-upper", {"op": "formula.evaluateSteps", "input": {"values": {}, "steps": st(("a", "1/0"), ("B", "sqrt(-1)"), ("c", "a + B"))}})
    add("edge-failed-and-unknown-and-later", {"op": "formula.evaluateSteps", "input": {"values": {"x": "1"}, "steps": st(("p", "1/0"), ("q", "p + later + x"), ("later", "2"))}})
    add("edge-unused-value-ok", {"op": "formula.evaluateSteps", "input": {"values": {"a": "1", "b": "2"}, "steps": st(("s", "3"))}})
    add("edge-no-values", {"op": "formula.evaluateSteps", "input": {"values": {}, "steps": st(("s", "pi()"))}})
    add("edge-later-step-name", {"op": "formula.evaluateSteps", "input": {"values": {}, "steps": st(("a", "b+1"), ("b", "2"))}})
    add("edge-dependency-names-first-failed", {"op": "formula.evaluateSteps", "input": {"values": {"x": "1"}, "steps": st(("p", "1/0"), ("q", "sqrt(-1)"), ("r", "x + q + p"))}})
    add("edge-dependency-chain", {"op": "formula.evaluateSteps", "input": {"values": {"x": "1"}, "steps": st(("p", "1/0"), ("q", "p+1"), ("r", "q+1"), ("t", "x+1"))}})
    add("edge-unparsable-formula-with-failed-name", {"op": "formula.evaluateSteps", "input": {"values": {}, "steps": st(("p", "1/0"), ("q", "p +"))}})
    add("edge-dependency-in-untaken-branch", {"op": "formula.evaluateSteps", "input": {"values": {}, "steps": st(("p", "1/0"), ("q", "if_zero(0, 1, p)"))}})
    add("edge-exact-value-passes", {"op": "formula.evaluateSteps", "input": {"values": {}, "steps": st(("a", "sqrt(1/9)"), ("b", "a*3"), ("c", "sqrt(2)"), ("d", "c^2-2"), ("e", "floor(c^2)"))}})
    add("edge-step-limit-lowered", {"op": "formula.evaluateSteps", "options": {"formulaLimits": {"maxAstNodes": 3}}, "input": {"values": {"x": "1"}, "steps": st(("a", "x+1"), ("b", "x+x+x"), ("c", "a+1"))}})
    add("edge-duplicate-value-step", {"op": "formula.evaluateSteps", "input": {"values": {"a": "1"}, "steps": st(("a", "1"))}})
    add("edge-duplicate-step-step", {"op": "formula.evaluateSteps", "input": {"values": {}, "steps": st(("a", "1"), ("a", "2"))}})
    add("edge-steps-before-values-duplicate", {"op": "formula.evaluateSteps", "input": {"steps": st(("a", "1")), "values": {"a": "1"}}})
    add("edge-empty-steps", {"op": "formula.evaluateSteps", "input": {"values": {}, "steps": []}})
    add("edge-step-missing-formula", {"op": "formula.evaluateSteps", "input": {"values": {}, "steps": [{"name": "a"}]}})
    add("edge-step-bad-name", {"op": "formula.evaluateSteps", "input": {"values": {}, "steps": st(("1a", "1"))}})
    add("edge-step-unknown-field", {"op": "formula.evaluateSteps", "input": {"values": {}, "steps": [{"name": "a", "formula": "1", "x": 1}]}})
    add("edge-step-value-range", {"op": "formula.evaluateSteps", "input": {"values": {"x": "1e4000"}, "steps": st(("a", "x*x"), ("b", "a*a"), ("c", "a+1"))}})
    add("edge-step-names-reused-after-failure", {"op": "formula.evaluateSteps", "input": {"values": {"x": "0"}, "steps": st(("a", "1/x"), ("b", "2+3"), ("c", "b*b"))}})
    return rows


def large(index, size, values_count, fault_every):
    """A worksheet of `size` steps over `values_count` values with real dependency chains: each step names one to three
    of the steps before it (mostly the last few, sometimes far back) and a value or two. Every `fault_every`-th step
    fails on its own (a division by zero, an unknown name, a domain error), and a step names a failed one only now and
    then, so that the failures propagate as `ERR_DEPENDENCY_FAILED` without taking the rest of the worksheet with them.
    The formulas are cheap (rational, with an occasional square root) and keep their values small, so that the
    engine's work budget for the request is far away and the exact values stay short."""
    rng = random.Random(f"{SEED}-large-steps-{index}")
    values = {f"v{i}": number(rng) for i in range(values_count)}
    value_names = list(values) or ["1"]
    ok, failed, steps = [], [], []

    def pick_step(recent=True):
        if failed and rng.random() < 0.02:
            return rng.choice(failed)
        if not ok:
            return rng.choice(value_names)
        if recent and rng.random() < 0.8:
            return rng.choice(ok[-8:])
        return rng.choice(ok)

    for i in range(size):
        name = f"s{i}"
        v = rng.choice(value_names)
        if i > 0 and fault_every and i % fault_every == 0:
            kind = rng.choice(["div", "unknown", "domain"])
            a = pick_step()
            formula = {"div": f"{a} / ({a} - {a})", "unknown": f"{a} + undefined_{i}", "domain": f"sqrt(-1 - {a}*{a})"}[kind]
            failed.append(name)
        else:
            a, b, c = pick_step(), pick_step(False), pick_step()
            k = rng.randrange(8)
            formula = [
                f"round(({a} + {b}) * 500) / 1000",
                f"{a} - {b} + {v}",
                f"max({a}, {b}) - min({c}, {v})",
                f"if_zero({a} - {a}, {b}, 1) + {v} / 4",
                f"round(sqrt(abs({a}) + 1) * 1000) / 1000",
                f"floor({a} * 7) / 7 - {c}",
                f"abs({a}) / 2 + {v}",
                f"round({a} * {v} * 100) / 100",
            ][k]
            if a in failed or b in failed or c in failed:
                failed.append(name)
            else:
                ok.append(name)
        steps.append({"name": name, "formula": formula})
    return {"op": "formula.evaluateSteps", "input": {"values": values, "steps": steps}}


def large_rows():
    rows = [
        ("large-300-steps", large(0, 300, 20, 37)),
        ("large-1000-steps", large(1, 1000, 100, 97)),
        ("large-4096-steps", large(2, 4096, 400, 211)),
        ("large-4096-steps-16384-values", large(3, 4096, 16384, 0)),
    ]
    over = large(4, 4097, 10, 0)
    rows.append(("large-4097-steps-refused", over))
    many = large(5, 3, 16385, 0)
    rows.append(("large-16385-values-refused", many))
    return [(name, json.dumps(req, separators=(",", ":"))) for name, req in rows]


def main():
    t0 = time.time()
    with multiprocessing.Pool(worker_count()) as pool:
        results = pool.map(settle, range(COUNT), chunksize=10)
    rows = [(f"steps-{i:05d}", l, o) for i, (l, o) in enumerate(results)]
    for name, line in edge() + large_rows():
        rows.append((name, line, wire.handle_text(line)))
    (HERE / "cases").mkdir(exist_ok=True)
    codes = {}
    with open(HERE / "cases" / "steps.jsonl", "w") as f, open(HERE / "expected" / "steps.jsonl", "w") as g:
        for name, line, out in rows:
            f.write(line + "\n")
            g.write(json.dumps(dict({"id": name}, **out), separators=(",", ":")) + "\n")
            if out["ok"]:
                for st in out["result"]["steps"]:
                    key = st["error"]["code"] if "error" in st else "value"
                    codes[key] = codes.get(key, 0) + 1
    sizes = [len(json.loads(l)["input"]["steps"]) for _, l, _ in rows if json.loads(l).get("op") == "formula.evaluateSteps" and isinstance(json.loads(l)["input"].get("steps"), list) and json.loads(l)["input"]["steps"]]
    print(len(rows), "worksheets", sum(1 for _, _, o in rows if o["ok"]), "accepted; steps per worksheet", min(sizes), "to", max(sizes), "; step outcomes", dict(sorted(codes.items())), f"{time.time() - t0:.1f}s")


if __name__ == "__main__":
    main()

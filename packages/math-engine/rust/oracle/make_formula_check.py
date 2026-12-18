import json
import random
from pathlib import Path

import formula as F
import wire

HERE = Path(__file__).resolve().parent


def request(formula, variables=None, limits=None, tree=None):
    inp = {"formula": formula}
    if variables is not None:
        inp["variables"] = variables
    req = {"op": "formula.check", "input": inp}
    options = {}
    if limits is not None:
        options["formulaLimits"] = limits
    if tree is not None:
        options["tree"] = tree
    if options:
        req["options"] = options
    return req


def handwritten():
    rows = []

    def add(name, formula, variables=None, limits=None, tree=None):
        rows.append((name, request(formula, variables, limits, tree)))

    for i, f in enumerate(
        [
            "x",
            "  x  ",
            "1",
            "-x",
            "+x",
            "--x",
            "-(-x)",
            "(x)",
            "((x))",
            "a+b+c",
            "(a+b)+c",
            "a+(b+c)",
            "a-(b-c)",
            "(a-b)-c",
            "a-(b+c)",
            "a*(b*c)",
            "(a*b)*c",
            "a/(b/c)",
            "(a/b)/c",
            "a/(b*c)",
            "a*b/c",
            "a*(b/c)",
            "-(a+b)",
            "-(a*b)",
            "-(a^b)",
            "(-a)^b",
            "-a^b",
            "2^3^2",
            "(2^3)^2",
            "2^(3^2)",
            "2^-1",
            "2^(-1)",
            "2^(a+b)",
            "2^(a*b)",
            "(a+b)^2",
            "(a*b)^2",
            "a*-b",
            "a*(-b)",
            "a--b",
            "a-(-b)",
            "a+-b",
            "x*1",
            "1*x",
            "2*x",
            "x*2",
            "x^2",
            "x*x",
            "-(-(x))",
            "0.50",
            ".5",
            "5e-1",
            "1e2",
            "100.0",
            "0.0000001",
            "0.000001",
            "1e12",
            "10000000000000",
            "12345678901234567890123456789012345",
            "123456789012345678901234567890123456",
            "1.5e-7",
            "1.50E+5",
            "007",
            "0.1e1",
            "0e5",
            "0.0",
            "pi()",
            "min(a,b,c)",
            "min( a , b )",
            "max(a)",
            "if_zero(a,b,c)",
            "student_t_inverse_2t(0.05, n)",
            "sqrt(a+b)*exp(-a^2/2)",
            "log10(1e3)+log(x)",
            "x+(y)",
            "x+(+y)",
            "x*(+y)",
            "+(+x)",
            "-+-x",
        ]
    ):
        add(f"normal-form-{i:03d}", f)
    add("variables-listed", "a+b", ["b", "a", "z"])
    add("variables-unknown", "a+b", ["a"])
    add("variables-duplicate", "a+b", ["a", "a", "b"])
    add("variables-unknown-several", "c + a + B + b + c", ["a"])
    add("tree-false", "a * (b + 1) - sqrt(c)", tree=False)
    add("tree-true", "a * (b + 1) - sqrt(c)", tree=True)
    add("tree-false-with-limits", "a+b*c", None, {"maxAstNodes": 5}, False)
    add("tree-false-refused-formula", "a +", tree=False)
    add("tree-not-a-boolean", "a", tree="no")
    add("variables-empty-formula-without-variables", "1+2", [])
    add("limit-length", "1" + " " * 2000)
    add("limit-length-ok", "1" + " " * 1999)
    add("limit-nodes", "+".join(["x"] * 257))
    add("limit-nodes-ok", "+".join(["x"] * 256))
    add("limit-depth", "-" * 256 + "x")
    add("limit-depth-ok", "-" * 255 + "x")
    add("limit-depth-parentheses-are-free", "(" * 1000 + "x" + ")" * 1000)
    add("limit-depth-unary-plus-free", "+" * 1000 + "x")
    add("limit-identifier", "a" * 97)
    add("limit-identifier-ok", "a" * 96)
    add("limit-literal-length", "1" * 129)
    add("limit-literal-digits-spaces", "0." + "0" * 120 + "1")
    add("limit-literal-digits", "1." + "1" * 128)
    add("limit-exponent", "1e13")
    add("limit-exponent-negative", "1e-13")
    add("limit-exponent-ok", "1e12")
    add("limit-exponent-long-integer-ok", "10000000000000")
    add("limit-node-count-and-depth-together", "a+b*c", None, {"maxAstNodes": 2, "maxAstDepth": 1})
    add("limit-depth-only-lowered", "a+b*c", None, {"maxAstDepth": 2})
    add("limit-nodes-lowered", "a+b*c", None, {"maxAstNodes": 4})
    add("limit-length-lowered", "a+b*c", None, {"maxExpressionLength": 4})
    add("limit-raise-refused", "a", None, {"maxAstDepth": 513})
    add("limit-below-minimum", "a", None, {"maxAstNodes": 0})
    add("limit-exponent-zero", "1e1", None, {"maxExponentMagnitude": 0})
    add("limit-exponent-zero-ok", "10", None, {"maxExponentMagnitude": 0})
    add("limit-unknown-name", "a", None, {"maxFoo": 1})
    add("limit-reading-order", "a" * 97 + "+" + "1" * 129)
    add("limit-reading-order-lexical-first", "1e13+" + "+".join(["x"] * 600))
    add("syntax-end", "x+")
    add("syntax-empty", "")
    add("syntax-unexpected-char", "x $ y")
    add("syntax-unmatched", "(x")
    add("syntax-unmatched-close", "x)")
    add("syntax-literal-point", "1.")
    add("syntax-literal-point-exponent", "1.e5")
    add("syntax-literal-letter", "2x")
    add("syntax-double-operator", "x**y")
    add("syntax-comma", "x,y")
    add("syntax-non-ascii", "x + é")
    add("function-unknown", "foo(1)")
    add("function-arity", "sqrt(1,2)")
    add("function-arity-zero", "pi(1)")
    add("function-no-args", "min()")
    add("identifier-as-function-name-without-parens", "sqrt+exp")
    add("long-expression-utf16", "x" + " " * 1990)
    return rows


def main():
    lines = []
    seen = set()
    for l in open(HERE / "cases" / "generated.jsonl"):
        try:
            req = wire.parse_json(l)
        except Exception:
            continue
        if req.get("op") == "model.evaluate" and isinstance(req.get("input", {}).get("formula"), str):
            f = str(req["input"]["formula"])
            if f not in seen:
                seen.add(f)
                lines.append((f"generated-{len(lines):05d}", request(f)))
    lines += handwritten()
    (HERE / "expected").mkdir(exist_ok=True)
    mismatches = 0
    accepted = 0
    with open(HERE / "cases" / "formula-check.jsonl", "w") as f, open(HERE / "expected" / "formula-check.jsonl", "w") as g:
        for name, req in lines:
            line = json.dumps(req, separators=(",", ":"))
            out = wire.handle_text(line)
            f.write(line + "\n")
            g.write(json.dumps(dict({"id": name}, **out), separators=(",", ":")) + "\n")
            if out["ok"]:
                accepted += 1
                nf = out["result"]["normalForm"]
                try:
                    wide = {"maxExponentMagnitude": 4931, "maxAstDepth": 512, "maxAstNodes": 10000, "maxExpressionLength": 20000}
                    back = F.parse(nf, wide)
                    orig = F.parse(req["input"]["formula"], wide)
                    if back != orig or ("tree" in out["result"] and F.tree_json(back) != out["result"]["tree"]):
                        mismatches += 1
                        print("normal form does not read back:", name, req["input"]["formula"], nf)
                except Exception as e:
                    mismatches += 1
                    print("normal form unreadable:", name, nf, e)
    print(len(lines), "formula.check cases,", accepted, "accepted,", mismatches, "normal forms that do not read back")


if __name__ == "__main__":
    main()

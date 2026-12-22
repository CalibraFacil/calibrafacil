import json
import re
import zlib
from decimal import Decimal
from fractions import Fraction
from math import isqrt

import mpmath
from mpmath import mp, mpf

import formula as F
import jsonread
import model
import rn34
from rn34 import OracleError

RFC_NUMBER = re.compile(r"^-?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?$")
SYMBOL = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
KIND_TO_INTERNAL = {
    "standard": "standardUncertainty",
    "typeA": "typeA",
    "normal": "normal",
    "rectangular": "rectangular",
    "triangular": "triangular",
    "uShaped": "uShaped",
    "custom": "custom",
    "trapezoidal": "trapezoidal",
    "curvilinearTrapezoid": "curvilinearTrapezoid",
    "influences": "influences",
}
KIND_TO_WIRE = {v: k for k, v in KIND_TO_INTERNAL.items()}
KIND_TO_WIRE["standardVariance"] = "standard"
KIND_TO_WIRE["typeASummary"] = "typeA"
METADATA_FIELDS = {"unit", "source", "certificateId", "calibrationDate", "notes", "metadata"}
OPS = [
    "info",
    "formula.check",
    "formula.evaluate",
    "formula.evaluateSteps",
    "model.evaluate",
    "model.evaluateJoint",
    "model.estimate",
    "curve.fit",
    "uncertainty.typeA",
    "uncertainty.typeB",
    "statistics.coverageFactor",
    "statistics.studentTQuantile",
    "statistics.studentTCdf",
    "statistics.normalQuantile",
    "statistics.welchSatterthwaite",
    "statistics.dominantCoverageFactor",
]
OPTIONS_ALLOWED = {"formula.check": {"formulaLimits", "tree"}, "formula.evaluate": {"formulaLimits"}, "formula.evaluateSteps": {"formulaLimits"}, "model.evaluate": {"formulaLimits", "secondOrder", "monteCarlo"}, "model.evaluateJoint": {"formulaLimits", "secondOrder", "monteCarlo"}, "model.estimate": {"formulaLimits", "secondOrder", "monteCarlo"}}
MAX_STEPS = 4096
MAX_STEP_VALUES = 16384
MAX_METADATA_ENTRIES = 32
TEXT_FIELDS = {"unit": 256, "source": 256, "certificateId": 256, "calibrationDate": 256, "notes": 4096}
FORMULA_LIMITS = {"maxExpressionLength", "maxAstDepth", "maxAstNodes", "maxIdentifierLength", "maxNumberLiteralLength", "maxSignificantDigits", "maxExponentMagnitude"}


Num = jsonread.Num


def type_name(v):
    if isinstance(v, dict):
        return "object"
    if isinstance(v, list):
        return "array"
    if isinstance(v, bool):
        return "boolean"
    if v is None:
        return "null"
    if isinstance(v, Num):
        return "number"
    return "string"


def member_path(parent, key):
    """PROTOCOL 1: a member is `.key` when it is a symbol, else `["key"]` (JSON string syntax)."""
    if SYMBOL.match(key):
        return f"{parent}.{key}" if parent else key
    return f"{parent}[{json.dumps(key, ensure_ascii=False)}]"


def at(path, fn):
    try:
        return fn()
    except OracleError as e:
        if e.path is None:
            e.path = path
        raise


def text_value(value, path):
    if not isinstance(value, str) or isinstance(value, Num):
        fail("ERR_WRONG_TYPE", path, expected="string", found=type_name(value))
    return value


def fail(code, path, **params):
    raise OracleError(code, path, **params)


def obj(value, path):
    if not isinstance(value, dict):
        fail("ERR_WRONG_TYPE", path, expected="object", found=type_name(value))
    return value


def fields(value, allowed, path):
    obj(value, path)
    for key in value:
        if key not in allowed:
            fail("ERR_UNKNOWN_FIELD", f"{path}.{key}" if path else key, field=key)


def required(value, name, path):
    if name not in value:
        fail("ERR_MISSING_FIELD", f"{path}.{name}", field=name)


def decimal_value(value, path):
    if not isinstance(value, str):
        fail("ERR_WRONG_TYPE", path, expected="decimal", found=type_name(value))
    if not RFC_NUMBER.match(value):
        fail("ERR_INVALID_NUMBER", path, reason="syntax")
    if len(value) > 512:
        fail("ERR_INVALID_NUMBER", path, reason="too_long", maximum="512")
    d = Decimal(value)
    if d != 0:
        if d.adjusted() > 4931:
            fail("ERR_INVALID_NUMBER", path, reason="exponent", maximum="4931")
        if d.normalize().as_tuple().exponent < -4932:
            fail("ERR_INVALID_NUMBER", path, reason="exponent", minimum="-4932")
    return value, Fraction(d)


def dof_value(value, path):
    if isinstance(value, str) and not isinstance(value, Num) and value == "Infinity":
        return "Infinity"
    return positive(value, path)


DOF_RULES = ["truncated", "fractional"]


def dof_rule(value, path):
    """The rule for the degrees of freedom of a coverage factor (SPEC 4.3):
    one of DOF_RULES, with no default."""
    text = text_value(value, path)
    if text not in DOF_RULES:
        fail("ERR_UNKNOWN_VARIANT", path, value=text, allowed=DOF_RULES)
    return text


def positive(value, path):
    text, q = decimal_value(value, path)
    if q <= 0:
        fail("ERR_NOT_POSITIVE", path)
    return text


def non_negative(value, path):
    text, q = decimal_value(value, path)
    if q < 0:
        fail("ERR_NEGATIVE_VALUE", path)
    return text


def probability(value, path):
    text, q = decimal_value(value, path)
    if not (0 < q < 1):
        fail("ERR_INVALID_PROBABILITY", path)
    return text


def symbol(value, path):
    if not isinstance(value, str):
        fail("ERR_WRONG_TYPE", path, expected="string")
    if value == "":
        fail("ERR_INVALID_IDENTIFIER", path, reason="empty")
    if len(value.encode("utf-8")) > 256:
        fail("ERR_INVALID_IDENTIFIER", path, reason="too_long", maximum="256")
    if not re.match(r"[A-Za-z_]", value):
        fail("ERR_INVALID_IDENTIFIER", path, reason="first_character")
    if not SYMBOL.match(value):
        fail("ERR_INVALID_IDENTIFIER", path, reason="character")
    return value


def exact_text(q):
    d = Decimal(q.numerator) / Decimal(q.denominator)
    return format(d, "f")


def read_bound(src, path, kind):
    has_half = "halfWidth" in src
    has_limits = "limits" in src
    if has_half and has_limits:
        second = "limits" if list(src).index("halfWidth") < list(src).index("limits") else "halfWidth"
        fail("ERR_EXCLUSIVE_FIELDS", f"{path}.{second}", fields=["halfWidth", "limits"])
    if not has_half and not has_limits:
        fail("ERR_MISSING_ONE_OF", path, fields=["halfWidth", "limits"])
    if has_half:
        return {"halfWidth": non_negative(src["halfWidth"], f"{path}.halfWidth")}
    lim = obj(src["limits"], f"{path}.limits")
    fields(lim, {"lower", "upper"}, f"{path}.limits")
    required(lim, "lower", f"{path}.limits")
    required(lim, "upper", f"{path}.limits")
    lo_t, lo = decimal_value(lim["lower"], f"{path}.limits.lower")
    hi_t, hi = decimal_value(lim["upper"], f"{path}.limits.upper")
    if hi < lo:
        fail("ERR_INVALID_LIMITS", f"{path}.limits")
    try:
        rn34.check_size(hi - lo)
        rn34.check_size((hi - lo) / 2)
    except OracleError:
        fail("ERR_RESULT_RANGE", f"{path}.limits")
    if kind == "custom":
        return {"halfWidth": exact_text((hi - lo) / 2)}
    return {"lower": lo_t, "upper": hi_t}


def alternatives(src, names, path):
    """The one of `names` the source gives: the second given is
    ERR_EXCLUSIVE_FIELDS at it, none ERR_MISSING_ONE_OF at the source."""
    given = [k for k in src if k in names]
    if len(given) > 1:
        fail("ERR_EXCLUSIVE_FIELDS", f"{path}.{given[1]}", fields=[given[0], given[1]])
    if not given:
        fail("ERR_MISSING_ONE_OF", path, fields=list(names))
    return given[0]


def averaged(value, path):
    text, q = decimal_value(value, path)
    if q.denominator != 1:
        fail("ERR_NOT_AN_INTEGER", path)
    if not (1 <= q <= 10**9):
        fail("ERR_OUT_OF_RANGE", path, minimum="1", maximum="1000000000")
    return str(int(q))


def read_source(src, path, allow_typea=True):
    obj(src, path)
    if "kind" not in src:
        fail("ERR_MISSING_FIELD", f"{path}.kind", field="kind")
    kind = text_value(src["kind"], f"{path}.kind")
    allowed_kinds = [k for k in KIND_TO_INTERNAL if allow_typea or k not in ("typeA", "influences")]
    if kind not in allowed_kinds:
        fail("ERR_UNKNOWN_VARIANT", f"{path}.kind", value=kind, allowed=allowed_kinds)
    if kind == "standard":
        fields(src, {"kind", "standardUncertainty", "variance"}, path)
        which = alternatives(src, ("standardUncertainty", "variance"), path)
        if which == "variance":
            return {"kind": "standardVariance", "variance": non_negative(src["variance"], f"{path}.variance")}
        return {"kind": "standardUncertainty", "u": non_negative(src["standardUncertainty"], f"{path}.standardUncertainty")}
    if kind == "typeA":
        fields(src, {"kind", "observations", "standardDeviation", "variance", "averagedReadings"}, path)
        which = alternatives(src, ("observations", "standardDeviation", "variance"), path)
        m = averaged(src["averagedReadings"], f"{path}.averagedReadings") if "averagedReadings" in src else None
        if which != "observations":
            if m is None:
                fail("ERR_MISSING_FIELD", f"{path}.averagedReadings", field="averagedReadings")
            return {"kind": "typeASummary", which: non_negative(src[which], f"{path}.{which}"), "averagedReadings": m}
        obs = src["observations"]
        if not isinstance(obs, list):
            fail("ERR_WRONG_TYPE", f"{path}.observations", expected="array", found=type_name(obs))
        if len(obs) < 2:
            fail("ERR_TOO_FEW_ITEMS", f"{path}.observations", minimum="2")
        if len(obs) > 10000:
            fail("ERR_COLLECTION_TOO_LARGE", f"{path}.observations[10000]", maximum="10000", scope="array")
        out = {"kind": "typeA", "observations": [decimal_value(o, f"{path}.observations[{i}]")[0] for i, o in enumerate(obs)]}
        if m is not None and int(m) != len(obs):
            out["averagedReadings"] = m
        return out
    if kind == "influences":
        fields(src, {"kind", "sensitivities"}, path)
        required(src, "sensitivities", path)
        c = obj(src["sensitivities"], f"{path}.sensitivities")
        if not c:
            fail("ERR_TOO_FEW_ITEMS", f"{path}.sensitivities", minimum="1")
        out = {}
        for sym, v in c.items():
            symbol(sym, f'{path}.sensitivities["{sym}"]')
            out[sym] = decimal_value(v, f"{path}.sensitivities.{sym}")[0]
        return {"kind": "influences", "sensitivities": out}
    if kind == "normal":
        fields(src, {"kind", "expandedUncertainty", "coverageFactor"}, path)
        required(src, "expandedUncertainty", path)
        required(src, "coverageFactor", path)
        return {
            "kind": "normal",
            "expandedUncertainty": non_negative(src["expandedUncertainty"], f"{path}.expandedUncertainty"),
            "coverageFactor": positive(src["coverageFactor"], f"{path}.coverageFactor"),
        }
    extra = {"custom": {"divisor"}, "trapezoidal": {"beta"}, "curvilinearTrapezoid": {"limitHalfWidth"}}.get(kind, set())
    allowed = {"kind", "halfWidth", "limits"} | extra
    fields(src, allowed, path)
    out = {"kind": KIND_TO_INTERNAL[kind]}
    if kind == "trapezoidal" and "beta" in src:
        t, b = decimal_value(src["beta"], f"{path}.beta")
        if not (0 <= b <= 1):
            fail("ERR_OUT_OF_RANGE", f"{path}.beta", minimum="0", maximum="1")
    for name in extra:
        required(src, name, path)
    out.update(read_bound(src, path, kind))
    if kind == "custom":
        out["divisor"] = positive(src["divisor"], f"{path}.divisor")
    if kind == "trapezoidal":
        out["beta"] = decimal_value(src["beta"], f"{path}.beta")[0]
    if kind == "curvilinearTrapezoid":
        d_text = non_negative(src["limitHalfWidth"], f"{path}.limitHalfWidth")
        d = Fraction(Decimal(d_text))
        if "halfWidth" in out:
            a = Fraction(Decimal(out["halfWidth"]))
        else:
            a = (Fraction(Decimal(out["upper"])) - Fraction(Decimal(out["lower"]))) / 2
        if d > a:
            fail("ERR_OUT_OF_RANGE", f"{path}.limitHalfWidth", minimum="0", maximum=rn34.text(a))
        out["limitHalfWidth"] = d_text
    return out


def short_text(value, path, limit):
    text_value(value, path)
    if len(value.encode("utf-8")) > limit:
        fail("ERR_STRING_TOO_LONG", path, maximum=str(limit))


def read_metadata(value, path):
    """PROTOCOL 4.1: a flat object of at most 32 entries, each a string of at most 4096 bytes, a boolean or null; a
    number is `ERR_WRONG_TYPE` (`expected` `metadata value`), so that no response holds a JSON number."""
    obj(value, path)
    for index, (key, item) in enumerate(value.items()):
        p = member_path(path, key)
        if index >= MAX_METADATA_ENTRIES:
            fail("ERR_COLLECTION_TOO_LARGE", p, maximum=str(MAX_METADATA_ENTRIES), scope="object")
        if item is None or isinstance(item, bool):
            continue
        if isinstance(item, str) and not isinstance(item, Num):
            if len(item.encode("utf-8")) > 4096:
                fail("ERR_STRING_TOO_LONG", p, maximum="4096")
            continue
        fail("ERR_WRONG_TYPE", p, expected="metadata value", found=type_name(item))


def read_quantity(sym, spec, path):
    """The members in document order (a fault at a token is found there, PROTOCOL 2.2), then what is missing, found
    where the quantity ends: `uncertainty`, then the estimate a source other than Type A needs."""
    fields(spec, {"estimate", "uncertainty", "degreesOfFreedom", "sensitivity"} | METADATA_FIELDS, path)
    out = {}
    for key in spec:
        if key == "estimate":
            out["estimate"] = decimal_value(spec["estimate"], f"{path}.estimate")[0]
        elif key == "uncertainty":
            out["source"] = read_source(spec["uncertainty"], f"{path}.uncertainty")
        elif key == "degreesOfFreedom":
            out["degreesOfFreedom"] = dof_value(spec["degreesOfFreedom"], f"{path}.degreesOfFreedom")
        elif key == "sensitivity":
            out["sensitivity"] = decimal_value(spec["sensitivity"], f"{path}.sensitivity")[0]
        elif key in TEXT_FIELDS:
            short_text(spec[key], f"{path}.{key}", TEXT_FIELDS[key])
        elif key == "metadata":
            read_metadata(spec[key], f"{path}.metadata")
    if "uncertainty" not in spec:
        fail("ERR_MISSING_FIELD", f"{path}.uncertainty", field="uncertainty")
    src = out["source"]
    own_mean = src["kind"] == "typeA" and "averagedReadings" not in src
    if "estimate" not in spec and not own_mean:
        fail("ERR_MISSING_FIELD", f"{path}.estimate", field="estimate")
    if src["kind"] == "influences":
        for member in ("degreesOfFreedom", "sensitivity"):
            if member in spec:
                fail("ERR_UNKNOWN_FIELD", f"{path}.{member}", field=member)
    if src["kind"] == "typeASummary" and "degreesOfFreedom" not in spec:
        fail("ERR_MISSING_FIELD", f"{path}.degreesOfFreedom", field="degreesOfFreedom")
    return {key: out[key] for key in ("estimate", "source", "degreesOfFreedom", "sensitivity") if key in out}


def read_relationships(items, names, path, unknown=None):
    """The entries of `relationships`. A symbol that names no quantity is found where `input` ends (PROTOCOL 2.2, rule 3),
    after every check of an entry and after a missing coverage member: the first one is appended to `unknown` (a list)
    for the caller to raise there; without a list it is raised at once."""
    if not isinstance(items, list):
        fail("ERR_WRONG_TYPE", path, expected="array", found=type_name(items))
    corr, cov, seen = [], [], set()
    for i, item in enumerate(items):
        ip = f"{path}[{i}]"
        fields(item, {"kind", "between", "value"}, ip)
        for need in ("kind", "between", "value"):
            required(item, need, ip)
        if item["kind"] not in ("correlation", "covariance"):
            fail("ERR_UNKNOWN_VARIANT", f"{ip}.kind", value=str(item["kind"]), allowed=["correlation", "covariance"])
        pair = item["between"]
        if not isinstance(pair, list):
            fail("ERR_WRONG_TYPE", f"{ip}.between", expected="array", found=type_name(pair))
        if len(pair) < 2:
            fail("ERR_TOO_FEW_ITEMS", f"{ip}.between", minimum="2")
        if len(pair) > 2:
            fail("ERR_COLLECTION_TOO_LARGE", f"{ip}.between[2]", maximum="2", scope="array")
        a, b = (symbol(pair[0], f"{ip}.between[0]"), symbol(pair[1], f"{ip}.between[1]"))
        text, q = decimal_value(item["value"], f"{ip}.value")
        for j, s in enumerate((a, b)):
            if s not in names:
                if unknown is None:
                    fail("ERR_UNKNOWN_SYMBOL", f"{ip}.between[{j}]", symbol=s)
                if not unknown:
                    unknown.append((f"{ip}.between[{j}]", s))
        if a == b:
            fail("ERR_SELF_RELATIONSHIP", f"{ip}.between", symbol=a)
        if item["kind"] == "correlation" and not (-1 <= q <= 1):
            fail("ERR_INVALID_CORRELATION", f"{ip}.value")
        key = frozenset((a, b))
        if key in seen:
            fail("ERR_DUPLICATE_RELATIONSHIP", ip, first=min(a, b), second=max(a, b))
        seen.add(key)
        (corr if item["kind"] == "correlation" else cov).append({"a": a, "b": b, "r" if item["kind"] == "correlation" else "covariance": text})
    return corr, cov


def read_model(inp, joint=False):
    allowed = {"quantities", "relationships", "coverageProbability", "coverageFactor", "degreesOfFreedomRule"}
    fields(inp, allowed | ({"measurands"} if joint else {"formula"}), "input")
    if not joint:
        required(inp, "formula", "input")
    required(inp, "quantities", "input")
    if joint:
        required(inp, "measurands", "input")
    else:
        text_value(inp["formula"], "input.formula")
    qs = obj(inp["quantities"], "input.quantities")
    if not qs:
        fail("ERR_TOO_FEW_ITEMS", "input.quantities", minimum="1")
    if len(qs) > 256:
        fail("ERR_COLLECTION_TOO_LARGE", "input.quantities", maximum="256", scope="object")
    case = {"formula": inp.get("formula", ""), "quantities": {}}
    for sym, spec in qs.items():
        symbol(sym, f'input.quantities["{sym}"]')
        if joint and isinstance(spec, dict) and "sensitivity" in spec:
            fail("ERR_UNKNOWN_FIELD", f"input.quantities.{sym}.sensitivity", field="sensitivity")
        case["quantities"][sym] = read_quantity(sym, spec, f"input.quantities.{sym}")
    unknown = []
    if "relationships" in inp:
        corr, cov = read_relationships(inp["relationships"], qs, "input.relationships", unknown)
        if corr:
            case["correlations"] = corr
        if cov:
            case["covariances"] = cov
    if "coverageProbability" in inp and "coverageFactor" in inp:
        second = "coverageFactor" if list(inp).index("coverageProbability") < list(inp).index("coverageFactor") else "coverageProbability"
        fail("ERR_EXCLUSIVE_FIELDS", f"input.{second}", fields=["coverageProbability", "coverageFactor"])
    if "degreesOfFreedomRule" in inp and "coverageFactor" in inp:
        second = "coverageFactor" if list(inp).index("degreesOfFreedomRule") < list(inp).index("coverageFactor") else "degreesOfFreedomRule"
        fail("ERR_EXCLUSIVE_FIELDS", f"input.{second}", fields=["coverageFactor", "degreesOfFreedomRule"])
    if "degreesOfFreedomRule" in inp:
        case["degreesOfFreedomRule"] = dof_rule(inp["degreesOfFreedomRule"], "input.degreesOfFreedomRule")
    if "coverageProbability" in inp:
        case["coverageProbability"] = probability(inp["coverageProbability"], "input.coverageProbability")
    if "coverageFactor" in inp:
        case["coverageFactor"] = positive(inp["coverageFactor"], "input.coverageFactor")
    if "coverageProbability" not in inp and "coverageFactor" not in inp:
        fail("ERR_MISSING_ONE_OF", "input", fields=["coverageProbability", "coverageFactor"])
    if "coverageProbability" in inp:
        required(inp, "degreesOfFreedomRule", "input")
    if unknown:
        where, name = unknown[0]
        fail("ERR_UNKNOWN_SYMBOL", where, symbol=name)
    stated = {sym for sym, spec in case["quantities"].items() if spec["source"]["kind"] == "influences"}
    for i, item in enumerate(inp.get("relationships", [])):
        for j, name in enumerate(item["between"]):
            if name in stated:
                fail("ERR_DERIVED_QUANTITY", f"input.relationships[{i}].between[{j}]", symbol=name)
    for sym in sorted(case["quantities"], key=lambda x: x.encode("utf-16-be")):
        src = case["quantities"][sym]["source"]
        if src["kind"] != "influences":
            continue
        for name in sorted(src["sensitivities"], key=lambda x: x.encode("utf-16-be")):
            where = f"input.quantities.{sym}.uncertainty.sensitivities.{name}"
            if name not in case["quantities"]:
                fail("ERR_UNKNOWN_SYMBOL", where, symbol=name)
            if name in stated:
                fail("ERR_DERIVED_QUANTITY", where, symbol=name)
    check_covariances(inp, case)
    return case


def check_covariances(inp, case):
    rels = inp.get("relationships", [])
    for i, item in enumerate(rels):
        if item["kind"] != "covariance":
            continue
        a, b = item["between"]
        qa = model.read_quantity(a, case["quantities"][a], "q")
        qb = model.read_quantity(b, case["quantities"][b], "q")
        c = Fraction(Decimal(item["value"]))
        if c * c > qa.variance * qb.variance or ((qa.variance == 0 or qb.variance == 0) and c != 0):
            fail("ERR_INVALID_COVARIANCE", f"input.relationships[{i}]", first=min(a, b), second=max(a, b))


def wire_model_result(r, second_order):
    out = {
        "value": r["estimate"],
        "combinedVariance": r["combinedVariance"],
        "combinedStandardUncertainty": r["standardUncertainty"],
        "effectiveDegreesOfFreedom": r["effectiveDegreesOfFreedom"],
        "coverageFactor": r["coverage"]["factor"],
    }
    if r["coverage"]["probability"] is not None:
        out["coverageProbability"] = r["coverage"]["probability"]
    if r["coverage"]["degreesOfFreedom"] is not None:
        out["coverageDegreesOfFreedom"] = r["coverage"]["degreesOfFreedom"]
    out["expandedUncertainty"] = r["expandedUncertainty"]
    budget = []
    for row in sorted(r["budget"], key=lambda x: x["symbol"].encode("utf-16-be")):
        budget.append(
            {
                "symbol": row["symbol"],
                "kind": KIND_TO_WIRE[row["kind"]],
                "estimate": row["estimate"],
                "variance": row["variance"],
                "standardUncertainty": row["standardUncertainty"],
                "degreesOfFreedom": row["degreesOfFreedom"],
                "sensitivity": row["sensitivity"],
                "contribution": row["contribution"],
                "share": row["share"],
            }
        )
    out["budget"] = budget
    so = r["secondOrder"]
    if second_order and so.get("available"):
        out["secondOrder"] = {
            "estimateShift": so["estimateShift"],
            "variance": so["variance"],
            "standardUncertainty": so["standardUncertainty"],
            "relativeIncrease": so["relativeIncrease"],
        }
    if r.get("dominant") is not None:
        # Not a member of the protocol's result: the parameters the engine's
        # DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION must carry, which
        # e2e_compare.py checks against the engine's diagnostic.
        out["dominantNonNormalContribution"] = r["dominant"]
    return out


def check_options(op, options):
    if options is None:
        return {}
    allowed = OPTIONS_ALLOWED.get(op)
    if allowed is None:
        fail("ERR_UNKNOWN_FIELD", "options", field="options")
    fields(options, allowed, "options")
    for flag in ("secondOrder", "tree"):
        if flag in options and not isinstance(options[flag], bool):
            fail("ERR_WRONG_TYPE", f"options.{flag}", expected="boolean", found=type_name(options[flag]))
    if "monteCarlo" in options:
        fail("ERR_UNKNOWN_FIELD", "options.monteCarlo", field="monteCarlo")
    if "formulaLimits" in options:
        fl = obj(options["formulaLimits"], "options.formulaLimits")
        fields(fl, FORMULA_LIMITS, "options.formulaLimits")
        limits = {}
        for name, v in fl.items():
            p = f"options.formulaLimits.{name}"
            text, q = decimal_value(v, p)
            if q.denominator != 1:
                fail("ERR_NOT_AN_INTEGER", p)
            lo, hi = F.LIMIT_BOUNDS[name]
            if not (lo <= q <= hi):
                fail("ERR_OUT_OF_RANGE", p, minimum=str(lo), maximum=str(hi))
            limits[name] = int(q)
        options = dict(options, _limits=limits)
    return options


def op_model(inp, options):
    case = read_model(inp)
    case["_limits"] = options.get("_limits", {})
    r = model.evaluate_case(case)
    so = r["secondOrder"]
    if so.get("available"):
        SIDE["secondOrder"] = {"binary64Stable": so["binary64Stable"], "precisionRefusal": so["precisionRefusal"], "exact30": so["exact30"]}
    out = wire_model_result(r, options.get("secondOrder", True))
    for entry in out["budget"]:
        spec = inp["quantities"][entry["symbol"]]
        for key in ("unit", "source", "certificateId", "calibrationDate", "notes"):
            if key in spec:
                entry[key] = str(spec[key])
        if spec.get("metadata"):
            entry["metadata"] = {str(k): (str(v) if isinstance(v, str) else v) for k, v in spec["metadata"].items()}
    return out


def add_metadata(entries, inp):
    for entry in entries:
        spec = inp["quantities"][entry["symbol"]]
        for key in ("unit", "source", "certificateId", "calibrationDate", "notes"):
            if key in spec:
                entry[key] = str(spec[key])
        if spec.get("metadata"):
            entry["metadata"] = {str(k): (str(v) if isinstance(v, str) else v) for k, v in spec["metadata"].items()}


MAX_MEASURANDS = 64
MAX_COMPOSED_NODES = 65536


def op_joint(inp, options):
    """model.evaluateJoint (SPEC 4.4): each measurand's formula with the
    earlier measurands and the stated results written in, evaluated over its
    own quantities as model.evaluate evaluates a formula; the covariance of the
    results from their exact sensitivities and the input covariance matrix."""
    case = read_model(inp, joint=True)
    ms = inp["measurands"]
    if not isinstance(ms, list):
        fail("ERR_WRONG_TYPE", "input.measurands", expected="array", found=type_name(ms))
    if not ms:
        fail("ERR_TOO_FEW_ITEMS", "input.measurands", minimum="1")
    if len(ms) > MAX_MEASURANDS:
        fail("ERR_COLLECTION_TOO_LARGE", f"input.measurands[{MAX_MEASURANDS}]", maximum=str(MAX_MEASURANDS), scope="array")
    names = []
    for k, m in enumerate(ms):
        fields(m, {"name", "formula", "coverageProbability", "degreesOfFreedomRule", "coverageFactor"}, f"input.measurands[{k}]")
        required(m, "name", f"input.measurands[{k}]")
        required(m, "formula", f"input.measurands[{k}]")
        nm = symbol(m["name"], f"input.measurands[{k}].name")
        if nm in names:
            fail("ERR_DUPLICATE_ITEM", f"input.measurands[{k}].name", item=nm)
        text_value(m["formula"], f"input.measurands[{k}].formula")
        names.append(nm)
    for k, nm in enumerate(names):
        if nm in case["quantities"]:
            fail("ERR_DUPLICATE_ITEM", f"input.measurands[{k}].name", item=nm)
    limits = options.get("_limits", {})
    asts = []
    for k, m in enumerate(ms):
        path = f"input.measurands[{k}].formula"
        try:
            ast = F.parse(m["formula"], limits)
        except OracleError as e:
            e.path = path
            raise
        known = set(case["quantities"]) | set(names[:k])
        unknown = sorted({v for v in F.variables(ast) if v not in known}, key=lambda x: x.encode("utf-16-be"))
        if unknown:
            fail("ERR_UNKNOWN_IDENTIFIER", path, identifier=unknown[0], identifiers=unknown)
        asts.append(ast)
    quantities = {sym: model.read_quantity(sym, spec, f"input.quantities.{sym}") for sym, spec in case["quantities"].items()}
    used = set()
    for ast in asts:
        used |= set(F.variables(ast))
    for sym in list(used):
        if sym in quantities and quantities[sym].kind == "influences":
            used |= set(quantities[sym].sensitivities)
    for sym in sorted(case["quantities"], key=lambda x: x.encode("utf-16-be")):
        if sym not in used:
            fail("ERR_UNUSED_QUANTITY", f"input.quantities.{sym}", symbol=sym)
    stated = {sym: model.linear_ast(q, quantities) for sym, q in quantities.items() if q.kind == "influences"}
    elementary = [sym for sym in case["quantities"] if sym not in stated]
    # The relationships are decided over the whole table, once (SPEC 4.4):
    # a matrix of correlations that is not positive semidefinite is refused
    # even where no one measurand's quantities show it.
    table = {sym: quantities[sym] for sym in elementary}
    corr = model.read_pairs(case.get("correlations", []), "correlations", "r", table, "input.correlations")
    cov = model.read_pairs(case.get("covariances", []), "covariances", "covariance", table, "input.covariances")
    if corr or cov:
        active, entries = model.correlation_entries(elementary, table, corr, cov)
        failing, _ = model.leading_failure(active, entries)
        if failing is not None:
            raise OracleError("ERR_NOT_POSITIVE_SEMIDEFINITE", "input.relationships", symbol=failing)
    composed = {}
    results = []
    for k, (nm, ast) in enumerate(zip(names, asts)):
        path = f"input.measurands[{k}].formula"
        full = model.substitute(model.substitute(ast, composed), stated)
        if F.tree_stats(full)[0] > MAX_COMPOSED_NODES:
            fail("ERR_FORMULA_LIMIT", path, limit="maxAstNodes", maximum=str(MAX_COMPOSED_NODES))
        composed[nm] = model.substitute(ast, composed)
        own = set(F.variables(full))
        sub = {key: value for key, value in case.items() if key not in ("correlations", "covariances", "quantities", "formula")}
        sub["_ast"] = full
        sub["_path"] = path
        sub["_limits"] = limits
        sub["formula"] = ""
        sub["quantities"] = {sym: case["quantities"][sym] for sym in elementary if sym in own}
        mine = ms[k]
        if "coverageFactor" in mine or "coverageProbability" in mine:
            # The measurand's own coverage (contract 1.4) in place of the
            # request's; the cases state it validly (a probability with its
            # rule, or a factor), so no strict reader is attempted.
            for key in ("coverageProbability", "degreesOfFreedomRule", "coverageFactor"):
                sub.pop(key, None)
            if "coverageFactor" in mine:
                sub["coverageFactor"] = positive(mine["coverageFactor"], f"input.measurands[{k}].coverageFactor")
            else:
                sub["coverageProbability"] = probability(mine["coverageProbability"], f"input.measurands[{k}].coverageProbability")
                sub["degreesOfFreedomRule"] = dof_rule(mine["degreesOfFreedomRule"], f"input.measurands[{k}].degreesOfFreedomRule")
        for key, field in (("correlations", None), ("covariances", None)):
            kept = [item for item in case.get(key, []) if item["a"] in own and item["b"] in own]
            if kept:
                sub[key] = kept
        try:
            r = model.evaluate_case(sub)
        except OracleError as e:
            if e.path in (None, "formula", "input.formula"):
                e.path = path
            raise
        results.append(r)
    # The input covariance matrix over the elementary quantities.
    idx = {sym: i for i, sym in enumerate(elementary)}
    n = len(elementary)
    V = [[Fraction(0)] * n for _ in range(n)]
    for sym in elementary:
        V[idx[sym]][idx[sym]] = quantities[sym].variance
    for item in case.get("correlations", []):
        a, b = item["a"], item["b"]
        r_ = Fraction(Decimal(item["r"]))
        V[idx[a]][idx[b]] = V[idx[b]][idx[a]] = r_ * rn34.f_sqrt(quantities[a].variance * quantities[b].variance)
    for item in case.get("covariances", []):
        a, b = item["a"], item["b"]
        V[idx[a]][idx[b]] = V[idx[b]][idx[a]] = Fraction(Decimal(item["covariance"]))
    C = [[r["_c"].get(sym, Fraction(0)) for sym in elementary] for r in results]
    m = len(results)
    cov = [[sum(C[k][i] * V[i][j] * C[l][j] for i in range(n) for j in range(n) if V[i][j] != 0) for l in range(m)] for k in range(m)]
    for k in range(m):
        if cov[k][k] != results[k]["_uc2"]:
            raise AssertionError("the diagonal is not the measurand's u_c^2")
    corr = []
    for k in range(m):
        row = []
        for l in range(m):
            if cov[k][k] == 0 or cov[l][l] == 0:
                row.append(None)
                continue
            mag = rn34.f_sqrt(cov[k][l] * cov[k][l] / (cov[k][k] * cov[l][l]))
            row.append(rn34.text(-mag if cov[k][l] < 0 else mag))
        corr.append(row)
    measurands = []
    for nm, r in zip(names, results):
        out = {"name": nm}
        out.update(wire_model_result(r, options.get("secondOrder", True)))
        add_metadata(out["budget"], inp)
        measurands.append(out)
    return {
        "measurands": measurands,
        "covariance": [[rn34.text(x) for x in row] for row in cov],
        "correlation": corr,
    }


def op_formula_evaluate(inp, options):
    fields(inp, {"formula", "values"}, "input")
    required(inp, "formula", "input")
    required(inp, "values", "input")
    text_value(inp["formula"], "input.formula")
    vals = obj(inp["values"], "input.values")
    if len(vals) > 256:
        fail("ERR_COLLECTION_TOO_LARGE", "input.values", maximum="256", scope="object")
    env = {}
    for s, v in vals.items():
        symbol(s, f'input.values["{s}"]')
        env[s] = decimal_value(v, f"input.values.{s}")[1]
    ast = F.parse(inp["formula"], options.get("_limits"))
    used = F.variables(ast)
    unknown_identifiers([v for v in used if v not in env])
    for s in env:
        if s not in used:
            fail("ERR_UNUSED_QUANTITY", f"input.values.{s}", symbol=s)
    return {"value": rn34.text(F.ev(ast, env))}


SIDE = {}


def unknown_identifiers(names, path="input.formula"):
    """`ERR_UNKNOWN_IDENTIFIER` for the names of a formula that are not known, if any: `identifiers` is every one of
    them in UTF-16 order, `identifier` the first (PROTOCOL 6)."""
    names = sorted(set(names), key=model.utf16_key)
    if names:
        raise OracleError("ERR_UNKNOWN_IDENTIFIER", path, identifier=names[0], identifiers=names)


def op_formula_check(inp, options):
    fields(inp, {"formula", "variables"}, "input")
    required(inp, "formula", "input")
    text_value(inp["formula"], "input.formula")
    allowed = None
    if "variables" in inp:
        vs = inp["variables"]
        if not isinstance(vs, list):
            fail("ERR_WRONG_TYPE", "input.variables", expected="array", found=type_name(vs))
        if len(vs) > 256:
            fail("ERR_COLLECTION_TOO_LARGE", "input.variables[256]", maximum="256", scope="array")
        allowed = set()
        for i, v in enumerate(vs):
            symbol(v, f"input.variables[{i}]")
            if v in allowed:
                fail("ERR_DUPLICATE_ITEM", f"input.variables[{i}]", item=v)
            allowed.add(v)
    ast = F.parse(inp["formula"], options.get("_limits"))
    used = F.variables(ast)
    if allowed is not None:
        unknown_identifiers([v for v in used if v not in allowed])
    nodes, depth = F.tree_stats(ast)
    out = {
        "variables": sorted(used, key=lambda s: s.encode("utf-16-be")),
        "nodeCount": str(nodes),
        "depth": str(depth),
        "normalForm": F.normal_form(ast),
    }
    if options.get("tree", True):
        out["tree"] = F.tree_json(ast)
    return out


def step_error(e, index):
    err = translate(e)
    err["path"] = f"input.steps[{index}].formula"
    return err


def op_evaluate_steps(inp, options):
    fields(inp, {"values", "steps"}, "input")
    required(inp, "values", "input")
    required(inp, "steps", "input")
    seen = set()
    env = {}
    steps = []
    for key in inp:
        if key == "values":
            vals = obj(inp["values"], "input.values")
            if len(vals) > MAX_STEP_VALUES:
                fail("ERR_COLLECTION_TOO_LARGE", member_path("input.values", list(vals)[MAX_STEP_VALUES]), maximum=str(MAX_STEP_VALUES), scope="object")
            for s, v in vals.items():
                symbol(s, f'input.values["{s}"]')
                if s in seen:
                    fail("ERR_DUPLICATE_ITEM", f"input.values.{s}", item=s)
                seen.add(s)
                env[s] = decimal_value(v, f"input.values.{s}")[1]
        else:
            raw = inp["steps"]
            if not isinstance(raw, list):
                fail("ERR_WRONG_TYPE", "input.steps", expected="array", found=type_name(raw))
            if len(raw) > MAX_STEPS:
                fail("ERR_COLLECTION_TOO_LARGE", f"input.steps[{MAX_STEPS}]", maximum=str(MAX_STEPS), scope="array")
            for i, st in enumerate(raw):
                p = f"input.steps[{i}]"
                fields(st, {"name", "formula"}, p)
                required(st, "name", p)
                required(st, "formula", p)
                name = symbol(st["name"], f"{p}.name")
                if name in seen:
                    fail("ERR_DUPLICATE_ITEM", f"{p}.name", item=name)
                seen.add(name)
                text_value(st["formula"], f"{p}.formula")
                steps.append((name, st["formula"]))
            if not raw:
                fail("ERR_TOO_FEW_ITEMS", "input.steps", minimum="1")
    limits = options.get("_limits")
    ctx = dict(env)
    failed = set()
    out = []
    for i, (name, text) in enumerate(steps):
        try:
            ast = F.parse(text, limits)
            names = sorted(F.variables(ast), key=model.utf16_key)
            unknown_identifiers([v for v in names if v not in ctx and v not in failed], "formula")
            for v in names:
                if v in failed:
                    raise OracleError("ERR_DEPENDENCY_FAILED", None, step=v)
            value = F.ev(ast, ctx)
            ctx[name] = value
            out.append({"name": name, "value": rn34.text(value)})
        except OracleError as e:
            failed.add(name)
            out.append({"name": name, "error": step_error(e, i)})
    return {"steps": out}


def op_type_a(inp, options):
    fields(inp, {"observations", "averagedReadings"}, "input")
    required(inp, "observations", "input")
    src = read_source({"kind": "typeA", "observations": inp["observations"]}, "input")
    m = averaged(inp["averagedReadings"], "input.averagedReadings") if "averagedReadings" in inp else None
    return at("input.observations", lambda: type_a_result(src, m))


def type_a_result(src, m=None):
    """PROTOCOL 6: every calculation error of a series (its mean, its variance, their text) is at its `observations`
    field, never at one element. `m`: the readings averaged now (default n)."""
    xs = [Fraction(Decimal(o)) for o in src["observations"]]
    n = len(xs)
    mean = rn34.check_size(sum(xs) / n)
    s2 = rn34.check_size(sum((x - mean) ** 2 for x in xs) / (n - 1))
    vm = rn34.check_size(s2 / (n if m is None else int(m)))
    return {
        "count": str(n),
        "mean": rn34.text(mean),
        "sampleVariance": rn34.text(s2),
        "sampleStandardDeviation": rn34.text(rn34.f_sqrt(s2)),
        "varianceOfMean": rn34.text(vm),
        "standardUncertainty": rn34.text(rn34.f_sqrt(vm)),
        "degreesOfFreedom": str(n - 1),
    }


def op_type_b(inp, options):
    src = read_source(inp, "input", allow_typea=False)
    q = at("input", lambda: model.read_quantity("x", {"estimate": "0", "source": src}, "input"))
    out = {}
    if src["kind"] in ("rectangular", "triangular", "uShaped", "custom", "trapezoidal", "curvilinearTrapezoid"):
        if "halfWidth" in src:
            a = Fraction(Decimal(src["halfWidth"]))
        else:
            a = (Fraction(Decimal(src["upper"])) - Fraction(Decimal(src["lower"]))) / 2
        out["halfWidth"] = rn34.text(a)
    out["variance"] = rn34.text(q.variance)
    out["standardUncertainty"] = rn34.text(rn34.f_sqrt(q.variance))
    return out


def op_coverage_factor(inp, options):
    fields(inp, {"coverageProbability", "degreesOfFreedom", "degreesOfFreedomRule"}, "input")
    rule = dof_rule(inp["degreesOfFreedomRule"], "input.degreesOfFreedomRule") if "degreesOfFreedomRule" in inp else None
    required(inp, "coverageProbability", "input")
    p = Fraction(Decimal(probability(inp["coverageProbability"], "input.coverageProbability")))
    nu = None
    if "degreesOfFreedom" in inp:
        d = dof_value(inp["degreesOfFreedom"], "input.degreesOfFreedom")
        nu = None if d == "Infinity" else Fraction(Decimal(d))
    required(inp, "degreesOfFreedomRule", "input")
    nu = model.coverage_degrees_of_freedom(nu, rule)
    k = rn34.text(at("input.coverageProbability", lambda: rn34.quantile_rn34(p, nu)))
    return {"coverageFactor": k, "coverageDegreesOfFreedom": "Infinity" if nu is None else rn34.text(nu)}


def op_t_quantile(inp, options):
    fields(inp, {"cumulativeProbability", "degreesOfFreedom"}, "input")
    required(inp, "cumulativeProbability", "input")
    required(inp, "degreesOfFreedom", "input")
    P = Fraction(Decimal(probability(inp["cumulativeProbability"], "input.cumulativeProbability")))
    d = dof_value(inp["degreesOfFreedom"], "input.degreesOfFreedom")
    nu = None if d == "Infinity" else Fraction(Decimal(d))
    return {"quantile": rn34.text(at("input.cumulativeProbability", lambda: rn34.quantile_one_sided(P, nu)))}


def op_normal_quantile(inp, options):
    fields(inp, {"cumulativeProbability"}, "input")
    required(inp, "cumulativeProbability", "input")
    P = Fraction(Decimal(probability(inp["cumulativeProbability"], "input.cumulativeProbability")))
    return {"quantile": rn34.text(at("input.cumulativeProbability", lambda: rn34.quantile_one_sided(P, None)))}


def op_t_cdf(inp, options):
    fields(inp, {"t", "degreesOfFreedom"}, "input")
    required(inp, "t", "input")
    required(inp, "degreesOfFreedom", "input")
    t = decimal_value(inp["t"], "input.t")[1]
    d = dof_value(inp["degreesOfFreedom"], "input.degreesOfFreedom")
    nu = None if d == "Infinity" else Fraction(Decimal(d))
    return {"cdf": rn34.text(at("input.t", lambda: rn34.student_t_cdf(t, nu)))}


def op_welch(inp, options):
    fields(inp, {"terms", "correlations"}, "input")
    required(inp, "terms", "input")
    terms = obj(inp["terms"], "input.terms")
    if not terms:
        fail("ERR_TOO_FEW_ITEMS", "input.terms", minimum="1")
    names = list(terms)
    b, dofs = [], []
    for s in names:
        symbol(s, f'input.terms["{s}"]')
        t = terms[s]
        fields(t, {"scaledUncertainty", "degreesOfFreedom"}, f"input.terms.{s}")
        required(t, "scaledUncertainty", f"input.terms.{s}")
        b.append(decimal_value(t["scaledUncertainty"], f"input.terms.{s}.scaledUncertainty")[1])
        d = dof_value(t["degreesOfFreedom"], f"input.terms.{s}.degreesOfFreedom") if "degreesOfFreedom" in t else "Infinity"
        dofs.append(None if d == "Infinity" else Fraction(Decimal(d)))
    n = len(names)
    idx = {s: i for i, s in enumerate(names)}
    rho = {}
    for i, item in enumerate(inp.get("correlations", [])):
        ip = f"input.correlations[{i}]"
        fields(item, {"between", "value"}, ip)
        required(item, "between", ip)
        required(item, "value", ip)
        a, c = item["between"]
        for j, s in enumerate((a, c)):
            if s not in terms:
                fail("ERR_UNKNOWN_SYMBOL", f"{ip}.between[{j}]", symbol=s)
        if a == c:
            fail("ERR_SELF_RELATIONSHIP", f"{ip}.between", symbol=a)
        r = decimal_value(item["value"], f"{ip}.value")[1]
        if not (-1 <= r <= 1):
            fail("ERR_INVALID_CORRELATION", f"{ip}.value")
        key = frozenset((a, c))
        if key in rho:
            fail("ERR_DUPLICATE_RELATIONSHIP", ip, first=min(a, c), second=max(a, c))
        rho[key] = (a, c, r)
    active = sorted((s for s in names if b[idx[s]] != 0), key=model.utf16_key)
    entries = {}
    pos = {s: i for i, s in enumerate(active)}
    for a, c, r in rho.values():
        if a in pos and c in pos:
            entries[(pos[a], pos[c])] = r
    if len(active) > 1:
        failing, _ = model.leading_failure(active, entries)
        if failing is not None:
            fail("ERR_COVARIANCE_NOT_PSD", "input.correlations", symbol=failing)
    V = [[Fraction(0)] * n for _ in range(n)]
    for i in range(n):
        V[i][i] = b[i] * b[i]
    for a, c, r in rho.values():
        V[idx[a]][idx[c]] = V[idx[c]][idx[a]] = r * b[idx[a]] * b[idx[c]]
    ones = [Fraction(1)] * n
    uc2 = sum(V[i][j] for i in range(n) for j in range(n))
    if uc2 < 0:
        for i in sorted(range(n), key=lambda k: model.utf16_key(names[k])):
            if sum(V[i][j] for j in range(n)) < 0:
                fail("ERR_COVARIANCE_NOT_PSD", "input.correlations", symbol=names[i])
    if uc2 == 0:
        nu_eff = None
    else:
        den = model.welch(ones, V, dofs)
        nu_eff = None if den == 0 else uc2 * uc2 / den
    return {"combinedVariance": rn34.text(uc2), "effectiveDegreesOfFreedom": "Infinity" if nu_eff is None else rn34.text(nu_eff)}


def op_fit(inp, options):
    """curve.fit (contract 1.3, SPEC 4.5), in exact fractions: the normal
    equations N b = r solved by Gauss-Jordan on Fractions (the first non-zero
    pivot of each column; none is ERR_SINGULAR_DESIGN), RSS from the
    residuals themselves (Σ w (y − φᵀb)², not the engine's yᵀWy − bᵀr), and
    every figure rounded once by rn34. Written from SPEC 4.5 and PROTOCOL 4.8
    alone; a strict reader is not attempted (the cases are valid requests or
    carry one fault the calculation finds)."""
    fields(inp, {"model", "points", "evaluateAt", "evaluateAtRegressors", "coverageProbability", "degreesOfFreedomRule", "coverageFactor", "parameterNames", "observationPrefix", "quantities", "relationships"}, "input")
    required(inp, "model", "input")
    required(inp, "points", "input")
    spec = inp["model"]
    kind = spec["kind"]
    intercept = spec.get("intercept", True)
    F_ = lambda v: Fraction(Decimal(str(v)))
    if kind == "polynomial":
        degree = int(spec["degree"])
        center = F_(spec.get("center", "0"))
        powers = list(range(0 if intercept else 1, degree + 1))

        def basis(x):
            t = F_(x) - center
            return [t ** k for k in powers]

        default_names = [f"b{k}" for k in powers]
    else:
        count = int(spec["regressors"])

        def basis(xs):
            return ([Fraction(1)] if intercept else []) + [F_(v) for v in xs]

        default_names = (["b0"] if intercept else []) + [f"b{j}" for j in range(1, count + 1)]
    points = inp["points"]
    if "quantities" in inp:
        return fit_shared(inp, kind, intercept, basis, default_names, F_)
    stated = "standardUncertainty" in points[0]
    rows, ys, ws = [], [], []
    for point in points:
        rows.append(basis(point["x"] if kind == "polynomial" else point["regressors"]))
        ys.append(F_(point["y"]))
        if stated:
            u = F_(point["standardUncertainty"])
            ws.append(1 / (u * u))
        elif "weight" in point:
            ws.append(F_(point["weight"]))
        else:
            ws.append(Fraction(1))
    n, p = len(rows), len(default_names)
    if n < p + (0 if stated else 1):
        fail("ERR_TOO_FEW_ITEMS", "input.points", minimum=str(p + (0 if stated else 1)))
    N = [[sum(w * row[k] * row[l] for row, w in zip(rows, ws)) for l in range(p)] for k in range(p)]
    r = [sum(w * row[k] * y for row, w, y in zip(rows, ws, ys)) for k in range(p)]
    left = [list(line) for line in N]
    inv = [[Fraction(int(i == j)) for j in range(p)] for i in range(p)]
    for col in range(p):
        pivot = next((row for row in range(col, p) if left[row][col] != 0), None)
        if pivot is None:
            fail("ERR_SINGULAR_DESIGN", "input.points", parameters=str(p))
        left[col], left[pivot] = left[pivot], left[col]
        inv[col], inv[pivot] = inv[pivot], inv[col]
        pv = left[col][col]
        left[col] = [v / pv for v in left[col]]
        inv[col] = [v / pv for v in inv[col]]
        for row in range(p):
            if row != col and left[row][col] != 0:
                factor = left[row][col]
                left[row] = [a - factor * b for a, b in zip(left[row], left[col])]
                inv[row] = [a - factor * b for a, b in zip(inv[row], inv[col])]
    b = [sum(inv[k][l] * r[l] for l in range(p)) for k in range(p)]
    rss = sum(w * (y - sum(bk * f for bk, f in zip(b, row))) ** 2 for row, w, y in zip(rows, ws, ys))
    dof = n - p
    scale = Fraction(1) if stated else rss / dof
    C = [[scale * inv[k][l] for l in range(p)] for k in range(p)]
    names = list(inp.get("parameterNames", default_names))
    prefix = inp.get("observationPrefix", "y")
    out = {
        "parameters": [{"name": names[k], "value": rn34.text(b[k]), "standardUncertainty": rn34.text(rn34.f_sqrt(C[k][k]))} for k in range(p)],
        "covariance": [[rn34.text(C[k][l]) for l in range(p)] for k in range(p)],
    }
    corr = []
    for k in range(p):
        line = []
        for l in range(p):
            if scale == 0 or inv[k][k] == 0 or inv[l][l] == 0:
                line.append(None)
            elif k == l:
                line.append("1")
            else:
                root = rn34.f_sqrt(inv[k][l] ** 2 / (inv[k][k] * inv[l][l]))
                line.append(rn34.text(-root if inv[k][l] < 0 else root))
        corr.append(line)
    out["correlation"] = corr
    out["degreesOfFreedom"] = "Infinity" if stated else str(dof)
    out["residualDegreesOfFreedom"] = str(dof)
    out["residualSumOfSquares"] = rn34.text(rss)
    if not stated:
        out["residualStandardDeviation"] = rn34.text(rn34.f_sqrt(rss / dof))
    wsum = sum(ws)
    if intercept:
        mean = sum(w * y for w, y in zip(ws, ys)) / wsum
        tss = sum(w * (y - mean) ** 2 for w, y in zip(ws, ys))
    else:
        tss = sum(w * y * y for w, y in zip(ws, ys))
    if tss != 0:
        out["rSquared"] = rn34.text(1 - rss / tss)
    k_factor = None
    taken = None
    if "coverageFactor" in inp:
        k_factor = F_(inp["coverageFactor"])
    elif "coverageProbability" in inp:
        prob = F_(inp["coverageProbability"])
        rule = inp["degreesOfFreedomRule"]
        nu = None if stated else Fraction(dof)
        nu = model.coverage_degrees_of_freedom(nu, rule)
        k_factor = rn34.quantile_rn34(prob, nu)
        taken = "Infinity" if nu is None else rn34.text(nu)
    predictions = []
    asked = inp.get("evaluateAt", []) if kind == "polynomial" else inp.get("evaluateAtRegressors", [])
    for x in asked:
        row = basis(x)
        value = sum(bk * f for bk, f in zip(b, row))
        var = sum(row[k] * C[k][l] * row[l] for k in range(p) for l in range(p))
        u = rn34.f_sqrt(var)
        entry = {("x" if kind == "polynomial" else "regressors"): (rn34.text(F_(x)) if kind == "polynomial" else [rn34.text(F_(v)) for v in x]), "value": rn34.text(value), "standardUncertainty": rn34.text(u)}
        if k_factor is not None:
            entry["coverageFactor"] = rn34.text(k_factor)
            if taken is not None:
                entry["coverageDegreesOfFreedom"] = taken
            entry["expandedUncertainty"] = rn34.text(k_factor * u)
        predictions.append(entry)
    out["predictions"] = predictions
    fitted = []
    for row, y in zip(rows, ys):
        value = sum(bk * f for bk, f in zip(b, row))
        u = rn34.f_sqrt(sum(row[k] * C[k][l] * row[l] for k in range(p) for l in range(p)))
        entry = {"value": rn34.text(value), "standardUncertainty": rn34.text(u), "residual": rn34.text(y - value)}
        if k_factor is not None:
            entry["coverageFactor"] = rn34.text(k_factor)
            if taken is not None:
                entry["coverageDegreesOfFreedom"] = taken
            entry["expandedUncertainty"] = rn34.text(k_factor * u)
        fitted.append(entry)
    out["fitted"] = fitted
    if n + p <= 256:
        quantities = {}
        for i, point in enumerate(points):
            unc = {"kind": "standard"}
            if stated:
                unc["standardUncertainty"] = rn34.text(F_(point["standardUncertainty"]))
            else:
                unc["variance"] = rn34.text(scale / ws[i])
            quantities[f"{prefix}{i + 1}"] = {"estimate": rn34.text(ys[i]), "uncertainty": unc, "degreesOfFreedom": out["degreesOfFreedom"]}
        for k in range(p):
            sens = {f"{prefix}{i + 1}": rn34.text(sum(inv[k][l] * rows[i][l] for l in range(p)) * ws[i]) for i in range(n)}
            quantities[names[k]] = {"estimate": rn34.text(b[k]), "uncertainty": {"kind": "influences", "sensitivities": sens}}
        out["quantities"] = quantities
    return out


def fraction_sqrt(q):
    """The square root of a fraction that is the square of one; None otherwise."""
    num, den = isqrt(q.numerator), isqrt(q.denominator)
    if num * num == q.numerator and den * den == q.denominator:
        return Fraction(num, den)
    return None


def solve_inverse(M):
    """The inverse of a square matrix of Fractions by Gauss-Jordan; None when singular."""
    size = len(M)
    left = [list(line) for line in M]
    inv = [[Fraction(int(i == j)) for j in range(size)] for i in range(size)]
    for col in range(size):
        pivot = next((row for row in range(col, size) if left[row][col] != 0), None)
        if pivot is None:
            return None
        left[col], left[pivot] = left[pivot], left[col]
        inv[col], inv[pivot] = inv[pivot], inv[col]
        pv = left[col][col]
        left[col] = [v / pv for v in left[col]]
        inv[col] = [v / pv for v in inv[col]]
        for row in range(size):
            if row != col and left[row][col] != 0:
                factor = left[row][col]
                left[row] = [a - factor * b for a, b in zip(left[row], left[col])]
                inv[row] = [a - factor * b for a, b in zip(inv[row], inv[col])]
    return inv


def fit_shared(inp, kind, intercept, basis, default_names, F_):
    """curve.fit with observations that share influences (contract 1.4, SPEC 4.5):
    generalised least squares written from SPEC 4.5 and PROTOCOL 4.8 alone, V = D + C U Cᵀ
    formed and inverted outright in exact fractions (the engine never forms V⁻¹: it
    applies Woodbury's identity), N = ΦᵀV⁻¹Φ, b = N⁻¹ΦᵀV⁻¹y, U(b) = N⁻¹, χ² = rᵀV⁻¹r
    from the residuals, R² about the generalised mean, and each value read from the fit
    at its own ν_eff = (φᵀN⁻¹φ)²/Σ (Welch–Satterthwaite over the shared contributions
    alone, the own parts being of infinite degrees of freedom). The shared quantities
    are read as model.evaluate reads them; a correlation is between quantities whose
    variances' product is a square (the cases are written so), the oracle refusing to
    guess otherwise."""
    points = inp["points"]
    probe = {"formula": "0", "quantities": inp["quantities"], "coverageFactor": "1"}
    if "relationships" in inp:
        probe["relationships"] = inp["relationships"]
    case = read_model(probe)
    symbols = list(case["quantities"])
    shared = {sym: model.read_quantity(sym, spec, f"input.quantities.{sym}") for sym, spec in case["quantities"].items()}
    m = len(symbols)
    U = [[Fraction(0)] * m for _ in range(m)]
    for a, sym in enumerate(symbols):
        U[a][a] = shared[sym].variance
    position = {sym: a for a, sym in enumerate(symbols)}
    for item in inp.get("relationships", []):
        a, b = (position[item["between"][0]], position[item["between"][1]])
        value = F_(item["value"])
        if item["kind"] == "covariance":
            U[a][b] = U[b][a] = value
        else:
            root = fraction_sqrt(U[a][a] * U[b][b])
            if root is None:
                raise AssertionError("oracle: a correlation between quantities whose variances' product is not a square")
            U[a][b] = U[b][a] = value * root
    rows, ys, own, Cs = [], [], [], []
    for point in points:
        rows.append(basis(point["x"] if kind == "polynomial" else point["regressors"]))
        ys.append(F_(point["y"]))
        own.append(F_(point["standardUncertainty"]) ** 2)
        line = [Fraction(0)] * m
        for sym, value in point.get("influences", {}).items():
            line[position[sym]] = F_(value)
        Cs.append(line)
    n, p = len(rows), len(default_names)
    if n < p:
        fail("ERR_TOO_FEW_ITEMS", "input.points", minimum=str(p))
    V = [[(own[i] if i == j else Fraction(0)) + sum(Cs[i][a] * U[a][c] * Cs[j][c] for a in range(m) for c in range(m)) for j in range(n)] for i in range(n)]
    W = solve_inverse(V)
    WPhi = [[sum(W[i][j] * rows[j][k] for j in range(n)) for k in range(p)] for i in range(n)]
    N = [[sum(rows[i][k] * WPhi[i][l] for i in range(n)) for l in range(p)] for k in range(p)]
    Ninv = solve_inverse(N)
    if Ninv is None:
        fail("ERR_SINGULAR_DESIGN", "input.points", parameters=str(p))
    A = [[sum(Ninv[k][l] * WPhi[i][l] for l in range(p)) for i in range(n)] for k in range(p)]
    b = [sum(A[k][i] * ys[i] for i in range(n)) for k in range(p)]
    AC = [[sum(A[k][i] * Cs[i][a] for i in range(n)) for a in range(m)] for k in range(p)]
    res = [ys[i] - sum(b[k] * rows[i][k] for k in range(p)) for i in range(n)]
    chi2 = sum(res[i] * W[i][j] * res[j] for i in range(n) for j in range(n))
    if intercept:
        weight_sum = sum(W[i][j] for i in range(n) for j in range(n))
        mean = sum(W[i][j] * ys[j] for i in range(n) for j in range(n)) / weight_sum
        dev = [y - mean for y in ys]
    else:
        dev = list(ys)
    tss = sum(dev[i] * W[i][j] * dev[j] for i in range(n) for j in range(n))
    names = list(inp.get("parameterNames", default_names))
    prefix = inp.get("observationPrefix", "y")
    out = {
        "parameters": [{"name": names[k], "value": rn34.text(b[k]), "standardUncertainty": rn34.text(rn34.f_sqrt(Ninv[k][k]))} for k in range(p)],
        "covariance": [[rn34.text(Ninv[k][l]) for l in range(p)] for k in range(p)],
    }
    corr = []
    for k in range(p):
        line = []
        for l in range(p):
            if Ninv[k][k] == 0 or Ninv[l][l] == 0:
                line.append(None)
            elif k == l:
                line.append("1")
            else:
                root = rn34.f_sqrt(Ninv[k][l] ** 2 / (Ninv[k][k] * Ninv[l][l]))
                line.append(rn34.text(-root if Ninv[k][l] < 0 else root))
        corr.append(line)
    out["correlation"] = corr
    out["degreesOfFreedom"] = "Infinity"
    out["residualDegreesOfFreedom"] = str(n - p)
    out["residualSumOfSquares"] = rn34.text(chi2)
    if tss != 0:
        out["rSquared"] = rn34.text(1 - chi2 / tss)
    dofs = [shared[sym].dof for sym in symbols]
    finite = any(d is not None for d in dofs)
    rule = inp.get("degreesOfFreedomRule")
    factors = {}

    def read(row):
        value = sum(bk * f for bk, f in zip(b, row))
        var = sum(row[k] * Ninv[k][l] * row[l] for k in range(p) for l in range(p))
        u = rn34.f_sqrt(var)
        entry = {"value": rn34.text(value), "standardUncertainty": rn34.text(u)}
        if "coverageFactor" in inp:
            k_factor = F_(inp["coverageFactor"])
            entry["coverageFactor"] = rn34.text(k_factor)
            entry["expandedUncertainty"] = rn34.text(k_factor * u)
        elif "coverageProbability" in inp:
            nu = None
            if finite and var != 0:
                s = [sum(row[k] * AC[k][a] for k in range(p)) for a in range(m)]
                u_shared2 = sum(s[a] * U[a][c] * s[c] for a in range(m) for c in range(m))
                den = model.welch(s, U, dofs)
                if u_shared2 != 0 and den != 0:
                    nu = rn34.round34(var * var / den)
            nu = model.coverage_degrees_of_freedom(nu, rule)
            prob = F_(inp["coverageProbability"])
            key = (prob, nu)
            if key not in factors:
                factors[key] = rn34.quantile_rn34(prob, nu)
            k_factor = factors[key]
            entry["coverageFactor"] = rn34.text(k_factor)
            entry["coverageDegreesOfFreedom"] = "Infinity" if nu is None else rn34.text(nu)
            entry["expandedUncertainty"] = rn34.text(k_factor * u)
        return value, entry

    predictions = []
    asked = inp.get("evaluateAt", []) if kind == "polynomial" else inp.get("evaluateAtRegressors", [])
    for x in asked:
        _, entry = read(basis(x))
        where = {("x" if kind == "polynomial" else "regressors"): (rn34.text(F_(x)) if kind == "polynomial" else [rn34.text(F_(v)) for v in x])}
        predictions.append({**where, **entry})
    out["predictions"] = predictions
    fitted = []
    for row, y in zip(rows, ys):
        value, entry = read(row)
        entry["residual"] = rn34.text(y - value)
        fitted.append(entry)
    out["fitted"] = fitted
    if n + p + m <= 256:
        quantities = {}
        for i, point in enumerate(points):
            unc = {"kind": "standard", "standardUncertainty": rn34.text(F_(point["standardUncertainty"]))}
            quantities[f"{prefix}{i + 1}"] = {"estimate": rn34.text(ys[i]), "uncertainty": unc, "degreesOfFreedom": "Infinity"}
        for k in range(p):
            sens = {f"{prefix}{i + 1}": rn34.text(A[k][i]) for i in range(n)}
            for a, sym in enumerate(symbols):
                sens[sym] = rn34.text(AC[k][a])
            quantities[names[k]] = {"estimate": rn34.text(b[k]), "uncertainty": {"kind": "influences", "sensitivities": sens}}
        out["quantities"] = quantities
    return out


HANDLERS = {
    "formula.check": op_formula_check,
    "model.evaluate": op_model,
    "model.evaluateJoint": op_joint,
    "formula.evaluate": op_formula_evaluate,
    "formula.evaluateSteps": op_evaluate_steps,
    "uncertainty.typeA": op_type_a,
    "uncertainty.typeB": op_type_b,
    "statistics.coverageFactor": op_coverage_factor,
    "statistics.studentTQuantile": op_t_quantile,
    "statistics.studentTCdf": op_t_cdf,
    "statistics.normalQuantile": op_normal_quantile,
    "statistics.welchSatterthwaite": op_welch,
    "curve.fit": op_fit,
}

CODE_MAP = {
    "ERR_PARSE": "ERR_FORMULA_SYNTAX",
    "ERR_ARITY": "ERR_WRONG_ARITY",
    "ERR_MISSING_QUANTITY": "ERR_UNKNOWN_IDENTIFIER",
    "ERR_NONSMOOTH": "ERR_NON_DIFFERENTIABLE_MODEL",
    "ERR_NOT_POSITIVE_SEMIDEFINITE": "ERR_COVARIANCE_NOT_PSD",
    "ERR_AMBIGUOUS_COVERAGE": "ERR_EXCLUSIVE_FIELDS",
}


def translate(e):
    code = CODE_MAP.get(e.code, e.code)
    path = e.path
    p = dict(e.params)
    if e.code == "ERR_LIMIT":
        code = "ERR_FORMULA_LIMIT"
        path = "input.formula"
    if path in (None, "formula"):
        path = "input.formula"
    if code == "ERR_UNKNOWN_FUNCTION":
        p = {"function": p["function"]}
    elif code == "ERR_WRONG_ARITY":
        lo, hi = p["minimum"], p["maximum"]
        p = {"function": p["function"], "minimum": lo, "found": p["found"]}
        if hi is not None:
            p["maximum"] = hi
    elif code == "ERR_DIVISION_BY_ZERO":
        p = {}
    elif code == "ERR_UNKNOWN_IDENTIFIER":
        first = p.get("identifier", p.get("symbol", ""))
        p = {"identifier": first, "identifiers": list(p.get("identifiers", [first]))}
    elif code == "ERR_RESULT_RANGE":
        p = {}
    if "fields" in p and isinstance(p["fields"], str):
        p["fields"] = p["fields"].split(",")
    out = {}
    for k, v in p.items():
        out[k] = [str(x) for x in v] if isinstance(v, list) else str(v)
    return {"code": code, "path": path, "params": out}


TOKEN_CODES = {
    "ERR_WRONG_TYPE",
    "ERR_UNKNOWN_FIELD",
    "ERR_UNKNOWN_OPERATION",
    "ERR_UNKNOWN_VARIANT",
    "ERR_INVALID_NUMBER",
    "ERR_INVALID_IDENTIFIER",
    "ERR_NEGATIVE_VALUE",
    "ERR_NOT_POSITIVE",
    "ERR_INVALID_PROBABILITY",
    "ERR_INVALID_CORRELATION",
    "ERR_INVALID_LIMITS",
    "ERR_NOT_AN_INTEGER",
    "ERR_OUT_OF_RANGE",
    "ERR_COLLECTION_TOO_LARGE",
    "ERR_DUPLICATE_ITEM",
    "ERR_EXCLUSIVE_FIELDS",
    "ERR_SELF_RELATIONSHIP",
    "ERR_DUPLICATE_RELATIONSHIP",
}


def parse_json(text):
    root, err = jsonread.read(text)
    if err is not None:
        raise err
    return root


def run_request(req, partial=False):
    obj(req, "")
    fields(req, {"op", "options", "input"}, "")
    if "op" not in req:
        fail("ERR_MISSING_FIELD", "op", field="op")
    op = req["op"]
    text_value(op, "op")
    if op == "info" and partial:
        return None
    if op not in OPS or op not in HANDLERS:
        fail("ERR_UNKNOWN_OPERATION", "op", value=op, allowed=OPS)
    options = check_options(op, req.get("options")) if "options" in req else {}
    if "input" not in req:
        fail("ERR_MISSING_FIELD", "input", field="input")
    SIDE.clear()
    return {"ok": True, "result": HANDLERS[op](req["input"], options)}


def handle_text(text):
    root, err = jsonread.read(text)
    try:
        if err is not None:
            if root is not None:
                try:
                    run_request(root, partial=True)
                except OracleError as e2:
                    if e2.code in TOKEN_CODES:
                        raise e2
            raise err
        return run_request(root)
    except OracleError as e:
        return {"ok": False, "error": translate(e)}


def case_to_request(case, options=None):
    inp = {"formula": case["formula"], "quantities": {}}
    for sym, spec in case["quantities"].items():
        src = spec["source"]
        kind = KIND_TO_WIRE[src["kind"]]
        u = {"kind": kind}
        if kind == "standard":
            u["standardUncertainty"] = src["u"]
        elif kind == "typeA":
            u["observations"] = list(src["observations"])
        elif kind == "normal":
            u["expandedUncertainty"] = src["expandedUncertainty"]
            u["coverageFactor"] = src["coverageFactor"]
        else:
            if "halfWidth" in src:
                u["halfWidth"] = src["halfWidth"]
            else:
                u["limits"] = {"lower": src["lower"], "upper": src["upper"]}
            if kind == "custom":
                u["divisor"] = src["divisor"]
        q = {}
        if "estimate" in spec:
            q["estimate"] = spec["estimate"]
        q["uncertainty"] = u
        dof = spec.get("degreesOfFreedom")
        if dof is not None:
            q["degreesOfFreedom"] = dof
        if "sensitivity" in spec:
            q["sensitivity"] = spec["sensitivity"]
        inp["quantities"][sym] = q
    rel = []
    for item in case.get("correlations", []):
        rel.append({"kind": "correlation", "between": [item["a"], item["b"]], "value": item["r"]})
    for item in case.get("covariances", []):
        rel.append({"kind": "covariance", "between": [item["a"], item["b"]], "value": item["covariance"]})
    if rel:
        inp["relationships"] = rel
    if "coverageProbability" in case:
        inp["coverageProbability"] = case["coverageProbability"]
        inp["degreesOfFreedomRule"] = case.get("degreesOfFreedomRule", "fractional")
    if "coverageFactor" in case:
        inp["coverageFactor"] = case["coverageFactor"]
    return {"op": "model.evaluate", "options": options if options is not None else {}, "input": inp}


NUMERIC_KEYS = {"variance", "standardDeviation", "beta", "limitHalfWidth", "averagedReadings", "estimate", "standardUncertainty", "halfWidth", "expandedUncertainty", "coverageFactor", "divisor", "degreesOfFreedom", "sensitivity", "value", "lower", "upper", "coverageProbability", "cumulativeProbability", "t", "scaledUncertainty"}


def bare_marked(x, key=None, in_numbers=False):
    if isinstance(x, dict):
        return {k: bare_marked(v, k) for k, v in x.items()}
    if isinstance(x, list):
        return [bare_marked(v, key, in_numbers or key == "observations") for v in x]
    if isinstance(x, str) and (key in NUMERIC_KEYS or in_numbers) and RFC_NUMBER.match(x) and zlib.crc32(x.encode()) % 6 == 0:
        return "@@NUM@@" + x
    return x


def dumps_request(req):
    s = json.dumps(bare_marked(req), separators=(",", ":"))
    return re.sub(r'"@@NUM@@([^"]*)"', r"\1", s)


def formula_request(formula, values):
    return {"op": "formula.evaluate", "input": {"formula": formula, "values": values}}

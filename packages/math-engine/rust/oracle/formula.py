import math
import re
import sys
from decimal import Decimal
from fractions import Fraction

import rn34
from rn34 import OracleError

DEFAULT_LIMITS = {
    "maxExpressionLength": 2000,
    "maxAstDepth": 256,
    "maxAstNodes": 512,
    "maxIdentifierLength": 96,
    "maxNumberLiteralLength": 128,
    "maxSignificantDigits": 128,
    "maxExponentMagnitude": 12,
}
LIMIT_BOUNDS = {
    "maxExpressionLength": (1, 20000),
    "maxAstDepth": (1, 512),
    "maxAstNodes": (1, 10000),
    "maxIdentifierLength": (1, 256),
    "maxNumberLiteralLength": (1, 512),
    "maxSignificantDigits": (1, 512),
    "maxExponentMagnitude": (0, 4931),
}
sys.setrecursionlimit(50000)

ARITY = {
    "sqrt": (1, 1),
    "abs": (1, 1),
    "sin": (1, 1),
    "cos": (1, 1),
    "tan": (1, 1),
    "asin": (1, 1),
    "acos": (1, 1),
    "atan": (1, 1),
    "log": (1, 1),
    "log10": (1, 1),
    "exp": (1, 1),
    "min": (1, None),
    "max": (1, None),
    "floor": (1, 1),
    "ceil": (1, 1),
    "round": (1, 1),
    "if_zero": (3, 3),
    "student_t_inverse_2t": (2, 2),
    "pi": (0, 0),
}

NONSMOOTH = {"abs", "floor", "ceil", "round", "min", "max", "if_zero", "student_t_inverse_2t"}

NUMBER = re.compile(r"(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?")
IDENT = re.compile(r"[A-Za-z_][A-Za-z0-9_]*")

ZERO = ("num", Fraction(0))
ONE = ("num", Fraction(1))


def utf16(src, index):
    return len(src[:index].encode("utf-16-le")) // 2


def limit_error(name, limits):
    return OracleError("ERR_LIMIT", "formula", limit=name, maximum=limits[name])


class Lexer:
    def __init__(self, src, limits):
        self.src = src
        self.limits = limits
        self.i = 0

    def syntax(self, index, found):
        return OracleError("ERR_PARSE", "formula", position=utf16(self.src, index), found=found)

    def next(self):
        src, lim = self.src, self.limits
        while self.i < len(src) and src[self.i] in " \t\r\n":
            self.i += 1
        i = self.i
        if i >= len(src):
            return ("eof", "", len(src))
        c = src[i]
        if c.isascii() and (c.isdigit() or (c == "." and i + 1 < len(src) and src[i + 1].isdigit())):
            m = NUMBER.match(src, i)
            lit = m.group(0)
            self.i = m.end()
            if len(lit) > lim["maxNumberLiteralLength"]:
                raise limit_error("maxNumberLiteralLength", lim)
            if len(Decimal(lit).as_tuple().digits) > lim["maxSignificantDigits"]:
                raise limit_error("maxSignificantDigits", lim)
            written = re.search(r"[eE]([+-]?\d+)$", lit)
            if written and abs(int(written.group(1))) > lim["maxExponentMagnitude"]:
                raise limit_error("maxExponentMagnitude", lim)
            return ("num", lit, i)
        if c.isascii() and (c.isalpha() or c == "_"):
            m = IDENT.match(src, i)
            self.i = m.end()
            if len(m.group(0)) > lim["maxIdentifierLength"]:
                raise limit_error("maxIdentifierLength", lim)
            return ("id", m.group(0), i)
        if c in "+-*/^(),":
            self.i = i + 1
            return ("op", c, i)
        raise self.syntax(i, c)


class Parser:
    def __init__(self, src, limits):
        self.src = src
        self.limits = limits
        self.lexer = Lexer(src, limits)
        self.tok = self.lexer.next()
        self.nodes = 0

    def eat(self):
        t = self.tok
        self.tok = self.lexer.next()
        return t

    def fail_at(self, tok):
        return OracleError("ERR_PARSE", "formula", position=utf16(self.src, tok[2]), found=tok[1])

    def expect(self, v):
        if self.tok[0] != "op" or self.tok[1] != v:
            raise self.fail_at(self.tok)
        return self.eat()

    def make(self, node, depth):
        self.nodes += 1
        if self.nodes > self.limits["maxAstNodes"]:
            raise limit_error("maxAstNodes", self.limits)
        if depth > self.limits["maxAstDepth"]:
            raise limit_error("maxAstDepth", self.limits)
        return node, depth

    def parse(self):
        e, _ = self.additive()
        if self.tok[0] != "eof":
            raise self.fail_at(self.tok)
        return e

    def additive(self):
        n, d = self.multiplicative()
        while self.tok[0] == "op" and self.tok[1] in "+-":
            op = self.eat()[1]
            r, rd = self.multiplicative()
            n, d = self.make(("bin", op, n, r), 1 + max(d, rd))
        return n, d

    def multiplicative(self):
        n, d = self.unary()
        while self.tok[0] == "op" and self.tok[1] in "*/":
            op = self.eat()[1]
            r, rd = self.unary()
            n, d = self.make(("bin", op, n, r), 1 + max(d, rd))
        return n, d

    def unary(self):
        if self.tok[0] == "op" and self.tok[1] in "+-":
            sign = self.eat()[1]
            a, d = self.unary()
            if sign == "-":
                return self.make(("neg", a), d + 1)
            return a, d
        return self.power()

    def power(self):
        base, bd = self.primary()
        if self.tok[0] == "op" and self.tok[1] == "^":
            self.eat()
            e, ed = self.unary()
            return self.make(("bin", "^", base, e), 1 + max(bd, ed))
        return base, bd

    def primary(self):
        tok = self.tok
        if tok[0] == "num":
            self.eat()
            return self.make(("num", Fraction(Decimal(tok[1]))), 1)
        if tok[0] == "id":
            self.eat()
            if self.tok[0] == "op" and self.tok[1] == "(":
                if tok[1] not in ARITY:
                    raise OracleError("ERR_UNKNOWN_FUNCTION", "formula", function=tok[1], position=utf16(self.src, tok[2]))
                return self.call(tok[1])
            return self.make(("var", tok[1]), 1)
        if tok[0] == "op" and tok[1] == "(":
            self.eat()
            e = self.additive()
            self.expect(")")
            return e
        raise self.fail_at(tok)

    def call(self, name):
        self.expect("(")
        args, depth = [], 0
        if not (self.tok[0] == "op" and self.tok[1] == ")"):
            while True:
                a, d = self.additive()
                args.append(a)
                depth = max(depth, d)
                if self.tok[0] == "op" and self.tok[1] == ",":
                    self.eat()
                    continue
                break
        self.expect(")")
        lo, hi = ARITY[name]
        if len(args) < lo or (hi is not None and len(args) > hi):
            raise OracleError("ERR_ARITY", "formula", function=name, expected=f"{lo}..{hi if hi is not None else 'n'}", found=len(args))
        return self.make(("call", name, tuple(args)), 1 + depth)


def parse(src, limits=None):
    limits = dict(DEFAULT_LIMITS, **(limits or {}))
    if len(src.encode("utf-16-le")) // 2 > limits["maxExpressionLength"]:
        raise limit_error("maxExpressionLength", limits)
    return Parser(src, limits).parse()


def tree_stats(node):
    k = node[0]
    if k in ("num", "var"):
        return 1, 1
    if k == "neg":
        n, d = tree_stats(node[1])
        return n + 1, d + 1
    if k == "bin":
        n1, d1 = tree_stats(node[2])
        n2, d2 = tree_stats(node[3])
        return n1 + n2 + 1, 1 + max(d1, d2)
    n, d = 1, 0
    for a in node[2]:
        an, ad = tree_stats(a)
        n += an
        d = max(d, ad)
    return n, d + 1


LEVEL_CALL = 5


def node_level(node):
    k = node[0]
    if k == "bin":
        return {"+": 1, "-": 1, "*": 2, "/": 2, "^": 4}[node[1]]
    if k == "neg":
        return 3
    return 5


def tree_json(node):
    k = node[0]
    if k == "num":
        return {"kind": "literal", "value": literal_text(node[1])}
    if k == "var":
        return {"kind": "variable", "name": node[1]}
    if k == "neg":
        return {"kind": "negate", "operand": tree_json(node[1])}
    if k == "bin":
        return {"kind": "binary", "operator": node[1], "left": tree_json(node[2]), "right": tree_json(node[3])}
    return {"kind": "call", "function": node[1], "arguments": [tree_json(a) for a in node[2]]}


def literal_text(q):
    d = Decimal(q.numerator) / Decimal(q.denominator) if q.denominator != 1 else Decimal(q.numerator)
    return rn34.decimal_text(d, EXACT_CTX)


EXACT_CTX = rn34.decimal.Context(prec=5000, rounding=rn34.decimal.ROUND_HALF_EVEN, Emin=rn34.decimal.MIN_EMIN, Emax=rn34.decimal.MAX_EMAX)


def normal_form(node):
    def operand(child, minimum):
        t = normal_form(child)
        return f"({t})" if node_level(child) < minimum else t

    k = node[0]
    if k == "num":
        return literal_text(node[1])
    if k == "var":
        return node[1]
    if k == "neg":
        return "-" + operand(node[1], 3)
    if k == "bin":
        op = node[1]
        left, right = {"+": (1, 2), "-": (1, 2), "*": (2, 3), "/": (2, 3), "^": (5, 3)}[op]
        return operand(node[2], left) + op + operand(node[3], right)
    return node[1] + "(" + ",".join(normal_form(a) for a in node[2]) + ")"


def variables(node, acc=None):
    if acc is None:
        acc = []
    k = node[0]
    if k == "var":
        if node[1] not in acc:
            acc.append(node[1])
    elif k == "neg":
        variables(node[1], acc)
    elif k == "bin":
        variables(node[2], acc)
        variables(node[3], acc)
    elif k == "call":
        for a in node[2]:
            variables(a, acc)
    return acc


def is_zero_node(n):
    return n[0] == "num" and n[1] == 0


def is_one_node(n):
    return n[0] == "num" and n[1] == 1


def b_neg(a):
    if is_zero_node(a):
        return ZERO
    if a[0] == "num":
        return ("num", -a[1])
    return ("neg", a)


def b_add(a, b):
    if is_zero_node(a):
        return b
    if is_zero_node(b):
        return a
    return ("bin", "+", a, b)


def b_sub(a, b):
    if is_zero_node(b):
        return a
    if is_zero_node(a):
        return b_neg(b)
    return ("bin", "-", a, b)


def b_mul(a, b):
    if is_zero_node(a) or is_zero_node(b):
        return ZERO
    if is_one_node(a):
        return b
    if is_one_node(b):
        return a
    return ("bin", "*", a, b)


def b_div(a, b):
    if is_zero_node(a):
        return ZERO
    if is_one_node(b):
        return a
    return ("bin", "/", a, b)


def num(x):
    return ("num", Fraction(x))


def call(name, *args):
    return ("call", name, tuple(args))


def diff(node, var):
    k = node[0]
    if k == "num":
        return ZERO
    if k == "var":
        return ONE if node[1] == var else ZERO
    if k == "neg":
        return b_neg(diff(node[1], var))
    if k == "bin":
        op, a, b = node[1], node[2], node[3]
        if op in "+-":
            da, db = diff(a, var), diff(b, var)
            return b_add(da, db) if op == "+" else b_sub(da, db)
        if op == "*":
            return b_add(b_mul(diff(a, var), b), b_mul(a, diff(b, var)))
        if op == "/":
            da, db = diff(a, var), diff(b, var)
            if is_zero_node(da) and is_zero_node(db):
                return ZERO
            return ("dquot", node, b, da, db)
        da, db = diff(a, var), diff(b, var)
        if is_zero_node(da) and is_zero_node(db):
            return ZERO
        return ("dpow", a, b, da, db)
    name, args = node[1], node[2]
    if name == "pi":
        return ZERO
    if name in NONSMOOTH:
        dependent = [v for a in args for v in variables(a)]
        if var not in dependent:
            return ZERO
        if name == "if_zero":
            return ("need_if_zero", args[0], args[1], args[2], var)
        return ("need", name, var)
    u = args[0]
    du = diff(u, var)
    if is_zero_node(du):
        return ZERO
    return ("chain", name, u, du, node)


class DerivUndefined(Exception):
    def __init__(self, function):
        super().__init__(function)
        self.function = function


class NeedExplicit(Exception):
    def __init__(self, var):
        super().__init__(var)
        self.var = var


ck = rn34.check_size


def divide(a, b):
    if b == 0:
        raise OracleError("ERR_DIVISION_BY_ZERO", "formula")
    return a / b


def pow_value(x, y):
    if y.denominator == 1:
        return rn34.int_power(x, y.numerator)
    return rn34.f_power(x, y)


def floor_frac(x):
    return Fraction(math.floor(x))


def ceil_frac(x):
    return Fraction(math.ceil(x))


def ev(node, env):
    k = node[0]
    if k == "num":
        return node[1]
    if k == "var":
        return env[node[1]]
    if k == "neg":
        return -ev(node[1], env)
    if k == "bin":
        op = node[1]
        a = ev(node[2], env)
        b = ev(node[3], env)
        if op == "+":
            return rn34.check_size(a + b)
        if op == "-":
            return rn34.check_size(a - b)
        if op == "*":
            return rn34.check_size(a * b)
        if op == "/":
            if b == 0:
                raise OracleError("ERR_DIVISION_BY_ZERO", "formula")
            return rn34.check_size(a / b)
        return pow_value(a, b)
    if k == "call":
        name, args = node[1], node[2]
        if name == "if_zero":
            t = ev(args[0], env)
            return ev(args[1], env) if t == 0 else ev(args[2], env)
        vals = [ev(a, env) for a in args]
        if name == "pi":
            return rn34.f_pi()
        if name == "ln10":
            return rn34.f_ln10()
        if name in rn34.UNARY:
            return rn34.UNARY[name](vals[0])
        if name == "abs":
            return abs(vals[0])
        if name == "floor":
            return floor_frac(vals[0])
        if name == "ceil":
            return ceil_frac(vals[0])
        if name == "round":
            return floor_frac(vals[0] + Fraction(1, 2))
        if name == "min":
            return min(vals)
        if name == "max":
            return max(vals)
        if name == "student_t_inverse_2t":
            return rn34.f_student_t_inverse_2t(vals[0], vals[1])
        raise AssertionError(name)
    if k == "dquot":
        _, selfn, b, da, db = node
        q = ev(selfn, env)
        num = ck(ev(da, env) - ck(q * ev(db, env)))
        return ck(num / ev(b, env))
    if k == "chain":
        _, name, u, du, selfn = node
        d = ev(du, env)
        if d == 0:
            return Fraction(0)
        uv = ev(u, env)
        if name == "sqrt":
            den = ck(2 * ev(selfn, env))
            if den == 0:
                raise DerivUndefined("sqrt")
            return ck(d / den)
        if name == "exp":
            return ck(ev(selfn, env) * d)
        if name == "log":
            if uv == 0:
                raise DerivUndefined("log")
            return ck(d / uv)
        if name == "log10":
            den = ck(uv * rn34.f_ln10())
            if den == 0:
                raise DerivUndefined("log10")
            return ck(d / den)
        if name == "sin":
            return ck(rn34.f_cos(uv) * d)
        if name == "cos":
            return ck(-rn34.f_sin(uv) * d)
        if name == "tan":
            t = ev(selfn, env)
            return ck(ck(1 + ck(t * t)) * d)
        if name in ("asin", "acos"):
            w = rn34.f_sqrt(ck(1 - ck(uv * uv)))
            if w == 0:
                raise DerivUndefined(name)
            r = ck(d / w)
            return r if name == "asin" else -r
        if name == "atan":
            return ck(d / ck(1 + ck(uv * uv)))
        raise AssertionError(name)
    if k == "dpow":
        _, a, b, da, db = node
        x = ev(a, env)
        y = ev(b, env)
        dau = ev(da, env)
        dbv = ev(db, env)
        if y.denominator == 1:
            n = y.numerator
            if dbv != 0 and x <= 0:
                raise DerivUndefined("pow")
            total = Fraction(0)
            if dau != 0 and n != 0:
                total = ck(ck(n * rn34.int_power(x, n - 1)) * dau)
            if dbv != 0:
                term = ck(ck(rn34.int_power(x, n) * rn34.f_log(x)) * dbv)
                total = ck(total + term)
            return total
        pw = rn34.f_power(x, y)
        if x == 0:
            if dau == 0 and dbv == 0:
                return Fraction(0)
            if dbv == 0 and y > 1:
                return Fraction(0)
            raise DerivUndefined("pow")
        inner = Fraction(0)
        if dau != 0:
            inner = ck(ck(y * dau) / x)
        if dbv != 0:
            inner = ck(inner + ck(rn34.f_log(x) * dbv))
        return ck(pw * inner)
    if k == "need":
        raise NeedExplicit(node[2])
    if k == "need_if_zero":
        _, test, a, b, var = node
        t = ev(test, env)
        branch = a if t == 0 else b
        if var in variables(test) or var in variables(branch):
            raise NeedExplicit(var)
        return Fraction(0)
    raise AssertionError(k)


def explicit_requirements(node, acc=None):
    if acc is None:
        acc = []
    k = node[0]
    if k == "neg":
        explicit_requirements(node[1], acc)
    elif k == "bin":
        explicit_requirements(node[2], acc)
        explicit_requirements(node[3], acc)
    elif k == "call":
        if node[1] in NONSMOOTH:
            for a in node[2]:
                for v in variables(a):
                    acc.append((node[1], v))
        for a in node[2]:
            explicit_requirements(a, acc)
    return acc


def evaluate_with_sensitivities(ast, env, names, explicit):
    y = ev(ast, env)
    coefficients = {}
    for v in sorted(names, key=lambda n: n.encode("utf-16-be")):
        if v in explicit:
            coefficients[v] = explicit[v]
            continue
        try:
            coefficients[v] = ev(diff(ast, v), env)
        except NeedExplicit:
            raise OracleError("ERR_NONSMOOTH", f"input.quantities.{v}.sensitivity", quantity=v)
        except DerivUndefined as e:
            raise OracleError("ERR_DERIVATIVE_UNDEFINED", f"input.quantities.{v}", function=e.function, quantity=v)
    return y, coefficients


def to_sympy(node, symbols, constants=None, env=None):
    import sympy

    constants = constants or set()

    k = node[0]
    if k == "num":
        return sympy.Rational(node[1].numerator, node[1].denominator)
    if k == "var":
        if node[1] in constants:
            q = env[node[1]]
            return sympy.Rational(q.numerator, q.denominator)
        return symbols[node[1]]
    if k == "neg":
        return -to_sympy(node[1], symbols, constants, env)
    if k == "bin":
        a = to_sympy(node[2], symbols, constants, env)
        b = to_sympy(node[3], symbols, constants, env)
        return {"+": lambda: a + b, "-": lambda: a - b, "*": lambda: a * b, "/": lambda: a / b, "^": lambda: a**b}[node[1]]()
    name, args = node[1], node[2]
    if name in NONSMOOTH:
        if env is None:
            raise ValueError("nonsmooth")
        q = ev(node, env)
        return sympy.Rational(q.numerator, q.denominator)
    if name == "pi":
        return sympy.pi
    a = [to_sympy(x, symbols, constants, env) for x in args]
    if name == "log10":
        return sympy.log(a[0]) / sympy.log(10)
    return {
        "sqrt": sympy.sqrt,
        "exp": sympy.exp,
        "log": sympy.log,
        "sin": sympy.sin,
        "cos": sympy.cos,
        "tan": sympy.tan,
        "asin": sympy.asin,
        "acos": sympy.acos,
        "atan": sympy.atan,
    }[name](a[0])


def is_nonsmooth(node):
    k = node[0]
    if k == "neg":
        return is_nonsmooth(node[1])
    if k == "bin":
        return is_nonsmooth(node[2]) or is_nonsmooth(node[3])
    if k == "call":
        return node[1] in NONSMOOTH or any(is_nonsmooth(a) for a in node[2])
    return False

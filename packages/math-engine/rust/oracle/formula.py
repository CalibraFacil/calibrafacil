import math
import re
from decimal import Decimal
from fractions import Fraction

import rn34
from rn34 import OracleError

MAX_EXPRESSION_LENGTH = 2000
MAX_DEPTH = 256
MAX_NODES = 512
MAX_IDENTIFIER_LENGTH = 96
MAX_LITERAL_LENGTH = 128
MAX_LITERAL_DIGITS = 128
MAX_LITERAL_EXPONENT = 12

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


def tokenize(src):
    if len(src) > MAX_EXPRESSION_LENGTH:
        raise OracleError("ERR_LIMIT", "formula", limit="expression length")
    tokens = []
    i = 0
    while i < len(src):
        c = src[i]
        if c in " \t\r\n":
            i += 1
            continue
        if c.isdigit() or (c == "." and i + 1 < len(src) and src[i + 1].isdigit()):
            m = NUMBER.match(src, i)
            lit = m.group(0)
            if len(lit) > MAX_LITERAL_LENGTH:
                raise OracleError("ERR_LIMIT", "formula", limit="literal length")
            tokens.append(("num", lit, i))
            i = m.end()
            if i < len(src) and (src[i].isalpha() or src[i] == "_"):
                raise OracleError("ERR_PARSE", "formula", position=i)
            continue
        if c.isascii() and (c.isalpha() or c == "_"):
            m = IDENT.match(src, i)
            if len(m.group(0)) > MAX_IDENTIFIER_LENGTH:
                raise OracleError("ERR_LIMIT", "formula", limit="identifier length")
            tokens.append(("id", m.group(0), i))
            i = m.end()
            continue
        if c in "+-*/^(),":
            tokens.append(("op", c, i))
            i += 1
            continue
        raise OracleError("ERR_PARSE", "formula", position=i, token=c)
    tokens.append(("eof", "", len(src)))
    return tokens


class Parser:
    def __init__(self, tokens):
        self.t = tokens
        self.i = 0
        self.depth = 0
        self.nodes = 0

    def cur(self):
        return self.t[self.i]

    def eat(self):
        tok = self.t[self.i]
        self.i += 1
        return tok

    def expect(self, v):
        tok = self.cur()
        if tok[0] != "op" or tok[1] != v:
            raise OracleError("ERR_PARSE", "formula", position=tok[2], expected=v)
        return self.eat()

    def node(self, n):
        self.nodes += 1
        if self.nodes > MAX_NODES:
            raise OracleError("ERR_LIMIT", "formula", limit="node count")
        return n

    def nested(self, fn):
        self.depth += 1
        if self.depth > MAX_DEPTH:
            raise OracleError("ERR_LIMIT", "formula", limit="depth")
        try:
            return fn()
        finally:
            self.depth -= 1

    def parse(self):
        e = self.additive()
        if self.cur()[0] != "eof":
            raise OracleError("ERR_PARSE", "formula", position=self.cur()[2])
        return e

    def additive(self):
        n = self.multiplicative()
        while self.cur()[0] == "op" and self.cur()[1] in "+-":
            op = self.eat()[1]
            r = self.multiplicative()
            n = self.node(("bin", op, n, r))
        return n

    def multiplicative(self):
        n = self.unary()
        while self.cur()[0] == "op" and self.cur()[1] in "*/":
            op = self.eat()[1]
            r = self.unary()
            n = self.node(("bin", op, n, r))
        return n

    def unary(self):
        tok = self.cur()
        if tok[0] == "op" and tok[1] in "+-":
            self.eat()
            a = self.nested(self.unary)
            return self.node(("neg", a)) if tok[1] == "-" else a
        return self.power()

    def power(self):
        base = self.primary()
        if self.cur()[0] == "op" and self.cur()[1] == "^":
            self.eat()
            e = self.nested(self.unary)
            return self.node(("bin", "^", base, e))
        return base

    def primary(self):
        tok = self.cur()
        if tok[0] == "num":
            self.eat()
            d = Decimal(tok[1])
            if len(d.as_tuple().digits) > MAX_LITERAL_DIGITS:
                raise OracleError("ERR_LIMIT", "formula", limit="literal digits")
            written = re.search(r"[eE]([+-]?\d+)$", tok[1])
            if written and abs(int(written.group(1))) > MAX_LITERAL_EXPONENT:
                raise OracleError("ERR_LIMIT", "formula", limit="exponent magnitude")
            return self.node(("num", Fraction(d)))
        if tok[0] == "id":
            self.eat()
            nxt = self.cur()
            if nxt[0] == "op" and nxt[1] == "(":
                name = tok[1]
                if name not in ARITY:
                    raise OracleError("ERR_UNKNOWN_FUNCTION", "formula", function=name, position=tok[2])
                return self.call(name)
            return self.node(("var", tok[1]))
        if tok[0] == "op" and tok[1] == "(":
            self.eat()
            e = self.nested(self.additive)
            self.expect(")")
            return e
        raise OracleError("ERR_PARSE", "formula", position=tok[2], token=tok[1])

    def call(self, name):
        self.expect("(")
        args = []
        if not (self.cur()[0] == "op" and self.cur()[1] == ")"):
            while True:
                args.append(self.nested(self.additive))
                if self.cur()[0] == "op" and self.cur()[1] == ",":
                    self.eat()
                    continue
                break
        self.expect(")")
        lo, hi = ARITY[name]
        if len(args) < lo or (hi is not None and len(args) > hi):
            raise OracleError("ERR_ARITY", "formula", function=name, actual=len(args))
        return self.node(("call", name, tuple(args)))


def parse(src):
    return Parser(tokenize(src)).parse()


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


def normal_form(node):
    k = node[0]
    if k == "num":
        return rn34.text(node[1])
    if k == "var":
        return node[1]
    if k == "neg":
        return "(-" + normal_form(node[1]) + ")"
    if k == "bin":
        return "(" + normal_form(node[2]) + node[1] + normal_form(node[3]) + ")"
    return node[1] + "(" + ",".join(normal_form(a) for a in node[2]) + ")"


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
            return b_div(b_sub(b_mul(da, b), b_mul(a, db)), b_mul(b, b))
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


class NeedExplicit(Exception):
    def __init__(self, var):
        super().__init__(var)
        self.var = var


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
    if k == "chain":
        _, name, u, du, selfn = node
        d = ev(du, env)
        if d == 0:
            return Fraction(0)
        uv = ev(u, env)
        if name == "sqrt":
            return divide(d, 2 * ev(selfn, env))
        if name == "exp":
            return ev(selfn, env) * d
        if name == "log":
            return divide(d, uv)
        if name == "log10":
            return divide(d, uv * rn34.f_ln10())
        if name == "sin":
            return rn34.f_cos(uv) * d
        if name == "cos":
            return -rn34.f_sin(uv) * d
        if name == "tan":
            t = ev(selfn, env)
            return (1 + t * t) * d
        if name == "asin":
            return divide(d, rn34.f_sqrt(1 - uv * uv))
        if name == "acos":
            return -divide(d, rn34.f_sqrt(1 - uv * uv))
        if name == "atan":
            return divide(d, 1 + uv * uv)
        raise AssertionError(name)
    if k == "dpow":
        _, a, b, da, db = node
        x = ev(a, env)
        y = ev(b, env)
        dau = ev(da, env)
        dbv = ev(db, env)
        total = Fraction(0)
        if y.denominator == 1:
            n = y.numerator
            if dau != 0 and n != 0:
                total += n * rn34.int_power(x, n - 1) * dau
            if dbv != 0:
                if x <= 0:
                    raise OracleError("ERR_DOMAIN", "formula", function="log", argument=rn34.text(x))
                total += rn34.int_power(x, n) * rn34.f_log(x) * dbv
        else:
            v = rn34.f_power(x, y)
            if dau != 0:
                if x == 0:
                    if not (y > 1 and dbv == 0):
                        raise OracleError("ERR_DOMAIN", "formula", function="pow", argument="0")
                else:
                    total += y * v / x * dau
            if dbv != 0:
                if x <= 0:
                    raise OracleError("ERR_DOMAIN", "formula", function="log", argument=rn34.text(x))
                total += v * rn34.f_log(x) * dbv
        return total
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
    for v in names:
        if v in explicit:
            coefficients[v] = explicit[v]
            continue
        try:
            coefficients[v] = ev(diff(ast, v), env)
        except NeedExplicit:
            raise OracleError("ERR_NONSMOOTH", f"input.quantities.{v}.sensitivity", quantity=v)
    return y, coefficients


def to_sympy(node, symbols):
    import sympy

    k = node[0]
    if k == "num":
        return sympy.Rational(node[1].numerator, node[1].denominator)
    if k == "var":
        return symbols[node[1]]
    if k == "neg":
        return -to_sympy(node[1], symbols)
    if k == "bin":
        a = to_sympy(node[2], symbols)
        b = to_sympy(node[3], symbols)
        return {"+": lambda: a + b, "-": lambda: a - b, "*": lambda: a * b, "/": lambda: a / b, "^": lambda: a**b}[node[1]]()
    name, args = node[1], node[2]
    if name in NONSMOOTH:
        raise ValueError("nonsmooth")
    if name == "pi":
        return sympy.pi
    a = [to_sympy(x, symbols) for x in args]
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

import re

from rn34 import OracleError

NESTING_LIMIT = 32
NUMBER = re.compile(r"-?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?")
TOKEN = re.compile(r"[-+0-9.eE]+")
SYMBOL = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
WHITESPACE = " \t\n\r"
ESCAPES = {'"': '"', "\\": "\\", "/": "/", "b": "\b", "f": "\f", "n": "\n", "r": "\r", "t": "\t"}


class Num(str):
    pass


def member_path(path, key):
    if SYMBOL.match(key):
        return f"{path}.{key}" if path else key
    return f'{path}["{key}"]'


class Reader:
    def __init__(self, text):
        self.s = text
        self.i = 0
        self.root = None
        self.has_root = False

    def offset(self, i=None):
        return str(len(self.s[: self.i if i is None else i].encode("utf-8", "surrogatepass")))

    def end_offset(self):
        return str(len(self.s.encode("utf-8", "surrogatepass")))

    def syntax(self, reason, container, i=None):
        if reason in ("unexpected_end", "unterminated_string"):
            return OracleError("ERR_JSON_SYNTAX", container, offset=self.end_offset(), reason=reason)
        return OracleError("ERR_JSON_SYNTAX", container, offset=self.offset(i), reason=reason)

    def skip(self):
        s = self.s
        while self.i < len(s) and s[self.i] in WHITESPACE:
            self.i += 1

    def read(self):
        try:
            self.skip()
            if self.i >= len(self.s):
                raise self.syntax("unexpected_end", "")
            self.value(None, None, "", "", 1)
            self.skip()
            if self.i < len(self.s):
                raise OracleError("ERR_TRAILING_DATA", "", offset=self.offset())
            return self.root, None
        except OracleError as e:
            return self.root, e

    def attach(self, parent, key, value):
        if parent is None:
            self.root = value
            self.has_root = True
        elif isinstance(parent, dict):
            parent[key] = value
        else:
            parent.append(value)

    def value(self, parent, key, path, container, depth):
        s = self.s
        if self.i >= len(s):
            raise self.syntax("unexpected_end", path)
        c = s[self.i]
        if c == "{":
            return self.obj(parent, key, path, depth)
        if c == "[":
            return self.arr(parent, key, path, depth)
        if c == '"':
            self.attach(parent, key, self.string(path))
            return
        if c == "-" or c.isdigit():
            self.attach(parent, key, self.number(path))
            return
        for word, val in (("true", True), ("false", False), ("null", None)):
            if s.startswith(word, self.i):
                self.i += len(word)
                self.attach(parent, key, val)
                return
        if c.isalpha():
            raise self.syntax("invalid_literal", path)
        raise self.syntax("unexpected_character", path)

    def number(self, container):
        s = self.s
        start = self.i
        m = NUMBER.match(s, start)
        if not m:
            raise self.syntax("invalid_number", container, start)
        end = m.end()
        if end < len(s) and s[end] in ".eE":
            raise self.syntax("invalid_number", container, start)
        self.i = end
        return Num(m.group(0))

    def string(self, path):
        s = self.s
        self.i += 1
        out = []
        while True:
            if self.i >= len(s):
                raise self.syntax("unterminated_string", path)
            c = s[self.i]
            if c == '"':
                self.i += 1
                return "".join(out)
            if ord(c) < 0x20:
                raise self.syntax("control_character", path)
            if c == "\\":
                self.i += 1
                if self.i >= len(s):
                    raise self.syntax("unterminated_string", path)
                e = s[self.i]
                if e in ESCAPES:
                    out.append(ESCAPES[e])
                    self.i += 1
                elif e == "u":
                    esc_start = self.i - 1
                    code = self.hex4(path)
                    if 0xD800 <= code < 0xDC00:
                        if s.startswith("\\u", self.i):
                            self.i += 1
                            low = self.hex4(path)
                            if 0xDC00 <= low < 0xE000:
                                out.append(chr(0x10000 + ((code - 0xD800) << 10) + (low - 0xDC00)))
                                continue
                        raise OracleError("ERR_LONE_SURROGATE", path, offset=self.offset(esc_start))
                    if 0xDC00 <= code < 0xE000:
                        raise OracleError("ERR_LONE_SURROGATE", path, offset=self.offset(esc_start))
                    out.append(chr(code))
                else:
                    raise self.syntax("invalid_escape", path, self.i)
            else:
                out.append(c)
                self.i += 1

    def hex4(self, path):
        s = self.s
        self.i += 1
        for k in range(4):
            if self.i + k >= len(s) or s[self.i + k] not in "0123456789abcdefABCDEF":
                raise self.syntax("invalid_escape", path, self.i + k)
        code = int(s[self.i : self.i + 4], 16)
        self.i += 4
        return code

    def obj(self, parent, key, path, depth):
        if depth > NESTING_LIMIT:
            raise OracleError("ERR_NESTING_TOO_DEEP", path, maximum=str(NESTING_LIMIT))
        s = self.s
        self.i += 1
        out = {}
        self.attach(parent, key, out)
        self.skip()
        if self.i < len(s) and s[self.i] == "}":
            self.i += 1
            return
        while True:
            self.skip()
            if self.i >= len(s):
                raise self.syntax("unexpected_end", path)
            if s[self.i] != '"':
                raise self.syntax("expected_key", path)
            k = self.string(path)
            self.skip()
            if self.i >= len(s):
                raise self.syntax("unexpected_end", path)
            if s[self.i] != ":":
                raise self.syntax("expected_colon", path)
            self.i += 1
            self.skip()
            if k in out:
                raise OracleError("ERR_DUPLICATE_KEY", member_path(path, k), key=k)
            self.value(out, k, member_path(path, k), path, depth + 1)
            self.skip()
            if self.i >= len(s):
                raise self.syntax("unexpected_end", path)
            if s[self.i] == ",":
                self.i += 1
                continue
            if s[self.i] == "}":
                self.i += 1
                return
            raise self.syntax("expected_comma_or_brace", path)

    def arr(self, parent, key, path, depth):
        if depth > NESTING_LIMIT:
            raise OracleError("ERR_NESTING_TOO_DEEP", path, maximum=str(NESTING_LIMIT))
        s = self.s
        self.i += 1
        out = []
        self.attach(parent, key, out)
        self.skip()
        if self.i < len(s) and s[self.i] == "]":
            self.i += 1
            return
        while True:
            self.skip()
            self.value(out, None, f"{path}[{len(out)}]", path, depth + 1)
            self.skip()
            if self.i >= len(s):
                raise self.syntax("unexpected_end", path)
            if s[self.i] == ",":
                self.i += 1
                continue
            if s[self.i] == "]":
                self.i += 1
                return
            raise self.syntax("expected_comma_or_bracket", path)


def read(text):
    return Reader(text).read()

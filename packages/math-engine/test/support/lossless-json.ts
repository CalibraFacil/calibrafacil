// A JSON reader for the test corpus that keeps what `JSON.parse` loses: the
// text of every number token (so that a 30-digit estimate is not rounded to a
// double before it reaches the typed call), the order of members, and repeated
// member names (refused here, so that such a line goes through the raw entry).
// Strings are decoded by `JSON.parse` of their own token.

export class NumberToken {
  readonly token: string;

  constructor(token: string) {
    this.token = token;
  }
}

export type Lossless = null | boolean | string | NumberToken | Lossless[] | LosslessObject;

export class LosslessObject {
  readonly members = new Map<string, Lossless>();
}

class Reader {
  private at = 0;
  readonly text: string;
  loneSurrogate = false;

  constructor(text: string) {
    this.text = text;
  }

  private whitespace(): void {
    while (this.at < this.text.length) {
      const code = this.text.charCodeAt(this.at);
      if (code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0d) this.at += 1;
      else break;
    }
  }

  private fail(): never {
    throw new SyntaxError(`not JSON at ${this.at}`);
  }

  document(): Lossless {
    const value = this.value(0);
    this.whitespace();
    if (this.at !== this.text.length) this.fail();
    return value;
  }

  private value(depth: number): Lossless {
    if (depth > 200) this.fail();
    this.whitespace();
    const character = this.text[this.at];
    if (character === "{") return this.object(depth);
    if (character === "[") return this.array(depth);
    if (character === '"') return this.string();
    for (const [word, value] of [
      ["true", true],
      ["false", false],
      ["null", null],
    ] as const) {
      if (this.text.startsWith(word, this.at)) {
        this.at += word.length;
        return value;
      }
    }
    const match = /^-?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?/.exec(this.text.slice(this.at, this.at + 4096));
    if (match === null || match[0] === "") this.fail();
    this.at += match[0].length;
    return new NumberToken(match[0]);
  }

  private string(): string {
    const start = this.at;
    this.at += 1;
    while (this.at < this.text.length) {
      const character = this.text[this.at];
      if (character === "\\") this.at += 2;
      else if (character === '"') break;
      else this.at += 1;
    }
    if (this.at >= this.text.length) this.fail();
    this.at += 1;
    const decoded: unknown = JSON.parse(this.text.slice(start, this.at));
    if (typeof decoded !== "string") this.fail();
    if (/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(decoded)) this.loneSurrogate = true;
    return decoded;
  }

  private array(depth: number): Lossless[] {
    this.at += 1;
    const items: Lossless[] = [];
    this.whitespace();
    if (this.text[this.at] === "]") {
      this.at += 1;
      return items;
    }
    for (;;) {
      items.push(this.value(depth + 1));
      this.whitespace();
      const character = this.text[this.at];
      this.at += 1;
      if (character === "]") return items;
      if (character !== ",") this.fail();
    }
  }

  private object(depth: number): LosslessObject {
    this.at += 1;
    const object = new LosslessObject();
    this.whitespace();
    if (this.text[this.at] === "}") {
      this.at += 1;
      return object;
    }
    for (;;) {
      this.whitespace();
      if (this.text[this.at] !== '"') this.fail();
      const key = this.string();
      this.whitespace();
      if (this.text[this.at] !== ":") this.fail();
      this.at += 1;
      if (object.members.has(key)) this.fail();
      object.members.set(key, this.value(depth + 1));
      this.whitespace();
      const character = this.text[this.at];
      this.at += 1;
      if (character === "}") return object;
      if (character !== ",") this.fail();
    }
  }
}

/** The value of `text`, or `undefined` when it is not JSON, repeats a member name, or holds a lone surrogate. */
export function parseLossless(text: string): Lossless | undefined {
  const reader = new Reader(text);
  try {
    const value = reader.document();
    return reader.loneSurrogate ? undefined : value;
  } catch {
    return undefined;
  }
}

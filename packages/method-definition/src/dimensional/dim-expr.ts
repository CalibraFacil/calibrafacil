import {
  DIMENSIONLESS,
  divideDimensions,
  formatDimension,
  isDimensionless,
  multiplyDimensions,
  powerDimension,
  ratIsZero,
  ratMul,
  ratSub,
  type Dimension,
  type Rational,
} from "@calibra-facil/shared/units";

export interface DimExpr {
  readonly concrete: Dimension;
  readonly wildcards: ReadonlyMap<number, Rational>;
}

const NO_WILDCARDS: ReadonlyMap<number, Rational> = new Map();

export function concreteExpr(concrete: Dimension): DimExpr {
  return { concrete, wildcards: NO_WILDCARDS };
}

export function dimensionlessExpr(): DimExpr {
  return concreteExpr(DIMENSIONLESS);
}

export function wildcardExpr(id: number): DimExpr {
  return {
    concrete: DIMENSIONLESS,
    wildcards: new Map([[id, { n: 1, d: 1 }]]),
  };
}

function pruneWildcards(
  entries: Iterable<readonly [number, Rational]>,
): ReadonlyMap<number, Rational> {
  const out = new Map<number, Rational>();
  for (const [id, exp] of entries) {
    if (!ratIsZero(exp)) out.set(id, exp);
  }
  return out;
}

function combineWildcards(
  a: ReadonlyMap<number, Rational>,
  b: ReadonlyMap<number, Rational>,
  op: (x: Rational, y: Rational) => Rational,
): ReadonlyMap<number, Rational> {
  const ZERO: Rational = { n: 0, d: 1 };
  const ids = new Set<number>([...a.keys(), ...b.keys()]);
  const merged: Array<readonly [number, Rational]> = [];
  for (const id of ids) {
    merged.push([id, op(a.get(id) ?? ZERO, b.get(id) ?? ZERO)]);
  }
  return pruneWildcards(merged);
}

export function mulExpr(a: DimExpr, b: DimExpr): DimExpr {
  return {
    concrete: multiplyDimensions(a.concrete, b.concrete),
    wildcards: combineWildcards(a.wildcards, b.wildcards, (x, y) => ({
      n: x.n * y.d + y.n * x.d,
      d: x.d * y.d,
    })),
  };
}

export function divExpr(a: DimExpr, b: DimExpr): DimExpr {
  return {
    concrete: divideDimensions(a.concrete, b.concrete),
    wildcards: combineWildcards(a.wildcards, b.wildcards, ratSub),
  };
}

export function powExpr(a: DimExpr, exp: Rational): DimExpr {
  return {
    concrete: powerDimension(a.concrete, exp),
    wildcards: pruneWildcards(
      [...a.wildcards.entries()].map(([id, e]) => [id, ratMul(e, exp)]),
    ),
  };
}

function nonZeroWildcards(e: DimExpr): number {
  let count = 0;
  for (const exp of e.wildcards.values()) {
    if (!ratIsZero(exp)) count += 1;
  }
  return count;
}

export function isFullyConcrete(e: DimExpr): boolean {
  return nonZeroWildcards(e) === 0;
}

export function isDimensionlessExpr(e: DimExpr): boolean {
  return isFullyConcrete(e) && isDimensionless(e.concrete);
}

export interface UnifyResult {
  readonly ok: boolean;
  readonly dim: DimExpr;
}

function preferConcrete(a: DimExpr, b: DimExpr): DimExpr {
  if (isFullyConcrete(a)) return a;
  if (isFullyConcrete(b)) return b;
  return a;
}

export function unify(a: DimExpr, b: DimExpr): UnifyResult {
  const residue = divExpr(a, b);
  if (nonZeroWildcards(residue) === 0) {
    if (isDimensionless(residue.concrete)) {
      return { ok: true, dim: preferConcrete(a, b) };
    }
    return { ok: false, dim: a };
  }
  return { ok: true, dim: preferConcrete(a, b) };
}

export function formatDimExpr(e: DimExpr): string {
  const base = formatDimension(e.concrete);
  if (isFullyConcrete(e)) return base;
  return base === "1" ? "⟨indeterminado⟩" : `${base}·⟨indeterminado⟩`;
}

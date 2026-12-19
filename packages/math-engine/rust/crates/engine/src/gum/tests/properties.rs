//! Exact identities, on models from a seeded generator (SplitMix64), and the
//! positive-semidefinite decision against an independent exact method.

use std::cmp::Ordering;

use super::support::{FixedQuantiles, SplitMix, after, exact, minus, plus, small, span, upto};
use crate::bigint::BigInt;
use crate::gum::psd::{self, Entry, Verdict};
use crate::gum::{
    self, Bound, Coverage, Dof, GumError, Quantity, Relationship, RelationshipKind, Source,
    TypeBSource,
};
use crate::real::{Exact, Work};

fn big_work() -> Work {
    Work::new(u64::MAX / 4)
}

fn add(a: &Exact, b: &Exact) -> Exact {
    a.add(b, &mut big_work()).unwrap()
}
fn sub(a: &Exact, b: &Exact) -> Exact {
    a.sub(b, &mut big_work()).unwrap()
}
fn mul(a: &Exact, b: &Exact) -> Exact {
    a.mul(b, &mut big_work()).unwrap()
}
fn div(a: &Exact, b: &Exact) -> Exact {
    a.div(b, &mut big_work()).unwrap()
}
fn plus_one(a: &Exact) -> Exact {
    a.add(&Exact::one(), &mut Work::default()).unwrap()
}

fn int(n: i64) -> Exact {
    Exact::from_i64(n)
}
fn cmp(a: &Exact, b: &Exact) -> Ordering {
    a.compare(b, &mut big_work()).unwrap()
}

/// A random source.
fn random_source(rng: &mut SplitMix) -> Source {
    let b = |s: TypeBSource| Source::TypeB(Box::new(s));
    match rng.below(7) {
        0 => b(TypeBSource::Standard {
            standard_uncertainty: rng.positive(6, -8, 1),
        }),
        1 => {
            let n = plus(2, usize::try_from(rng.below(6)).unwrap());
            Source::TypeA {
                observations: (0..n).map(|_| rng.decimal(8, -6, 0, true)).collect(),
            }
        }
        2 => b(TypeBSource::Normal {
            expanded_uncertainty: rng.positive(5, -6, 0),
            coverage_factor: rng.positive(3, -2, 0),
        }),
        3 => b(TypeBSource::Rectangular {
            bound: Bound::HalfWidth(rng.positive(5, -6, 0)),
        }),
        4 => b(TypeBSource::Triangular {
            bound: Bound::HalfWidth(div(&plus_one(&rng.positive(4, -3, 0)), &int(2))),
        }),
        5 => b(TypeBSource::UShaped {
            bound: Bound::HalfWidth(rng.positive(4, -5, 0)),
        }),
        _ => b(TypeBSource::Custom {
            bound: Bound::HalfWidth(rng.positive(4, -5, 0)),
            divisor: rng.positive(3, -2, 0),
        }),
    }
}

fn random_dof(rng: &mut SplitMix) -> Option<Dof> {
    match rng.below(4) {
        0 => None,
        1 => Some(Dof::Infinite),
        _ => Some(Dof::Finite(rng.positive(3, -1, 1))),
    }
}

/// A model of `n` quantities; with relationships when `correlated`
/// (equicorrelation-like coefficients in [−1/(n−1), 1], which keeps the
/// matrix positive semidefinite, plus a few covariances at half their bound).
struct Model {
    quantities: Vec<Quantity>,
    relationships: Vec<Relationship>,
    sensitivities: Vec<Exact>,
}

fn random_model(rng: &mut SplitMix, n: usize, correlated: bool) -> Model {
    let mut quantities = Vec::new();
    let mut sensitivities = Vec::new();
    for _ in upto(n) {
        quantities.push(Quantity {
            estimate: Some(rng.decimal(6, -3, 2, true)),
            source: random_source(rng),
            degrees_of_freedom: random_dof(rng),
        });
        sensitivities.push(if rng.below(8) == 0 {
            Exact::zero()
        } else {
            rng.decimal(5, -3, 2, true)
        });
    }
    let mut relationships = Vec::new();
    if correlated && n >= 2 {
        // r = a / (10·(n − 1)) with a in [−10, 10·(n−1)]: a constant r in
        // [−1/(n−1), 1] is positive semidefinite; using it for a random
        // subset of the pairs is not always, so some are refused, and the
        // property tests skip those.
        let top = small(minus(n, 1)).checked_mul(10).unwrap();
        let r = div(&int(rng.range(-10, top)), &int(top));
        for i in upto(n) {
            for j in after(i, n) {
                if rng.below(3) == 0 {
                    relationships.push(Relationship {
                        kind: RelationshipKind::Correlation,
                        first: i,
                        second: j,
                        value: r.clone(),
                    });
                }
            }
        }
    }
    Model {
        quantities,
        relationships,
        sensitivities,
    }
}

fn evaluate(model: &Model) -> Result<gum::GumResult, GumError> {
    gum::evaluate(
        &model.quantities,
        &model.relationships,
        &model.sensitivities,
        &Coverage::Factor(int(2)),
        &FixedQuantiles(int(2)),
        &mut Work::default(),
    )
}

/// SPEC 4.3's four sums, literally, with the triple sum: the reference for
/// the grouped form of `combine.rs`.
fn spec_denominator(model: &Model, result: &gum::GumResult) -> Exact {
    let n = model.quantities.len();
    let inv: Vec<Exact> = result
        .budget
        .iter()
        .map(|b| match &b.degrees_of_freedom {
            Dof::Finite(nu) => div(&int(1), nu),
            Dof::Infinite => Exact::zero(),
        })
        .collect();
    let c = &model.sensitivities;
    let v: Vec<Exact> = (0..n)
        .map(|i| mul(&mul(&c[i], &c[i]), &result.budget[i].variance))
        .collect();
    let mut cov = vec![vec![Exact::zero(); n]; n];
    let prepared = gum::prepare(
        &model.quantities,
        &model.relationships,
        &mut Work::default(),
    )
    .unwrap();
    for e in &prepared.covariances.entries {
        cov[e.first][e.second] = e.value.clone();
        cov[e.second][e.first] = e.value.clone();
    }
    let w = |i: usize, j: usize| mul(&mul(&c[i], &c[j]), &cov[i][j]);
    let mut d = Exact::zero();
    for (vi, ii) in v.iter().zip(&inv) {
        d = add(&d, &mul(&mul(vi, vi), ii));
    }
    for i in upto(n) {
        for j in after(i, n) {
            let wij = w(i, j);
            let half = div(&mul(&inv[i], &inv[j]), &int(2));
            let f = add(&add(&inv[i], &inv[j]), &half);
            d = add(&d, &mul(&mul(&wij, &wij), &f));
            let g = add(&mul(&v[i], &inv[i]), &mul(&v[j], &inv[j]));
            d = add(&d, &mul(&mul(&int(2), &wij), &g));
        }
    }
    for i in upto(n) {
        for j in upto(n) {
            for k in after(j, n) {
                if j == i || k == i {
                    continue;
                }
                let t = mul(&mul(&w(i, j), &w(i, k)), &inv[i]);
                d = add(&d, &mul(&int(2), &t));
            }
        }
    }
    d
}

fn nu_exact(result: &gum::GumResult) -> Option<Exact> {
    result
        .combined
        .effective_degrees_of_freedom_exact
        .finite()
        .cloned()
}

#[test]
fn shares_sum_to_one_and_castrup_is_the_spec_formula() {
    let mut rng = SplitMix(0x5EED_0001);
    let (mut checked, mut correlated, mut refused) = (0, 0, 0);
    for case in 0..400 {
        let n = plus(1, usize::try_from(rng.below(7)).unwrap());
        let model = random_model(&mut rng, n, case & 1 == 0);
        let Ok(result) = evaluate(&model) else {
            refused = plus(refused, 1);
            continue;
        };
        checked = plus(checked, 1);
        if !model.relationships.is_empty() {
            correlated = plus(correlated, 1);
        }
        let uc2 = &result.combined.combined_variance;
        if !uc2.is_zero() {
            let sum = result
                .budget
                .iter()
                .fold(Exact::zero(), |s, b| add(&s, b.share.as_ref().unwrap()));
            assert_eq!(sum, int(1), "case {case}: shares");
        } else {
            assert!(result.budget.iter().all(|b| b.share.is_none()));
        }
        // ν_eff = (u_c²)² / D with D the SPEC's four sums.
        let d = spec_denominator(&model, &result);
        match nu_exact(&result) {
            Some(nu) => assert_eq!(nu, div(&mul(uc2, uc2), &d), "case {case}: ν_eff"),
            None => assert!(uc2.is_zero() || d.is_zero(), "case {case}: ν_eff infinite"),
        }
        // Uncorrelated: G.2b, Σ v_i²/ν_i.
        if model.relationships.is_empty() && !uc2.is_zero() {
            let mut g2b = Exact::zero();
            for (b, c) in result.budget.iter().zip(&model.sensitivities) {
                if let Dof::Finite(nu) = &b.degrees_of_freedom {
                    let v = mul(&mul(c, c), &b.variance);
                    g2b = add(&g2b, &div(&mul(&v, &v), nu));
                }
            }
            assert_eq!(d, g2b, "case {case}: G.2b");
        }
    }
    println!(
        "{checked} models checked ({correlated} correlated), {refused} refused as not positive semidefinite"
    );
    assert!(checked > 300 && correlated > 100);
}

#[test]
fn scaling_the_sensitivities_keeps_nu_eff() {
    let mut rng = SplitMix(0x5EED_0002);
    let mut checked = 0;
    for case in 0..200 {
        let n = plus(1, usize::try_from(rng.below(6)).unwrap());
        let mut model = random_model(&mut rng, n, case & 1 == 0);
        let Ok(before) = evaluate(&model) else {
            continue;
        };
        let lambda = rng.decimal(4, -3, 3, true);
        for c in &mut model.sensitivities {
            *c = mul(c, &lambda);
        }
        let after = evaluate(&model).unwrap();
        assert_eq!(nu_exact(&before), nu_exact(&after), "case {case}");
        assert_eq!(
            after.combined.combined_variance,
            mul(&mul(&lambda, &lambda), &before.combined.combined_variance)
        );
        assert_eq!(before.combined.shares, after.combined.shares);
        checked = plus(checked, 1);
    }
    assert!(checked > 150);
}

#[test]
fn permuting_the_quantities_changes_nothing() {
    let mut rng = SplitMix(0x5EED_0003);
    for case in 0..200 {
        let n = plus(2, usize::try_from(rng.below(6)).unwrap());
        let model = random_model(&mut rng, n, true);
        // A random permutation p: new index p[i] holds old quantity i.
        let mut p: Vec<usize> = (0..n).collect();
        for i in span(1, n).rev() {
            let j = usize::try_from(rng.below(u64::try_from(plus(i, 1)).unwrap())).unwrap();
            p.swap(i, j);
        }
        let mut quantities = model.quantities.clone();
        let mut sensitivities = model.sensitivities.clone();
        for i in upto(n) {
            quantities[p[i]] = model.quantities[i].clone();
            sensitivities[p[i]] = model.sensitivities[i].clone();
        }
        let relationships = model
            .relationships
            .iter()
            .map(|r| Relationship {
                first: p[r.second],
                second: p[r.first],
                ..r.clone()
            })
            .collect();
        let permuted = Model {
            quantities,
            relationships,
            sensitivities,
        };
        match (evaluate(&model), evaluate(&permuted)) {
            (Ok(a), Ok(b)) => {
                assert_eq!(
                    a.combined.combined_variance, b.combined.combined_variance,
                    "case {case}"
                );
                assert_eq!(nu_exact(&a), nu_exact(&b), "case {case}");
                for i in upto(n) {
                    assert_eq!(a.combined.contributions[i], b.combined.contributions[p[i]]);
                    assert_eq!(a.combined.shares[i], b.combined.shares[p[i]]);
                }
            }
            (Err(a), Err(b)) => assert_eq!(a.code(), b.code(), "case {case}"),
            (a, b) => panic!("case {case}: {:?} against {:?}", a.err(), b.err()),
        }
    }
}

#[test]
fn fully_correlated_equal_inputs_combine_as_one() {
    // m equal inputs (u, c) with r = 1 give the u_c² of one input of
    // sensitivity m·c, equal shares, and the same U at infinite degrees of
    // freedom. With finite ν the generalized relation of SPEC 4.3 does not
    // give ν: it gives m·ν / (1 + (m − 1)/(4 m² ν)), checked here exactly.
    let mut rng = SplitMix(0x5EED_0004);
    for _ in 0..60 {
        let m = plus(2, usize::try_from(rng.below(7)).unwrap());
        let u = rng.positive(5, -4, 1);
        let c = rng.decimal(4, -2, 2, true);
        let finite = rng.below(2) == 0;
        let nu = rng.positive(2, 0, 1);
        let dof = if finite {
            Some(Dof::Finite(nu.clone()))
        } else {
            None
        };
        let quantity = Quantity {
            estimate: Some(int(0)),
            source: Source::TypeB(Box::new(TypeBSource::Standard {
                standard_uncertainty: u.clone(),
            })),
            degrees_of_freedom: dof.clone(),
        };
        let mut relationships = Vec::new();
        for i in upto(m) {
            for j in after(i, m) {
                relationships.push(Relationship {
                    kind: RelationshipKind::Correlation,
                    first: i,
                    second: j,
                    value: int(1),
                });
            }
        }
        let many = Model {
            quantities: vec![quantity.clone(); m],
            relationships,
            sensitivities: vec![c.clone(); m],
        };
        let mi = int(small(m));
        let one = Model {
            quantities: vec![quantity],
            relationships: Vec::new(),
            sensitivities: vec![mul(&c, &mi)],
        };
        let (a, b) = (evaluate(&many).unwrap(), evaluate(&one).unwrap());
        assert_eq!(a.combined.combined_variance, b.combined.combined_variance);
        assert_eq!(
            a.combined.combined_standard_uncertainty,
            b.combined.combined_standard_uncertainty
        );
        assert_eq!(
            a.expanded.expanded_uncertainty,
            b.expanded.expanded_uncertainty
        );
        for share in &a.combined.shares {
            assert_eq!(share.as_ref().unwrap(), &div(&int(1), &mi));
        }
        if finite {
            let correction = add(
                &int(1),
                &div(&sub(&mi, &int(1)), &mul(&mul(&int(4), &mul(&mi, &mi)), &nu)),
            );
            assert_eq!(nu_exact(&a).unwrap(), div(&mul(&mi, &nu), &correction));
            assert_eq!(nu_exact(&b).unwrap(), nu);
        } else {
            assert_eq!(nu_exact(&a), None);
        }
    }
}

// --- the positive-semidefinite decision ------------------------------------------

/// The determinant of a square matrix of rationals, by elimination with a
/// non-zero pivot chosen in each column (exact).
fn determinant(mut m: Vec<Vec<Exact>>) -> Exact {
    let n = m.len();
    let mut det = int(1);
    for k in upto(n) {
        let Some(p) = span(k, n).find(|&i| !m[i][k].is_zero()) else {
            return Exact::zero();
        };
        if p != k {
            m.swap(p, k);
            det = sub(&Exact::zero(), &det);
        }
        let pivot = m[k][k].clone();
        det = mul(&det, &pivot);
        for i in after(k, n) {
            if m[i][k].is_zero() {
                continue;
            }
            let f = div(&m[i][k], &pivot);
            for j in span(k, n) {
                let t = mul(&f, &m[k][j]);
                m[i][j] = sub(&m[i][j], &t);
            }
        }
    }
    det
}

/// Positive semidefinite exactly when every principal minor is non-negative.
fn psd_by_minors(a: &[Vec<Exact>]) -> bool {
    let n = a.len();
    for mask in 1u32..(1u32.checked_shl(u32::try_from(n).unwrap()).unwrap()) {
        let idx: Vec<usize> = upto(n)
            .filter(|&i| mask & 1u32.checked_shl(u32::try_from(i).unwrap()).unwrap() != 0)
            .collect();
        let sub: Vec<Vec<Exact>> = idx
            .iter()
            .map(|&i| idx.iter().map(|&j| a[i][j].clone()).collect())
            .collect();
        if determinant(sub).is_negative() {
            return false;
        }
    }
    true
}

/// The reference decision: the smallest m whose leading block of R + εI is
/// not positive semidefinite, by principal minors.
fn reference(r: &[Vec<Exact>]) -> Verdict {
    let eps = psd::epsilon(&mut Work::default()).unwrap();
    let n = r.len();
    let a: Vec<Vec<Exact>> = upto(n)
        .map(|i| {
            upto(n)
                .map(|j| {
                    if i == j {
                        add(&r[i][j], &eps)
                    } else {
                        r[i][j].clone()
                    }
                })
                .collect()
        })
        .collect();
    for m in upto(n) {
        let block: Vec<Vec<Exact>> = a[..=m].iter().map(|row| row[..=m].to_vec()).collect();
        if !psd_by_minors(&block) {
            return Verdict::Rejected { quantity: m };
        }
    }
    Verdict::Accepted
}

fn entries(r: &[Vec<Exact>]) -> Vec<Entry> {
    let mut out = Vec::new();
    for i in upto(r.len()) {
        for j in after(i, r.len()) {
            if !r[i][j].is_zero() {
                out.push(Entry {
                    first: i,
                    second: j,
                    value: r[i][j].clone(),
                });
            }
        }
    }
    out
}

fn decide(r: &[Vec<Exact>]) -> (Verdict, psd::Route) {
    psd::decide_with_route(r.len(), &entries(r), &mut Work::default()).unwrap()
}

fn unit(n: usize) -> Vec<Vec<Exact>> {
    upto(n)
        .map(|i| {
            upto(n)
                .map(|j| if i == j { int(1) } else { Exact::zero() })
                .collect()
        })
        .collect()
}

/// `1 − (1 + ε − δ)·…`: the equicorrelation `r` (with signs `s_i s_j`) whose
/// smallest eigenvalue `1 + (n−1)·r` is `−ε + δ`, for `r < 0`.
fn at_threshold(n: usize, delta: &Exact, signs: &[i64]) -> Vec<Vec<Exact>> {
    let eps = psd::epsilon(&mut Work::default()).unwrap();
    let nm1 = int(small(minus(n, 1)));
    let r = div(&sub(&sub(delta, &eps), &int(1)), &nm1);
    let mut m = unit(n);
    for i in upto(n) {
        for j in upto(n) {
            if i != j {
                m[i][j] = mul(&r, &int(signs[i].checked_mul(signs[j]).unwrap()));
            }
        }
    }
    m
}

#[test]
fn psd_against_principal_minors_on_random_matrices() {
    let mut rng = SplitMix(0x5EED_0005);
    let (mut accepted, mut rejected) = (0, 0);
    for case in 0..600 {
        let n = plus(2, usize::try_from(rng.below(7)).unwrap());
        let mut r = unit(n);
        let density = rng.below(3).checked_add(1).unwrap();
        for i in upto(n) {
            for j in after(i, n) {
                if rng.below(3) < density {
                    // r in [−1, 1] with up to 3 digits, mostly small.
                    let scale = rng
                        .below(4)
                        .checked_add(1)
                        .unwrap()
                        .checked_mul(1000)
                        .unwrap();
                    let v = div(
                        &int(rng.range(-1000, 1000)),
                        &int(i64::try_from(scale).unwrap()),
                    );
                    r[i][j] = v.clone();
                    r[j][i] = v;
                }
            }
        }
        let expected = reference(&r);
        let (got, _) = decide(&r);
        assert_eq!(got, expected, "case {case}");
        if got == Verdict::Accepted {
            accepted = plus(accepted, 1);
        } else {
            rejected = plus(rejected, 1);
        }
    }
    println!("random: {accepted} accepted, {rejected} refused");
    assert!(accepted > 100 && rejected > 100);
}

#[test]
fn psd_at_the_threshold() {
    let mut rng = SplitMix(0x5EED_0006);
    let tiny = |e: u32| {
        div(
            &int(1),
            &Exact::integer(BigInt::from_u64(10).pow(usize::try_from(e).unwrap())).unwrap(),
        )
    };
    let mut routes = psd::Route::default();
    for case in 0_u32..140 {
        let n = plus(2, usize::try_from(rng.below(7)).unwrap());
        let signs: Vec<i64> = (0..n)
            .map(|_| if rng.below(2) == 0 { 1 } else { -1 })
            .collect();
        // δ: exactly at −ε, a hair inside or outside it, and far enough out
        // for each route of the decision to be taken.
        let (delta, inside) = match case.checked_rem(7).unwrap() {
            0 => (Exact::zero(), true),
            1 => (tiny(40), true),
            2 => (sub(&Exact::zero(), &tiny(40)), false),
            3 => (tiny(100), true),
            4 => (sub(&Exact::zero(), &tiny(100)), false),
            5 => (tiny(250), true),
            _ => (sub(&Exact::zero(), &tiny(250)), false),
        };
        let r = at_threshold(n, &delta, &signs);
        let (got, route) = decide(&r);
        routes.first_precision = plus(routes.first_precision, route.first_precision);
        routes.second_precision = plus(routes.second_precision, route.second_precision);
        routes.exact = plus(routes.exact, route.exact);
        if inside {
            assert_eq!(got, Verdict::Accepted, "case {case}, n {n}");
        } else {
            // The leading block of all n is the first to fail (every smaller
            // block of an equicorrelation has λ_min = 1 + (k−1)·r > −ε).
            assert_eq!(
                got,
                Verdict::Rejected {
                    quantity: minus(n, 1)
                },
                "case {case}, n {n}"
            );
        }
        if n <= 6 {
            assert_eq!(got, reference(&r), "case {case}: against the minors");
        }
    }
    println!("threshold routes: {routes:?}");
    assert!(routes.first_precision > 0 && routes.second_precision > 0 && routes.exact > 0);
}

#[test]
fn psd_singular_and_zero_pivots() {
    // r = ±1 among three: singular, accepted.
    let mut r = unit(3);
    for (i, j, v) in [(0, 1, 1), (1, 2, -1), (0, 2, -1)] {
        r[i][j] = int(v);
        r[j][i] = int(v);
    }
    assert_eq!(decide(&r).0, Verdict::Accepted);
    // Inconsistent signs: 1, 1, −1 is not positive semidefinite.
    r[0][2] = int(-1);
    r[2][0] = int(-1);
    r[1][2] = int(1);
    r[2][1] = int(1);
    assert_eq!(decide(&r).0, Verdict::Rejected { quantity: 2 });
    assert_eq!(reference(&r), Verdict::Rejected { quantity: 2 });
    // A chain of 256 with r = 1/2: tridiagonal, eigenvalues 1 + cos(kπ/257) > 0.
    let n = 256;
    let half = div(&int(1), &int(2));
    let chain: Vec<Entry> = upto(minus(n, 1))
        .map(|i| Entry {
            first: i,
            second: plus(i, 1),
            value: half.clone(),
        })
        .collect();
    let mut work = Work::default();
    assert_eq!(
        psd::decide_with_route(n, &chain, &mut work).unwrap().0,
        Verdict::Accepted
    );
    println!("chain of 256: {} units", work.spent());
    // The same chain at r = 0.51 is refused (1 + 2·0.51·cos(π·256/257) < 0).
    let more: Vec<Entry> = chain
        .iter()
        .map(|e| Entry {
            value: div(&int(51), &int(100)),
            ..e.clone()
        })
        .collect();
    let verdict = psd::decide_with_route(n, &more, &mut Work::default())
        .unwrap()
        .0;
    assert!(matches!(verdict, Verdict::Rejected { .. }), "{verdict:?}");
}

#[test]
fn psd_zero_pivot_in_the_exact_route_names_the_first_failing_block() {
    // R + εI with a zero pivot followed by a non-zero entry reaches the
    // integer route. Built so: quantities 0 and 1 with r = −(1 + ε) give
    // the 2×2 block [[1+ε, −(1+ε)], [−(1+ε), 1+ε]], singular, so the second
    // pivot is exactly zero; quantity 2 is then related to 1 only.
    // (|ρ| = 1 + ε is not a correlation a request can carry, but `decide`
    // takes any entries.) In the Schur complement after quantity 0, row 1
    // holds r_12 for quantity 2 and r_13 + r_03 for quantity 3.
    let eps = psd::epsilon(&mut Work::default()).unwrap();
    let one_eps = add(&int(1), &eps);
    let tenth = div(&int(1), &int(10));
    let minus_tenth = sub(&Exact::zero(), &tenth);
    for (r12, r13, expected) in [
        // Row 1 is zero: quantity 1 is left out and the rest is fine.
        (Exact::zero(), minus_tenth.clone(), Verdict::Accepted),
        // Row 1 is not zero at 3: the block [0..=3] is the first to fail.
        (
            Exact::zero(),
            Exact::zero(),
            Verdict::Rejected { quantity: 3 },
        ),
        // Not zero at 2: [0..=2] fails first.
        (
            div(&int(1), &int(2)),
            minus_tenth,
            Verdict::Rejected { quantity: 2 },
        ),
    ] {
        let mut r = unit(4);
        let mut set = |i: usize, j: usize, v: &Exact| {
            r[i][j] = v.clone();
            r[j][i] = v.clone();
        };
        set(0, 1, &sub(&Exact::zero(), &one_eps));
        set(1, 2, &r12);
        set(1, 3, &r13);
        set(0, 3, &tenth);
        set(2, 3, &tenth);
        assert_eq!(reference(&r), expected);
        let (got, route) = decide(&r);
        assert_eq!(got, expected);
        assert_eq!(route.exact, 1, "{route:?}");
    }
}

#[test]
fn psd_equicorrelation_matches_its_eigenvalues() {
    // A constant r over n quantities: λ_min = min(1 − r, 1 + (n−1) r).
    for n in span(3, 9) {
        for numerator in -100..=100 {
            let r_value = div(&int(numerator), &int(100));
            let mut r = unit(n);
            for i in upto(n) {
                for j in upto(n) {
                    if i != j {
                        r[i][j] = r_value.clone();
                    }
                }
            }
            let nm1 = int(small(minus(n, 1)));
            let low = add(&int(1), &mul(&nm1, &r_value));
            let eps = psd::epsilon(&mut Work::default()).unwrap();
            let ok = cmp(&low, &sub(&Exact::zero(), &eps)) != Ordering::Less;
            let (got, _) = decide(&r);
            assert_eq!(got == Verdict::Accepted, ok, "n {n}, r {numerator}/100");
        }
    }
}

#[test]
fn covariances_enter_the_matrix_rounded() {
    // A covariance whose ratio has an exact root is rounded once:
    // variances 9 and 1, covariance 1 → ρ = RN34(1/3).
    let q = |u: i64| Quantity {
        estimate: Some(int(0)),
        source: Source::TypeB(Box::new(TypeBSource::Standard {
            standard_uncertainty: int(u),
        })),
        degrees_of_freedom: None,
    };
    let rel = |a, b, v: Exact| Relationship {
        kind: RelationshipKind::Covariance,
        first: a,
        second: b,
        value: v,
    };
    let prepared = gum::prepare(&[q(3), q(1)], &[rel(0, 1, int(1))], &mut Work::default()).unwrap();
    assert_eq!(prepared.covariances.entries[0].value, int(1));
    // Covariance at its bound: accepted; just beyond: refused with the pair.
    assert!(gum::prepare(&[q(3), q(1)], &[rel(1, 0, int(3))], &mut Work::default()).is_ok());
    let beyond = add(
        &int(3),
        &div(
            &int(1),
            &Exact::integer(BigInt::from_u64(10).pow(40)).unwrap(),
        ),
    );
    assert_eq!(
        gum::prepare(&[q(3), q(1)], &[rel(1, 0, beyond)], &mut Work::default()).unwrap_err(),
        GumError::InvalidCovariance {
            relationship: 0,
            first: 0,
            second: 1
        }
    );
    // Non-zero with a zero variance.
    assert!(matches!(
        gum::prepare(
            &[q(3), q(0)],
            &[rel(0, 1, exact("1e-90"))],
            &mut Work::default()
        ),
        Err(GumError::InvalidCovariance { .. })
    ));
}

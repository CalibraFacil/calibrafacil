//! Hostile inputs and the work they cost. Nothing may panic; what must be
//! stopped is stopped by the budget or a size limit, the same way every run.
//!
//! The work figures are printed (`--nocapture`); the module documentation of
//! `mod.rs` quotes them.

use super::support::{FixedQuantiles, SplitMix, after, exact, small, upto};
use crate::v1::gum::{
    self, Bound, Coverage, Dof, GumError, GumResult, Quantity, Relationship, RelationshipKind,
    Site, Source, TypeBSource,
};
use crate::v1::real::{Exact, RealError, Work};

fn b(s: TypeBSource) -> Source {
    Source::TypeB(Box::new(s))
}

fn standard(u: Exact) -> Source {
    b(TypeBSource::Standard {
        standard_uncertainty: u,
    })
}

fn q(source: Source, dof: Option<Dof>) -> Quantity {
    Quantity {
        estimate: Some(Exact::zero()),
        source,
        degrees_of_freedom: dof,
    }
}

fn all_pairs(n: usize, r: &Exact) -> Vec<Relationship> {
    let mut out = Vec::new();
    for i in upto(n) {
        for j in after(i, n) {
            out.push(Relationship {
                kind: RelationshipKind::Correlation,
                first: i,
                second: j,
                value: r.clone(),
            });
        }
    }
    out
}

fn run(
    quantities: &[Quantity],
    relationships: &[Relationship],
    c: &[Exact],
    work: &mut Work,
) -> Result<GumResult, GumError> {
    gum::evaluate(
        quantities,
        relationships,
        c,
        &Coverage::Factor(exact("2")),
        &FixedQuantiles(exact("2")),
        work,
    )
}

/// A mixed source of realistic size: 2 to 5 digits, every kind.
fn typical_source(rng: &mut SplitMix) -> Source {
    match rng.below(6) {
        0 => standard(rng.positive(4, -6, -2)),
        1 => Source::TypeA {
            observations: (0..10).map(|_| rng.decimal(7, -5, 0, true)).collect(),
        },
        2 => b(TypeBSource::Normal {
            expanded_uncertainty: rng.positive(3, -5, -2),
            coverage_factor: exact("2"),
        }),
        3 => b(TypeBSource::Rectangular {
            bound: Bound::HalfWidth(rng.positive(3, -5, -2)),
        }),
        4 => b(TypeBSource::Triangular {
            bound: Bound::HalfWidth(rng.positive(3, -5, -2)),
        }),
        _ => b(TypeBSource::UShaped {
            bound: Bound::HalfWidth(rng.positive(3, -5, -2)),
        }),
    }
}

fn typical_model(rng: &mut SplitMix, n: usize) -> (Vec<Quantity>, Vec<Exact>) {
    let quantities = (0..n)
        .map(|i| {
            let dof = if i.checked_rem(3) == Some(0) {
                Some(Dof::Finite(rng.positive(2, 0, 1)))
            } else {
                None
            };
            q(typical_source(rng), dof)
        })
        .collect();
    let c = (0..n).map(|_| rng.decimal(6, -4, 1, true)).collect();
    (quantities, c)
}

#[test]
fn work_of_typical_large_and_correlated_models() {
    let mut rng = SplitMix(0xB0D6_E701);
    let (quantities, c) = typical_model(&mut rng, 5);
    let mut work = Work::default();
    run(&quantities, &[], &c, &mut work).unwrap();
    println!("5 quantities, no correlation: {} units", work.spent());
    let typical = work.spent();

    let (quantities, c) = typical_model(&mut rng, 256);
    let mut work = Work::default();
    run(&quantities, &[], &c, &mut work).unwrap();
    println!("256 quantities, no correlation: {} units", work.spent());
    let large = work.spent();

    for (label, r) in [
        ("r = 1", "1"),
        ("r = 0.5", "0.5"),
        ("r = 0.123456789", "0.123456789"),
    ] {
        let (quantities, c) = typical_model(&mut rng, 20);
        let mut work = Work::default();
        let result = run(&quantities, &all_pairs(20, &exact(r)), &c, &mut work).unwrap();
        println!(
            "20 quantities, every pair {label}: {} units; route {:?}",
            work.spent(),
            result_route(&quantities, r)
        );
        let _ = result;
    }
    assert!(typical < 100_000, "{typical}");
    assert!(large < 20_000_000, "{large}");
}

fn result_route(quantities: &[Quantity], r: &str) -> gum::Route {
    let n = quantities.len();
    gum::prepare(quantities, &all_pairs(n, &exact(r)), &mut Work::default())
        .unwrap()
        .covariances
        .route
}

#[test]
#[ignore = "slow outside a release build: cargo test --release … -- --ignored --nocapture"]
fn every_pair_of_256_related() {
    // 32 640 relationships. Where the budget refuses, and how much each
    // part costs: the decision of the matrix, then the combination.
    let mut rng = SplitMix(0xB0D6_E702);
    for r in ["1", "0.5", "-0.001", "0.123456789"] {
        let (quantities, c) = typical_model(&mut rng, 256);
        let relationships = all_pairs(256, &exact(r));
        let mut work = Work::default();
        let prepared = gum::prepare(&quantities, &relationships, &mut work);
        let after_prepare = work.spent();
        let outcome = prepared.and_then(|p| {
            p.finish(
                &c,
                &Coverage::Factor(exact("2")),
                &FixedQuantiles(exact("2")),
                &mut work,
            )
        });
        let described = match &outcome {
            Ok(_) => "accepted".to_owned(),
            Err(GumError::Real { site, error }) => format!("{} at {site:?}", error.code()),
            Err(e) => e.code().to_owned(),
        };
        println!(
            "256 quantities, every pair r = {r}: {described}; {after_prepare} units to prepare, {} in all",
            work.spent()
        );
        // Deterministic: the same request spends the same units.
        let mut again = Work::default();
        let second = gum::prepare(&quantities, &relationships, &mut again).and_then(|p| {
            p.finish(
                &c,
                &Coverage::Factor(exact("2")),
                &FixedQuantiles(exact("2")),
                &mut again,
            )
        });
        assert_eq!(again.spent(), work.spent());
        assert_eq!(second.is_ok(), outcome.is_ok());
        if let Err(e) = outcome {
            assert!(
                matches!(
                    e,
                    GumError::Real {
                        error: RealError::WorkExceeded { .. },
                        ..
                    } | GumError::CovarianceNotPsd { .. }
                ),
                "{e:?}"
            );
        }
    }
}

#[test]
fn zero_variances_everywhere() {
    let n = 256;
    let quantities: Vec<Quantity> = (0..n)
        .map(|_| q(standard(Exact::zero()), Some(Dof::Finite(exact("3")))))
        .collect();
    let c: Vec<Exact> = (0..n)
        .map(|i| Exact::from_i64(small(i).checked_sub(7).unwrap()))
        .collect();
    let mut work = Work::default();
    let r = run(&quantities, &all_pairs(n, &exact("0.9")), &c, &mut work).unwrap();
    assert!(r.combined.combined_variance.is_zero());
    assert_eq!(r.combined.effective_degrees_of_freedom, Dof::Infinite);
    assert!(r.budget.iter().all(|e| e.share.is_none()));
    println!(
        "256 zero variances, every pair r = 0.9: {} units",
        work.spent()
    );
}

#[test]
fn one_observation_repeated() {
    let mut work = Work::default();
    let obs = vec![exact("123456.789012345678901234567890"); 10_000];
    let s = gum::type_a(&obs, &mut work).unwrap();
    assert!(s.sample_variance.is_zero());
    println!("10 000 equal observations: {} units", work.spent());
    // 10 000 observations of 17 digits, the protocol's largest series.
    let mut rng = SplitMix(0xB0D6_E703);
    let obs: Vec<Exact> = (0..10_000).map(|_| rng.decimal(17, -12, 4, true)).collect();
    let mut work = Work::default();
    gum::type_a(&obs, &mut work).unwrap();
    println!("10 000 observations of 17 digits: {} units", work.spent());
}

#[test]
fn huge_and_tiny_magnitudes() {
    let mut outcomes = Vec::new();
    for e in [-4000, -2400, -2000, 2000, 2400, 4000] {
        let u = exact(&format!("1.5e{e}"));
        for ce in [-4000, -1000, 0, 1000, 4000] {
            let c = exact(&format!("3e{ce}"));
            let mut work = Work::default();
            let result = run(
                &[
                    q(standard(u.clone()), Some(Dof::Finite(exact("4")))),
                    q(standard(exact("1")), None),
                ],
                &[Relationship {
                    kind: RelationshipKind::Correlation,
                    first: 0,
                    second: 1,
                    value: exact("0.5"),
                }],
                &[c, exact("1")],
                &mut work,
            );
            let code = match &result {
                Ok(_) => "ok",
                Err(e) => e.code(),
            };
            outcomes.push(format!("u 1.5e{e}, c 3e{ce}: {code}"));
            if let Err(e) = result {
                assert!(
                    matches!(
                        e,
                        GumError::Real {
                            error: RealError::ValueSize { .. } | RealError::ResultRange { .. },
                            ..
                        }
                    ),
                    "{e:?}"
                );
            }
        }
    }
    println!("{}", outcomes.join("\n"));
    // A Type A series at 10^4000 whose spread is small stays small.
    let base = exact("1e4000");
    let obs: Vec<Exact> = (0..5)
        .map(|i| base.add(&Exact::from_i64(i), &mut Work::default()).unwrap())
        .collect();
    let s = gum::type_a(&obs, &mut Work::default()).unwrap();
    assert_eq!(s.sample_variance, exact("2.5"));
}

#[test]
fn degrees_of_freedom_at_the_extremes() {
    for nu in ["1e-30", "1e30", "1e-4000", "1e4000"] {
        let mut work = Work::default();
        let result = run(
            &[
                q(standard(exact("0.3")), Some(Dof::Finite(exact(nu)))),
                q(standard(exact("0.4")), Some(Dof::Finite(exact("2")))),
            ],
            &[],
            &[exact("1"), exact("1")],
            &mut work,
        );
        match result {
            Ok(r) => println!(
                "ν = {nu}: ν_eff = {}, {} units, diagnostics {:?}",
                super::support::dof_text(&r.combined.effective_degrees_of_freedom),
                work.spent(),
                r.diagnostics
                    .iter()
                    .map(gum::Diagnostic::code)
                    .collect::<Vec<_>>()
            ),
            Err(e) => {
                println!("ν = {nu}: {}", e.code());
                assert!(
                    matches!(
                        e,
                        GumError::Real {
                            site: Site::Combination,
                            ..
                        }
                    ),
                    "{e:?}"
                );
            }
        }
    }
}

#[test]
fn the_budget_stops_what_it_must() {
    // A small budget fails cleanly at every point of a correlated model.
    let mut rng = SplitMix(0xB0D6_E704);
    let (quantities, c) = typical_model(&mut rng, 12);
    let relationships = all_pairs(12, &exact("0.3"));
    let mut full = Work::default();
    run(&quantities, &relationships, &c, &mut full).unwrap();
    let needed = full.spent();
    let mut limit = 1;
    while limit < needed {
        let mut work = Work::new(limit);
        let e = run(&quantities, &relationships, &c, &mut work).unwrap_err();
        assert!(
            matches!(
                e,
                GumError::Real {
                    error: RealError::WorkExceeded { .. },
                    ..
                }
            ),
            "{limit}: {e:?}"
        );
        limit = limit
            .saturating_mul(3)
            .checked_div(2)
            .unwrap()
            .saturating_add(1);
    }
    let mut work = Work::new(needed);
    assert!(run(&quantities, &relationships, &c, &mut work).is_ok());
}

#[test]
fn lengths_that_do_not_match_are_refused() {
    let quantities = [q(standard(exact("1")), None)];
    assert_eq!(
        run(
            &quantities,
            &[],
            &[exact("1"), exact("2")],
            &mut Work::default()
        )
        .unwrap_err(),
        GumError::LengthMismatch {
            expected: 1,
            found: 2
        }
    );
    let empty = run(&[], &[], &[], &mut Work::default()).unwrap();
    assert!(empty.combined.combined_variance.is_zero());
}

#[test]
#[ignore = "slow outside a release build: cargo test --release … -- --ignored --nocapture"]
fn the_decision_alone_on_dense_matrices() {
    use crate::v1::gum::psd::{self, Entry};
    for (n, r) in [
        (20_usize, "1"),
        (64, "1"),
        (128, "1"),
        (256, "1"),
        (256, "0.5"),
    ] {
        let mut entries = Vec::new();
        for i in upto(n) {
            for j in after(i, n) {
                entries.push(Entry {
                    first: i,
                    second: j,
                    value: exact(r),
                });
            }
        }
        let mut work = Work::new(u64::MAX / 4);
        let (v, route) = psd::decide_with_route(n, &entries, &mut work).unwrap();
        assert_eq!(v, psd::Verdict::Accepted);
        println!(
            "the decision alone, {n} quantities, every pair r = {r}: {} units, {route:?}",
            work.spent()
        );
    }
}

/// Every pair of `n` at `r = −(1 + ε)/(n − 1)`: `R + εI` is exactly
/// singular, so no enclosure decides it and the integer route runs.
fn singular_equicorrelation(n: usize) -> Vec<gum::psd::Entry> {
    use crate::v1::gum::psd::{self, Entry};
    let mut work = Work::default();
    let eps = psd::epsilon(&mut work).unwrap();
    let r = Exact::one()
        .add(&eps, &mut work)
        .unwrap()
        .div(
            &Exact::from_i64(small(n).checked_sub(1).unwrap()),
            &mut work,
        )
        .unwrap()
        .neg(&mut work)
        .unwrap();
    let mut entries = Vec::new();
    for i in upto(n) {
        for j in after(i, n) {
            entries.push(Entry {
                first: i,
                second: j,
                value: r.clone(),
            });
        }
    }
    entries
}

#[test]
fn a_singular_dense_component_in_integers() {
    use crate::v1::gum::psd;
    let mut work = Work::default();
    let (verdict, route) =
        psd::decide_with_route(16, &singular_equicorrelation(16), &mut work).unwrap();
    assert_eq!(verdict, psd::Verdict::Accepted);
    assert_eq!(route.exact, 1);
    println!("singular, 16 quantities: {} units", work.spent());
}

#[test]
#[ignore = "slow outside a release build: cargo test --release … -- --ignored --nocapture"]
fn where_the_integer_route_meets_the_budget() {
    use crate::v1::gum::psd;
    for n in [16_usize, 24, 32, 40, 48, 56, 64, 80, 128, 256] {
        let mut work = Work::default();
        let outcome = psd::decide_with_route(n, &singular_equicorrelation(n), &mut work);
        let described = match &outcome {
            Ok((v, route)) => format!("{v:?}, {route:?}"),
            Err(e) => e.code().to_owned(),
        };
        println!(
            "singular, {n} quantities: {described}, {} units",
            work.spent()
        );
        if let Err(e) = outcome {
            assert!(matches!(
                e,
                GumError::Real {
                    site: Site::Correlations,
                    error: RealError::WorkExceeded { .. }
                }
            ));
        }
    }
}

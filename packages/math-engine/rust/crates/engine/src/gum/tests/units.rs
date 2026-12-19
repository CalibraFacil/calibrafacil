//! Sources, refusals, diagnostics and the special cases of SPEC 4.3, one by
//! one.

use super::support::{FixedQuantiles, TableQuantiles, exact, text};
use crate::gum::{
    self, Bound, Coverage, Diagnostic, Dof, DofRule, Field, GumError, Quantity, Relationship,
    RelationshipKind, Severity, Site, Source, Term, TermCorrelation, TypeBSource,
};
use crate::real::{Exact, Work};

fn b(s: TypeBSource) -> Source {
    Source::TypeB(Box::new(s))
}

fn standard(u: &str) -> Source {
    b(TypeBSource::Standard {
        standard_uncertainty: exact(u),
    })
}

fn q(estimate: &str, source: Source, dof: Option<Dof>) -> Quantity {
    Quantity {
        estimate: Some(exact(estimate)),
        source,
        degrees_of_freedom: dof,
    }
}

fn corr(first: usize, second: usize, r: &str) -> Relationship {
    Relationship {
        kind: RelationshipKind::Correlation,
        first,
        second,
        value: exact(r),
    }
}

fn run(
    quantities: &[Quantity],
    relationships: &[Relationship],
    c: &[&str],
    coverage: Coverage,
) -> Result<gum::GumResult, GumError> {
    let c: Vec<Exact> = c.iter().map(|x| exact(x)).collect();
    gum::evaluate(
        quantities,
        relationships,
        &c,
        &coverage,
        &FixedQuantiles(exact("2")),
        &mut Work::default(),
    )
}

#[test]
fn sources_give_their_variances() {
    let mut work = Work::default();
    let cases: Vec<(TypeBSource, &str, &str, Option<&str>)> = vec![
        (
            TypeBSource::Standard {
                standard_uncertainty: exact("0.3"),
            },
            "0.09",
            "0.3",
            None,
        ),
        (
            TypeBSource::Normal {
                expanded_uncertainty: exact("0.5"),
                coverage_factor: exact("2"),
            },
            "0.0625",
            "0.25",
            None,
        ),
        (
            TypeBSource::Rectangular {
                bound: Bound::HalfWidth(exact("3")),
            },
            "3",
            "1.732050807568877293527446341505872",
            Some("3"),
        ),
        (
            TypeBSource::Triangular {
                bound: Bound::HalfWidth(exact("6")),
            },
            "6",
            "2.449489742783178098197284074705891",
            Some("6"),
        ),
        (
            TypeBSource::UShaped {
                bound: Bound::Limits {
                    lower: exact("-1"),
                    upper: exact("3"),
                },
            },
            "2",
            "1.414213562373095048801688724209698",
            Some("2"),
        ),
        (
            TypeBSource::Custom {
                bound: Bound::HalfWidth(exact("1")),
                divisor: exact("3"),
            },
            "0.1111111111111111111111111111111111",
            "0.3333333333333333333333333333333333",
            Some("1"),
        ),
    ];
    for (source, variance, u, half) in cases {
        let s = gum::type_b(&source, &mut work).unwrap();
        assert_eq!(text(&s.variance), variance, "{source:?}");
        assert_eq!(text(&s.standard_uncertainty), u, "{source:?}");
        assert_eq!(
            s.half_width.as_ref().map(text).as_deref(),
            half,
            "{source:?}"
        );
    }
    // A custom 1/3 is exactly 1/3: its root is exact, not rounded.
    let s = gum::type_b(
        &TypeBSource::Custom {
            bound: Bound::HalfWidth(exact("1")),
            divisor: exact("3"),
        },
        &mut work,
    )
    .unwrap();
    assert_eq!(s.standard_uncertainty, exact("1/3"));
}

#[test]
fn sources_refuse_what_is_out_of_range() {
    let mut work = Work::default();
    let refuse = |s: TypeBSource, work: &mut Work| gum::type_b(&s, work).unwrap_err();
    assert_eq!(
        refuse(
            TypeBSource::Standard {
                standard_uncertainty: exact("-1")
            },
            &mut work
        ),
        GumError::NegativeValue {
            site: Site::Source,
            field: Field::StandardUncertainty
        }
    );
    assert_eq!(
        refuse(
            TypeBSource::Normal {
                expanded_uncertainty: exact("1"),
                coverage_factor: exact("0")
            },
            &mut work
        ),
        GumError::NotPositive {
            site: Site::Source,
            field: Field::SourceCoverageFactor
        }
    );
    assert_eq!(
        refuse(
            TypeBSource::Rectangular {
                bound: Bound::Limits {
                    lower: exact("2"),
                    upper: exact("1")
                }
            },
            &mut work
        ),
        GumError::InvalidLimits { site: Site::Source }
    );
    assert_eq!(
        refuse(
            TypeBSource::Custom {
                bound: Bound::HalfWidth(exact("1")),
                divisor: exact("-2")
            },
            &mut work
        ),
        GumError::NotPositive {
            site: Site::Source,
            field: Field::Divisor
        }
    );
    assert_eq!(
        gum::type_a(&[exact("1")], &mut work).unwrap_err(),
        GumError::TooFewObservations {
            site: Site::Source,
            found: 1
        }
    );
    // Degrees of freedom of zero, on quantity 1.
    let err = gum::prepare(
        &[
            q("0", standard("1"), None),
            q("0", standard("1"), Some(Dof::Finite(exact("0")))),
        ],
        &[],
        &mut work,
    )
    .unwrap_err();
    assert_eq!(
        err,
        GumError::NotPositive {
            site: Site::Quantity(1),
            field: Field::DegreesOfFreedom
        }
    );
    assert_eq!(err.code(), "ERR_NOT_POSITIVE");
    // A Type B quantity needs an estimate.
    let missing = Quantity {
        estimate: None,
        source: standard("1"),
        degrees_of_freedom: None,
    };
    assert_eq!(
        gum::prepare(&[missing], &[], &mut work).unwrap_err(),
        GumError::MissingEstimate { quantity: 0 }
    );
}

#[test]
fn type_a_series() {
    let mut work = Work::default();
    let s = gum::type_a(
        &[exact("1.1"), exact("0.9"), exact("1.2"), exact("1.0")],
        &mut work,
    )
    .unwrap();
    assert_eq!(s.count, 4);
    assert_eq!(s.mean, exact("1.05"));
    assert_eq!(s.sample_variance, exact("1/60"));
    assert_eq!(s.variance_of_mean, exact("1/240"));
    assert_eq!(s.degrees_of_freedom, exact("3"));
    // Observations of different scales and a fraction.
    let s = gum::type_a(&[exact("1/3"), exact("2"), exact("0.25")], &mut work).unwrap();
    assert_eq!(s.mean, exact("31/36"));
    // Σ (x − 31/36)² / 2 = ((−19)² + 41² + (−22)²) / (2·36²) = 2526/2592.
    let expected = exact("421/432");
    assert_eq!(s.sample_variance, expected);
    // A repeated observation: zero variance, exact zero root.
    let s = gum::type_a(&vec![exact("7.25"); 10], &mut work).unwrap();
    assert!(s.sample_variance.is_zero() && s.standard_uncertainty.is_zero());
    // The estimate of a Type A quantity: its mean, or one given (a diagnostic).
    let obs = Source::TypeA {
        observations: vec![exact("1"), exact("2")],
    };
    let mean = Quantity {
        estimate: None,
        source: obs.clone(),
        degrees_of_freedom: None,
    };
    let given = Quantity {
        estimate: Some(exact("1.4")),
        source: obs,
        degrees_of_freedom: Some(Dof::Infinite),
    };
    let p = gum::prepare(&[mean, given], &[], &mut work).unwrap();
    assert_eq!(p.estimates(), vec![exact("1.5"), exact("1.4")]);
    assert_eq!(
        p.quantities[0].resolved.degrees_of_freedom,
        Dof::Finite(exact("1"))
    );
    assert_eq!(p.quantities[1].resolved.degrees_of_freedom, Dof::Infinite);
    assert_eq!(
        p.diagnostics,
        vec![Diagnostic::TypeAEstimateGiven { quantity: 1 }]
    );
}

#[test]
fn the_readme_models_of_the_oracle() {
    // oracle/README.md, "Five small rational models": u_c² and ν_eff exact.
    let r = run(
        &[
            q("0", standard("0.3"), None),
            q("0", standard("0.4"), Some(Dof::Finite(exact("10")))),
        ],
        &[],
        &["1", "1"],
        Coverage::Factor(exact("2")),
    )
    .unwrap();
    assert_eq!(r.combined.combined_variance, exact("1/4"));
    assert_eq!(
        r.combined.effective_degrees_of_freedom_exact,
        Dof::Finite(exact("3125/128"))
    );
    // x1 − x2 with r = 0.5, u = 0.1 (ν 4) and 0.1 (ν 6): 1/100 and 64/7.
    let r = run(
        &[
            q("0", standard("0.1"), Some(Dof::Finite(exact("4")))),
            q("0", standard("0.1"), Some(Dof::Finite(exact("6")))),
        ],
        &[corr(0, 1, "0.5")],
        &["1", "-1"],
        Coverage::Factor(exact("2")),
    )
    .unwrap();
    assert_eq!(r.combined.combined_variance, exact("1/100"));
    assert_eq!(
        r.combined.effective_degrees_of_freedom_exact,
        Dof::Finite(exact("64/7"))
    );
    assert_eq!(
        r.diagnostics,
        vec![
            Diagnostic::CovarianceTermsIncluded { count: 1 },
            Diagnostic::DegreesOfFreedomCorrelated,
            Diagnostic::CoverageFactorFixed {
                coverage_factor: exact("2")
            },
        ]
    );
    // 2 x1 + 3 x2 + x3: 803/1200 and 77377080/6920359.
    let r = run(
        &[
            Quantity {
                estimate: None,
                source: Source::TypeA {
                    observations: ["1.1", "0.9", "1.2", "1.0"]
                        .iter()
                        .map(|x| exact(x))
                        .collect(),
                },
                degrees_of_freedom: None,
            },
            q(
                "0",
                b(TypeBSource::Normal {
                    expanded_uncertainty: exact("0.5"),
                    coverage_factor: exact("2"),
                }),
                Some(Dof::Finite(exact("8"))),
            ),
            q(
                "0",
                b(TypeBSource::Custom {
                    bound: Bound::HalfWidth(exact("0.6")),
                    divisor: exact("2"),
                }),
                Some(Dof::Finite(exact("20"))),
            ),
        ],
        &[],
        &["2", "3", "1"],
        Coverage::Factor(exact("2")),
    )
    .unwrap();
    assert_eq!(r.combined.combined_variance, exact("803/1200"));
    assert_eq!(
        r.combined.effective_degrees_of_freedom_exact,
        Dof::Finite(exact("77377080/6920359"))
    );
}

#[test]
fn zero_combined_uncertainty() {
    let mut quantiles = TableQuantiles::default();
    quantiles
        .rows
        .push((exact("0.95"), "Infinity".to_owned(), exact("1.96")));
    let r = gum::evaluate(
        &[
            q("1", standard("0"), Some(Dof::Finite(exact("3")))),
            q("2", standard("0.5"), None),
        ],
        &[corr(0, 1, "1")],
        &[exact("4"), exact("0")],
        &Coverage::Probability(exact("0.95"), DofRule::Fractional),
        &quantiles,
        &mut Work::default(),
    )
    .unwrap();
    assert!(r.combined.combined_variance.is_zero());
    assert_eq!(r.combined.effective_degrees_of_freedom, Dof::Infinite);
    assert_eq!(r.expanded.coverage_factor, exact("1.96"));
    assert!(r.expanded.expanded_uncertainty.is_zero());
    assert!(r.budget.iter().all(|e| e.share.is_none()));
    assert_eq!(
        r.diagnostics,
        vec![
            Diagnostic::CovarianceTermsIncluded { count: 1 },
            Diagnostic::ZeroCombinedUncertainty
        ]
    );
    assert_eq!(r.diagnostics[1].severity(), Severity::Warning);
    assert_eq!(r.diagnostics[1].code(), "DIAG_ZERO_COMBINED_UNCERTAINTY");
}

#[test]
fn effective_degrees_of_freedom_below_one_and_infinite() {
    let r = run(
        &[q("0", standard("1"), Some(Dof::Finite(exact("0.25"))))],
        &[],
        &["1"],
        Coverage::Factor(exact("3")),
    )
    .unwrap();
    assert_eq!(
        r.combined.effective_degrees_of_freedom,
        Dof::Finite(exact("0.25"))
    );
    assert!(
        r.diagnostics
            .contains(&Diagnostic::EffectiveDegreesOfFreedomBelowOne {
                effective_degrees_of_freedom: exact("0.25")
            })
    );
    // A finite ν on a quantity whose contribution is zero: ν_eff = ∞.
    let r = run(
        &[
            q("0", standard("1"), Some(Dof::Finite(exact("2")))),
            q("0", standard("1"), None),
        ],
        &[],
        &["0", "1"],
        Coverage::Factor(exact("3")),
    )
    .unwrap();
    assert_eq!(r.combined.effective_degrees_of_freedom, Dof::Infinite);
    // ν_eff is reported as RN34: 1/3 of a degree is 0.333…3, not 1/3.
    let r = run(
        &[q("0", standard("1"), Some(Dof::Finite(exact("1/3"))))],
        &[],
        &["1"],
        Coverage::Factor(exact("3")),
    )
    .unwrap();
    assert_eq!(
        r.combined.effective_degrees_of_freedom_exact,
        Dof::Finite(exact("1/3"))
    );
    assert_eq!(
        r.combined.effective_degrees_of_freedom,
        Dof::Finite(exact("0.3333333333333333333333333333333333"))
    );
}

#[test]
fn coverage_is_validated() {
    let one = [q("0", standard("1"), None)];
    assert_eq!(
        run(
            &one,
            &[],
            &["1"],
            Coverage::Probability(exact("1"), DofRule::Fractional)
        )
        .unwrap_err(),
        GumError::InvalidProbability
    );
    assert_eq!(
        run(&one, &[], &["1"], Coverage::Factor(exact("0"))).unwrap_err(),
        GumError::NotPositive {
            site: Site::Coverage,
            field: Field::CoverageFactor
        }
    );
    // U = RN34(k · u_c).
    let r = run(
        &[q("0", standard("1/3"), None)],
        &[],
        &["1"],
        Coverage::Factor(exact("2")),
    )
    .unwrap();
    assert_eq!(r.combined.combined_standard_uncertainty, exact("1/3"));
    assert_eq!(
        text(&r.expanded.expanded_uncertainty),
        "0.6666666666666666666666666666666667"
    );
}

#[test]
fn relationships_are_checked_in_the_protocol_order() {
    let two = [q("0", standard("1"), None), q("0", standard("1"), None)];
    let err = |rels: &[Relationship]| gum::prepare(&two, rels, &mut Work::default()).unwrap_err();
    assert_eq!(
        err(&[corr(0, 2, "0")]),
        GumError::UnknownQuantity {
            relationship: 0,
            index: 2
        }
    );
    assert_eq!(
        err(&[corr(1, 1, "0")]),
        GumError::SelfRelationship {
            relationship: 0,
            quantity: 1
        }
    );
    assert_eq!(
        err(&[corr(0, 1, "1.5")]),
        GumError::InvalidCorrelation { relationship: 0 }
    );
    assert_eq!(
        err(&[corr(0, 1, "0.5"), corr(1, 0, "0.5")]),
        GumError::DuplicateRelationship {
            relationship: 1,
            first: 0,
            second: 1
        }
    );
    // Three fully correlated with inconsistent signs: not positive
    // semidefinite, named at the third.
    let three = [
        q("0", standard("1"), None),
        q("0", standard("2"), None),
        q("0", standard("3"), None),
    ];
    let e = gum::prepare(
        &three,
        &[corr(0, 1, "1"), corr(1, 2, "1"), corr(0, 2, "-1")],
        &mut Work::default(),
    )
    .unwrap_err();
    assert_eq!(e, GumError::CovarianceNotPsd { quantity: 2 });
    assert_eq!(e.code(), "ERR_COVARIANCE_NOT_PSD");
}

#[test]
fn welch_satterthwaite_terms() {
    // Two terms 0.3 (∞) and −0.4 (ν 10): 1/4 and 3125/128.
    let terms = [
        Term {
            scaled_uncertainty: exact("0.3"),
            degrees_of_freedom: Dof::Infinite,
        },
        Term {
            scaled_uncertainty: exact("-0.4"),
            degrees_of_freedom: Dof::Finite(exact("10")),
        },
    ];
    let w = gum::welch_satterthwaite(&terms, &[], &mut Work::default()).unwrap();
    assert_eq!(w.combined.combined_variance, exact("1/4"));
    assert_eq!(
        w.combined.effective_degrees_of_freedom_exact,
        Dof::Finite(exact("3125/128"))
    );
    // The sign matters with a correlation: r = 1 between 0.3 and −0.4
    // gives (0.3 − 0.4)² = 0.01.
    let w = gum::welch_satterthwaite(
        &terms,
        &[TermCorrelation {
            first: 0,
            second: 1,
            value: exact("1"),
        }],
        &mut Work::default(),
    )
    .unwrap();
    assert_eq!(w.combined.combined_variance, exact("0.01"));
}

#[test]
fn negative_combined_variance_is_refused() {
    // A correlation's covariance is r·RN34(sqrt(v_a v_b)). With v_b = 1,
    // r = −1, c_b = 1 and s = RN34(sqrt(v_a)): u_c² = c_a² v_a + 1 − 2 c_a s,
    // which at c_a = s / v_a is 1 − s²/v_a, negative exactly when s rounded
    // up. The matrix of correlations (r = −1) is accepted; u_c² is refused.
    let mut found = 0;
    for a in 1..60 {
        let source = b(TypeBSource::UShaped {
            bound: Bound::HalfWidth(Exact::from_i64(a)),
        });
        let mut work = Work::default();
        let v = exact(&format!("{}/2", a * a));
        let s = crate::real::sqrt(&v, &mut work).unwrap().value;
        let up = s
            .mul(&s, &mut work)
            .unwrap()
            .compare(&v, &mut work)
            .unwrap()
            .is_gt();
        let c_a = s.div(&v, &mut work).unwrap();
        let result = gum::evaluate(
            &[q("0", source, None), q("0", standard("1"), None)],
            &[corr(0, 1, "-1")],
            &[c_a, exact("1")],
            &Coverage::Factor(exact("2")),
            &FixedQuantiles(exact("2")),
            &mut work,
        );
        if up {
            found += 1;
            let e = result.unwrap_err();
            // contribution_0 = s²/v_a − s²/v_a = 0, contribution_1 = 1 − s²/v_a < 0.
            assert_eq!(e, GumError::NegativeCombinedVariance { quantity: 1 });
            assert_eq!(e.code(), "ERR_COVARIANCE_NOT_PSD");
        } else {
            assert!(!result.unwrap().combined.combined_variance.is_negative());
        }
    }
    assert!(found > 5, "{found}");
}

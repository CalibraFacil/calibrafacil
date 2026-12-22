//! `DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION` (SPEC 5, PROTOCOL 7) through
//! `handle`: EA-4/02 M:2022 example S9 with its own numbers, the coverage
//! factors of the three bounded distributions, and the models it must not
//! name.

use crate::calc::{BUILD, Engine};
use crate::protocol::handle;
use crate::real::{Exact, NumberLimits, Work, parse_decimal};
use crate::stats::{Shape, bounded_coverage_factor};

fn call(request: &str) -> String {
    handle(request.as_bytes(), &Engine::new(), &BUILD)
}

/// The diagnostic's object in a response, if it has one.
fn diagnostic(response: &str) -> Option<&str> {
    let start = response.find(r#"{"code":"DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION""#)?;
    let rest = response.get(start..)?;
    let end = rest.find("}}")?.checked_add(2)?;
    rest.get(..end)
}

fn member<'a>(text: &'a str, name: &str) -> Option<&'a str> {
    let key = format!(r#""{name}":""#);
    let start = text.find(&key)?.checked_add(key.len())?;
    let rest = text.get(start..)?;
    rest.get(..rest.find('"')?)
}

/// EA-4/02 M:2022 S9: a hand-held DMM at 100 V DC. E_X = V_iX − V_S +
/// δV_iX − δV_S; V_S with U = 0,002 V (k = 2); the resolution δV_iX
/// rectangular within ±0,05 V; the calibrator's other corrections δV_S
/// rectangular within ±0,011 V. S9.14: u_R/u_1 = 0,22, so the distribution
/// is essentially rectangular and k = 1,65 at 95 % (S9.8); S9.12 reports
/// (0,10 ± 0,05) V.
fn s9(coverage: &str) -> String {
    format!(
        r#"{{"op":"model.evaluate","options":{{"secondOrder":false}},"input":{{"formula":"ViX - VS + dViX - dVS","quantities":{{"ViX":{{"estimate":"100.1","uncertainty":{{"kind":"standard","standardUncertainty":0}}}},"VS":{{"estimate":"100.0","uncertainty":{{"kind":"normal","expandedUncertainty":"0.002","coverageFactor":2}}}},"dViX":{{"estimate":0,"uncertainty":{{"kind":"rectangular","halfWidth":"0.05"}}}},"dVS":{{"estimate":0,"uncertainty":{{"kind":"rectangular","halfWidth":"0.011"}}}}}}{coverage}}}}}"#
    )
}

#[test]
fn ea_4_02_s9_is_named_with_its_own_numbers() {
    let response = call(&s9(
        r#","coverageProbability":"0.95","degreesOfFreedomRule":"truncated""#,
    ));
    assert!(response.starts_with(r#"{"ok":true"#), "{response}");
    let found = diagnostic(&response).unwrap_or_else(|| panic!("{response}"));
    assert!(found.contains(r#""severity":"warning""#), "{found}");
    assert_eq!(member(found, "quantity"), Some("dViX"));
    assert_eq!(member(found, "distribution"), Some("rectangular"));
    // u_R/u_1 = √((0.001² + 0.011²/3)/(0.05²/3)) = 0.2227…: S9.14 prints 0,22.
    let ratio = member(found, "ratio").unwrap();
    assert!(ratio.starts_with("0.2227"), "{ratio}");
    // k = 0.95·√3 = 1.6454…: S9.8's 1,65.
    assert_eq!(
        member(found, "coverageFactor"),
        Some("1.645448267190433428851074024430579")
    );
    // The share of u_c² that is the resolution's: (0.05²/3)/u_c².
    let share = member(found, "share").unwrap();
    assert!(share.starts_with("0.952"), "{share}");
    // k·u_c with that factor is S9.12's 0,05 V; the engine's own k (from
    // ν_eff = ∞) is 1.96 and is not changed: the method decides.
    let u_c: f64 = member(&response, "combinedStandardUncertainty")
        .unwrap()
        .parse()
        .unwrap();
    assert!((1.645 * u_c - 0.0487).abs() < 5e-4, "{u_c}");
    assert!(
        member(&response, "coverageFactor")
            .unwrap()
            .starts_with("1.959963984540054"),
        "{response}"
    );
    // With a fixed k there is no probability: the factor is left out.
    let fixed = call(&s9(r#","coverageFactor":2"#));
    let found = diagnostic(&fixed).unwrap_or_else(|| panic!("{fixed}"));
    assert_eq!(member(found, "coverageFactor"), None, "{found}");
    assert_eq!(member(found, "quantity"), Some("dViX"));
}

/// A budget of one dominant source of `kind` (half-width 1) and a standard
/// uncertainty `rest`.
fn pair(kind: &str, rest: &str) -> String {
    format!(
        r#"{{"op":"model.evaluate","options":{{"secondOrder":false}},"input":{{"formula":"a + b","quantities":{{"a":{{"estimate":0,"uncertainty":{{"kind":"{kind}","halfWidth":1}}}},"b":{{"estimate":0,"uncertainty":{{"kind":"standard","standardUncertainty":"{rest}"}}}}}},"coverageProbability":"0.95","degreesOfFreedomRule":"fractional"}}}}"#
    )
}

#[test]
fn each_bounded_shape_is_named_with_its_coverage_factor() {
    for (kind, factor) in [
        ("rectangular", "1.645448267190433428851074024430579"),
        ("triangular", "1.901767185278011984740314291905089"),
        ("uShaped", "1.409854013930214593900915135738665"),
    ] {
        let response = call(&pair(kind, "0.1"));
        let found = diagnostic(&response).unwrap_or_else(|| panic!("{kind}: {response}"));
        assert_eq!(member(found, "distribution"), Some(kind));
        assert_eq!(member(found, "coverageFactor"), Some(factor), "{kind}");
        let far = call(&pair(kind, "0.5"));
        assert!(diagnostic(&far).is_none(), "{kind}: {far}");
    }
}

#[test]
fn the_edge_of_the_condition_is_exact() {
    // A rectangular half-width of 10: u_1² = 100/3, and the edge u_R² <=
    // 0.09·u_1² is u_R² <= 3. Three standard uncertainties of 1 make u_R² =
    // 3 exactly (u_R = 0.3·u_1): named; one of them a little larger is not.
    let budget = |third: &str| {
        call(&format!(
            r#"{{"op":"model.evaluate","options":{{"secondOrder":false}},"input":{{"formula":"a + b + c + d","quantities":{{"a":{{"estimate":0,"uncertainty":{{"kind":"rectangular","halfWidth":10}}}},"b":{{"estimate":0,"uncertainty":{{"kind":"standard","standardUncertainty":1}}}},"c":{{"estimate":0,"uncertainty":{{"kind":"standard","standardUncertainty":1}}}},"d":{{"estimate":0,"uncertainty":{{"kind":"standard","standardUncertainty":"{third}"}}}}}},"coverageProbability":"0.95","degreesOfFreedomRule":"fractional"}}}}"#
        ))
    };
    let at = budget("1");
    let found = diagnostic(&at).unwrap_or_else(|| panic!("{at}"));
    assert_eq!(member(found, "ratio"), Some("0.3"), "{found}");
    assert!(diagnostic(&budget("1.0000000001")).is_none());
}

#[test]
fn normal_custom_and_balanced_budgets_are_not_named() {
    let one = |kind: &str| {
        call(&format!(
            r#"{{"op":"model.evaluate","options":{{"secondOrder":false}},"input":{{"formula":"a + b","quantities":{{"a":{{"estimate":0,"uncertainty":{kind}}},"b":{{"estimate":0,"uncertainty":{{"kind":"standard","standardUncertainty":"0.01"}}}}}},"coverageProbability":"0.95","degreesOfFreedomRule":"fractional"}}}}"#
        ))
    };
    for source in [
        r#"{"kind":"standard","standardUncertainty":1}"#,
        r#"{"kind":"normal","expandedUncertainty":2,"coverageFactor":2}"#,
        r#"{"kind":"custom","halfWidth":1,"divisor":2}"#,
        r#"{"kind":"typeA","observations":[1,2,3,4]}"#,
    ] {
        let response = one(source);
        assert!(response.starts_with(r#"{"ok":true"#), "{response}");
        assert!(diagnostic(&response).is_none(), "{source}: {response}");
    }
    let zero = call(
        r#"{"op":"model.evaluate","input":{"formula":"a","quantities":{"a":{"estimate":0,"uncertainty":{"kind":"rectangular","halfWidth":0}}},"coverageProbability":"0.95","degreesOfFreedomRule":"fractional"}}"#,
    );
    assert!(zero.starts_with(r#"{"ok":true"#), "{zero}");
    assert!(diagnostic(&zero).is_none(), "{zero}");
}

#[test]
fn the_bounded_coverage_factors_are_correctly_rounded() {
    // mpmath at 120 digits: √3·p, √6·(1 − √(1 − p)), √2·sin(πp/2) (at 60
    // digits the triangular one at p = 1e-30 loses 30 of them to the
    // cancellation the engine avoids).
    let cases = [
        (
            "0.9545",
            [
                "1.653242495824493376671947532967355",
                "1.92699572367865284525934138076449",
                "1.410603101257588412715826132762338",
            ],
        ),
        (
            "0.99",
            [
                "1.714730299493188520592171878090814",
                "2.204540768504860288377555667235302",
                "1.414039094355503155867594542926207",
            ],
        ),
        (
            "0.6827",
            [
                "1.182471086327272528291187617346059",
                "1.069707151213042364880532419301301",
                "1.242163143835050052220703109867687",
            ],
        ),
        (
            "1e-30",
            [
                "1.732050807568877293527446341505872E-30",
                "1.224744871391589049098642037353252E-30",
                "2.221441469079183123507940495030347E-30",
            ],
        ),
    ];
    for (p, expected) in cases {
        let mut work = Work::default();
        let p = parse_decimal(p, &NumberLimits::DEFAULT, &mut work).unwrap();
        for (shape, text) in [Shape::Rectangular, Shape::Triangular, Shape::UShaped]
            .into_iter()
            .zip(expected)
        {
            let k = bounded_coverage_factor(shape, &p, &mut work).unwrap();
            assert!(!k.exact);
            assert_eq!(
                crate::real::to_text(&k.value, &mut work).unwrap(),
                text,
                "{shape:?}"
            );
        }
    }
    let mut work = Work::default();
    let half = parse_decimal("0.5", &NumberLimits::DEFAULT, &mut work).unwrap();
    let k = bounded_coverage_factor(Shape::UShaped, &half, &mut work).unwrap();
    assert!(k.exact);
    assert_eq!(k.value, Exact::one());
    for p in ["0", "1", "-0.5", "1.5"] {
        let p = parse_decimal(p, &NumberLimits::DEFAULT, &mut work).unwrap();
        assert!(bounded_coverage_factor(Shape::Rectangular, &p, &mut work).is_err());
    }
}

/// The reading of S9.14 for correlated terms (`gum::model`, `dominant`):
/// u_1'² = g_1²/v_1 and u_R'² = u_c² − u_1'², g_1 the contribution of the
/// budget. A rectangular `a` of half-width 3 (v_a = 3) and a standard `b`
/// of 0.5 (v_b = 1/4) with the covariance 1/2: g_a = 7/2, u_1'² = 49/12,
/// u_c² = 17/4, u_R'² = 1/6, ratio² = 2/49 (named, ratio √2/7); with
/// −1/2: g_a = 5/2, u_1'² = 25/12, u_c² = 9/4, u_R'² = 1/6, ratio² = 2/25.
/// Values by hand, exact; the roots by mpmath at 50 digits.
#[test]
fn a_correlated_dominant_term_takes_its_partners_share() {
    let budget = |covariance: &str| {
        call(&format!(
            r#"{{"op":"model.evaluate","options":{{"secondOrder":false}},"input":{{"formula":"a + b","quantities":{{"a":{{"estimate":0,"uncertainty":{{"kind":"rectangular","halfWidth":3}}}},"b":{{"estimate":0,"uncertainty":{{"kind":"standard","standardUncertainty":"0.5"}}}}}},"relationships":[{{"kind":"covariance","between":["a","b"],"value":"{covariance}"}}],"coverageProbability":"0.95","degreesOfFreedomRule":"fractional"}}}}"#
        ))
    };
    let positive = budget("0.5");
    let found = diagnostic(&positive).unwrap_or_else(|| panic!("{positive}"));
    assert_eq!(member(found, "quantity"), Some("a"));
    assert_eq!(
        member(found, "share"),
        Some("0.8235294117647058823529411764705882"),
        "{found}"
    );
    assert_eq!(
        member(found, "ratio"),
        Some("0.2020305089104421498288126748870997"),
        "{found}"
    );
    let negative = budget("-0.5");
    let found = diagnostic(&negative).unwrap_or_else(|| panic!("{negative}"));
    assert_eq!(
        member(found, "share"),
        Some("1.111111111111111111111111111111111")
    );
    assert_eq!(
        member(found, "ratio"),
        Some("0.2828427124746190097603377448419396"),
        "{found}"
    );
}

/// Two small terms fully correlated with each other add their standard
/// uncertainties, not their variances: u_b = u_c = 0.3 next to a
/// rectangular half-width of 3 (v_a = 3) is a rest of 0.18 ≤ 0.27
/// independent (named) and of 0.36 > 0.27 at r = 1 (not named), where 1.2
/// reported nothing for any declared relationship.
#[test]
fn correlated_small_terms_can_outweigh_the_condition() {
    let budget = |relationships: &str| {
        call(&format!(
            r#"{{"op":"model.evaluate","options":{{"secondOrder":false}},"input":{{"formula":"a + b + c","quantities":{{"a":{{"estimate":0,"uncertainty":{{"kind":"rectangular","halfWidth":3}}}},"b":{{"estimate":0,"uncertainty":{{"kind":"standard","standardUncertainty":"0.3"}}}},"c":{{"estimate":0,"uncertainty":{{"kind":"standard","standardUncertainty":"0.3"}}}}}}{relationships},"coverageProbability":"0.95","degreesOfFreedomRule":"fractional"}}}}"#
        ))
    };
    let independent = budget("");
    assert!(diagnostic(&independent).is_some(), "{independent}");
    let together =
        budget(r#","relationships":[{"kind":"correlation","between":["b","c"],"value":1}]"#);
    assert!(together.starts_with(r#"{"ok":true"#), "{together}");
    assert!(diagnostic(&together).is_none(), "{together}");
}

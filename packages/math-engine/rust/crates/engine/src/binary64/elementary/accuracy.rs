//! Accuracy of the seven functions against an independent reference
//! (mpmath at 60 and more digits).
//!
//! `dump_accuracy_inputs` writes, for each function, a table of arguments and
//! the bit patterns this engine returns; `conformance/elementary/check_accuracy.py`
//! (`uv run --with mpmath python3 -I check_accuracy.py <dir>`) recomputes each at
//! 120 digits and reports the largest error in units in the last place, and
//! for the reduction of the large arguments the largest absolute error;
//! `gen_table.py` writes the table at the end of this file from the same
//! directory. That table is the compact result of the run, kept as a unit test:
//! arguments, the reference at 20 digits, and the pinned bits.

use super::sweep::{Rng, nudge, pow_pair, unary_argument};
use super::{inverse, power, rem_pio2, trig};
use crate::binary64;

const SWEEP: usize = 4_000;

/// The arguments the reductions and kernels find hardest, with their
/// neighbours.
fn hard_unary() -> Vec<f64> {
    let pi_2 = std::f64::consts::FRAC_PI_2;
    let mut values = vec![
        pi_2,
        std::f64::consts::PI,
        3.0 * pi_2,
        2.0 * std::f64::consts::PI,
        std::f64::consts::FRAC_PI_4,
        3.0 * std::f64::consts::FRAC_PI_4,
        6381956970095103.0 * binary64::pow2(797),
        1647099.0 * binary64::pow2(100),
        1e22,
        1e23,
        1e300,
        f64::MAX,
        binary64::pow2(1023),
        binary64::pow2(1000),
        binary64::pow2(100),
        binary64::pow2(60),
        binary64::pow2(53),
        binary64::pow2(30),
        8.0e15,
        105414357.0,
        1048576.0 * pi_2,
        5e-324,
        2.2250738585072014e-308,
        1e-300,
        0.5,
        0.4375,
        0.6743,
        0.7853981633974483,
        0.975,
        1.0,
        0.7071067811865476,
        1.1875,
        2.4375,
        1.0e10,
        3.0e7,
        1e-5,
        0.9999,
        0.3,
        binary64::pow2(66),
    ];
    let seeds = values.clone();
    for seed in seeds {
        for steps in [-3_i64, -2, -1, 1, 2, 3] {
            values.push(nudge(seed, steps));
        }
    }
    let one_minus = 1.0 - binary64::pow2(-53);
    for steps in 0..64_i64 {
        values.push(nudge(one_minus, steps.wrapping_neg()));
        values.push(nudge(1.0, steps));
    }
    let signed: Vec<f64> = values.iter().map(|&x| -x).collect();
    values.extend(signed);
    values
}

fn hard_pow() -> Vec<(f64, f64)> {
    let mut pairs = Vec::new();
    for (x, y) in [
        (2.0, 0.5),
        (2.0, 1.0 / 3.0),
        (10.0, 0.3),
        (10.0, -0.3),
        (0.1, 0.1),
        (3.0, 40.0),
        (5.0, 3.5),
        (2.0, 1023.5),
        (2.0, 1023.9999999999998),
        (2.0, -1074.0),
        (2.0, -1074.5),
        (2.0, -1073.5),
        (2.0, -1022.5),
        (1.0000000000000002, 4294967296.5),
        (1.0000000000000002, 1099511627776.0),
        (0.9999999999999999, 1099511627776.0),
        (0.9999999999999999, 4.0e12),
        (1.0000000000000002, 1.0e15),
        (7.0, 0.1428571428571428),
        (1e10, 30.5),
        (1e-10, 30.5),
        (123456.789, 5.5),
        (0.7, 1000.0),
        (1.9999999999999998, 1023.0),
        (1.4142135623730951, 2047.0),
        (1.4142135623730951, 2048.0),
        (1.4142135623730951, -2148.0),
        (1.4142135623730951, -2149.0),
        (-3.0, 41.0),
        (-3.0, 40.0),
        (-1.0000000000000002, 4503599627370497.0),
        (-0.9999999999999999, 4503599627370497.0),
        (-5.0, -7.0),
        (-2.5, 9.0),
        (5e-324, 0.5),
        (5e-324, 0.25),
        (2.2250738585072014e-308, 0.5),
        (1.7976931348623157e308, 0.5),
        (1.7976931348623157e308, 0.999),
    ] {
        pairs.push((x, y));
    }
    pairs
}

fn write(dir: &str, name: &str, lines: &[String]) {
    let path = std::path::Path::new(dir).join(name);
    std::fs::write(path, lines.join("\n") + "\n").unwrap();
}

/// The table of one function: the hard arguments and `SWEEP` sweep arguments
/// that `keep` accepts, each with the bits the function returns.
fn unary_lines(f: fn(f64) -> f64, seed: u64, keep: fn(f64) -> bool) -> Vec<String> {
    let mut rng = Rng::new(seed);
    let mut arguments = hard_unary();
    let mut index = 0usize;
    let mut kept = 0usize;
    while kept < SWEEP {
        let x = unary_argument(&mut rng, index);
        index = index.wrapping_add(1);
        if keep(x) {
            arguments.push(x);
            kept = kept.wrapping_add(1);
        }
    }
    arguments
        .into_iter()
        .filter(|x| !x.is_nan())
        .map(|x| format!("{:016x} {:016x}", x.to_bits(), f(x).to_bits()))
        .collect()
}

fn anything(_: f64) -> bool {
    true
}

fn in_domain(x: f64) -> bool {
    x.abs() <= 1.0
}

/// `x`'s reduction at the precision `prec`, through the code `rem_pio2` uses.
pub(super) fn reduce_at(x: f64, prec: usize) -> (i32, [f64; 3]) {
    let ix = super::bits::high(x) & 0x7fffffff;
    let mut ui = x.to_bits();
    ui &= (!1u64) >> 12;
    ui |= 1046u64 << 52;
    let mut z = f64::from_bits(ui);
    let mut tx = [0.0f64; 3];
    for slot in tx.iter_mut().take(2) {
        *slot = binary64::trunc(z);
        z = (z - *slot) * 16777216.0;
    }
    tx[2] = z;
    let mut length = 3usize;
    while length > 1 && tx[length.wrapping_sub(1)] == 0.0 {
        length = length.wrapping_sub(1);
    }
    let e0 = i32::try_from(ix >> 20).unwrap().wrapping_sub(1046);
    let mut y = [0.0f64; 3];
    let n = rem_pio2::rem_pio2_large(&tx[..length], &mut y, e0, prec);
    (n, y)
}

#[test]
#[ignore = "writes the tables the mpmath check reads: CALIBRA_ELEMENTARY_DUMP=<dir> cargo test --release -p calibra-math-engine --lib dump_accuracy_inputs -- --ignored"]
fn dump_accuracy_inputs() {
    let Ok(dir) = std::env::var("CALIBRA_ELEMENTARY_DUMP") else {
        return;
    };
    write(&dir, "sin.tsv", &unary_lines(trig::sin, 0x51, anything));
    write(&dir, "cos.tsv", &unary_lines(trig::cos, 0xc05, anything));
    write(&dir, "tan.tsv", &unary_lines(trig::tan, 0x7a2, anything));
    write(
        &dir,
        "asin.tsv",
        &unary_lines(inverse::asin, 0xa51, in_domain),
    );
    write(
        &dir,
        "acos.tsv",
        &unary_lines(inverse::acos, 0xac05, in_domain),
    );
    write(
        &dir,
        "atan.tsv",
        &unary_lines(inverse::atan, 0xa7a2, anything),
    );

    let mut rng = Rng::new(0x90b);
    let mut pairs = hard_pow();
    for index in 0..SWEEP * 2 {
        pairs.push(pow_pair(&mut rng, index));
    }
    let lines: Vec<String> = pairs
        .into_iter()
        .filter(|(x, y)| !x.is_nan() && !y.is_nan())
        .map(|(x, y)| {
            format!(
                "{:016x} {:016x} {:016x}",
                x.to_bits(),
                y.to_bits(),
                power::pow(x, y).to_bits()
            )
        })
        .collect();
    write(&dir, "pow.tsv", &lines);

    let mut rng = Rng::new(0x1a46e);
    let mut lines = Vec::new();
    let mut index = 0usize;
    while lines.len() < 6000 {
        let x = unary_argument(&mut rng, index).abs();
        index = index.wrapping_add(1);
        if !x.is_finite() || x < 1048576.0 * std::f64::consts::FRAC_PI_2 {
            continue;
        }
        for prec in 0..4usize {
            let (n, y) = reduce_at(x, prec);
            lines.push(format!(
                "{:016x} {prec} {n} {:016x} {:016x} {:016x}",
                x.to_bits(),
                y[0].to_bits(),
                y[1].to_bits(),
                y[2].to_bits()
            ));
        }
    }
    write(&dir, "rem_pio2_large.tsv", &lines);
}

// ---- the committed reference table

mod table {
    use super::super::{inverse, power, trig};

    fn hex(value: f64) -> String {
        format!("{:016x}", value.to_bits())
    }

    /// Doubles between two values: 0 when they are the same double.
    fn ulps_apart(a: f64, b: f64) -> u64 {
        if a == b {
            return 0;
        }
        if a.is_sign_negative() != b.is_sign_negative() {
            return u64::MAX;
        }
        a.to_bits().abs_diff(b.to_bits())
    }

    /// [x, f(x) from mpmath at 20 significant digits, the double the engine returns]
    type Row = (f64, f64, &'static str);
    /// [x, y, x ** y from mpmath at 20 significant digits, the double the engine returns]
    type PowRow = (f64, f64, f64, &'static str);

    const SIN: [Row; 25] = [
        (0.5, 0.47942553860420300027, "3fdeaee8744b05f0"),
        (1.0, 0.84147098480789650665, "3feaed548f090cee"),
        (1e-05, 9.9999999998333341514e-6, "3ee4f8b588e1e8a2"),
        (
            0.7853981633974483,
            0.70710678118654750275,
            "3fe6a09e667f3bcc",
        ),
        (0.6743, 0.62435066880670120083, "3fe3faae40f85617"),
        (1.1875, 0.92743691738486767172, "3fedad902fa8ac87"),
        (2.4375, 0.64734251736714437843, "3fe4b707a7acdecd"),
        (1.5707963267948966, 1.0, "3ff0000000000000"),
        (
            3.141592653589793,
            1.2246467991473531772e-16,
            "3ca1a62633145c07",
        ),
        (4.71238898038469, -1.0, "bff0000000000000"),
        (
            6.283185307179586,
            -2.4492935982947063545e-16,
            "bcb1a62633145c07",
        ),
        (
            1647099.3291652855,
            -6.4206762103136750258e-11,
            "bdd1a62633145c07",
        ),
        (30000000.0, 0.9641302978985831817, "3feeda27c851d431"),
        (105414357.0, -0.066529097468017072234, "bfb1080d09db8712"),
        (10000000000.0, -0.48750602508751069153, "bfdf334c7896a4e3"),
        (
            8000000000000000.0,
            -0.92060292521572500777,
            "bfed7594440ce940",
        ),
        (
            9007199254740992.0,
            -0.84892596481465499956,
            "bfeb2a66c8f35586",
        ),
        (
            1.2676506002282294e+30,
            -0.87218360541826730978,
            "bfebe8ed97ac1f59",
        ),
        (1e+22, -0.85220084976718880177, "bfeb453ab76bf397"),
        (5.319372648326541e+255, 1.0, "3ff0000000000000"),
        (1e+300, -0.81788191211590859705, "bfea2c16b010e385"),
        (
            1.7976931348623157e+308,
            0.0049619547891840617905,
            "3f7452fc98b34e97",
        ),
        (
            2.2250738585072014e-308,
            2.2250738585072013831e-308,
            "0010000000000000",
        ),
        (-0.5, -0.47942553860420300027, "bfdeaee8744b05f0"),
        (-1e+22, 0.85220084976718880177, "3feb453ab76bf397"),
    ];

    const COS: [Row; 25] = [
        (0.5, 0.87758256189037271612, "3fec1528065b7d50"),
        (1.0, 0.5403023058681397174, "3fe14a280fb5068c"),
        (1e-05, 0.99999999995, "3feffffffff920c8"),
        (
            0.7853981633974483,
            0.70710678118654754605,
            "3fe6a09e667f3bcd",
        ),
        (0.6743, 0.78114418794523774407, "3fe8ff221895edc3"),
        (1.1875, 0.37397963082453319229, "3fd7ef4842f0bccd"),
        (2.4375, -0.76219922934149466299, "bfe863efa361dc25"),
        (
            1.5707963267948966,
            6.1232339957367658861e-17,
            "3c91a62633145c07",
        ),
        (3.141592653589793, -1.0, "bff0000000000000"),
        (
            4.71238898038469,
            -1.8369701987210297658e-16,
            "bcaa79394c9e8a0a",
        ),
        (6.283185307179586, 1.0, "3ff0000000000000"),
        (1647099.3291652855, 1.0, "3ff0000000000000"),
        (30000000.0, -0.26542940431306635944, "bfd0fccb9cbaf7ea"),
        (105414357.0, 0.99778448534244662527, "3fefedd9baa01061"),
        (10000000000.0, 0.87311962267685600118, "3febf098901c931a"),
        (
            8000000000000000.0,
            -0.39050000522951370207,
            "bfd8fdf3bbe31c1b",
        ),
        (
            9007199254740992.0,
            -0.52851178441308869426,
            "bfe0e9918bb35aac",
        ),
        (
            1.2676506002282294e+30,
            0.48917865697472144991,
            "3fdf4eb3ff66e36d",
        ),
        (1e+22, 0.5232147853951389455, "3fe0be2cef01c8f4"),
        (
            5.319372648326541e+255,
            -4.6871659242546276111e-19,
            "bc214ae72e6ba22f",
        ),
        (1e+300, -0.57538611195754904669, "bfe2699022adc4c1"),
        (
            1.7976931348623157e+308,
            -0.99998768942655993746,
            "bfefffe62ecfab75",
        ),
        (2.2250738585072014e-308, 1.0, "3ff0000000000000"),
        (-0.5, 0.87758256189037271612, "3fec1528065b7d50"),
        (-1e+22, 0.5232147853951389455, "3fe0be2cef01c8f4"),
    ];

    const TAN: [Row; 25] = [
        (0.5, 0.54630248984379051326, "3fe17b4f5bf3474a"),
        (1.0, 1.5574077246549022305, "3ff8eb245cbee3a6"),
        (1e-05, 1.0000000000333334151e-5, "3ee4f8b588e6698e"),
        (
            0.7853981633974483,
            0.99999999999999993877,
            "3fefffffffffffff",
        ),
        (0.6743, 0.79927710970880502598, "3fe993ad96d480cb"),
        (1.1875, 2.4799129175567587924, "4003d6dc956eac7d"),
        (2.4375, -0.84930880594883146225, "bfeb2d89a938294c"),
        (
            1.5707963267948966,
            16331239353195369.756,
            "434d02967c31cdb5",
        ),
        (
            3.141592653589793,
            -1.2246467991473531772e-16,
            "bca1a62633145c07",
        ),
        (4.71238898038469, 5443746451065123.252, "4333570efd768923"),
        (
            6.283185307179586,
            -2.4492935982947063545e-16,
            "bcb1a62633145c07",
        ),
        (
            1647099.3291652855,
            -6.4206762103136750258e-11,
            "bdd1a62633145c07",
        ),
        (30000000.0, -3.6323417158462940469, "c00d0f092c6ba69f"),
        (105414357.0, -0.066676820942133430666, "bfb111bb6d590396"),
        (10000000000.0, -0.55834963781124184656, "bfe1de000f443f50"),
        (
            8000000000000000.0,
            2.3574978563051412692,
            "4002dc27d609c3f9",
        ),
        (
            9007199254740992.0,
            1.6062574002155611869,
            "3ff9b33af5ae241f",
        ),
        (
            1.2676506002282294e+30,
            -1.7829551493767190886,
            "bffc86fbfa8cecc3",
        ),
        (1e+22, -1.6287782256068988785, "bffa0f79c1b6b258"),
        (
            5.319372648326541e+255,
            -2133485385753703843.7,
            "c3bd9ba9a7975636",
        ),
        (1e+300, 1.4214488238747244124, "3ff6be411f37ac77"),
        (
            1.7976931348623157e+308,
            -0.0049620158744448949005,
            "bf74530cfe729484",
        ),
        (
            2.2250738585072014e-308,
            2.2250738585072013831e-308,
            "0010000000000000",
        ),
        (-0.5, -0.54630248984379051326, "bfe17b4f5bf3474a"),
        (-1e+22, 1.6287782256068988785, "3ffa0f79c1b6b258"),
    ];

    const ASIN: [Row; 18] = [
        (0.5, 0.52359877559829887308, "3fe0c152382d7366"),
        (-0.5, -0.52359877559829887308, "bfe0c152382d7366"),
        (0.4375, 0.45281659474492557164, "3fdcfaf27460fe9f"),
        (0.6743, 0.74001636963694035092, "3fe7ae36cf430cc0"),
        (
            0.7071067811865476,
            0.78539816339744837797,
            "3fe921fb54442d19",
        ),
        (0.975, 1.3467210414930772596, "3ff58c2b5ce0c3e5"),
        (-0.975, -1.3467210414930772596, "bff58c2b5ce0c3e5"),
        (1.0, 1.5707963267948966192, "3ff921fb54442d18"),
        (-1.0, -1.5707963267948966192, "bff921fb54442d18"),
        (
            0.9999999999999999,
            1.5707963118937354254,
            "3ff921fb50442d18",
        ),
        (
            -0.9999999999999999,
            -1.5707963118937354254,
            "bff921fb50442d18",
        ),
        (1e-05, 1.0000000000166667485e-5, "3ee4f8b588e4e940"),
        (1e-300, 1.0000000000000000251e-300, "01a56e1fc2f8f359"),
        (5e-324, 4.9406564584124654418e-324, "0000000000000001"),
        (
            2.2250738585072014e-308,
            2.2250738585072013831e-308,
            "0010000000000000",
        ),
        (
            0.7853981633974483,
            0.9033391107665127979,
            "3fece8276c3e139c",
        ),
        (0.9999, 1.5566540733173845204, "3ff8e80e1a01556a"),
        (-0.3, -0.30469265401539749633, "bfd380159e14f6ff"),
    ];

    const ACOS: [Row; 18] = [
        (0.5, 1.0471975511965977462, "3ff0c152382d7366"),
        (-0.5, 2.0943951023931954923, "4000c152382d7366"),
        (0.4375, 1.1179797320499710476, "3ff1e33eb72bed70"),
        (0.6743, 0.83077995715795626831, "3fea95bfd9454d71"),
        (
            0.7071067811865476,
            0.78539816339744824126,
            "3fe921fb54442d18",
        ),
        (0.975, 0.22407528530181935963, "3fccae7fbb1b499a"),
        (-0.975, 2.9175173682879738788, "400757135892787f"),
        (1.0, 0.0, "0000000000000000"),
        (-1.0, 3.1415926535897932385, "400921fb54442d18"),
        (
            0.9999999999999999,
            1.4901161193847656388e-8,
            "3e50000000000000",
        ),
        (
            -0.9999999999999999,
            3.1415926386886320446,
            "400921fb52442d18",
        ),
        (1e-05, 1.5707863267948964526, "3ff921f0d7e968a6"),
        (1e-300, 1.5707963267948966192, "3ff921fb54442d18"),
        (5e-324, 1.5707963267948966192, "3ff921fb54442d18"),
        (
            2.2250738585072014e-308,
            1.5707963267948966192,
            "3ff921fb54442d18",
        ),
        (
            0.7853981633974483,
            0.66745721602838382133,
            "3fe55bcf3c4a4694",
        ),
        (0.9999, 0.014142253477512098811, "3f8cf69d216bd74b"),
        (-0.3, 1.8754889808102941156, "3ffe0200bbc96ad8"),
    ];

    const ATAN: [Row; 20] = [
        (0.5, 0.46364760900080611621, "3fddac670561bb4f"),
        (1.0, 0.78539816339744830962, "3fe921fb54442d18"),
        (-1.0, -0.78539816339744830962, "bfe921fb54442d18"),
        (0.4375, 0.4124104415973873069, "3fda64eec3cc23fd"),
        (0.6743, 0.59326861751076996052, "3fe2fc0e77be75e2"),
        (1.1875, 0.87090345707565295314, "3febde70ed439fe7"),
        (2.4375, 1.1814796049617557623, "3ff2e75728833a54"),
        (
            0.7853981633974483,
            0.66577375002835384465,
            "3fe54e04c05d06a0",
        ),
        (0.975, 0.77274061156339633505, "3fe8ba4a84de9622"),
        (1e-05, 9.9999999996666674847e-6, "3ee4f8b588e06854"),
        (10000000000.0, 1.5707963266948966192, "3ff921fb543d4de0"),
        (1e+22, 1.5707963267948966192, "3ff921fb54442d18"),
        (1e+300, 1.5707963267948966192, "3ff921fb54442d18"),
        (
            1.7976931348623157e+308,
            1.5707963267948966192,
            "3ff921fb54442d18",
        ),
        (
            7.378697629483821e+19,
            1.5707963267948966192,
            "3ff921fb54442d18",
        ),
        (
            1.2676506002282294e+30,
            1.5707963267948966192,
            "3ff921fb54442d18",
        ),
        (5e-324, 4.9406564584124654418e-324, "0000000000000001"),
        (1e-300, 1.0000000000000000251e-300, "01a56e1fc2f8f359"),
        (-2.4375, -1.1814796049617557623, "bff2e75728833a54"),
        (
            0.7071067811865476,
            0.61547970867038737329,
            "3fe3b2028082e8d4",
        ),
    ];

    const POW: [PowRow; 28] = [
        (2.0, 0.5, 1.4142135623730950488, "3ff6a09e667f3bcd"),
        (
            2.0,
            0.3333333333333333,
            1.2599210498948731486,
            "3ff428a2f98d728b",
        ),
        (10.0, 0.3, 1.9952623149688795503, "3fffec982d5bb8af"),
        (10.0, -0.3, 0.50118723362727229781, "3fe009b9cf334252"),
        (0.1, 0.1, 0.79432823472428149632, "3fe96b230bcdc434"),
        (3.0, 40.0, 12157665459056928801.0, "43e517168a4523fd"),
        (5.0, 3.5, 279.50849718747371205, "40717822cdf264ec"),
        (2.0, 1023.5, 1.2711610061536462837e+308, "7fe6a09e667f3bcc"),
        (
            2.0,
            1023.9999999999998,
            1.7976931348620325851e+308,
            "7feffffffffffa74",
        ),
        (2.0, -1074.0, 4.9406564584124654418e-324, "0000000000000001"),
        (2.0, -1074.5, 3.49357168525656604e-324, "0000000000000001"),
        (2.0, -1073.5, 6.9871433705131320801e-324, "0000000000000001"),
        (2.0, -1022.5, 1.5733648139913586552e-308, "000b504f333f9de6"),
        (
            1.0000000000000002,
            4294967296.5,
            1.0000009536747712648,
            "3ff0000100000801",
        ),
        (
            1.0000000000000002,
            1099511627776.0,
            1.0002441704297478549,
            "3ff0010008002aab",
        ),
        (
            0.9999999999999999,
            1099511627776.0,
            0.99987793713777744127,
            "3fefff0003fff555",
        ),
        (
            1.0000000000000002,
            1000000000000000.0,
            1.2486270715390861502,
            "3ff3fa60615291ee",
        ),
        (
            7.0,
            0.1428571428571428,
            1.3204692477561236288,
            "3ff520a45ca7c7c6",
        ),
        (10000000000.0, 30.5, 1.0e+305, "7f423a516e82d9ba"),
        (
            123456.789,
            5.5,
            1.0077025891724363437e+28,
            "45c047c29e1999fb",
        ),
        (0.7, 1000.0, 1.2532566399656388099e-155, "1fc58225657b3219"),
        (
            1.4142135623730951,
            2047.0,
            1.271161006153824156e+308,
            "7fe6a09e667f3f48",
        ),
        (
            1.4142135623730951,
            -2148.0,
            4.9406564584117399895e-324,
            "0000000000000001",
        ),
        (-3.0, 41.0, -36472996377170786403.0, "c3ffa2a1cf67b5fc"),
        (-2.5, 9.0, -3814.697265625, "c0adcd6500000000"),
        (5e-324, 0.5, 2.2227587494850774834e-162, "1e60000000000000"),
        (
            2.2250738585072014e-308,
            0.5,
            1.4916681462400413487e-154,
            "2000000000000000",
        ),
        (
            1.7976931348623157e+308,
            0.999,
            8.8401746329991726644e+307,
            "7fdf78d9576fb57d",
        ),
    ];

    fn check(rows: &[Row], f: fn(f64) -> f64, name: &str) {
        for &(x, reference, pinned) in rows {
            assert_eq!(hex(f(x)), pinned, "{name}({x:e})");
            assert!(
                ulps_apart(f(x), reference) <= 1,
                "{name}({x:e}) against mpmath"
            );
        }
    }

    #[test]
    fn sin_rows() {
        check(&SIN, trig::sin, "sin");
    }

    #[test]
    fn cos_rows() {
        check(&COS, trig::cos, "cos");
    }

    #[test]
    fn tan_rows() {
        check(&TAN, trig::tan, "tan");
    }

    #[test]
    fn asin_rows() {
        check(&ASIN, inverse::asin, "asin");
    }

    #[test]
    fn acos_rows() {
        check(&ACOS, inverse::acos, "acos");
    }

    #[test]
    fn atan_rows() {
        check(&ATAN, inverse::atan, "atan");
    }

    #[test]
    fn pow_rows() {
        for &(x, y, reference, pinned) in &POW {
            let actual = power::pow(x, y);
            assert_eq!(hex(actual), pinned, "pow({x:e}, {y:e})");
            assert!(
                ulps_apart(actual, reference) <= 1,
                "pow({x:e}, {y:e}) against mpmath"
            );
        }
    }
}

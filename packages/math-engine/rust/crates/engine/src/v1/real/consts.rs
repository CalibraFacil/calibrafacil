//! π, ln 2 and ln 10 as balls: from stored limbs up to [`PI_STORED_PREC`]
//! bits for π and [`STORED_PREC`] for the logarithms, and by Machin-like
//! series beyond.
//!
//! - `π = 16·atan(1/5) − 4·atan(1/239)` (Machin, 1706);
//! - `ln 2 = 14·acoth(31) + 10·acoth(49) + 6·acoth(161)` and
//!   `ln 10 = 46·acoth(31) + 34·acoth(49) + 20·acoth(161)`, from
//!   `ln 2`, `ln 3`, `ln 5` written in the three arguments (each identity is
//!   an integer relation between `ln(31±1)`, `ln(49±1)`, `ln(161±1)`; the
//!   tests check both, and the stored limbs, by computing each with its
//!   series to 2200 bits and requiring the two balls to overlap).
//!
//! # Error analysis
//!
//! `atan(1/n) = Σ (−1)^i / ((2i+1)·n^(2i+1))` and `acoth(n) = Σ 1 / ((2i+1)·n^(2i+1))`.
//! The powers `P_i = n^−(2i+1)` are balls (`P_0 = 1/n` from the exact
//! fraction, then `P_i = P_(i−1) / n²` by [`Ball::div_int`]), and each term is
//! `P_i / (2i+1)`, so every rounding is inside the balls. The loop stops at
//! the first `i` with `|mid(P_i)| < 64` ulps, having added the term `i`. The
//! part of the series not summed is bounded by the true `P_(i+1)/(2i+3)`
//! (alternating, decreasing terms) for `atan`, and by `P_i · Σ_k n^−2k =
//! P_i/(n²−1)` for `acoth`; both are below the true `P_i`, which is at most
//! `mag_upper(P_i)`, so the sum's radius is widened by that.
//!
//! The powers shrink by `n² >= 25` per step, so the loop runs at most
//! `p/4 + 4` times at precision `p`; its bound is written as `p + 16`.
//!
//! The series are computed at `p + bits(p) + 12` bits and lowered to `p`,
//! and kept in the calculation's [`Work`] at the highest precision asked so
//! far: a later request at a lower precision is the cached ball lowered (one
//! rounding), never a recomputation. The cache belongs to one calculation.
//! Below those precisions, which cover every reduction of an argument within
//! the size cap at the first attempts of Ziv's loop, the stored limbs are
//! used instead, at the cost of building an integer of `p/64 + 2` limbs.

use crate::numeric::bigint::BigInt;

use super::ball::Ball;
use super::error::RealError;
use super::int;
use super::work::Work;

/// The constants one calculation has computed, at the precision of each.
#[derive(Clone, Debug, Default)]
pub struct Constants {
    pi: Option<Ball>,
    ln2: Option<Ball>,
    ln10: Option<Ball>,
}

/// The guard bits the constants are computed with: the sum of at most
/// `p/4 + 4` terms, each with a radius of at most 5 ulps, scaled by at most
/// 46, stays below 2^(bits(p) + 10).
fn guard(prec: usize) -> usize {
    let bits_of_prec =
        usize::try_from(usize::BITS.saturating_sub(prec.leading_zeros())).unwrap_or(64);
    bits_of_prec.saturating_add(12)
}

/// The sum of `±1/((2i+1)·n^(2i+1))`, alternating when `alternate`.
fn arctangent_series(
    n: u64,
    alternate: bool,
    prec: usize,
    work: &mut Work,
) -> Result<Ball, RealError> {
    let n_big = BigInt::from_u64(n);
    let n_squared = BigInt::from_u64(
        n.checked_mul(n)
            .ok_or_else(|| RealError::internal("a series argument too large"))?,
    );
    let mut power = Ball::ratio(&BigInt::one(), &n_big, prec, work)?;
    let mut sum = power.clone();
    let limit = prec.saturating_add(16);
    for i in 1..=limit {
        power = power.div_int(&n_squared, work)?;
        let odd = u64::try_from(i)
            .ok()
            .and_then(|i| i.checked_mul(2))
            .and_then(|i| i.checked_add(1))
            .ok_or_else(|| RealError::internal("a series index too large"))?;
        let term = power.div_int(&BigInt::from_u64(odd), work)?;
        sum = if alternate && i & 1 == 1 {
            sum.sub(&term, work)?
        } else {
            sum.add(&term, work)?
        };
        if power.mid().bit_length() <= 6 {
            let tail = power.mag_upper(work)?;
            return sum.widen(&tail, work);
        }
    }
    Err(RealError::internal("a constant's series did not converge"))
}

fn combine(parts: &[(i64, &Ball)], work: &mut Work) -> Result<Ball, RealError> {
    let mut total: Option<Ball> = None;
    for (factor, ball) in parts {
        let scaled = ball.mul_int(&BigInt::from_i64(*factor), work)?;
        total = Some(match total {
            None => scaled,
            Some(sum) => sum.add(&scaled, work)?,
        });
    }
    total.ok_or_else(|| RealError::internal("an empty combination"))
}

fn cached(slot: Option<&Ball>, prec: usize, work: &mut Work) -> Result<Option<Ball>, RealError> {
    match slot {
        Some(ball) if ball.prec() >= prec => Ok(Some(ball.with_prec(prec, work)?)),
        _ => Ok(None),
    }
}

/// The limbs stored of ln 2 and ln 10.
const STORED_LIMBS: usize = 34;

/// The precision up to which the stored limbs of ln 2 and ln 10 are used:
/// they hold `floor(C · 2^(64·34 − 8))`, and a few bits are kept in hand.
/// `exp` needs ln 2 to its precision plus the bits of its reduction's
/// multiple (at most 15), far below this.
pub const STORED_PREC: usize = 64 * STORED_LIMBS - 16;

/// The limbs stored of π: enough for the reduction of an argument of
/// 2^16384 (the size cap), which needs π to `16 384 + p` bits.
const PI_STORED_LIMBS: usize = 280;

/// The precision up to which the stored limbs of π are used.
pub const PI_STORED_PREC: usize = 64 * PI_STORED_LIMBS - 16;

// `floor(C · 2^(64n − 8))` for each constant, as 64-bit limbs, most
// significant first. They are the output of `oracle/real_sweep.py
// constants` (mpmath at 6 000 digits), and `tests/properties.rs` recomputes
// every limb with the series above, which is the proof that they are right.
const PI_LIMBS: [u64; PI_STORED_LIMBS] = [
    0x03243f6a8885a308,
    0xd313198a2e037073,
    0x44a4093822299f31,
    0xd0082efa98ec4e6c,
    0x89452821e638d013,
    0x77be5466cf34e90c,
    0x6cc0ac29b7c97c50,
    0xdd3f84d5b5b54709,
    0x179216d5d98979fb,
    0x1bd1310ba698dfb5,
    0xac2ffd72dbd01adf,
    0xb7b8e1afed6a267e,
    0x96ba7c9045f12c7f,
    0x9924a19947b3916c,
    0xf70801f2e2858efc,
    0x16636920d871574e,
    0x69a458fea3f4933d,
    0x7e0d95748f728eb6,
    0x58718bcd5882154a,
    0xee7b54a41dc25a59,
    0xb59c30d5392af260,
    0x13c5d1b023286085,
    0xf0ca417918b8db38,
    0xef8e79dcb0603a18,
    0x0e6c9e0e8bb01e8a,
    0x3ed71577c1bd314b,
    0x2778af2fda55605c,
    0x60e65525f3aa55ab,
    0x945748986263e814,
    0x4055ca396a2aab10,
    0xb6b4cc5c341141e8,
    0xcea15486af7c72e9,
    0x93b3ee1411636fbc,
    0x2a2ba9c55d741831,
    0xf6ce5c3e169b8793,
    0x1eafd6ba336c24cf,
    0x5c7a325381289586,
    0x773b8f48986b4bb9,
    0xafc4bfe81b662821,
    0x9361d809ccfb21a9,
    0x91487cac605dec80,
    0x32ef845d5de98575,
    0xb1dc262302eb651b,
    0x8823893e81d396ac,
    0xc50f6d6ff383f442,
    0x392e0b4482a48420,
    0x0469c8f04a9e1f9b,
    0x5e21c66842f6e96c,
    0x9a670c9c61abd388,
    0xf06a51a0d2d8542f,
    0x68960fa728ab5133,
    0xa36eef0b6c137a3b,
    0xe4ba3bf0507efb2a,
    0x98a1f1651d39af01,
    0x7666ca593e82430e,
    0x888cee8619456f9f,
    0xb47d84a5c33b8b5e,
    0xbee06f75d885c120,
    0x73401a449f56c16a,
    0xa64ed3aa62363f77,
    0x061bfedf72429b02,
    0x3d37d0d724d00a12,
    0x48db0fead349f1c0,
    0x9b075372c980991b,
    0x7b25d479d8f6e8de,
    0xf7e3fe501ab6794c,
    0x3b976ce0bd04c006,
    0xbac1a94fb6409f60,
    0xc45e5c9ec2196a24,
    0x6368fb6faf3e6c53,
    0xb51339b2eb3b52ec,
    0x6f6dfc511f9b3095,
    0x2ccc814544af5ebd,
    0x09bee3d004de334a,
    0xfd660f2807192e4b,
    0xb3c0cba85745c874,
    0x0fd20b5f39b9d3fb,
    0xdb5579c0bd1a6032,
    0x0ad6a100c6402c72,
    0x79679f25fefb1fa3,
    0xcc8ea5e9f8db3222,
    0xf83c7516dffd616b,
    0x152f501ec8ad0552,
    0xab323db5fafd2387,
    0x6053317b483e00df,
    0x829e5c57bbca6f8c,
    0xa01a87562edf1769,
    0xdbd542a8f6287eff,
    0xc3ac6732c68c4f55,
    0x73695b27b0bbca58,
    0xc8e1ffa35db8f011,
    0xa010fa3d98fd2183,
    0xb84afcb56c2dd1d3,
    0x5b9a53e479b6f845,
    0x65d28e49bc4bfb97,
    0x90e1ddf2daa4cb7e,
    0x3362fb1341cee4c6,
    0xe8ef20cada36774c,
    0x01d07e9efe2bf11f,
    0xb495dbda4dae9091,
    0x98eaad8e716b93d5,
    0xa0d08ed1d0afc725,
    0xe08e3c5b2f8e7594,
    0xb78ff6e2fbf2122b,
    0x648888b812900df0,
    0x1c4fad5ea0688fc3,
    0x1cd1cff191b3a8c1,
    0xad2f2f2218be0e17,
    0x77ea752dfe8b021f,
    0xa1e5a0cc0fb56f74,
    0xe818acf3d6ce89e2,
    0x99b4a84fe0fd13e0,
    0xb77cc43b81d2ada8,
    0xd9165fa266809577,
    0x0593cc7314211a14,
    0x77e6ad206577b5fa,
    0x86c75442f5fb9d35,
    0xcfebcdaf0c7b3e89,
    0xa0d6411bd3ae1e7e,
    0x4900250e2d2071b3,
    0x5e226800bb57b8e0,
    0xaf2464369bf009b9,
    0x1e5563911d59dfa6,
    0xaa78c14389d95a53,
    0x7f207d5ba202e5b9,
    0xc5832603766295cf,
    0xa911c819684e734a,
    0x41b3472dca7b14a9,
    0x4a1b5100529a5329,
    0x15d60f573fbc9bc6,
    0xe42b60a47681e674,
    0x0008ba6fb5571be9,
    0x1ff296ec6b2a0dd9,
    0x15b6636521e7b9f9,
    0xb6ff34052ec58556,
    0x6453b02d5da99f8f,
    0xa108ba47996e8507,
    0x6a4b7a70e9b5b329,
    0x44db75092ec41926,
    0x23ad6ea6b049a7df,
    0x7d9cee60b88fedb2,
    0x66ecaa8c71699a17,
    0xff5664526cc2b19e,
    0xe1193602a575094c,
    0x29a0591340e4183a,
    0x3e3f54989a5b429d,
    0x656b8fe4d699f73f,
    0xd6a1d29c07efe830,
    0xf54d2d38e6f0255d,
    0xc14cdd20868470eb,
    0x266382e9c6021ecc,
    0x5e09686b3f3ebaef,
    0xc93c9718146b6a70,
    0xa1687f358452a0e2,
    0x86b79c5305aa5007,
    0x373e07841c7fdeae,
    0x5c8e7d44ec5716f2,
    0xb8b03ada37f0500c,
    0x0df01c1f040200b3,
    0xffae0cf51a3cb574,
    0xb225837a58dc0921,
    0xbdd19113f97ca92f,
    0xf69432477322f547,
    0x013ae5e58137c2da,
    0xdcc8b576349af3dd,
    0xa7a94461460fd003,
    0x0eecc8c73ea4751e,
    0x41e238cd993bea0e,
    0x2f3280bba1183eb3,
    0x314e548b384f6db9,
    0x086f420d03f60a04,
    0xbf2cb8129024977c,
    0x795679b072bcaf89,
    0xafde9a771fd99308,
    0x10b38bae12dccf3f,
    0x2e5512721f2e6b71,
    0x24501adde69f84cd,
    0x877a5847187408da,
    0x17bc9f9abce94b7d,
    0x8cec7aec3adb851d,
    0xfa63094366c464c3,
    0xd2ef1c18473215d9,
    0x08dd433b3724c2ba,
    0x1612a14d432a65c4,
    0x5150940002133ae4,
    0xdd71dff89e10314e,
    0x5581ac77d65f1119,
    0x9b043556f1d7a3c7,
    0x6b3c11183b5924a5,
    0x09f28fe6ed97f1fb,
    0xfa9ebabf2c1e153c,
    0x6e86e34570eae96f,
    0xb1860e5e0a5a3e2a,
    0xb3771fe71c4e3d06,
    0xfa2965dcb999e71d,
    0x0f803e89d65266c8,
    0x252e4cc9789c10b3,
    0x6ac6150eba94e2ea,
    0x78a5fc3c531e0a2d,
    0xf4f2f74ea7361d2b,
    0x3d1939260f19c279,
    0x605223a708f71312,
    0xb6ebadfe6eeac31f,
    0x66e3bc4595a67bc8,
    0x83b17f37d1018cff,
    0x28c332ddefbe6c5a,
    0xa56558218568ab98,
    0x02eecea50fdb2f95,
    0x3b2aef7dad5b6e2f,
    0x841521b628290761,
    0x70ecdd4775619f15,
    0x1013cca830eb61bd,
    0x960334fe1eaa0363,
    0xcfb5735c904c70a2,
    0x39d59e9e0bcbaade,
    0x14eecc86bc60622c,
    0xa79cab5cabb2f384,
    0x6e648b1eaf19bdf0,
    0xcaa02369b9655abb,
    0x5040685a323c2ab4,
    0xb3319ee9d5c021b8,
    0xf79b540b19875fa0,
    0x9995f7997e623d7d,
    0xa8f837889a97e32d,
    0x7711ed935f166812,
    0x810e358829c7e61f,
    0xd696dedfa17858ba,
    0x9957f584a51b2272,
    0x639b83c3ff1ac246,
    0x96cdb30aeb532e30,
    0x548fd948e46dbc31,
    0x2858ebf2ef34c6ff,
    0xeafe28ed61ee7c3c,
    0x735d4a14d9e864b7,
    0xe342105d14203e13,
    0xe045eee2b6a3aaab,
    0xeadb6c4f15facb4f,
    0xd0c742f442ef6abb,
    0xb5654f3b1d41cd21,
    0x05d81e799e86854d,
    0xc7e44b476a3d8162,
    0x50cf62a1f25b8d26,
    0x46fc8883a0c1c7b6,
    0xa37f1524c369cb74,
    0x9247848a0b5692b2,
    0x85095bbf00ad1948,
    0x9d1462b17423820e,
    0x0058428d2a0c55f5,
    0xea1dadf43e233f70,
    0x613372f0928d937e,
    0x41d65fecf16c223b,
    0xdb7cde3759cbee74,
    0x604085f2a7ce7732,
    0x6ea607808419f850,
    0x9ee8efd85561d997,
    0x35a969a7aac50c06,
    0xc25a04abfc800bca,
    0xdc9e447a2ec34534,
    0x84fdd567050e1e9e,
    0xc9db73dbd3105588,
    0xcd675fda79e36743,
    0x40c5c43465713e38,
    0xd83d28f89ef16dff,
    0x20153e21e78fb03d,
    0x4ae6e39f2bdb83ad,
    0xf7e93d5a68948140,
    0xf7f64c261c946929,
    0x34411520f77602d4,
    0xf7bcf46b2ed4a200,
    0x68d40824713320f4,
    0x6a43b7d4b7500061,
    0xaf1e39f62e972445,
    0x4614214f74bf8b88,
    0x404d95fc1d96b591,
    0xaf70f4ddd366a02f,
    0x45bfbc09ec03bd97,
    0x857fac6dd031cb85,
    0x0496eb27b355fd39,
    0x41da2547e6abca0a,
    0x9a28507825530429,
];

const LN2_LIMBS: [u64; STORED_LIMBS] = [
    0x00b17217f7d1cf79,
    0xabc9e3b39803f2f6,
    0xaf40f343267298b6,
    0x2d8a0d175b8baafa,
    0x2be7b876206debac,
    0x98559552fb4afa1b,
    0x10ed2eae35c13821,
    0x4427573b291169b8,
    0x253e96ca16224ae8,
    0xc51acbda11317c38,
    0x7eb9ea9bc3b13660,
    0x3b256fa0ec7657f7,
    0x4b72ce87b19d6548,
    0xcaf5dfa6bd383032,
    0x48655fa1872f20e3,
    0xa2da2d97c50f3fd5,
    0xc607f4ca11fb5bfb,
    0x90610d30f88fe551,
    0xa2ee569d6dfc1efa,
    0x157d2e23de1400b3,
    0x9617460775db8990,
    0xe5c943e732b479cd,
    0x33cccc4e65939351,
    0x4c4c1a1e0bd1d609,
    0x5d25669b333564a3,
    0x376a9c7f8a5e148e,
    0x82074db6015cfe7a,
    0xa30c480a5417350d,
    0x2c955d5179b1e17b,
    0x9dae313cdb6c606c,
    0xb1078f735d1b2db3,
    0x1b5f50b5185064c1,
    0x8b4d162db3b36585,
    0x3d7598a1951ae273,
];
const LN10_LIMBS: [u64; STORED_LIMBS] = [
    0x024d763776aaa2b0,
    0x5ba95b58ae0b4c28,
    0xa38a3fb3e76977e4,
    0x3a0f187a0807c0b5,
    0xca58bc0b5ec6a041,
    0x7331c32f00b17c35,
    0xa0b1889061042f8b,
    0x6bee3de2100b945b,
    0x59e0b3e28a2a3244,
    0x79d96a9b0ec360c7,
    0xefbd9b3ac12acf1b,
    0xe94586ed2748671e,
    0xef299ecd6c8d8142,
    0x163a4cda3511e271,
    0x3d6c22c15f57b788,
    0x3d1a7a963a4c17a6,
    0x07891e3f2ab4ebba,
    0x627356d0b9a89c58,
    0x6691fb2c9a5e3175,
    0x3f6c74a3a95f53f7,
    0x03902fcf30785049,
    0xa915d973789a0ce7,
    0x6fd1fea5b7ac9c41,
    0x82be2121baa6dd00,
    0x78f7f4f145d239b5,
    0xb8e12323497ebc6f,
    0x2ba2011fc5ec366d,
    0x42a527aaab7da7a2,
    0x97ddf8dd813a50e5,
    0x838e295c03ff78b6,
    0xc6b5afefff6086e8,
    0x2932c119b586e992,
    0x3bbe672397da5d3c,
    0xd8e60a9e3291777f,
];

/// `C` at a precision its stored limbs cover, from them.
///
/// The first `n` limbs, as an integer, are `floor(C · 2^(64n − 8))`: the
/// base-2^64 expansion truncated. Shifting that right by `64n − 8 − prec`
/// bits gives `floor(C · 2^prec)` exactly (the floor of a floor by a power of
/// two is the floor of the quotient), within one ulp of `C`: `r = 1`.
fn stored(limbs: &[u64], prec: usize, work: &mut Work) -> Result<Ball, RealError> {
    let needed = prec
        .saturating_add(8)
        .div_ceil(64)
        .saturating_add(1)
        .min(limbs.len());
    let mut value = BigInt::zero();
    for limb in limbs.iter().take(needed) {
        value = int::add(&int::shl(&value, 64, work)?, &BigInt::from_u64(*limb), work)?;
    }
    let held = needed.saturating_mul(64).saturating_sub(8);
    let shift = held
        .checked_sub(prec)
        .ok_or_else(|| RealError::internal("a stored constant asked beyond its limbs"))?;
    Ball::from_parts(int::shr(&value, shift, work)?, BigInt::one(), prec)
}

/// π at precision `prec`.
pub fn pi(prec: usize, work: &mut Work) -> Result<Ball, RealError> {
    if prec <= PI_STORED_PREC {
        return stored(&PI_LIMBS, prec, work);
    }
    pi_series(prec, work)
}

/// π at precision `prec` by Machin's series (beyond the stored limbs, and
/// in the test that checks them).
pub fn pi_series(prec: usize, work: &mut Work) -> Result<Ball, RealError> {
    let slot = work.constants.pi.clone();
    if let Some(ball) = cached(slot.as_ref(), prec, work)? {
        return Ok(ball);
    }
    let inner = prec.saturating_add(guard(prec));
    let a = arctangent_series(5, true, inner, work)?;
    let b = arctangent_series(239, true, inner, work)?;
    let value = combine(&[(16, &a), (-4, &b)], work)?;
    let value = value.with_prec(prec, work)?;
    work.constants.pi = Some(value.clone());
    Ok(value)
}

/// ln 2 and ln 10 at precision `prec`, computed together.
fn logarithms(prec: usize, work: &mut Work) -> Result<(Ball, Ball), RealError> {
    let inner = prec.saturating_add(guard(prec));
    let a = arctangent_series(31, false, inner, work)?;
    let b = arctangent_series(49, false, inner, work)?;
    let c = arctangent_series(161, false, inner, work)?;
    let ln2 = combine(&[(14, &a), (10, &b), (6, &c)], work)?.with_prec(prec, work)?;
    let ln10 = combine(&[(46, &a), (34, &b), (20, &c)], work)?.with_prec(prec, work)?;
    work.constants.ln2 = Some(ln2.clone());
    work.constants.ln10 = Some(ln10.clone());
    Ok((ln2, ln10))
}

/// ln 2 at precision `prec`.
pub fn ln2(prec: usize, work: &mut Work) -> Result<Ball, RealError> {
    if prec <= STORED_PREC {
        return stored(&LN2_LIMBS, prec, work);
    }
    ln2_series(prec, work)
}

/// ln 2 by its series.
pub fn ln2_series(prec: usize, work: &mut Work) -> Result<Ball, RealError> {
    let slot = work.constants.ln2.clone();
    if let Some(ball) = cached(slot.as_ref(), prec, work)? {
        return Ok(ball);
    }
    Ok(logarithms(prec, work)?.0)
}

/// ln 10 at precision `prec`.
pub fn ln10(prec: usize, work: &mut Work) -> Result<Ball, RealError> {
    if prec <= STORED_PREC {
        return stored(&LN10_LIMBS, prec, work);
    }
    ln10_series(prec, work)
}

/// ln 10 by its series.
pub fn ln10_series(prec: usize, work: &mut Work) -> Result<Ball, RealError> {
    let slot = work.constants.ln10.clone();
    if let Some(ball) = cached(slot.as_ref(), prec, work)? {
        return Ok(ball);
    }
    Ok(logarithms(prec, work)?.1)
}

/// `k·ln 2` at precision `prec`, with `ln 2` taken `bits(k)` bits finer so
/// that the product's radius stays a few ulps.
pub fn k_ln2(k: &BigInt, prec: usize, work: &mut Work) -> Result<Ball, RealError> {
    let finer = prec.saturating_add(k.bit_length()).saturating_add(2);
    ln2(finer, work)?.mul_int(k, work)?.with_prec(prec, work)
}

/// `k·π/2` at precision `prec`, likewise.
pub fn k_half_pi(k: &BigInt, prec: usize, work: &mut Work) -> Result<Ball, RealError> {
    let finer = prec.saturating_add(k.bit_length()).saturating_add(3);
    pi(finer, work)?
        .mul_int(k, work)?
        .scale_down(1, work)?
        .with_prec(prec, work)
}

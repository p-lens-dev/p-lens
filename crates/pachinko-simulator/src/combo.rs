use pachinko_domain::normalized::{Outcome, Target};

use crate::course::{Course, Hits, Stretch};
use crate::rng::Rng;

/// What one combo of jackpots came to.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Default)]
pub struct ComboResult {
    pub rounds: u64,
    pub hits: u64,
    /// Balls the combo's rounds gained, as the spec's payout gives them.
    pub balls: u64,
    /// Spins the combo played on the 電サポ, each gaining or losing balls by
    /// a formula's support drift (`PayoutYield`).
    pub support_spins: u64,
    /// The combo was cut off at `COMBO_LIMIT` steps. A normalised spec ends
    /// with certainty, so this counts only freak runs, and is reported rather
    /// than hidden.
    pub truncated: bool,
    /// Spins filled toward the 遊タイム since the combo's last jackpot: the
    /// 時短s it ran out of on the way back to the regular game.
    pub carry: u64,
    /// Spins the combo played at the heso, paid for as regular spins are:
    /// a CZ or a 潜確 shot there, until its jackpot or its last spin.
    pub paid_spins: u64,
}

/// What a combo yields under a formula's conditions: `scale` for every
/// ball of the spec's payout — one, unless a round's payout was measured —
/// and `drift` balls besides for each spin on the 電サポ, the support drift.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct PayoutYield {
    pub scale: f64,
    pub drift: f64,
}

impl PayoutYield {
    /// The spec's payout as it is: every ball one ball, and a spin on the 電サポ none.
    pub const AS_SPECIFIED: Self = Self {
        scale: 1.0,
        drift: 0.0,
    };
}

impl ComboResult {
    /// Balls the combo gained under a formula's conditions.
    #[allow(clippy::cast_precision_loss)]
    pub fn gained(&self, payout: PayoutYield) -> f64 {
        self.balls as f64 * payout.scale + payout.drift * self.support_spins as f64
    }

    /// This combo's totals added to `self`'s, ending where `other` ended.
    #[must_use]
    pub fn and_then(&self, other: &Self) -> Self {
        Self {
            rounds: self.rounds + other.rounds,
            hits: self.hits + other.hits,
            balls: self.balls + other.balls,
            support_spins: self.support_spins + other.support_spins,
            truncated: false,
            carry: other.carry,
            paid_spins: self.paid_spins + other.paid_spins,
        }
    }
}

/// Where regular play stands toward the 遊タイム: the spins filled since the
/// last jackpot, and whether the 遊タイム is spent until the next one.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Default)]
pub struct ReliefGauge {
    pub filled: u64,
    pub spent: bool,
}

/// Where regular play stands after a wait and its combo: counting on from the
/// combo's carry, or spent if the 遊タイム came and brought no jackpot. A c時短
/// that brought none counts on from where the wait left the gauge, spent or
/// not as it stood.
pub fn gauge_after(before: ReliefGauge, wait: Wait, combo: &ComboResult) -> ReliefGauge {
    match wait.end {
        WaitEnd::EarlyEnd(_) if combo.hits == 0 => ReliefGauge {
            filled: before.filled + wait.spins + combo.carry,
            spent: before.spent,
        },
        WaitEnd::ReliefDrive => ReliefGauge {
            filled: combo.carry,
            spent: combo.hits == 0,
        },
        WaitEnd::Jackpot | WaitEnd::EarlyEnd(_) => ReliefGauge {
            filled: combo.carry,
            spent: false,
        },
    }
}

/// The most steps one combo is followed for.
pub const COMBO_LIMIT: u64 = 100_000;

/// One outcome, chosen by its probability. The last outcome takes whatever
/// rounding leaves over, so a draw never falls through.
fn pick(outcomes: &[Outcome], rng: Rng) -> (Option<&Outcome>, Rng) {
    let (draw, next) = rng.next_unit();
    let chosen = outcomes
        .iter()
        .scan(0.0, |cumulative, outcome| {
            *cumulative += outcome.probability.value();
            Some((*cumulative, outcome))
        })
        .find(|&(cumulative, _)| draw < cumulative)
        .map(|(_, outcome)| outcome)
        .or_else(|| outcomes.last());
    (chosen, next)
}

/// Spins of a game until it hits, drawn from the geometric distribution.
fn spins_until_hit(hits: Hits, rng: Rng) -> (u64, Rng) {
    let (draw, next) = rng.next_unit();
    let spins = if hits.certain {
        1.0
    } else {
        ((1.0 - draw).ln() / hits.miss_ln).floor() + 1.0
    };
    (whole_spins(spins).unwrap_or(u64::MAX), next)
}

/// Spins drawn as a real number, as a count of them; none where the draw
/// came to no number of spins at all.
#[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)]
fn whole_spins(spins: f64) -> Option<u64> {
    (spins.is_finite() && spins >= 1.0).then_some(spins as u64)
}

/// The spins a state played before it ended, at the heso or on the 電サポ:
/// every one of them where it ran out, and where a jackpot or an early end
/// stopped it, a draw from the spins it could have stopped on, each as
/// likely as reaching it and stopping there makes it. A 確変 loop, which
/// says no spins, plays until it stops.
fn spins_played(stretch: Stretch, stopped: bool, rng: Rng) -> (u64, Rng) {
    match stretch {
        Stretch::UntilStopped(hits) => spins_until_hit(hits, rng),
        Stretch::Counted { spins, .. } if !stopped => (spins, rng),
        Stretch::Counted {
            spins,
            hits,
            reached,
        } => {
            let (draw, next) = rng.next_unit();
            let stopped_on = if hits.certain {
                1.0
            } else {
                ((1.0 - draw * reached).ln() / hits.miss_ln).floor() + 1.0
            };
            (
                whole_spins(stopped_on).map_or(spins, |whole| whole.min(spins)),
                next,
            )
        }
    }
}

/// A combo part-way through: where it goes next, and what it has won so far.
#[derive(Clone, Copy)]
struct Walk {
    next: Target,
    rng: Rng,
    result: ComboResult,
    steps: u64,
}

/// The spins a state played of a stretch it may have, as its outcome ended it.
fn stretch_played(stretch: Option<Stretch>, stopped: bool, rng: Rng) -> (u64, Rng) {
    stretch.map_or((0, rng), |stretch| spins_played(stretch, stopped, rng))
}

/// The combo one outcome further on, or nothing once it has ended.
fn step(course: &Course<'_>, walk: &Walk) -> Option<Walk> {
    let Target::State(index) = walk.next else {
        return None;
    };
    if walk.steps >= COMBO_LIMIT {
        return Some(Walk {
            next: Target::End,
            result: ComboResult {
                truncated: true,
                ..walk.result
            },
            ..*walk
        });
    }
    let ended = Walk {
        next: Target::End,
        steps: walk.steps + 1,
        ..*walk
    };
    let Some(leg) = course.leg(index) else {
        return Some(ended);
    };
    let (outcome, rng) = pick(&leg.state.outcomes, walk.rng);
    let Some(outcome) = outcome else {
        return Some(Walk { rng, ..ended });
    };
    let stopped = outcome.reward.hits > 0 || outcome.fills.is_some();
    let (paid_spins, rng) = stretch_played(leg.paid, stopped, rng);
    let (support_spins, rng) = stretch_played(leg.supported, stopped, rng);
    Some(Walk {
        next: outcome.next,
        rng,
        result: ComboResult {
            rounds: walk.result.rounds + u64::from(outcome.reward.rounds),
            hits: walk.result.hits + u64::from(outcome.reward.hits),
            balls: walk.result.balls + u64::from(outcome.reward.balls),
            support_spins: walk.result.support_spins + support_spins,
            truncated: false,
            carry: if outcome.reward.hits > 0 {
                0
            } else {
                walk.result.carry + u64::from(outcome.filling(leg.state))
            },
            paid_spins: walk.result.paid_spins + paid_spins,
        },
        steps: walk.steps + 1,
    })
}

fn walk_out(course: &Course<'_>, start: Walk) -> (ComboResult, Rng) {
    let end = std::iter::successors(Some(start), |walk| step(course, walk))
        .last()
        .unwrap_or(start);
    (end.result, end.rng)
}

/// Follow one combo from a first jackpot until play returns to the regular game.
fn run_combo(course: &Course<'_>, rng: Rng) -> (ComboResult, Rng) {
    let (first, rng) = pick(&course.spec.entry, rng);
    walk_out(
        course,
        Walk {
            next: first.map_or(Target::End, |outcome| outcome.next),
            rng,
            result: first.map_or(ComboResult::default(), |outcome| ComboResult {
                rounds: u64::from(outcome.reward.rounds),
                hits: u64::from(outcome.reward.hits),
                balls: u64::from(outcome.reward.balls),
                ..ComboResult::default()
            }),
            steps: 0,
        },
    )
}

/// How the wait in regular play ended: a jackpot, or the 遊タイム's gauge filling up.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum WaitEnd {
    Jackpot,
    ReliefDrive,
    /// A c時短 of the regular game, leading off with no jackpot.
    EarlyEnd(Target),
}

/// The regular-game spins waited, and how the wait ended.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Wait {
    pub spins: u64,
    pub end: WaitEnd,
}

/// What ended a wait that a jackpot or a c時短 ended: a jackpot as often as it
/// comes among the two, otherwise one of the c時短's shares.
fn cut_short_by(course: &Course<'_>, rng: Rng) -> (WaitEnd, Rng) {
    let Some(early_end) = &course.spec.regular_early_end else {
        return (WaitEnd::Jackpot, rng);
    };
    let (draw, rng) = rng.next_unit();
    if draw < course.jackpot_share {
        return (WaitEnd::Jackpot, rng);
    }
    let (share, rng) = pick(&early_end.outcomes, rng);
    (
        share.map_or(WaitEnd::Jackpot, |share| WaitEnd::EarlyEnd(share.next)),
        rng,
    )
}

/// Regular play from where it stands toward the 遊タイム: the geometric wait,
/// cut short where the 遊タイム comes first, unless it is spent.
pub fn wait_from(course: &Course<'_>, gauge: ReliefGauge, rng: Rng) -> (Wait, Rng) {
    let (gap, rng) = spins_until_hit(course.regular, rng);
    let left = course
        .spec
        .relief_drive
        .filter(|_| !gauge.spent)
        .map(|relief_drive| u64::from(relief_drive.gauge).saturating_sub(gauge.filled));
    match left {
        Some(left) if left < gap => (
            Wait {
                spins: left,
                end: WaitEnd::ReliefDrive,
            },
            rng,
        ),
        Some(_) | None => {
            let (end, rng) = cut_short_by(course, rng);
            (Wait { spins: gap, end }, rng)
        }
    }
}

/// The combo after a wait: a first jackpot's, or the mode the 遊タイム leads
/// to, entered with nothing won.
pub fn combo_following(course: &Course<'_>, end: WaitEnd, rng: Rng) -> (ComboResult, Rng) {
    match (end, course.spec.relief_drive) {
        (WaitEnd::ReliefDrive, Some(relief_drive)) => walk_out(
            course,
            Walk {
                next: relief_drive.target,
                rng,
                result: ComboResult::default(),
                steps: 0,
            },
        ),
        (WaitEnd::EarlyEnd(next), _) => walk_out(
            course,
            Walk {
                next,
                rng,
                result: ComboResult::default(),
                steps: 0,
            },
        ),
        (WaitEnd::Jackpot | WaitEnd::ReliefDrive, _) => run_combo(course, rng),
    }
}

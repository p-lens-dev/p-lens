use pachinko_domain::conditions::PlayConditions;
use pachinko_domain::normalized::NormalizedSpec;
use pachinko_domain::quantity::SpinCount;

use crate::combo::{
    ComboResult, PayoutYield, ReliefGauge, WaitEnd, combo_following, gauge_after, wait_from,
};
use crate::course::Course;
use crate::purse::{PlayedWith, Purse};
use crate::rng::{Rng, Seed};

/// How one session is played: so many spins paid for — the regular game's,
/// and those a combo plays at the heso — under these conditions, each ball
/// of the spec's payout yielding as `payout` says.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct SessionSetup {
    pub spins: SpinCount,
    pub payout: PayoutYield,
    pub play: PlayConditions,
    pub played_with: PlayedWith,
}

/// What one session came to.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct SessionResult {
    /// The balls in hand at the end exchanged, less the cash that went in.
    pub yen: f64,
    pub first_hits: u64,
    pub combos: ComboResult,
    pub truncated_combos: u64,
}

/// Where a session stood: so many spins paid for, and what it came to if it
/// had stopped there.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Turn {
    pub spins: u64,
    pub yen: f64,
}

/// One session turn by turn, from its start to its end, and what it came to.
#[derive(Clone, Debug, PartialEq)]
pub struct Followed {
    /// The lowest before each win and the highest after it, in the order they came.
    pub turns: Vec<Turn>,
    pub result: SessionResult,
}

/// A session part-way through: spins left, and what has come of it so far;
/// `spun` counts every spin paid for, those a combo played at the heso past
/// the last of them too.
#[derive(Clone, Copy)]
struct Played {
    spins_left: u64,
    spun: u64,
    purse: Purse,
    first_hits: u64,
    combos: ComboResult,
    truncated_combos: u64,
    gauge: ReliefGauge,
    rng: Rng,
    finished: bool,
}

impl Played {
    fn start(setup: &SessionSetup, rng: Rng) -> Self {
        Self {
            spins_left: u64::from(setup.spins.get().get()),
            spun: 0,
            purse: Purse::default(),
            first_hits: 0,
            combos: ComboResult::default(),
            truncated_combos: 0,
            gauge: ReliefGauge::default(),
            rng,
            finished: false,
        }
    }

    /// After so many more spins paid for.
    fn paying(self, setup: &SessionSetup, spins: u64) -> Self {
        Self {
            spins_left: self.spins_left.saturating_sub(spins),
            spun: self.spun + spins,
            purse: self.purse.spun(
                spins,
                setup.play.spin_performance.value(),
                setup.played_with,
            ),
            ..self
        }
    }

    fn turn(&self, setup: &SessionSetup) -> Turn {
        Turn {
            spins: self.spun,
            yen: self.purse.yen(setup.play.ball_value.value()),
        }
    }

    fn result(&self, setup: &SessionSetup) -> SessionResult {
        SessionResult {
            yen: self.turn(setup).yen,
            first_hits: self.first_hits,
            combos: self.combos,
            truncated_combos: self.truncated_combos,
        }
    }
}

/// A session one wait further on: as the wait ended, and once the combo that
/// followed it was over; the same where the spins ran out in the wait.
#[derive(Clone, Copy)]
struct Step {
    waited: Played,
    after: Played,
}

fn next_step(course: &Course<'_>, setup: &SessionSetup, played: &Played) -> Option<Step> {
    if played.finished {
        return None;
    }
    let (wait, rng) = wait_from(course, played.gauge, played.rng);
    if wait.spins > played.spins_left {
        let over = Played {
            finished: true,
            rng,
            ..played.paying(setup, played.spins_left)
        };
        return Some(Step {
            waited: over,
            after: over,
        });
    }
    let waited = played.paying(setup, wait.spins);
    let (combo, rng) = combo_following(course, wait.end, rng);
    let won = Played {
        purse: waited.purse.won(combo.gained(setup.payout)),
        ..waited
    };
    let after = Played {
        first_hits: played.first_hits + u64::from(wait.end == WaitEnd::Jackpot),
        combos: played.combos.and_then(&combo),
        gauge: gauge_after(played.gauge, wait, &combo),
        truncated_combos: played.truncated_combos + u64::from(combo.truncated),
        rng,
        ..won.paying(setup, combo.paid_spins)
    };
    Some(Step { waited, after })
}

/// Play one session: each first jackpot found by drawing the spins until it,
/// each combo followed to its end.
pub fn play_session(course: &Course<'_>, setup: &SessionSetup, rng: Rng) -> (SessionResult, Rng) {
    let start = Played::start(setup, rng);
    let end = std::iter::successors(Some(start), |played| {
        next_step(course, setup, played).map(|step| step.after)
    })
    .last()
    .unwrap_or(start);
    (end.result(setup), end.rng)
}

/// Play one session as `play_session` does, keeping how it went.
pub fn follow_session(spec: &NormalizedSpec, setup: &SessionSetup, seed: Seed) -> Followed {
    let course = Course::of(spec);
    let start = Played::start(setup, Rng::from_seed(seed));
    let steps: Vec<Step> = std::iter::successors(next_step(&course, setup, &start), |step| {
        next_step(&course, setup, &step.after)
    })
    .collect();
    let end = steps.last().map_or(start, |step| step.after);
    let turns = std::iter::once(start.turn(setup))
        .chain(steps.iter().flat_map(|step| {
            let waited = step.waited.turn(setup);
            let after = step.after.turn(setup);
            std::iter::once(waited).chain((after != waited).then_some(after))
        }))
        .collect();
    Followed {
        turns,
        result: end.result(setup),
    }
}

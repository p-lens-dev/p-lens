#![allow(clippy::expect_used)]

use std::num::NonZeroU64;

use pachinko_domain::normalized::{NormalizedSpec, Outcome, Reward, Target};
use pachinko_domain::probability::Probability;
use pachinko_domain::version::SchemaVersion;
use pachinko_simulator::combo::PayoutYield;
use pachinko_simulator::rng::Seed;
use pachinko_simulator::sunk::{
    Sunk, SunkSetup, Way, advance_sunk, dry_spell, few_one_in, mean_outlay, outlay_at, way_of,
};

/// A machine solvable by hand: one jackpot in 1,000 spins, ten rounds of
/// 1,400 balls, and straight back to the regular game.
fn plain() -> NormalizedSpec {
    NormalizedSpec {
        schema_version: SchemaVersion::CURRENT,
        hit_chance: Probability::new(1.0 / 1000.0).expect("a chance"),
        entry: vec![Outcome {
            probability: Probability::new(1.0).expect("certain"),
            reward: Reward {
                rounds: 10,
                hits: 1,
                balls: 1400,
            },
            next: Target::End,
            fills: None,
        }],
        states: Vec::new(),
        origins: Vec::new(),
        net_balls_per_round: 140,
        relief_drive: None,
        regular_early_end: None,
    }
}

/// A day of 1,000 spins at 25 for ¥1,000: ten balls a spin.
fn setup(since_last: Option<u64>) -> SunkSetup {
    SunkSetup {
        spins: 1000,
        jackpots: 1,
        since_last,
        spin_performance: 25.0,
        rented_per_thousand: 250.0,
        payout: PayoutYield::AS_SPECIFIED,
    }
}

fn run(setup: &SunkSetup, way: Way) -> Sunk {
    let trials = NonZeroU64::new(400_000).expect("trials");
    advance_sunk(
        &plain(),
        setup,
        way,
        (trials, trials),
        &Sunk::start(Seed(7)),
        trials,
    )
}

/// Its one jackpot 200 spins from the end came at the 800th: 8,000 balls
/// in cash up to it, 64 lots; 2,000 after it, of which its 1,400 pay all
/// but 600, five lots more. ¥34,500, to the yen where the last jackpot is
/// pinned there, and give or take the counter's glance where it is searched for.
#[test]
fn a_jackpot_long_before_the_end_leaves_the_spins_after_it_mostly_in_cash() {
    let setup = setup(Some(200));
    let way = way_of(&plain(), &setup);
    let pinned = run(&setup, way);
    assert_eq!(way, Way::Pinned { since_last: 200 });
    assert!(pinned.tally.matched > 150_000, "{}", pinned.tally.matched);
    assert_eq!(
        outlay_at(&pinned.tally, &setup, way, &[0.0, 1.0]),
        Some(vec![34_500, 34_500])
    );
    let searched = run(&setup, Way::Searched);
    let middle = outlay_at(&searched.tally, &setup, Way::Searched, &[0.5]).expect("an outlay");
    assert!(searched.tally.matched > 1000, "{}", searched.tally.matched);
    assert!(
        middle
            .first()
            .is_some_and(|&yen| yen.abs_diff(34_500) <= 1_000),
        "{middle:?}"
    );
}

/// Its one jackpot anywhere alike: 5,000 balls before it on average, and
/// after it what its 1,400 do not pay, 3,702 on average — 69.6 lots, and
/// half a lot more each side for buying whole ones.
#[test]
fn a_jackpot_told_without_where_is_taken_anywhere_alike() {
    let setup = setup(None);
    assert_eq!(way_of(&plain(), &setup), Way::Searched);
    let sunk = run(&setup, Way::Searched);
    let mean = mean_outlay(&sunk.tally, &setup, Way::Searched).expect("an outlay");
    assert!((mean - 35_250.0).abs() < 800.0, "{mean}");
}

/// A thousand spins without a jackpot at one in a thousand: once in (1000/999)^1000, e.
#[test]
fn how_seldom_a_dry_spell_comes_is_known_exactly() {
    let dry = SunkSetup {
        jackpots: 0,
        ..setup(None)
    };
    assert_eq!(way_of(&plain(), &dry), Way::Dry);
    let spell = dry_spell(&plain(), &dry, Way::Dry).expect("known");
    assert_eq!(spell.spins, 1000);
    assert!((spell.one_in - 2.7196).abs() < 1e-3, "{}", spell.one_in);
}

/// A day of one jackpot shows two spells, and the longer is the one told of,
/// whichever side of the jackpot it was; of more, only the one since the last.
#[test]
fn the_longest_spell_known_is_the_one_told_of() {
    let spins = |jackpots, since_last| {
        let setup = SunkSetup {
            jackpots,
            ..setup(Some(since_last))
        };
        dry_spell(&plain(), &setup, way_of(&plain(), &setup)).map(|spell| spell.spins)
    };
    assert_eq!(spins(1, 20), Some(980));
    assert_eq!(spins(1, 700), Some(700));
    assert_eq!(spins(2, 20), Some(20));
}

/// Two jackpots or fewer in 1,000 spins at one in 1,000, no combo ever
/// having two: near enough a Poisson day of mean one, 2.5/e of them.
#[test]
fn how_seldom_a_day_has_so_few_jackpots_is_told_of_more_than_one() {
    let few = |jackpots| {
        let setup = SunkSetup {
            jackpots,
            ..setup(Some(20))
        };
        few_one_in(&plain(), &setup, way_of(&plain(), &setup), Seed(7))
    };
    assert_eq!(few(1), None);
    let one_in = few(2).expect("told");
    assert!(
        (one_in - std::f64::consts::E / 2.5).abs() < 1e-3,
        "{one_in}"
    );
}

/// Where half the jackpots bring another, and that one no more, days
/// played out freely have as few as often as it is told.
#[test]
fn how_seldom_so_few_jackpots_come_is_what_days_played_out_say() {
    let half = Probability::new(0.5).expect("half");
    let outcome = |hits| Outcome {
        probability: half,
        reward: Reward {
            rounds: 10 * hits,
            hits,
            balls: 1400 * hits,
        },
        next: Target::End,
        fills: None,
    };
    let spec = NormalizedSpec {
        entry: vec![outcome(1), outcome(2)],
        ..plain()
    };
    let day = SunkSetup {
        spins: 4000,
        ..setup(None)
    };
    let trials = NonZeroU64::new(200_000).expect("trials");
    let matched = |jackpots| {
        advance_sunk(
            &spec,
            &SunkSetup { jackpots, ..day },
            Way::Searched,
            (trials, trials),
            &Sunk::start(Seed(7)),
            trials,
        )
        .tally
        .matched
    };
    let played: u64 = (0..=3).map(matched).sum();
    let counter = SunkSetup {
        jackpots: 3,
        since_last: Some(20),
        ..day
    };
    let told = few_one_in(&spec, &counter, way_of(&spec, &counter), Seed(7)).expect("told");
    #[allow(clippy::cast_precision_loss)]
    let share = played as f64 / trials.get() as f64;
    assert!((share * told - 1.0).abs() < 0.03, "{share} {told}");
}

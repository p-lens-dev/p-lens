//! An AT that gains otherwise where a ceiling wins it than where the odds
//! do, against closed forms, and against itself where the two gain alike.
#![allow(clippy::expect_used, clippy::indexing_slicing, clippy::float_cmp)]

mod support;

use std::num::NonZeroU32;

use pachislot_domain::conditions::PayoutBasis;
use pachislot_domain::normalized::{AtRules, AtTable, Gains, ModeRule};
use pachislot_domain::observation::{Leg, LegEnd, Path};
use pachislot_domain::probability::Probability;
use pachislot_domain::spec::{Component, Spec};
use pachislot_engine::analysis::analyze;
use pachislot_engine::at::walk;
use pachislot_engine::error::SpecError;
use pachislot_engine::hunt::hunt;
use pachislot_engine::normalize::normalize;
use support::{
    LOSS, PAYOUT, at_spec, ceiled, cz_spec, drawn_misses_spec, id, medals, mode, mode_spec, rules,
    setting_level, start, table, through,
};

const P: f64 = 0.004;
const CEILING: u32 = 300;
const BY_CEILING: f64 = 900.0;
const OTHERWISE: f64 = 500.0;

fn near(left: f64, right: f64) -> bool {
    (left - right).abs() <= 1e-8 * left.abs().max(right.abs()).max(1.0)
}

fn gaining(plain: AtTable) -> AtTable {
    AtTable {
        gains: Some(Gains {
            ceiling_share: Probability::NONE,
            by_ceiling: medals(BY_CEILING),
            otherwise: medals(OTHERWISE),
        }),
        ..plain
    }
}

/// The AT won outright at `P`, certainly on the `CEILING`th game.
fn outright() -> (AtRules, AtTable) {
    (
        rules(None, vec![mode("at", CEILING)]),
        gaining(table(P, 1.0, vec![1.0], vec![1.0])),
    )
}

fn power(base: f64, games: u32) -> f64 {
    base.powi(i32::try_from(games).expect("a few games"))
}

#[test]
fn an_at_won_on_the_ceiling_gains_what_the_ceiling_brings_and_any_other_the_rest() {
    let (rules, table) = outright();
    for since in [0, 100, CEILING - 1] {
        let reaching = power(1.0 - P, CEILING - 1 - since);
        let seat = hunt(start(since, since, 0), &rules, &table).expect("comes");
        assert!(near(seat.by_ceiling, reaching));
        assert!(near(
            seat.at_medals,
            reaching * BY_CEILING + (1.0 - reaching) * OTHERWISE
        ));
    }
}

/// The machines whose ATs a ceiling may win, each its own way: the AT's own
/// ceiling, an AT間天井, a スルー天井, and two modes of unlike AT間天井.
fn machines() -> Vec<(AtRules, AtTable)> {
    let one = || table(0.02, 0.2, vec![1.0], vec![1.0]);
    let missed = |modes: Vec<ModeRule>| through(modes, NonZeroU32::new(3));
    vec![
        outright(),
        (
            rules(Some("cz"), vec![ceiled("cz", 0, CEILING)]),
            gaining(one()),
        ),
        (
            rules(Some("cz"), missed(vec![ceiled("cz", 120, CEILING)])),
            gaining(one()),
        ),
        (
            rules(
                Some("cz"),
                vec![ceiled("short", 0, 90), ceiled("long", 0, CEILING)],
            ),
            gaining(table(0.02, 0.2, vec![0.4, 0.6], vec![1.0, 0.0])),
        ),
    ]
}

/// Every mode winning at the table's rate as its own: walked as a chain, to
/// the same figures.
fn as_a_chain(table: &AtTable, modes: usize) -> AtTable {
    AtTable {
        successes: vec![table.success; modes],
        ..table.clone()
    }
}

#[test]
fn a_machine_walked_as_a_chain_gains_the_same() {
    for (rules, table) in machines() {
        let chained = as_a_chain(&table, rules.modes.len());
        for since in [0, 60] {
            let plain = hunt(start(since, since, 0), &rules, &table).expect("comes");
            let chain = hunt(start(since, since, 0), &rules, &chained).expect("comes");
            assert!(near(plain.at_medals, chain.at_medals));
            assert!(near(plain.by_ceiling, chain.by_ceiling));
        }
    }
}

#[test]
fn the_gain_from_any_seat_is_its_ceilings_share_at_one_and_the_rest_at_the_other() {
    for (rules, table) in machines() {
        for since in [0, 60, 89] {
            let seat = hunt(start(since, since, 0), &rules, &table).expect("comes");
            assert!(near(
                seat.at_medals,
                seat.by_ceiling * BY_CEILING + (1.0 - seat.by_ceiling) * OTHERWISE
            ));
        }
    }
}

#[test]
fn a_play_followed_game_by_game_comes_to_the_hunt() {
    let (rules, table) = outright();
    let through = |games: u32| {
        walk(
            &Path {
                start: start(0, 0, 0),
                legs: vec![Leg {
                    games,
                    end: LegEnd::Going,
                }],
            },
            &rules,
            &table,
        )
        .medals
    };
    let played: f64 = (1..=CEILING)
        .map(|game| {
            let before = if game == 1 { 0.0 } else { through(game - 1) };
            power(1.0 - P, game - 1) * (through(game) - before)
        })
        .sum();
    let seat = hunt(start(0, 0, 0), &rules, &table).expect("comes");
    assert!(near(played, seat.medals));
    assert!(near(
        through(CEILING) - through(CEILING - 1),
        BY_CEILING - LOSS
    ));
    assert!(near(through(1), P * OTHERWISE - LOSS));
}

#[test]
fn an_at_that_gains_alike_however_it_is_won_is_as_one_that_says_nothing() {
    for (rules, table) in machines() {
        let silent = AtTable {
            gains: None,
            ..table.clone()
        };
        let alike = AtTable {
            gains: Some(Gains {
                ceiling_share: Probability::NONE,
                by_ceiling: medals(PAYOUT),
                otherwise: medals(PAYOUT),
            }),
            ..table
        };
        let left = hunt(start(0, 0, 0), &rules, &alike).expect("comes");
        let right = hunt(start(0, 0, 0), &rules, &silent).expect("comes");
        assert!(near(left.medals, right.medals));
    }
}

fn saying(mut spec: Spec, gain: f64) -> Spec {
    spec.components.ceiling_gain.insert(id("at"), medals(gain));
    spec
}

#[test]
fn the_average_over_every_at_and_the_rate_stay_as_they_were() {
    for spec in [at_spec(), mode_spec(), drawn_misses_spec()] {
        let plain = normalize(&spec).expect("normalises");
        let told = normalize(&saying(spec, 800.0)).expect("normalises");
        for (before, after) in plain.tables.iter().zip(&told.tables) {
            let (before, after) = (
                before.at.as_ref().expect("an AT"),
                after.at.as_ref().expect("an AT"),
            );
            assert_eq!(before.chance, after.chance);
            assert_eq!(before.payout, after.payout);
            let gains = after.gains.expect("two gains");
            assert_eq!(gains.by_ceiling, medals(800.0));
            assert!(gains.otherwise.get() < PAYOUT);
            let rules = told.at_rules.as_ref().expect("an AT machine");
            let seat = hunt(start(0, 0, 0), rules, after).expect("comes");
            assert!(near(seat.at_medals, PAYOUT));
            assert!(near(seat.by_ceiling, gains.ceiling_share.value()));
        }
    }
}

#[test]
fn a_ceiling_that_brings_less_leaves_the_others_more() {
    let told = normalize(&saying(at_spec(), 400.0)).expect("normalises");
    for table in &told.tables {
        let gains = table.at.as_ref().and_then(|at| at.gains).expect("gains");
        assert!(gains.otherwise.get() > PAYOUT);
    }
}

#[test]
fn the_figures_of_a_machine_do_not_turn_on_how_its_ats_are_won() {
    let mut spec = at_spec();
    spec.components.net_per_game.insert(id("at"), medals(3.0));
    let figures = |spec: &Spec| {
        analyze(
            &normalize(spec).expect("normalises"),
            &PayoutBasis::FromSpec,
        )
        .expect("a rate")
    };
    assert_eq!(figures(&spec), figures(&saying(spec.clone(), 800.0)));
}

#[test]
fn what_a_ceiling_brings_is_refused_where_none_wins_the_at() {
    let refused = |spec: Spec| normalize(&saying(spec, 800.0)).expect_err("refused");
    let mut bare = at_spec();
    bare.components.ceiling.clear();
    bare.components.reset_ceiling.clear();
    let without = SpecError::CeilingGainWithoutCeiling { entity: id("at") };
    assert_eq!(refused(bare), without);
    assert_eq!(refused(cz_spec()), without);
    let mut capped = at_spec();
    capped.resources.cap = Some(medals(2_400.0));
    assert_eq!(
        refused(capped),
        SpecError::CeilingGainBesideCap { entity: id("at") }
    );
}

#[test]
fn what_a_ceiling_brings_is_refused_past_what_the_average_allows() {
    assert_eq!(
        normalize(&saying(at_spec(), 100_000.0)),
        Err(SpecError::CeilingGainBeyondAverage {
            entity: id("at"),
            setting_level: setting_level(1),
        })
    );
}

#[test]
fn only_an_at_says_what_its_ceiling_brings() {
    let mut spec = cz_spec();
    spec.components.ceiling_gain.insert(id("cz"), medals(800.0));
    assert!(matches!(
        normalize(&spec),
        Err(SpecError::MissingComponent {
            component: Component::At,
            ..
        })
    ));
}

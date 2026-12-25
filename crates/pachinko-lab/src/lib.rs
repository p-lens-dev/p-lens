//! スペックラボ: a machine with its 継続率 or its chances set otherwise. A
//! 継続率 as a maker publishes it is worked back to the chance it comes of,
//! by asking what the machine comes to at each chance tried — never by a
//! closed form of a kind of mode. Pure functions over the engine, in a crate
//! of their own as the feature is in a folder of its own, so that it is
//! taken out whole and the engine is built as it was without it.

use std::collections::BTreeSet;
use std::num::NonZeroU32;

use pachinko_domain::conditions::CalculationConditions;
use pachinko_domain::normalized::{NormalizedSpec, Outcome, Target};
use pachinko_domain::probability::{BasisPoints, Denominator, ProbabilitySource};
use pachinko_domain::spec::{Component, Components, ModeId, Spec};

use pachinko_engine::analysis::{Analysis, analyze};
use pachinko_engine::error::{SolveError, SpecError};
use pachinko_engine::linear;
use pachinko_engine::normalize::normalize;

/// Where a spec writes a chance: a component, and the entity that has it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Place {
    pub component: Component,
    pub entity: ModeId,
}

/// One chance of a machine, with every place it is written alike at.
/// `beside_regular` is a 一種二種混合機's: what the spec writes is this
/// chance and the regular jackpot's together.
#[derive(Clone, Debug, PartialEq)]
pub struct Chance {
    pub places: Vec<Place>,
    pub one_in: f64,
    beside_regular: bool,
}

/// A mode a 継続率 is said of, and which of the machine's chances it turns
/// on: none where no chance of its own tells it.
#[derive(Clone, Debug, PartialEq)]
pub struct ContinuedMode {
    pub mode: ModeId,
    pub chance: Option<usize>,
}

/// What a machine comes to: the 継続率 of each of its modes, and everything
/// solved of it.
#[derive(Clone, Debug, PartialEq)]
pub struct Landing {
    pub one_ins: Vec<f64>,
    pub rates: Vec<f64>,
    pub analysis: Analysis,
}

/// A machine laid out to be moved: its chances, its modes, and what it comes
/// to as it is.
#[derive(Clone, Debug, PartialEq)]
pub struct Bench {
    pub chances: Vec<Chance>,
    pub modes: Vec<ContinuedMode>,
    pub landing: Landing,
}

/// A mode's 継続率 as published, with the least and the most its last digit
/// leaves it.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Goal {
    /// The mode, by where it is among the bench's.
    pub mode: usize,
    pub low: f64,
    pub rate: f64,
    pub high: f64,
}

/// A chance as a formula is to write it: where, and as what.
#[derive(Clone, Debug, PartialEq)]
pub struct Written {
    pub place: Place,
    pub chance: ProbabilitySource,
}

/// What a question comes to, the chances to write for it — those that moved,
/// and no others — and what it comes to at every end its goals' last digits
/// leave it; no ends where one of them cannot be reached.
#[derive(Clone, Debug, PartialEq)]
pub struct Answer {
    pub landing: Landing,
    pub written: Vec<Written>,
    pub ends: Option<Vec<Landing>>,
}

/// What can stop a machine being moved.
#[derive(Clone, Debug, PartialEq)]
pub enum LabError {
    Spec(SpecError),
    Solve(SolveError),
    /// A chance that is none, or not one for each the machine has.
    InvalidChances,
    /// A 継続率 that is none, of a mode no chance tells, or two told by one chance.
    InvalidGoals,
    /// No chance makes the 継続率 asked for.
    Unreachable,
}

/// From where a 継続率 is said as 100.0%, and no chance is told by it.
const CERTAIN: f64 = 0.9995;
/// The most goals taken at once: each doubles the ends to try.
pub const MOST_GOALS: usize = 4;
/// How little a chance may differ, by the seven figures it is read to, and not have moved.
const STILL: f64 = 1e-6;
/// How far a chance is nudged to see what it moves.
const NUDGE: f64 = 1e-3;
/// How near a goal is there, and how many steps are taken toward it.
const CLOSE: f64 = 1e-9;
const LONGEST: u32 = 60;
/// The parts of a step tried, the whole first, and the longest a whole one is.
const PARTS: [f64; 4] = [1.0, 0.5, 0.25, 0.1];
const LONGEST_STEP: f64 = 2.0;

/// The components that write a chance, and for the entity that has it, where.
const WRITERS: [Component; 6] = [
    Component::RegularGame,
    Component::SpecialTime,
    Component::Rapid,
    Component::Rushing,
    Component::UntilHitChance,
    Component::EarlyEnd,
];

fn written<'a>(components: &'a mut Components, place: &Place) -> Option<&'a mut ProbabilitySource> {
    let entity = &place.entity;
    match place.component {
        Component::RegularGame => Some(&mut components.regular_game.get_mut(entity)?.chance),
        Component::SpecialTime => Some(&mut components.special_time.get_mut(entity)?.chance),
        Component::Rapid => components.rapid.get_mut(entity)?.chance.as_mut(),
        Component::Rushing => Some(&mut components.rushing.get_mut(entity)?.continuation_rate),
        Component::UntilHitChance => components.until_hit_chance.get_mut(entity),
        Component::EarlyEnd => Some(&mut components.early_end.get_mut(entity)?.chance),
        _ => None,
    }
}

/// Whether a component's chance is a jackpot's on a spin beside the regular
/// draw, which a 一種二種混合機 writes summed with the regular one.
fn is_spun(component: Component) -> bool {
    matches!(
        component,
        Component::SpecialTime | Component::Rapid | Component::UntilHitChance
    )
}

fn value(source: ProbabilitySource) -> f64 {
    source
        .probability()
        .map_or(0.0, pachinko_domain::probability::Probability::value)
}

fn regular_chance(spec: &Spec) -> f64 {
    spec.components
        .regular_game
        .values()
        .next()
        .map_or(0.0, |regular| value(regular.chance))
}

/// Every place a spec writes a chance at, by its entities' order, those of
/// play ending early after those of a jackpot.
fn places(spec: &Spec) -> Vec<(Place, ProbabilitySource)> {
    let mut components = spec.components.clone();
    let (ends, jackpots): (Vec<_>, Vec<_>) = spec
        .entities
        .iter()
        .flat_map(|entity| {
            WRITERS.map(|component| Place {
                component,
                entity: entity.clone(),
            })
        })
        .filter_map(|place| {
            written(&mut components, &place)
                .copied()
                .map(|source| (place, source))
        })
        .partition(|(place, _)| place.component == Component::EarlyEnd);
    jackpots.into_iter().chain(ends).collect()
}

/// A chance rounded to the seven figures a spec writes one to, so that one
/// read out of a sum is the one that was summed.
fn as_written(one_in: f64) -> f64 {
    format!("{one_in:.6e}").parse().unwrap_or(one_in)
}

/// Every chance a spec writes, those of one kind written alike taken as one.
/// A spun chance that is no plain "one in so many" was summed with the
/// regular jackpot's, and is read without it.
fn chances(spec: &Spec) -> Vec<Chance> {
    let regular = regular_chance(spec);
    let alike = |left: &Place, right: &Place| {
        left.component == right.component || is_spun(left.component) && is_spun(right.component)
    };
    let grouped = places(spec).into_iter().fold(
        Vec::<(ProbabilitySource, Vec<Place>)>::new(),
        |mut groups, (place, source)| {
            match groups
                .iter_mut()
                .find(|(other, held)| *other == source && held.iter().all(|one| alike(one, &place)))
            {
                Some((_, held)) => held.push(place),
                None => groups.push((source, vec![place])),
            }
            groups
        },
    );
    grouped
        .into_iter()
        .map(|(source, places)| {
            let whole = value(source);
            let summed =
                matches!(source, ProbabilitySource::Ratio { numerator, .. } if numerator != 1);
            let beside_regular =
                summed && whole > regular && places.iter().all(|place| is_spun(place.component));
            let own = if beside_regular {
                whole - regular
            } else {
                whole
            };
            Chance {
                places,
                one_in: as_written(1.0 / own),
                beside_regular,
            }
        })
        .collect()
}

/// The chance nearest a value the engine reads: a ratio by its continued
/// fraction, its denominator the finest there is.
fn nearest(probability: f64) -> Option<ProbabilitySource> {
    fn go(value: f64, rest: f64, before: (f64, f64), last: (f64, f64)) -> (f64, f64) {
        let whole = rest.floor();
        let made = (whole * last.0 + before.0, whole * last.1 + before.1);
        if made.1 > f64::from(u32::MAX) {
            last
        } else if (made.0 / made.1 - value).abs() <= value * 1e-14 || rest - whole <= 0.0 {
            made
        } else {
            go(value, 1.0 / (rest - whole), last, made)
        }
    }
    let hundredth = probability / 100.0;
    let (numerator, denominator) = go(hundredth, hundredth, (0.0, 1.0), (1.0, 0.0));
    #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)]
    let (numerator, denominator) = (numerator as u32, denominator as u32);
    Some(ProbabilitySource::Ratio {
        numerator,
        denominator: Denominator::from_hundredths(NonZeroU32::new(denominator)?),
    })
}

/// Each chance as the spec writes it at one in so many: the regular
/// jackpot's added to those written together with it.
fn wholes(chances: &[Chance], one_ins: &[f64]) -> Vec<f64> {
    let regular = chances
        .iter()
        .zip(one_ins)
        .find(|(chance, _)| {
            chance
                .places
                .iter()
                .any(|place| place.component == Component::RegularGame)
        })
        .map_or(0.0, |(_, one_in)| 1.0 / one_in);
    chances
        .iter()
        .zip(one_ins)
        .map(|(chance, one_in)| {
            let beside = if chance.beside_regular { regular } else { 0.0 };
            (1.0 / one_in + beside).min(1.0)
        })
        .collect()
}

/// A chance as a person writes it: a rate in percent to two places, any
/// other as one in so many to four.
fn by_hand(component: Component, probability: f64) -> Option<ProbabilitySource> {
    #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)]
    let rounded = |value: f64| value.round() as u32;
    if component == Component::Rushing {
        return BasisPoints::new(rounded(probability * 1e4))
            .ok()
            .map(ProbabilitySource::Percent);
    }
    let fine = rounded(1e4 / probability);
    let (numerator, denominator) = match (fine % 100, fine % 10) {
        (0, _) => (1, fine / 100),
        (_, 0) => (10, fine / 10),
        _ => (100, fine),
    };
    Some(ProbabilitySource::Ratio {
        numerator,
        denominator: Denominator::from_hundredths(NonZeroU32::new(denominator)?),
    })
}

/// The chances a spec is to write for each to be one in so many: those that
/// moved from what it writes, and no others.
fn moved_chances(spec: &Spec, chances: &[Chance], one_ins: &[f64]) -> Option<Vec<Written>> {
    let mut components = spec.components.clone();
    chances
        .iter()
        .zip(wholes(chances, one_ins))
        .flat_map(|(chance, whole)| chance.places.iter().map(move |place| (place, whole)))
        .filter_map(|(place, whole)| {
            let before = value(*written(&mut components, place)?);
            ((whole / before - 1.0).abs() > STILL).then(|| {
                by_hand(place.component, whole).map(|chance| Written {
                    place: place.clone(),
                    chance,
                })
            })
        })
        .collect()
}

/// The spec with each chance at one in so many.
fn with_chances(spec: &Spec, chances: &[Chance], one_ins: &[f64]) -> Option<Spec> {
    let mut components = spec.components.clone();
    for (chance, whole) in chances.iter().zip(wholes(chances, one_ins)) {
        let source = nearest(whole)?;
        for place in &chance.places {
            *written(&mut components, place)? = source;
        }
    }
    Some(Spec {
        components,
        ..spec.clone()
    })
}

/// Modes that are 残保留: spins queued already, part of the 継続率 of the
/// mode they are left of.
fn queued(spec: &Spec) -> BTreeSet<&ModeId> {
    let components = &spec.components;
    components
        .queued
        .iter()
        .chain(components.leftover_queue.keys())
        .collect()
}

/// Modes that are regular play in all but name: at the heso, their spins
/// paid for. A jackpot there continues nothing.
fn at_heso(spec: &Spec) -> BTreeSet<&ModeId> {
    let queued = queued(spec);
    spec.components
        .without_support
        .iter()
        .filter(|mode| !queued.contains(mode))
        .collect()
}

/// The modes a 継続率 is said of, in the order they were made.
fn continued(spec: &Spec, normalized: &NormalizedSpec) -> Vec<ModeId> {
    let (queued, heso) = (queued(spec), at_heso(spec));
    spec.entities
        .iter()
        .filter(|entity| !queued.contains(entity) && !heso.contains(entity))
        .filter(|entity| {
            normalized
                .origins
                .iter()
                .any(|origin| origin.mode == **entity)
        })
        .cloned()
        .collect()
}

/// The 継続率 of each of `modes`: the chance of another jackpot from it on,
/// through its 残保留 and whatever else a miss leads to, before play is back
/// at the heso.
fn continuations(spec: &Spec, normalized: &NormalizedSpec, modes: &[ModeId]) -> Vec<f64> {
    let heso = at_heso(spec);
    let from = |outcome: &Outcome, after: &[f64]| {
        if outcome.reward.hits > 0 {
            return 1.0;
        }
        match outcome.next {
            Target::State(index) => after.get(index.get()).copied().unwrap_or(0.0),
            Target::End => 0.0,
        }
    };
    let settled =
        normalized
            .states
            .iter()
            .fold(vec![0.0; normalized.states.len()], |after: Vec<f64>, _| {
                normalized
                    .states
                    .iter()
                    .zip(&normalized.origins)
                    .map(|(state, origin)| {
                        if heso.contains(&origin.mode) {
                            return 0.0;
                        }
                        state
                            .outcomes
                            .iter()
                            .map(|outcome| outcome.probability.value() * from(outcome, &after))
                            .sum()
                    })
                    .collect()
            });
    modes
        .iter()
        .map(|mode| {
            normalized
                .origins
                .iter()
                .position(|origin| origin.mode == *mode)
                .and_then(|index| settled.get(index))
                .copied()
                .unwrap_or(0.0)
        })
        .collect()
}

fn landing(
    spec: &Spec,
    conditions: &CalculationConditions,
    modes: &[ModeId],
    one_ins: Vec<f64>,
) -> Result<Landing, LabError> {
    let normalized = normalize(spec).map_err(LabError::Spec)?;
    Ok(Landing {
        one_ins,
        rates: continuations(spec, &normalized, modes),
        analysis: analyze(&normalized, conditions).map_err(LabError::Solve)?,
    })
}

/// The modes a 継続率 is said of, each with the chance that tells it.
fn told_modes(spec: &Spec, normalized: &NormalizedSpec, chances: &[Chance]) -> Vec<ContinuedMode> {
    let modes = continued(spec, normalized);
    let rates = continuations(spec, normalized, &modes);
    let told = |mode: &ModeId, rate: f64| {
        chances.iter().position(|chance| {
            rate < CERTAIN
                && chance.one_in > 1.0
                && chance
                    .places
                    .iter()
                    .any(|place| place.entity == *mode && place.component != Component::EarlyEnd)
        })
    };
    modes
        .into_iter()
        .zip(rates)
        .map(|(mode, rate)| ContinuedMode {
            chance: told(&mode, rate),
            mode,
        })
        .collect()
}

fn named(modes: &[ContinuedMode]) -> Vec<ModeId> {
    modes.iter().map(|each| each.mode.clone()).collect()
}

/// A machine laid out to be moved.
///
/// # Errors
/// When the spec cannot be normalised, or not solved under the conditions.
pub fn lay_out(spec: &Spec, conditions: &CalculationConditions) -> Result<Bench, LabError> {
    let normalized = normalize(spec).map_err(LabError::Spec)?;
    let chances = chances(spec);
    let modes = told_modes(spec, &normalized, &chances);
    let one_ins = chances.iter().map(|chance| chance.one_in).collect();
    Ok(Bench {
        landing: landing(spec, conditions, &named(&modes), one_ins)?,
        chances,
        modes,
    })
}

/// A probability on the scale chances and rates both move evenly on.
fn log_odds(probability: f64) -> f64 {
    (probability / (1.0 - probability)).ln()
}

fn one_in_of(odds: f64) -> f64 {
    1.0 + (-odds).exp()
}

fn widest(values: &[f64]) -> f64 {
    values
        .iter()
        .fold(0.0, |most, value| f64::max(most, value.abs()))
}

/// A machine being moved toward its goals: a chance for each, tried by the
/// log of its odds.
struct Search<'a> {
    spec: &'a Spec,
    conditions: &'a CalculationConditions,
    chances: &'a [Chance],
    modes: Vec<ModeId>,
    one_ins: &'a [f64],
    /// Each goal's mode, and the chance it turns on.
    moved: Vec<(usize, usize)>,
}

impl Search<'_> {
    fn one_ins(&self, odds: &[f64]) -> Vec<f64> {
        self.one_ins
            .iter()
            .enumerate()
            .map(|(index, &one_in)| {
                self.moved
                    .iter()
                    .zip(odds)
                    .find(|((_, chance), _)| *chance == index)
                    .map_or(one_in, |(_, &tried)| one_in_of(tried))
            })
            .collect()
    }

    fn spec_at(&self, one_ins: &[f64]) -> Result<Spec, LabError> {
        with_chances(self.spec, self.chances, one_ins).ok_or(LabError::InvalidChances)
    }

    /// How far each goal's rate is from the one asked for; none where the
    /// machine cannot be so.
    fn gaps(&self, odds: &[f64], rates: &[f64]) -> Option<Vec<f64>> {
        let spec = self.spec_at(&self.one_ins(odds)).ok()?;
        let found = continuations(&spec, &normalize(&spec).ok()?, &self.modes);
        self.moved
            .iter()
            .zip(rates)
            .map(|((mode, _), &rate)| {
                let gap = log_odds(found.get(*mode).copied()?) - log_odds(rate);
                gap.is_finite().then_some(gap)
            })
            .collect()
    }

    /// The step that would close the gaps were they to close evenly.
    fn step(&self, odds: &[f64], rates: &[f64], gaps: &[f64]) -> Option<Vec<f64>> {
        let columns = (0..odds.len())
            .map(|moved| {
                let nudged: Vec<f64> = odds
                    .iter()
                    .enumerate()
                    .map(|(index, each)| if index == moved { each + NUDGE } else { *each })
                    .collect();
                self.gaps(&nudged, rates)
            })
            .collect::<Option<Vec<_>>>()?;
        let slopes: Vec<Vec<f64>> = gaps
            .iter()
            .enumerate()
            .map(|(row, gap)| {
                columns
                    .iter()
                    .map(|column| (column.get(row).copied().unwrap_or(*gap) - gap) / NUDGE)
                    .collect()
            })
            .collect();
        let step = linear::solve(&slopes, gaps)?;
        let held = (LONGEST_STEP / widest(&step)).min(1.0);
        held.is_finite()
            .then(|| step.iter().map(|each| each * held).collect())
    }

    /// The odds the rates are met at, by Newton's steps, each cut short until
    /// it comes nearer.
    fn descend(&self, odds: Vec<f64>, gaps: &[f64], rates: &[f64], left: u32) -> Option<Vec<f64>> {
        if widest(gaps) < CLOSE {
            return Some(odds);
        }
        let step = self.step(&odds, rates, gaps).filter(|_| left > 0)?;
        let (nearer, gaps) = PARTS.iter().find_map(|part| {
            let tried: Vec<f64> = odds
                .iter()
                .zip(&step)
                .map(|(each, by)| each - part * by)
                .collect();
            let found = self.gaps(&tried, rates)?;
            (widest(&found) < widest(gaps)).then_some((tried, found))
        })?;
        self.descend(nearer, &gaps, rates, left - 1)
    }

    fn reach(&self, rates: &[f64]) -> Result<Landing, LabError> {
        let start: Vec<f64> = self
            .moved
            .iter()
            .filter_map(|(_, chance)| self.one_ins.get(*chance))
            .map(|one_in| log_odds(1.0 / one_in))
            .collect();
        let odds = self
            .gaps(&start, rates)
            .and_then(|gaps| self.descend(start, &gaps, rates, LONGEST))
            .ok_or(LabError::Unreachable)?;
        let one_ins = self.one_ins(&odds);
        landing(
            &self.spec_at(&one_ins)?,
            self.conditions,
            &self.modes,
            one_ins,
        )
    }
}

/// Every way of taking each goal at its least or its most.
fn ends(goals: &[Goal]) -> Vec<Vec<f64>> {
    goals.iter().fold(vec![Vec::new()], |ends, goal| {
        ends.iter()
            .flat_map(|end| {
                [goal.low, goal.high].map(|rate| {
                    end.iter()
                        .copied()
                        .chain(std::iter::once(rate))
                        .collect::<Vec<f64>>()
                })
            })
            .collect()
    })
}

/// What the machine comes to with its chances at one in `one_ins`, in the
/// bench's order, but those the goals turn on, which are worked back from
/// the goals; and the same at every end the goals' last digits leave open.
///
/// # Errors
/// When a chance or a goal is none, the machine cannot be solved, or no
/// chance makes the 継続率 asked for.
pub fn work_back(
    spec: &Spec,
    conditions: &CalculationConditions,
    one_ins: &[f64],
    goals: &[Goal],
) -> Result<Answer, LabError> {
    let normalized = normalize(spec).map_err(LabError::Spec)?;
    let chances = chances(spec);
    let modes = told_modes(spec, &normalized, &chances);
    let told = one_ins
        .iter()
        .all(|one_in| one_in.is_finite() && *one_in >= 1.0);
    if one_ins.len() != chances.len() || !told {
        return Err(LabError::InvalidChances);
    }
    let moved = goals
        .iter()
        .map(|goal| {
            let chance = modes.get(goal.mode)?.chance?;
            let sound = 0.0 < goal.low
                && goal.low <= goal.rate
                && goal.rate <= goal.high
                && goal.high < 1.0
                && one_ins.get(chance).is_some_and(|one_in| *one_in > 1.0);
            sound.then_some((goal.mode, chance))
        })
        .collect::<Option<Vec<_>>>()
        .filter(|moved| {
            let apart: BTreeSet<usize> = moved.iter().map(|(_, chance)| *chance).collect();
            apart.len() == moved.len() && moved.len() <= MOST_GOALS
        })
        .ok_or(LabError::InvalidGoals)?;
    let search = Search {
        spec,
        conditions,
        chances: &chances,
        modes: named(&modes),
        one_ins,
        moved,
    };
    let rates: Vec<f64> = goals.iter().map(|goal| goal.rate).collect();
    let landing = search.reach(&rates)?;
    Ok(Answer {
        written: moved_chances(spec, &chances, &landing.one_ins).ok_or(LabError::InvalidChances)?,
        landing,
        ends: ends(goals)
            .iter()
            .map(|rates| search.reach(rates).ok())
            .collect(),
    })
}

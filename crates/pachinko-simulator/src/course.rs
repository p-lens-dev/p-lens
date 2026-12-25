//! A normalised spec made ready to be played out over and over. A draw of
//! how many spins something took divides by a logarithm that is the
//! machine's and never the draw's: each is taken here, once a run, and not
//! again at every draw.

use pachinko_domain::normalized::{NormalizedSpec, State, StateIndex};
use pachinko_domain::probability::Probability;

/// A chance a spin, as the spins until it comes are drawn by it.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Hits {
    pub certain: bool,
    /// The logarithm of a spin's going without it.
    pub miss_ln: f64,
}

impl Hits {
    fn at(chance: Probability) -> Self {
        Self {
            certain: chance.is_certain(),
            miss_ln: chance.complement().value().ln(),
        }
    }
}

/// Spins a state plays, at the heso or on the 電サポ, until it stops.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Stretch {
    /// Until something stops it, however many that takes: a 確変 loop.
    UntilStopped(Hits),
    /// So many at the most, with the chance it is stopped within them.
    Counted {
        spins: u64,
        hits: Hits,
        reached: f64,
    },
}

impl Stretch {
    fn of(spins: Option<u32>, chance: Probability) -> Self {
        let hits = Hits::at(chance);
        spins.map_or(Self::UntilStopped(hits), |spins| Self::Counted {
            spins: u64::from(spins),
            hits,
            reached: 1.0 - chance.complement().value().powf(f64::from(spins)),
        })
    }
}

/// A state of the combo, with the stretches of spins it plays.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Leg<'a> {
    pub state: &'a State,
    pub paid: Option<Stretch>,
    pub supported: Option<Stretch>,
}

/// A spec to be played out: itself, and what its draws divide by.
#[derive(Clone, Debug, PartialEq)]
pub struct Course<'a> {
    pub spec: &'a NormalizedSpec,
    /// What ends a wait in regular play: a jackpot, or a c時短 on a spin that is none.
    pub regular: Hits,
    /// How often it is the jackpot, of the two.
    pub jackpot_share: f64,
    legs: Vec<Leg<'a>>,
}

/// The chance a spin ends the wait, a jackpot or a c時短 on a spin that is none.
fn either_chance(spec: &NormalizedSpec) -> Probability {
    let p = spec.hit_chance.value();
    spec.regular_early_end
        .as_ref()
        .and_then(|early_end| {
            Probability::new(p + spec.hit_chance.complement().value() * early_end.chance.value())
                .ok()
        })
        .unwrap_or(spec.hit_chance)
}

impl<'a> Course<'a> {
    pub fn of(spec: &'a NormalizedSpec) -> Self {
        let either = either_chance(spec);
        Self {
            spec,
            regular: Hits::at(either),
            jackpot_share: spec.hit_chance.value() / either.value(),
            legs: spec
                .states
                .iter()
                .map(|state| Leg {
                    state,
                    paid: state
                        .paid
                        .map(|paid| Stretch::of(Some(paid.spins), paid.chance)),
                    supported: state
                        .support_spins
                        .map(|supported| Stretch::of(supported.spins, supported.chance)),
                })
                .collect(),
        }
    }

    pub fn leg(&self, index: StateIndex) -> Option<&Leg<'a>> {
        self.legs.get(index.get())
    }
}

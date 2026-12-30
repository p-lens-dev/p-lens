//! What spins are paid for with: the balls in hand first, and cash a lot at a
//! time for the rest, as a person plays; or cash for every one, what is won
//! being kept to exchange.

/// Cash goes in by this many yen at a time.
pub(crate) const LOT_YEN: u64 = 500;

#[allow(clippy::cast_precision_loss)]
fn real(value: u64) -> f64 {
    value as f64
}

/// The balls in hand and the lots bought after spins costing `needed` balls:
/// what is in hand is played first, and cash goes in a lot at a time for the rest.
pub(crate) fn paid(balls: f64, lots: u64, needed: f64, lot_balls: f64) -> (f64, u64) {
    if balls >= needed {
        (balls - needed, lots)
    } else {
        let more = ((needed - balls) / lot_balls).ceil();
        #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)]
        let bought = more.max(0.0) as u64;
        (balls + more * lot_balls - needed, lots + bought)
    }
}

/// The balls a lot of cash rents.
pub(crate) fn lot_balls(rented_per_thousand: f64) -> f64 {
    rented_per_thousand * real(LOT_YEN) / 1000.0
}

/// What the spins of a session are paid for with.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum PlayedWith {
    /// Cash for every spin, every ball won being kept to exchange.
    Cash,
    /// The balls in hand first, and cash a lot at a time once there are none.
    Held { rented_per_thousand: f64 },
}

/// The balls in hand part-way through a session, and the cash gone in.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(crate) struct Purse {
    balls: f64,
    cash_yen: f64,
}

impl Purse {
    /// After so many spins paid for, at so many spins for ¥1,000.
    pub(crate) fn spun(self, spins: u64, spin_performance: f64, with: PlayedWith) -> Self {
        let thousands = real(spins) / spin_performance;
        match with {
            PlayedWith::Cash => Self {
                cash_yen: self.cash_yen + thousands * 1000.0,
                ..self
            },
            PlayedWith::Held {
                rented_per_thousand,
            } => {
                let (balls, lots) = paid(
                    self.balls,
                    0,
                    thousands * rented_per_thousand,
                    lot_balls(rented_per_thousand),
                );
                Self {
                    balls,
                    cash_yen: self.cash_yen + real(lots * LOT_YEN),
                }
            }
        }
    }

    pub(crate) fn won(self, balls: f64) -> Self {
        Self {
            balls: self.balls + balls,
            ..self
        }
    }

    /// What it comes to if play stops here: the balls in hand exchanged, less the cash gone in.
    pub(crate) fn yen(self, ball_value: f64) -> f64 {
        self.balls * ball_value - self.cash_yen
    }
}

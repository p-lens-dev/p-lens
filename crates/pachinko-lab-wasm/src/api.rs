//! スペックラボ's two calls, as plain functions over JSON text, and their
//! shapes, mirrored in `packages/contracts/src/pachinko/lab.ts`.

use pachinko_domain::probability::ProbabilitySource;
use pachinko_engine::analysis::Analysis;
use pachinko_lab::{Bench, Goal, LabError, Landing, Place, Written};
use serde::{Deserialize, Serialize};

use pachinko_wasm::api::{parse, reply};
use pachinko_wasm::convert;
use pachinko_wasm::dto::{ConditionsDto, ErrorDto, ProbabilityDto, SpecDto};

/// A machine to lay out, under a formula's conditions.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LayOutRequest {
    pub spec: SpecDto,
    pub conditions: ConditionsDto,
}

/// A machine to move: each chance at one in so many, in the order the bench
/// gave them, and the 継続率 to work back.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct WorkBackRequest {
    pub spec: SpecDto,
    pub conditions: ConditionsDto,
    pub one_ins: Vec<f64>,
    pub goals: Vec<GoalDto>,
}

/// A mode's 継続率 as published, from 0 to 1, with the least and the most
/// its last digit leaves it; the mode by where it is among the bench's.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct GoalDto {
    pub mode: usize,
    pub low: f64,
    pub rate: f64,
    pub high: f64,
}

/// Where a spec writes a chance: a component, and the entity that has it.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ChancePlaceDto {
    pub component: String,
    pub entity: String,
}

/// A chance as a formula is to write it: where, and as what.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct WrittenDto {
    pub place: ChancePlaceDto,
    pub chance: ProbabilityDto,
}

/// A mode a 継続率 is said of, and the chance it turns on by where it is
/// among the bench's: left out where no chance tells it.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ContinuedModeDto {
    pub mode: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub chance: Option<usize>,
}

/// The two figures a border is worked out from.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LabFiguresDto {
    pub round_chance_one_in: f64,
    pub balls_per_round: f64,
}

/// What a machine comes to: every chance and every 継続率, in the bench's order, and its figures.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LandingDto {
    pub one_ins: Vec<f64>,
    pub rates: Vec<f64>,
    pub figures: LabFiguresDto,
}

/// A machine laid out: each chance by every place it is written alike at,
/// its modes, and what it comes to as it is.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BenchDto {
    pub chances: Vec<Vec<ChancePlaceDto>>,
    pub modes: Vec<ContinuedModeDto>,
    pub landing: LandingDto,
}

/// What moving a machine comes to, the chances that moved as a formula is to
/// write them, and its figures at every end the 継続率's
/// last digits leave open, left out where one of them cannot be reached; or
/// that no chance makes the 継続率 asked for.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(
    tag = "type",
    rename_all = "kebab-case",
    rename_all_fields = "camelCase"
)]
pub enum WorkBackDto {
    Reached {
        landing: LandingDto,
        written: Vec<WrittenDto>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        ends: Option<Vec<LabFiguresDto>>,
    },
    Unreachable,
}

fn figures_dto(analysis: &Analysis) -> LabFiguresDto {
    LabFiguresDto {
        round_chance_one_in: analysis.round_chance.value(),
        balls_per_round: analysis.balls_per_round.value(),
    }
}

fn landing_dto(landing: Landing) -> LandingDto {
    LandingDto {
        figures: figures_dto(&landing.analysis),
        one_ins: landing.one_ins,
        rates: landing.rates,
    }
}

fn place_dto(place: &Place) -> ChancePlaceDto {
    ChancePlaceDto {
        component: convert::component_name(place.component),
        entity: place.entity.as_str().to_owned(),
    }
}

fn written_dto(written: &Written) -> WrittenDto {
    WrittenDto {
        place: place_dto(&written.place),
        chance: match written.chance {
            ProbabilitySource::Ratio {
                numerator,
                denominator,
            } => ProbabilityDto::Ratio {
                numerator,
                denominator_hundredths: denominator.hundredths().get(),
            },
            ProbabilitySource::Percent(points) => ProbabilityDto::Percent {
                basis_points: points.get(),
            },
        },
    }
}

fn bench_dto(bench: Bench) -> BenchDto {
    BenchDto {
        chances: bench
            .chances
            .iter()
            .map(|chance| chance.places.iter().map(place_dto).collect())
            .collect(),
        modes: bench
            .modes
            .iter()
            .map(|each| ContinuedModeDto {
                mode: each.mode.as_str().to_owned(),
                chance: each.chance,
            })
            .collect(),
        landing: landing_dto(bench.landing),
    }
}

/// A failure of the lab as the boundary tells it; `None` for the one that is an answer.
fn error_dto(error: &LabError) -> Option<ErrorDto> {
    let invalid = |field: &str| ErrorDto::InvalidValue {
        field: field.to_owned(),
    };
    match error {
        LabError::Spec(error) => Some(convert::spec_error_dto(error)),
        LabError::Solve(error) => Some(convert::solve_error_dto(*error)),
        LabError::InvalidChances => Some(invalid("oneIns")),
        LabError::InvalidGoals => Some(invalid("goals")),
        LabError::Unreachable => None,
    }
}

fn unreached(error: &LabError) -> Result<WorkBackDto, ErrorDto> {
    error_dto(error).map_or(Ok(WorkBackDto::Unreachable), Err)
}

fn laid_out(request: &LayOutRequest) -> Result<BenchDto, ErrorDto> {
    pachinko_lab::lay_out(
        &convert::spec(&request.spec)?,
        &convert::conditions(&request.conditions)?,
    )
    .map(bench_dto)
    .map_err(|error| {
        error_dto(&error).unwrap_or(ErrorDto::InvalidValue {
            field: "spec".to_owned(),
        })
    })
}

fn worked_back(request: &WorkBackRequest) -> Result<WorkBackDto, ErrorDto> {
    let goals: Vec<Goal> = request
        .goals
        .iter()
        .map(|goal| Goal {
            mode: goal.mode,
            low: goal.low,
            rate: goal.rate,
            high: goal.high,
        })
        .collect();
    pachinko_lab::work_back(
        &convert::spec(&request.spec)?,
        &convert::conditions(&request.conditions)?,
        &request.one_ins,
        &goals,
    )
    .map_or_else(
        |error| unreached(&error),
        |answer| {
            Ok(WorkBackDto::Reached {
                landing: landing_dto(answer.landing),
                written: answer.written.iter().map(written_dto).collect(),
                ends: answer
                    .ends
                    .map(|ends| ends.iter().map(|end| figures_dto(&end.analysis)).collect()),
            })
        },
    )
}

/// A machine laid out to be moved: its chances, its 継続率 and its figures.
pub fn lay_out(request: &str) -> String {
    reply(parse(request).and_then(|request| laid_out(&request)))
}

/// What a machine comes to with its chances set and its 継続率 worked back.
pub fn work_back(request: &str) -> String {
    reply(parse(request).and_then(|request| worked_back(&request)))
}

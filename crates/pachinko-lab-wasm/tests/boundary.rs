//! スペックラボ across the boundary, driven with the JSON the web app sends,
//! against machines solvable by hand.
#![allow(clippy::expect_used, clippy::indexing_slicing)]

use pachinko_lab_wasm::api::{lay_out, work_back};
use serde_json::{Value, json};

fn value(text: &str) -> Value {
    serde_json::from_str(text).expect("JSON")
}

fn number(value: &Value) -> f64 {
    value.as_f64().expect("a number")
}

fn close(left: f64, right: f64) {
    assert!((left - right).abs() < 1e-5, "{left} is not {right}");
}

fn ratio(numerator: u32, denominator_hundredths: u32) -> Value {
    json!({ "type": "ratio", "numerator": numerator, "denominatorHundredths": denominator_hundredths })
}

fn whole(mode: &str) -> Value {
    json!([{ "shareBasisPoints": 10000, "rounds": 10, "next": { "type": "mode", "mode": mode } }])
}

/// A machine of 1/100 leading into `first`, whatever else its components are.
fn machine(entities: &Value, first: &str, components: &Value) -> Value {
    let mut spec = json!({
        "v": 1,
        "entities": entities,
        "components": components,
        "resources": { "payout": { "prizeBalls": 15, "count": 10 } },
    });
    spec["components"]["regularGame"] = json!({ "regular": { "chance": ratio(1, 10000) } });
    spec["components"]["allotment"]["regular"] = whole(first);
    spec
}

/// Two STs of ten spins, at 1/10 and then at 1/5 from the first jackpot on: they go on with 1 − 0.9¹⁰ and 1 − 0.8¹⁰.
fn two_stages() -> Value {
    machine(
        &json!(["regular", "st", "upper"]),
        "st",
        &json!({
            "specialTime": { "st": { "spins": 10, "chance": ratio(1, 1000) }, "upper": { "spins": 10, "chance": ratio(1, 500) } },
            "allotment": { "st": whole("upper"), "upper": whole("upper") },
            "onMiss": { "st": { "type": "regular" }, "upper": { "type": "regular" } },
        }),
    )
}

/// A 一種二種混合機: two spins at 1/2 beside the regular 1/100, then one
/// queued at 1/5 beside it which a 1/4 fall ends: 1 − 0.49² × 0.79.
fn mixed() -> Value {
    machine(
        &json!(["regular", "rush", "left"]),
        "rush",
        &json!({
            "rapid": { "rush": { "spins": 2, "chance": ratio(51, 10000) }, "left": { "spins": 1, "chance": ratio(21, 10000) } },
            "queued": ["left"],
            "earlyEnd": { "left": { "chance": ratio(1, 400), "to": [{ "shareBasisPoints": 10000, "next": { "type": "regular" } }] } },
            "allotment": { "rush": whole("rush"), "left": whole("rush") },
            "onMiss": { "rush": { "type": "mode", "mode": "left" }, "left": { "type": "regular" } },
        }),
    )
}

/// A RUSH whose sheet says its 継続率, 80%, and no chance.
fn said() -> Value {
    machine(
        &json!(["regular", "rush"]),
        "rush",
        &json!({
            "rushing": { "rush": { "continuationRate": { "type": "percent", "basisPoints": 8000 } } },
            "allotment": { "rush": whole("rush") },
            "onMiss": { "rush": { "type": "regular" } },
        }),
    )
}

/// A 確変 loop, which goes on for certain.
fn certain() -> Value {
    machine(
        &json!(["regular", "loop", "st"]),
        "loop",
        &json!({
            "untilHit": ["loop"],
            "untilHitChance": { "loop": ratio(1, 1000) },
            "specialTime": { "st": { "spins": 10, "chance": ratio(1, 1500) } },
            "allotment": { "loop": whole("st"), "st": whole("st") },
            "onMiss": { "loop": { "type": "regular" }, "st": { "type": "regular" } },
        }),
    )
}

fn laid(spec: &Value) -> Value {
    let reply = value(&lay_out(
        &json!({ "spec": spec, "conditions": { "roundPayout": { "type": "from-spec" } } })
            .to_string(),
    ));
    assert_eq!(reply["ok"], json!(true), "{reply}");
    reply["value"].clone()
}

fn moved(spec: &Value, one_ins: &Value, goals: &Value) -> Value {
    value(&work_back(
        &json!({
            "spec": spec,
            "conditions": { "roundPayout": { "type": "from-spec" } },
            "oneIns": one_ins,
            "goals": goals,
        })
        .to_string(),
    ))
}

fn exactly(mode: usize, rate: f64) -> Value {
    json!({ "mode": mode, "low": rate, "rate": rate, "high": rate })
}

#[test]
fn a_mode_goes_on_with_the_rate_worked_out_by_hand() {
    let bench = laid(&two_stages());
    close(
        number(&bench["landing"]["rates"][0]),
        1.0 - 0.9_f64.powi(10),
    );
    close(
        number(&bench["landing"]["rates"][1]),
        1.0 - 0.8_f64.powi(10),
    );
    assert_eq!(bench["landing"]["oneIns"], json!([100.0, 10.0, 5.0]));
    assert_eq!(
        bench["modes"],
        json!([{ "mode": "st", "chance": 1 }, { "mode": "upper", "chance": 2 }])
    );
}

#[test]
fn a_sum_is_read_without_the_regular_chance_and_a_leftover_queue_is_part_of_its_mode() {
    let bench = laid(&mixed());
    assert_eq!(bench["landing"]["oneIns"], json!([100.0, 2.0, 5.0, 4.0]));
    assert_eq!(bench["modes"], json!([{ "mode": "rush", "chance": 1 }]));
    assert_eq!(
        bench["chances"][3],
        json!([{ "component": "earlyEnd", "entity": "left" }])
    );
    close(
        number(&bench["landing"]["rates"][0]),
        1.0 - 0.49_f64.powi(2) * 0.79,
    );
}

#[test]
fn chances_written_alike_are_one_and_a_rate_that_is_certain_is_told_by_none() {
    let mut spec = two_stages();
    spec["components"]["specialTime"]["upper"]["chance"] = ratio(1, 1000);
    assert_eq!(laid(&spec)["chances"][1].as_array().map(Vec::len), Some(2));
    assert_eq!(laid(&certain())["modes"][0], json!({ "mode": "loop" }));
}

#[test]
fn a_machine_left_as_it_is_comes_to_the_same_with_no_ends() {
    for spec in [two_stages(), mixed(), said(), certain()] {
        let landing = &laid(&spec)["landing"];
        let answer = &moved(&spec, &landing["oneIns"], &json!([]))["value"];
        close(
            number(&answer["landing"]["figures"]["roundChanceOneIn"]),
            number(&landing["figures"]["roundChanceOneIn"]),
        );
        assert_eq!(answer["type"], json!("reached"));
        assert_eq!(answer["written"], json!([]));
    }
}

#[test]
fn a_rate_is_worked_back_to_its_chance_from_far_off() {
    let spec = two_stages();
    let rate = 1.0 - (1.0 - 1.0 / 399.91_f64).powi(10);
    let answer = moved(&spec, &json!([100, 10, 5]), &json!([exactly(0, rate)]));
    assert!((number(&answer["value"]["landing"]["oneIns"][1]) - 399.91).abs() < 1e-2);
    let rate = 1.0 - (1.0 - 1.0 / 3.0 - 0.01_f64).powi(2) * 0.79;
    let answer = moved(&mixed(), &json!([100, 2, 5, 4]), &json!([exactly(0, rate)]));
    close(number(&answer["value"]["landing"]["oneIns"][1]), 3.0);
}

#[test]
fn two_rates_are_met_together() {
    let goals = json!([exactly(0, 0.7), exactly(1, 0.8)]);
    let answer = moved(&two_stages(), &json!([100, 10, 5]), &goals);
    let landing = &answer["value"]["landing"];
    close(number(&landing["rates"][0]), 0.7);
    close(number(&landing["rates"][1]), 0.8);
    let one_in = number(&landing["oneIns"][1]);
    close(1.0 - (1.0 - 1.0 / one_in).powi(10), 0.7);
    assert_eq!(answer["value"]["ends"].as_array().map(Vec::len), Some(4));
}

#[test]
fn a_rate_the_sheet_says_is_taken_as_it_is() {
    let answer = moved(&said(), &json!([100, 1.25]), &json!([exactly(0, 0.75)]));
    close(number(&answer["value"]["landing"]["oneIns"][1]), 1.0 / 0.75);
}

#[test]
fn the_regular_chance_takes_those_written_with_it_along() {
    let answer = moved(&mixed(), &json!([50, 2, 5, 4]), &json!([]));
    close(
        number(&answer["value"]["landing"]["rates"][0]),
        1.0 - 0.48_f64.powi(2) * 0.78,
    );
}

#[test]
fn the_chances_that_moved_are_written_as_a_person_writes_them_and_no_others() {
    let written = |answer: Value| answer["value"]["written"].clone();
    let at = |component: &str, entity: &str, chance: Value| json!({ "place": { "component": component, "entity": entity }, "chance": chance });
    assert_eq!(
        written(moved(&mixed(), &json!([50, 2, 5, 4]), &json!([]))),
        json!([
            at("regularGame", "regular", ratio(1, 5000)),
            at("rapid", "rush", ratio(100, 19231)),
            at("rapid", "left", ratio(100, 45455)),
        ])
    );
    assert_eq!(
        written(moved(&two_stages(), &json!([100, 10, 5.125]), &json!([]))),
        json!([at("specialTime", "upper", ratio(10, 5125))])
    );
    assert_eq!(
        written(moved(
            &said(),
            &json!([100, 1.25]),
            &json!([exactly(0, 0.75)])
        )),
        json!([at(
            "rushing",
            "rush",
            json!({ "type": "percent", "basisPoints": 7500 })
        )])
    );
}

#[test]
fn a_rate_the_leftover_queue_alone_is_above_is_an_answer_not_a_failure() {
    let answer = moved(&mixed(), &json!([100, 2, 5, 4]), &json!([exactly(0, 0.05)]));
    assert_eq!(
        answer,
        json!({ "ok": true, "value": { "type": "unreachable" } })
    );
}

#[test]
fn chances_and_rates_that_are_none_are_refused_by_their_field() {
    let spec = two_stages();
    let refused = |one_ins: Value, goals: Value| moved(&spec, &one_ins, &goals)["error"].clone();
    let field = |name: &str| json!({ "type": "invalid-value", "field": name });
    assert_eq!(refused(json!([100, 0.5, 5]), json!([])), field("oneIns"));
    assert_eq!(refused(json!([100, 10]), json!([])), field("oneIns"));
    let usual = json!([100, 10, 5]);
    assert_eq!(
        refused(usual.clone(), json!([exactly(0, 1.0)])),
        field("goals")
    );
    assert_eq!(
        refused(usual.clone(), json!([exactly(2, 0.5)])),
        field("goals")
    );
    assert_eq!(
        refused(usual, json!([exactly(0, 0.5), exactly(0, 0.6)])),
        field("goals")
    );
}

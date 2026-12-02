use engine_core::tm::{HeadStart, Tm, TmAction, TmMove, TmTransition};
use engine_core::tm_api;
use engine_core::tm_simulate::{
    MAX_TM_CELLS, MAX_TM_MANY, MAX_TM_STEPS, TmBudget, TmOutcome, TmStopReason, simulate_tm,
};
use engine_core::{Alphabet, Param, StateId, SymbolId};
use proptest::prelude::*;
use serde_json::Value;
use std::collections::BTreeMap;

const MACHINE_A: &str = r#"{
  "schemaVersion": 1,
  "kind": "tm",
  "tapes": 1,
  "headStart": "blankBefore",
  "inputAlphabet": ["a", "b"],
  "tapeAlphabet": ["a", "b"],
  "states": [0, 1, 2, 3],
  "start": 0,
  "halting": [3],
  "rejecting": [],
  "transitions": [
    {"from": 0, "to": 1, "actions": [{"read": null, "write": null, "move": "R"}]},
    {"from": 1, "to": 1, "actions": [{"read": "a", "write": "b", "move": "R"}]},
    {"from": 1, "to": 1, "actions": [{"read": "b", "write": "b", "move": "R"}]},
    {"from": 1, "to": 2, "actions": [{"read": null, "write": null, "move": "L"}]},
    {"from": 2, "to": 2, "actions": [{"read": "b", "write": "b", "move": "L"}]},
    {"from": 2, "to": 3, "actions": [{"read": null, "write": null, "move": "S"}]}
  ]
}"#;

const SAME_FIRST_LAST: &str = r#"{
  "schemaVersion": 1,
  "kind": "tm",
  "tapes": 1,
  "headStart": "blankBefore",
  "inputAlphabet": ["a", "b"],
  "tapeAlphabet": ["a", "b"],
  "states": [0, 1, 2, 3, 4, 5, 6, 7],
  "start": 0,
  "halting": [6, 7],
  "rejecting": [7],
  "transitions": [
    {"from": 0, "to": 1, "actions": [{"read": null, "write": null, "move": "R"}]},
    {"from": 1, "to": 2, "actions": [{"read": "a", "write": "a", "move": "R"}]},
    {"from": 1, "to": 4, "actions": [{"read": "b", "write": "b", "move": "R"}]},
    {"from": 1, "to": 6, "actions": [{"read": null, "write": null, "move": "S"}]},
    {"from": 2, "to": 2, "actions": [{"read": "a", "write": "a", "move": "R"}]},
    {"from": 2, "to": 3, "actions": [{"read": "b", "write": "b", "move": "R"}]},
    {"from": 2, "to": 6, "actions": [{"read": null, "write": null, "move": "S"}]},
    {"from": 3, "to": 2, "actions": [{"read": "a", "write": "a", "move": "R"}]},
    {"from": 3, "to": 3, "actions": [{"read": "b", "write": "b", "move": "R"}]},
    {"from": 3, "to": 7, "actions": [{"read": null, "write": null, "move": "S"}]},
    {"from": 4, "to": 4, "actions": [{"read": "b", "write": "b", "move": "R"}]},
    {"from": 4, "to": 5, "actions": [{"read": "a", "write": "a", "move": "R"}]},
    {"from": 4, "to": 6, "actions": [{"read": null, "write": null, "move": "S"}]},
    {"from": 5, "to": 4, "actions": [{"read": "b", "write": "b", "move": "R"}]},
    {"from": 5, "to": 5, "actions": [{"read": "a", "write": "a", "move": "R"}]},
    {"from": 5, "to": 7, "actions": [{"read": null, "write": null, "move": "S"}]}
  ]
}"#;

const ADD_ONE: &str = r#"{
  "schemaVersion": 1,
  "kind": "tm",
  "tapes": 1,
  "headStart": "blankBefore",
  "inputAlphabet": ["1"],
  "tapeAlphabet": ["1"],
  "states": [0, 1, 2, 3],
  "start": 0,
  "halting": [3],
  "rejecting": [],
  "transitions": [
    {"from": 0, "to": 1, "actions": [{"read": null, "write": null, "move": "R"}]},
    {"from": 1, "to": 1, "actions": [{"read": "1", "write": "1", "move": "R"}]},
    {"from": 1, "to": 2, "actions": [{"read": null, "write": "1", "move": "L"}]},
    {"from": 2, "to": 2, "actions": [{"read": "1", "write": "1", "move": "L"}]},
    {"from": 2, "to": 3, "actions": [{"read": null, "write": null, "move": "S"}]}
  ]
}"#;

#[test]
fn machine_a_on_ab_and_empty() {
    let tm = Tm::from_json(MACHINE_A).unwrap();

    let syms = tm.input.tokenize("ab").unwrap();
    let report = simulate_tm(&tm, &syms, TmBudget::default()).unwrap();
    assert_eq!(report.outcome, TmOutcome::Accepted);
    assert_eq!(report.reason, None);
    assert_eq!(report.state, StateId(3));
    assert_eq!(report.trace.len(), 7);
    assert_eq!(report.tapes[0].head, -1);
    assert_eq!(report.output, vec!["b", "b"]);
    assert!(report.clean);
    assert_eq!(report.message.key, "tm.sim.accepted");
    assert!(report.trace.iter().all(|s| s.message.key == "tm.sim.step"));

    let empty_report = simulate_tm(&tm, &[], TmBudget::default()).unwrap();
    assert_eq!(empty_report.outcome, TmOutcome::Accepted);
    assert_eq!(empty_report.trace.len(), 3);
    assert_eq!(empty_report.tapes[0].head, -1);
    assert!(empty_report.output.is_empty());
    assert!(empty_report.clean);
}

#[test]
fn recognizer_and_unary_add_one() {
    let rec = Tm::from_json(SAME_FIRST_LAST).unwrap();
    for w in ["", "a", "aba", "bab"] {
        let syms = rec.input.tokenize(w).unwrap();
        let r = simulate_tm(&rec, &syms, TmBudget::default()).unwrap();
        assert_eq!(r.outcome, TmOutcome::Accepted, "w={w}");
        assert_eq!(r.message.key, "tm.sim.accepted");
    }
    for w in ["ab", "abb", "baa"] {
        let syms = rec.input.tokenize(w).unwrap();
        let r = simulate_tm(&rec, &syms, TmBudget::default()).unwrap();
        assert_eq!(r.outcome, TmOutcome::Rejected, "w={w}");
        assert_eq!(r.message.key, "tm.sim.rejected");
    }

    let add = Tm::from_json(ADD_ONE).unwrap();
    let r11 = simulate_tm(
        &add,
        &add.input.tokenize("11").unwrap(),
        TmBudget::default(),
    )
    .unwrap();
    assert_eq!(r11.outcome, TmOutcome::Accepted);
    assert_eq!(r11.trace.len(), 7);
    assert_eq!(r11.output, vec!["1", "1", "1"]);
    assert!(r11.clean);

    let r0 = simulate_tm(&add, &[], TmBudget::default()).unwrap();
    assert_eq!(r0.outcome, TmOutcome::Accepted);
    assert_eq!(r0.output, vec!["1"]);
    assert!(r0.clean);
}

#[test]
fn halting_start_state_halts_in_zero_steps_and_crash_reports_state() {
    let immediate = Tm::new(
        1,
        HeadStart::FirstSymbol,
        Alphabet::default(),
        Alphabet::default(),
        vec![StateId(0)],
        Some(StateId(0)),
        vec![StateId(0)],
        vec![],
        vec![],
    )
    .unwrap();
    let r = simulate_tm(
        &immediate,
        &[],
        TmBudget {
            max_steps: 0,
            max_cells: 10,
        },
    )
    .unwrap();
    assert_eq!(r.outcome, TmOutcome::Accepted);
    assert_eq!(r.trace.len(), 0);

    let crasher = Tm::new(
        1,
        HeadStart::FirstSymbol,
        Alphabet::new(vec!["a".into()]).unwrap(),
        Alphabet::new(vec!["a".into()]).unwrap(),
        vec![StateId(0), StateId(1)],
        Some(StateId(0)),
        vec![StateId(1)],
        vec![],
        vec![],
    )
    .unwrap();
    let r = simulate_tm(&crasher, &[SymbolId(0)], TmBudget::default()).unwrap();
    assert_eq!(r.outcome, TmOutcome::Crashed);
    assert_eq!(r.state, StateId(0));
    assert_eq!(r.message.key, "tm.sim.crashed");
    assert_eq!(r.message.params.get("state"), Some(&Param::Int(0)));
}

#[test]
fn validation_error_stops_simulation_with_that_error() {
    let no_start = Tm::new(
        1,
        HeadStart::BlankBefore,
        Alphabet::default(),
        Alphabet::default(),
        vec![StateId(0)],
        None,
        vec![StateId(0)],
        vec![],
        vec![],
    )
    .unwrap();
    let err = simulate_tm(&no_start, &[], TmBudget::default()).unwrap_err();
    assert_eq!(err.key, "tm.no_start_state");
}

#[test]
fn budgets_boundaries_and_clamping() {
    let tm = Tm::from_json(MACHINE_A).unwrap();
    let ab = tm.input.tokenize("ab").unwrap();

    // Machine A on "ab" takes exactly 7 steps:
    // 6 (one below): stopped max_steps
    let r6 = simulate_tm(
        &tm,
        &ab,
        TmBudget {
            max_steps: 6,
            max_cells: 100,
        },
    )
    .unwrap();
    assert_eq!(r6.outcome, TmOutcome::Stopped);
    assert_eq!(r6.reason, Some(TmStopReason::MaxSteps));
    assert_eq!(r6.trace.len(), 6);
    assert_eq!(r6.message.key, "tm.sim.max_steps");

    // 7 (at): accepted! (A run that halts on exactly maxSteps steps is not stopped.)
    let r7 = simulate_tm(
        &tm,
        &ab,
        TmBudget {
            max_steps: 7,
            max_cells: 100,
        },
    )
    .unwrap();
    assert_eq!(r7.outcome, TmOutcome::Accepted);
    assert_eq!(r7.trace.len(), 7);

    // 8 (one above): accepted!
    let r8 = simulate_tm(
        &tm,
        &ab,
        TmBudget {
            max_steps: 8,
            max_cells: 100,
        },
    )
    .unwrap();
    assert_eq!(r8.outcome, TmOutcome::Accepted);

    // maxCells on Machine A with "ab": head visits -1, 0, 1, 2 (width 4).
    // 3 (one below): stops BEFORE moving to cell 2!
    let c3 = simulate_tm(
        &tm,
        &ab,
        TmBudget {
            max_steps: 100,
            max_cells: 3,
        },
    )
    .unwrap();
    assert_eq!(c3.outcome, TmOutcome::Stopped);
    assert_eq!(c3.reason, Some(TmStopReason::MaxCells));
    assert_eq!(c3.tapes[0].head, 1);
    assert_eq!(c3.message.key, "tm.sim.max_cells");

    // 4 (at): accepted!
    let c4 = simulate_tm(
        &tm,
        &ab,
        TmBudget {
            max_steps: 100,
            max_cells: 4,
        },
    )
    .unwrap();
    assert_eq!(c4.outcome, TmOutcome::Accepted);

    // 5 (one above): accepted!
    let c5 = simulate_tm(
        &tm,
        &ab,
        TmBudget {
            max_steps: 100,
            max_cells: 5,
        },
    )
    .unwrap();
    assert_eq!(c5.outcome, TmOutcome::Accepted);

    // Input length vs maxCells: refused BEFORE building tape when input.len() > max_cells
    let too_long_input = simulate_tm(
        &tm,
        &ab,
        TmBudget {
            max_steps: 100,
            max_cells: 1,
        },
    );
    assert_eq!(too_long_input.unwrap_err().key, "machine.limit_exceeded");
    assert!(
        simulate_tm(
            &tm,
            &ab,
            TmBudget {
                max_steps: 100,
                max_cells: 2
            }
        )
        .is_ok()
    );

    // Clamping: requesting more than 20_000 steps clamps to 20_000; > 10_000 cells clamps to 10_000
    let looper = Tm::new(
        1,
        HeadStart::FirstSymbol,
        Alphabet::default(),
        Alphabet::default(),
        vec![StateId(0)],
        Some(StateId(0)),
        vec![],
        vec![],
        vec![TmTransition {
            from: StateId(0),
            to: StateId(0),
            actions: vec![TmAction {
                read: None,
                write: None,
                dir: TmMove::S,
            }],
        }],
    )
    .unwrap();
    let clamped = simulate_tm(
        &looper,
        &[],
        TmBudget {
            max_steps: MAX_TM_STEPS + 5_000,
            max_cells: MAX_TM_CELLS + 5_000,
        },
    )
    .unwrap();
    assert_eq!(clamped.outcome, TmOutcome::Stopped);
    assert_eq!(clamped.reason, Some(TmStopReason::MaxSteps));
    assert_eq!(clamped.trace.len(), MAX_TM_STEPS);
    assert_eq!(
        clamped.message.params.get("limit"),
        Some(&Param::Int(MAX_TM_STEPS as i64))
    );

    // Unknown budget field rejected via API
    let bad_budget: Value = serde_json::from_str(&tm_api::simulate_tm(
        MACHINE_A,
        "ab",
        Some(r#"{"bogus":1}"#),
    ))
    .unwrap();
    assert_eq!(bad_budget["ok"], false);
    assert_eq!(bad_budget["error"]["key"], "api.invalid_budget");
}

#[test]
fn simulate_tm_many_limits_and_shared_steps() {
    // 100 strings ok, 101 refused
    let hundred = serde_json::to_string(&vec!["a"; MAX_TM_MANY]).unwrap();
    let res100: Value =
        serde_json::from_str(&tm_api::simulate_tm_many(MACHINE_A, &hundred, None)).unwrap();
    assert_eq!(res100["ok"], true);
    assert_eq!(res100["value"].as_array().unwrap().len(), MAX_TM_MANY);

    let one_over = serde_json::to_string(&vec!["a"; MAX_TM_MANY + 1]).unwrap();
    let res101: Value =
        serde_json::from_str(&tm_api::simulate_tm_many(MACHINE_A, &one_over, None)).unwrap();
    assert_eq!(res101["ok"], false);
    assert_eq!(res101["error"]["key"], "machine.limit_exceeded");

    // Shared 100,000-step total: 6 strings on a looper with maxSteps 20,000 ->
    // first 5 spend 20,000 each = 100,000, 6th stops immediately with max_steps.
    let looper = r#"{
      "schemaVersion": 1, "kind": "tm", "tapes": 1, "headStart": "firstSymbol",
      "inputAlphabet": ["a"], "tapeAlphabet": ["a"],
      "states": [0], "start": 0, "halting": [], "rejecting": [],
      "transitions": [{"from": 0, "to": 0, "actions": [{"read": null, "write": null, "move": "S"}]}]
    }"#;
    let six = serde_json::to_string(&vec![""; 6]).unwrap();
    let ans: Value = serde_json::from_str(&tm_api::simulate_tm_many(
        looper,
        &six,
        Some(r#"{"maxSteps":20000}"#),
    ))
    .unwrap();
    assert_eq!(ans["ok"], true);
    let items = ans["value"].as_array().unwrap();
    assert_eq!(items.len(), 6);
    for item in items {
        assert_eq!(item["result"], "stopped");
        assert_eq!(item["reason"], "max_steps");
    }

    // Mixed outcomes: accepted, rejected, refused (unknown symbol)
    let mix: Value = serde_json::from_str(&tm_api::simulate_tm_many(
        SAME_FIRST_LAST,
        r#"["aba","ab","c"]"#,
        None,
    ))
    .unwrap();
    assert_eq!(mix["ok"], true);
    let items = mix["value"].as_array().unwrap();
    assert_eq!(items[0]["result"], "accepted");
    assert_eq!(items[1]["result"], "rejected");
    assert_eq!(items[2]["result"], "refused");
    assert_eq!(items[2]["error"]["key"], "input.unknown_symbol");
}

#[test]
fn output_and_clean_semantics() {
    // Non-clean: tape has "a ❑ b" and head ends at 0 ('a') -> output ["a"], clean = false
    let tm = Tm::new(
        1,
        HeadStart::FirstSymbol,
        Alphabet::new(vec!["a".into(), "b".into()]).unwrap(),
        Alphabet::new(vec!["a".into(), "b".into()]).unwrap(),
        vec![StateId(0), StateId(1), StateId(2)],
        Some(StateId(0)),
        vec![StateId(2)],
        vec![],
        vec![
            TmTransition {
                from: StateId(0),
                to: StateId(1),
                actions: vec![TmAction {
                    read: Some(SymbolId(0)),
                    write: Some(SymbolId(0)),
                    dir: TmMove::R,
                }],
            },
            TmTransition {
                from: StateId(1),
                to: StateId(2),
                actions: vec![TmAction {
                    read: Some(SymbolId(1)),
                    write: None,
                    dir: TmMove::L,
                }],
            },
        ],
    )
    .unwrap();
    // On "aba": cell 0='a', 1='b'->blank, 2='a'; head back at 0 -> output ["a"], cell 2 has 'a' -> clean = false
    let r = simulate_tm(&tm, &tm.input.tokenize("aba").unwrap(), TmBudget::default()).unwrap();
    assert_eq!(r.outcome, TmOutcome::Accepted);
    assert_eq!(r.output, vec!["a"]);
    assert!(!r.clean);

    // Multi-char symbols (space-separated tokenization)
    let multi = Tm::from_json(r#"{
      "schemaVersion": 1, "kind": "tm", "tapes": 1, "headStart": "firstSymbol",
      "inputAlphabet": ["s0", "s1"], "tapeAlphabet": ["s0", "s1", "done"],
      "states": [0, 1], "start": 0, "halting": [1], "rejecting": [],
      "transitions": [{"from": 0, "to": 1, "actions": [{"read": "s0", "write": "done", "move": "S"}]}]
    }"#).unwrap();
    let syms = multi.input.tokenize("s0 s1").unwrap();
    let rm = simulate_tm(&multi, &syms, TmBudget::default()).unwrap();
    assert_eq!(rm.outcome, TmOutcome::Accepted);
    assert_eq!(rm.input, vec!["s0", "s1"]);
    assert_eq!(rm.output, vec!["done", "s1"]);
    assert!(rm.clean);
}

#[test]
fn max_cells_clamping_and_input_byte_limit() {
    // Moving right forever with maxCells > 10_000 clamps to 10_000
    let walker = Tm::new(
        1,
        HeadStart::FirstSymbol,
        Alphabet::default(),
        Alphabet::default(),
        vec![StateId(0)],
        Some(StateId(0)),
        vec![],
        vec![],
        vec![TmTransition {
            from: StateId(0),
            to: StateId(0),
            actions: vec![TmAction {
                read: None,
                write: None,
                dir: TmMove::R,
            }],
        }],
    )
    .unwrap();
    let r = simulate_tm(
        &walker,
        &[],
        TmBudget {
            max_steps: MAX_TM_STEPS,
            max_cells: MAX_TM_CELLS + 5_000,
        },
    )
    .unwrap();
    assert_eq!(r.outcome, TmOutcome::Stopped);
    assert_eq!(r.reason, Some(TmStopReason::MaxCells));
    assert_eq!(r.trace.len(), MAX_TM_CELLS - 1);
    assert_eq!(
        r.message.params.get("limit"),
        Some(&Param::Int(MAX_TM_CELLS as i64))
    );

    // MAX_INPUT_BYTES + 1 refused in API
    let over_bytes = "a".repeat(engine_core::api::MAX_INPUT_BYTES + 1);
    let ans: Value =
        serde_json::from_str(&tm_api::simulate_tm(MACHINE_A, &over_bytes, None)).unwrap();
    assert_eq!(ans["ok"], false);
    assert_eq!(ans["error"]["key"], "machine.limit_exceeded");
}

/// The two-tape copy machine of TM-M3: it copies the input from tape 1 to tape 2.
const COPY: &str = r#"{"schemaVersion":1,"kind":"tm","tapes":2,"headStart":"blankBefore","inputAlphabet":["a","b"],"tapeAlphabet":["a","b"],"states":[0,1,2],"start":0,"halting":[2],"rejecting":[],"transitions":[
{"from":0,"to":1,"actions":[{"read":null,"write":null,"move":"R"},{"read":null,"write":null,"move":"S"}]},
{"from":1,"to":1,"actions":[{"read":"a","write":"a","move":"R"},{"read":null,"write":"a","move":"R"}]},
{"from":1,"to":1,"actions":[{"read":"b","write":"b","move":"R"},{"read":null,"write":"b","move":"R"}]},
{"from":1,"to":2,"actions":[{"read":null,"write":null,"move":"S"},{"read":null,"write":null,"move":"S"}]}]}"#;

#[test]
fn the_copy_machine_leaves_the_input_on_the_second_tape() {
    let tm = Tm::from_json(COPY).unwrap();
    let input = tm.input.tokenize("ab").unwrap();
    let report = simulate_tm(&tm, &input, TmBudget::default()).unwrap();
    assert_eq!(report.outcome, TmOutcome::Accepted);
    assert_eq!(report.trace.len(), 4);
    assert!(!report.clean);
    let a = Some("a".to_owned());
    let b = Some("b".to_owned());
    assert_eq!(report.tapes.len(), 2);
    assert_eq!(report.tapes[1].cells, vec![a, b, None]);
    assert_eq!((report.tapes[1].start, report.tapes[1].head), (0, 2));

    // `maxCells` is the width of one tape: tape 1 spans -1..=2, tape 2 spans 0..=2.
    let budget = |max_cells| TmBudget {
        max_steps: 100,
        max_cells,
    };
    assert_eq!(
        simulate_tm(&tm, &input, budget(4)).unwrap().outcome,
        TmOutcome::Accepted
    );
    let narrow = simulate_tm(&tm, &input, budget(3)).unwrap();
    assert_eq!(narrow.reason, Some(TmStopReason::MaxCells));
}

fn arb_tm_and_input() -> impl Strategy<Value = (Tm, Vec<SymbolId>)> {
    (
        prop_oneof![Just(HeadStart::BlankBefore), Just(HeadStart::FirstSymbol)],
        1usize..=5,
        2usize..=5,
        prop::collection::vec(
            (
                0u32..5,
                0u32..5,
                prop::collection::vec((0usize..3, 0usize..3, 0u8..3), 5),
            ),
            0..40,
        ),
        prop::collection::vec(0u16..2, 0..6),
    )
        .prop_map(|(head_start, tapes, n_states, raw_edges, input)| {
            let input_alpha = Alphabet::new(vec!["a".into(), "b".into()]).unwrap();
            let tape_alpha = Alphabet::new(vec!["a".into(), "b".into()]).unwrap();
            let states: Vec<StateId> = (0..n_states as u32).map(StateId).collect();
            let halting = vec![StateId((n_states - 1) as u32)];
            let symbol = |n: usize| n.checked_sub(1).map(|i| SymbolId(i as u16));
            // Build deterministic transitions (at most one per (from, reads), none from halting)
            let mut used = std::collections::HashSet::new();
            let mut transitions = Vec::new();
            for (f, t, raw) in raw_edges {
                let from = StateId(f % (n_states as u32));
                if halting.contains(&from) {
                    continue;
                }
                let to = StateId(t % (n_states as u32));
                let actions: Vec<TmAction> = raw
                    .into_iter()
                    .take(tapes)
                    .map(|(r, w, m)| TmAction {
                        read: symbol(r),
                        write: symbol(w),
                        dir: match m {
                            0 => TmMove::L,
                            1 => TmMove::R,
                            _ => TmMove::S,
                        },
                    })
                    .collect();
                let reads: Vec<_> = actions.iter().map(|a| a.read).collect();
                if !used.insert((from, reads)) {
                    continue;
                }
                transitions.push(TmTransition { from, to, actions });
            }
            let tm = Tm::new(
                tapes,
                head_start,
                input_alpha,
                tape_alpha,
                states,
                Some(StateId(0)),
                halting,
                vec![],
                transitions,
            )
            .unwrap();
            let syms = input.into_iter().map(SymbolId).collect();
            (tm, syms)
        })
}

proptest! {
    #[test]
    fn replaying_trace_equals_final_tapes((tm, input) in arb_tm_and_input()) {
        let report = simulate_tm(&tm, &input, TmBudget { max_steps: 100, max_cells: 50 }).unwrap();
        // Independently replay the trace on fresh BTreeMap tapes
        let mut cells: Vec<BTreeMap<i64, String>> = vec![BTreeMap::new(); tm.tapes];
        for (i, &sym) in input.iter().enumerate() {
            cells[0].insert(i as i64, tm.input.name(sym).unwrap().to_owned());
        }
        let mut heads = vec![0i64; tm.tapes];
        if tm.head_start == HeadStart::BlankBefore {
            heads[0] = -1;
        }
        let mut state = tm.start.unwrap();
        for step in &report.trace {
            let t = &tm.transitions[step.transition];
            prop_assert_eq!(t.from, state);
            prop_assert_eq!(step.tapes.len(), tm.tapes);
            for (i, ts) in step.tapes.iter().enumerate() {
                let expected = t.actions[i].read.map(|s| tm.tape.name(s).unwrap().to_owned());
                prop_assert_eq!(cells[i].get(&heads[i]).cloned(), expected);
                match &ts.written {
                    Some(w) => { cells[i].insert(heads[i], w.clone()); }
                    None => { cells[i].remove(&heads[i]); }
                }
                heads[i] = ts.head;
            }
            state = step.state;
        }
        prop_assert_eq!(state, report.state);
        prop_assert_eq!(report.tapes.len(), tm.tapes);
        for (i, snap) in report.tapes.iter().enumerate() {
            let head = heads[i];
            prop_assert_eq!(head, snap.head);
            let min_idx = cells[i].keys().next().copied().map_or(head, |k| k.min(head));
            let max_idx = cells[i].keys().next_back().copied().map_or(head, |k| k.max(head));
            prop_assert_eq!(snap.start, min_idx);
            let expected: Vec<Option<String>> =
                (min_idx..=max_idx).map(|c| cells[i].get(&c).cloned()).collect();
            prop_assert_eq!(&snap.cells, &expected);
        }
    }
}

use engine_core::tm::{HeadStart, Tm, TmAction, TmMove, TmTransition, validate_tm};
use engine_core::tm_api;
use engine_core::{
    Alphabet, MAX_ISSUES, MAX_JSON_BYTES, MAX_STATES, MAX_SYMBOL_CHARS, MAX_SYMBOLS,
    MAX_TRANSITIONS, Param, Severity, StateId, SymbolId,
};
use proptest::prelude::*;
use serde_json::Value;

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

fn parse_err_key(json: &str) -> String {
    Tm::from_json(json).unwrap_err().key.to_string()
}

#[test]
fn canonical_round_trip_and_sorting() {
    let unsorted = r#"{
      "schemaVersion": 1,
      "kind": "tm",
      "tapes": 1,
      "headStart": "blankBefore",
      "inputAlphabet": ["b", "a"],
      "tapeAlphabet": ["b", "a", "X"],
      "states": [5, 1, 3],
      "start": 1,
      "halting": [5, 3],
      "rejecting": [5],
      "transitions": [
        {"from": 1, "to": 5, "actions": [{"read": "a", "write": "a", "move": "S"}]},
        {"from": 1, "to": 3, "actions": [{"read": "a", "write": "a", "move": "R"}]},
        {"from": 1, "to": 3, "actions": [{"read": "a", "write": "a", "move": "L"}]},
        {"from": 1, "to": 1, "actions": [{"read": "b", "write": "X", "move": "R"}]},
        {"from": 1, "to": 1, "actions": [{"read": null, "write": "a", "move": "R"}]},
        {"from": 1, "to": 1, "actions": [{"read": null, "write": null, "move": "S"}]}
      ]
    }"#;

    let tm = Tm::from_json(unsorted).expect("valid tm");
    let canonical = tm.to_json();
    let again = Tm::from_json(&canonical).expect("round-trip");
    assert_eq!(tm, again);
    assert_eq!(canonical, again.to_json());

    // Alphabets stay as given; states/halting/rejecting sorted ascending.
    assert_eq!(tm.input.names(), &["b", "a"]);
    assert_eq!(tm.tape.names(), &["b", "a", "X"]);
    assert_eq!(tm.states, vec![StateId(1), StateId(3), StateId(5)]);
    assert_eq!(tm.halting, vec![StateId(3), StateId(5)]);
    assert_eq!(tm.rejecting, vec![StateId(5)]);

    // Transitions sorted by (from, reads, writes, moves, to), blank first, tapeAlphabet index, L < R < S.
    let v: Value = serde_json::from_str(&canonical).unwrap();
    let ts = v["transitions"].as_array().unwrap();
    assert_eq!(ts[0]["actions"][0]["read"], Value::Null);
    assert_eq!(ts[0]["actions"][0]["write"], Value::Null);
    assert_eq!(ts[1]["actions"][0]["read"], Value::Null);
    assert_eq!(ts[1]["actions"][0]["write"], "a");
    // "b" has tapeAlphabet index 0, "a" has index 1 -> "b" before "a"
    assert_eq!(ts[2]["actions"][0]["read"], "b");
    assert_eq!(ts[3]["actions"][0]["read"], "a");
    assert_eq!(ts[3]["actions"][0]["move"], "L");
    assert_eq!(ts[4]["actions"][0]["move"], "R");
    assert_eq!(ts[5]["actions"][0]["move"], "S");
}

#[test]
fn refusal_keys_all_covered() {
    // machine.json_invalid
    assert_eq!(parse_err_key("{"), "machine.json_invalid");

    // machine.unsupported_schema_version checked BEFORE unknown fields/structure
    let v2 = r#"{"schemaVersion":2,"extraField":true}"#;
    let err = Tm::from_json(v2).unwrap_err();
    assert_eq!(err.key, "machine.unsupported_schema_version");

    // missing schemaVersion -> machine.invalid_structure
    assert_eq!(parse_err_key("{}"), "machine.invalid_structure");

    // unknown field refused -> machine.invalid_structure
    let unknown_field = r#"{"schemaVersion":1,"kind":"tm","tapes":1,"headStart":"blankBefore","inputAlphabet":[],"tapeAlphabet":[],"states":[],"start":null,"halting":[],"rejecting":[],"transitions":[],"extra":1}"#;
    assert_eq!(parse_err_key(unknown_field), "machine.invalid_structure");

    // missing required start field -> machine.invalid_structure
    let missing_start = r#"{"schemaVersion":1,"kind":"tm","tapes":1,"headStart":"blankBefore","inputAlphabet":[],"tapeAlphabet":[],"states":[],"halting":[],"rejecting":[],"transitions":[]}"#;
    assert_eq!(parse_err_key(missing_start), "machine.invalid_structure");

    // wrong kind -> machine.invalid_structure
    let wrong_kind = r#"{"schemaVersion":1,"kind":"dfsm","tapes":1,"headStart":"blankBefore","inputAlphabet":[],"tapeAlphabet":[],"states":[],"start":null,"halting":[],"rejecting":[],"transitions":[]}"#;
    assert_eq!(parse_err_key(wrong_kind), "machine.invalid_structure");

    // tm.unsupported_tapes (0 and 6)
    for tapes in [0, 6, 100] {
        let j = format!(
            r#"{{"schemaVersion":1,"kind":"tm","tapes":{tapes},"headStart":"blankBefore","inputAlphabet":[],"tapeAlphabet":[],"states":[],"start":null,"halting":[],"rejecting":[],"transitions":[]}}"#
        );
        let e = Tm::from_json(&j).unwrap_err();
        assert_eq!(e.key, "tm.unsupported_tapes");
        assert_eq!(e.params.get("tapes"), Some(&Param::Int(tapes)));
    }

    // tm.reserved_symbol ("❑") in tapeAlphabet or inputAlphabet
    let reserved_tape = r#"{"schemaVersion":1,"kind":"tm","tapes":1,"headStart":"blankBefore","inputAlphabet":[],"tapeAlphabet":["❑"],"states":[],"start":null,"halting":[],"rejecting":[],"transitions":[]}"#;
    let e = Tm::from_json(reserved_tape).unwrap_err();
    assert_eq!(e.key, "tm.reserved_symbol");
    assert_eq!(e.params.get("symbol"), Some(&Param::Text("❑".into())));

    let reserved_in = r#"{"schemaVersion":1,"kind":"tm","tapes":1,"headStart":"blankBefore","inputAlphabet":["❑"],"tapeAlphabet":["a"],"states":[],"start":null,"halting":[],"rejecting":[],"transitions":[]}"#;
    assert_eq!(parse_err_key(reserved_in), "tm.reserved_symbol");

    // tm.input_symbol_not_in_tape
    let not_in_tape = r#"{"schemaVersion":1,"kind":"tm","tapes":1,"headStart":"blankBefore","inputAlphabet":["a","z"],"tapeAlphabet":["a"],"states":[],"start":null,"halting":[],"rejecting":[],"transitions":[]}"#;
    let e = Tm::from_json(not_in_tape).unwrap_err();
    assert_eq!(e.key, "tm.input_symbol_not_in_tape");
    assert_eq!(e.params.get("symbol"), Some(&Param::Text("z".into())));

    // tm.unknown_tape_symbol (read and write)
    let bad_read = r#"{"schemaVersion":1,"kind":"tm","tapes":1,"headStart":"blankBefore","inputAlphabet":["a"],"tapeAlphabet":["a"],"states":[0],"start":0,"halting":[],"rejecting":[],"transitions":[{"from":0,"to":0,"actions":[{"read":"x","write":null,"move":"S"}]}]}"#;
    let e = Tm::from_json(bad_read).unwrap_err();
    assert_eq!(e.key, "tm.unknown_tape_symbol");
    assert_eq!(e.params.get("symbol"), Some(&Param::Text("x".into())));

    let bad_write = r#"{"schemaVersion":1,"kind":"tm","tapes":1,"headStart":"blankBefore","inputAlphabet":["a"],"tapeAlphabet":["a"],"states":[0],"start":0,"halting":[],"rejecting":[],"transitions":[{"from":0,"to":0,"actions":[{"read":null,"write":"y","move":"S"}]}]}"#;
    let e = Tm::from_json(bad_write).unwrap_err();
    assert_eq!(e.key, "tm.unknown_tape_symbol");
    assert_eq!(e.params.get("symbol"), Some(&Param::Text("y".into())));

    // tm.rejecting_not_halting
    let bad_rej = r#"{"schemaVersion":1,"kind":"tm","tapes":1,"headStart":"blankBefore","inputAlphabet":[],"tapeAlphabet":[],"states":[0,1],"start":0,"halting":[],"rejecting":[1],"transitions":[]}"#;
    let e = Tm::from_json(bad_rej).unwrap_err();
    assert_eq!(e.key, "tm.rejecting_not_halting");
    assert_eq!(e.params.get("state"), Some(&Param::Int(1)));

    // tm.wrong_action_count (0 actions and 2 actions for 1-tape TM)
    for actions in [
        "[]",
        r#"[{"read":null,"write":null,"move":"S"},{"read":null,"write":null,"move":"S"}]"#,
    ] {
        let j = format!(
            r#"{{"schemaVersion":1,"kind":"tm","tapes":1,"headStart":"blankBefore","inputAlphabet":[],"tapeAlphabet":[],"states":[0,1],"start":0,"halting":[1],"rejecting":[],"transitions":[{{"from":0,"to":1,"actions":{actions}}}]}}"#
        );
        let e = Tm::from_json(&j).unwrap_err();
        assert_eq!(e.key, "tm.wrong_action_count");
        assert_eq!(e.params.get("from"), Some(&Param::Int(0)));
        assert_eq!(e.params.get("to"), Some(&Param::Int(1)));
    }

    // machine.duplicate_state and machine.unknown_state
    let dup_state = r#"{"schemaVersion":1,"kind":"tm","tapes":1,"headStart":"blankBefore","inputAlphabet":[],"tapeAlphabet":[],"states":[0,0],"start":0,"halting":[],"rejecting":[],"transitions":[]}"#;
    assert_eq!(parse_err_key(dup_state), "machine.duplicate_state");

    let unknown_start = r#"{"schemaVersion":1,"kind":"tm","tapes":1,"headStart":"blankBefore","inputAlphabet":[],"tapeAlphabet":[],"states":[0],"start":9,"halting":[],"rejecting":[],"transitions":[]}"#;
    assert_eq!(parse_err_key(unknown_start), "machine.unknown_state");

    let unknown_halting = r#"{"schemaVersion":1,"kind":"tm","tapes":1,"headStart":"blankBefore","inputAlphabet":[],"tapeAlphabet":[],"states":[0],"start":0,"halting":[9],"rejecting":[],"transitions":[]}"#;
    assert_eq!(parse_err_key(unknown_halting), "machine.unknown_state");
}

#[test]
fn limits_at_boundary_values() {
    // MAX_JSON_BYTES: at and one above
    let base = r#"{"schemaVersion":1,"kind":"tm","tapes":1,"headStart":"blankBefore","inputAlphabet":[],"tapeAlphabet":[],"states":[],"start":null,"halting":[],"rejecting":[],"transitions":[]}"#;
    let exact = format!("{}{}", base, " ".repeat(MAX_JSON_BYTES - base.len()));
    assert_eq!(exact.len(), MAX_JSON_BYTES);
    assert!(Tm::from_json(&exact).is_ok());
    let over = format!("{exact} ");
    assert_eq!(over.len(), MAX_JSON_BYTES + 1);
    assert_eq!(
        Tm::from_json(&over).unwrap_err().key,
        "machine.limit_exceeded"
    );

    // MAX_STATES: one below, at, one above
    for (n, ok) in [
        (MAX_STATES - 1, true),
        (MAX_STATES, true),
        (MAX_STATES + 1, false),
    ] {
        let states: Vec<StateId> = (0..n as u32).map(StateId).collect();
        let res = Tm::new(
            1,
            HeadStart::BlankBefore,
            Alphabet::default(),
            Alphabet::default(),
            states,
            None,
            vec![],
            vec![],
            vec![],
        );
        assert_eq!(res.is_ok(), ok, "states={n}");
        if !ok {
            assert_eq!(res.unwrap_err().key, "machine.limit_exceeded");
        }
    }

    // MAX_SYMBOLS: one below, at, one above
    for (n, ok) in [
        (MAX_SYMBOLS - 1, true),
        (MAX_SYMBOLS, true),
        (MAX_SYMBOLS + 1, false),
    ] {
        let syms: Vec<String> = (0..n).map(|i| format!("s{i}")).collect();
        let j = serde_json::json!({
            "schemaVersion": 1,
            "kind": "tm",
            "tapes": 1,
            "headStart": "blankBefore",
            "inputAlphabet": [],
            "tapeAlphabet": syms,
            "states": [],
            "start": null,
            "halting": [],
            "rejecting": [],
            "transitions": []
        })
        .to_string();
        let res = Tm::from_json(&j);
        assert_eq!(res.is_ok(), ok, "symbols={n}");
    }

    // MAX_SYMBOL_CHARS: one below, at, one above (counted in chars, not bytes!)
    for (n, ok) in [
        (MAX_SYMBOL_CHARS - 1, true),
        (MAX_SYMBOL_CHARS, true),
        (MAX_SYMBOL_CHARS + 1, false),
    ] {
        let sym = "é".repeat(n); // 2 bytes per char
        let j = serde_json::json!({
            "schemaVersion": 1,
            "kind": "tm",
            "tapes": 1,
            "headStart": "blankBefore",
            "inputAlphabet": [],
            "tapeAlphabet": [sym],
            "states": [],
            "start": null,
            "halting": [],
            "rejecting": [],
            "transitions": []
        })
        .to_string();
        let res = Tm::from_json(&j);
        assert_eq!(res.is_ok(), ok, "symbol_chars={n}");
    }

    // MAX_TRANSITIONS: one below, at, one above
    for (n, ok) in [
        (MAX_TRANSITIONS - 1, true),
        (MAX_TRANSITIONS, true),
        (MAX_TRANSITIONS + 1, false),
    ] {
        let transitions: Vec<TmTransition> = (0..n)
            .map(|_| TmTransition {
                from: StateId(0),
                to: StateId(0),
                actions: vec![TmAction {
                    read: None,
                    write: None,
                    dir: TmMove::S,
                }],
            })
            .collect();
        let res = Tm::new(
            1,
            HeadStart::BlankBefore,
            Alphabet::default(),
            Alphabet::default(),
            vec![StateId(0)],
            Some(StateId(0)),
            vec![],
            vec![],
            transitions,
        );
        assert_eq!(res.is_ok(), ok, "transitions={n}");
    }
}

#[test]
fn validation_keys_and_max_issues() {
    // Clean machine A has no issues
    let a = Tm::from_json(MACHINE_A).unwrap();
    assert!(validate_tm(&a).is_empty());

    // tm.no_start_state + tm.no_halting_state
    let empty = Tm::new(
        1,
        HeadStart::BlankBefore,
        Alphabet::default(),
        Alphabet::default(),
        vec![StateId(0)],
        None,
        vec![],
        vec![],
        vec![],
    )
    .unwrap();
    let issues = validate_tm(&empty);
    assert!(
        issues
            .iter()
            .any(|i| i.severity == Severity::Error && i.message.key == "tm.no_start_state")
    );
    assert!(
        issues
            .iter()
            .any(|i| i.severity == Severity::Warning && i.message.key == "tm.no_halting_state")
    );

    // tm.competing_transitions (distinct targets AND exact duplicate)
    let competing = Tm::new(
        1,
        HeadStart::BlankBefore,
        Alphabet::new(vec!["a".into()]).unwrap(),
        Alphabet::new(vec!["a".into()]).unwrap(),
        vec![StateId(0), StateId(1)],
        Some(StateId(0)),
        vec![StateId(1)],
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
                from: StateId(0),
                to: StateId(0),
                actions: vec![TmAction {
                    read: Some(SymbolId(0)),
                    write: None,
                    dir: TmMove::L,
                }],
            },
            TmTransition {
                from: StateId(0),
                to: StateId(1),
                actions: vec![TmAction {
                    read: None,
                    write: None,
                    dir: TmMove::S,
                }],
            },
            TmTransition {
                from: StateId(0),
                to: StateId(1),
                actions: vec![TmAction {
                    read: None,
                    write: None,
                    dir: TmMove::S,
                }],
            },
        ],
    )
    .unwrap();
    let issues = validate_tm(&competing);
    let comp_issues: Vec<_> = issues
        .iter()
        .filter(|i| i.severity == Severity::Error && i.message.key == "tm.competing_transitions")
        .collect();
    assert_eq!(comp_issues.len(), 2);

    // tm.transition_from_halting_state + tm.unreachable_state
    let bad_halt = Tm::new(
        1,
        HeadStart::BlankBefore,
        Alphabet::default(),
        Alphabet::default(),
        vec![StateId(0), StateId(1), StateId(2)],
        Some(StateId(0)),
        vec![StateId(1)],
        vec![],
        vec![
            TmTransition {
                from: StateId(0),
                to: StateId(1),
                actions: vec![TmAction {
                    read: None,
                    write: None,
                    dir: TmMove::R,
                }],
            },
            TmTransition {
                from: StateId(1),
                to: StateId(0),
                actions: vec![TmAction {
                    read: None,
                    write: None,
                    dir: TmMove::L,
                }],
            },
        ],
    )
    .unwrap();
    let issues = validate_tm(&bad_halt);
    assert!(issues.iter().any(|i| {
        i.severity == Severity::Error
            && i.message.key == "tm.transition_from_halting_state"
            && i.message.params.get("state") == Some(&Param::Int(1))
    }));
    assert!(issues.iter().any(|i| {
        i.severity == Severity::Warning
            && i.message.key == "tm.unreachable_state"
            && i.message.params.get("state") == Some(&Param::Int(2))
    }));

    // MAX_ISSUES truncation
    let many_unreachable = Tm::new(
        1,
        HeadStart::BlankBefore,
        Alphabet::default(),
        Alphabet::default(),
        (0..(MAX_ISSUES as u32 + 5)).map(StateId).collect(),
        Some(StateId(0)),
        vec![StateId(0)],
        vec![],
        vec![],
    )
    .unwrap();
    let issues = validate_tm(&many_unreachable);
    assert_eq!(issues.len(), MAX_ISSUES + 1);
    assert_eq!(issues.last().unwrap().message.key, "fsm.too_many_issues");
}

#[test]
fn api_load_and_validate_envelope() {
    let loaded: Value = serde_json::from_str(&tm_api::load_tm(MACHINE_A)).unwrap();
    assert_eq!(loaded["ok"], true);
    assert_eq!(loaded["value"]["kind"], "tm");

    let validated: Value = serde_json::from_str(&tm_api::validate_tm(MACHINE_A)).unwrap();
    assert_eq!(validated["ok"], true);
    assert_eq!(validated["value"].as_array().unwrap().len(), 0);
}

proptest! {
    #[test]
    fn arbitrary_json_never_panics(s in ".*") {
        let _ = Tm::from_json(&s);
        let _ = tm_api::load_tm(&s);
        let _ = tm_api::validate_tm(&s);
    }
}

#[test]
fn one_to_five_tapes_are_accepted_and_each_transition_needs_one_action_per_tape() {
    let action = r#"{"read":null,"write":null,"move":"S"}"#;
    for tapes in 1usize..=5 {
        let json = |count: usize| {
            format!(
                r#"{{"schemaVersion":1,"kind":"tm","tapes":{tapes},"headStart":"blankBefore","inputAlphabet":[],"tapeAlphabet":[],"states":[0,1],"start":0,"halting":[1],"rejecting":[],"transitions":[{{"from":0,"to":1,"actions":[{}]}}]}}"#,
                vec![action; count].join(",")
            )
        };
        let tm = Tm::from_json(&json(tapes)).unwrap();
        assert_eq!(tm.tapes, tapes);
        assert_eq!(Tm::from_json(&tm.to_json()).unwrap(), tm);
        for wrong in [tapes - 1, tapes + 1] {
            let error = Tm::from_json(&json(wrong)).unwrap_err();
            assert_eq!(error.key, "tm.wrong_action_count");
        }
    }
}

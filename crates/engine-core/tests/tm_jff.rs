use engine_core::tm::{HeadStart, Tm};
use engine_core::tm_jff::{parse_tm_jff, to_tm_jff};
use engine_core::tm_simulate::{TmBudget, simulate_tm};
use engine_core::{JffState, Param, StateId};
use proptest::prelude::*;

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

#[test]
fn import_turing_and_refusals() {
    let xml = r#"<?xml version="1.0" encoding="UTF-8"?>
<structure>
  <type>turing</type>
  <automaton>
    <state id="0" name="q0"><x>10.0</x><y>20.0</y><initial/></state>
    <state id="1" name="q1"><x>100.0</x><y>20.0</y><final/></state>
    <transition>
      <from>0</from><to>1</to>
      <read>a</read><write>b</write><move>R</move>
    </transition>
    <transition>
      <from>0</from><to>1</to>
      <read/><write/><move>S</move>
    </transition>
  </automaton>
</structure>"#;
    let parsed = parse_tm_jff(xml).expect("valid turing jff");
    assert_eq!(parsed.machine.head_start, HeadStart::FirstSymbol);
    assert_eq!(parsed.machine.input.names(), &["a", "b"]);
    assert_eq!(parsed.machine.tape.names(), &["a", "b"]);
    assert_eq!(parsed.machine.halting, vec![StateId(1)]);
    assert!(
        parsed
            .notes
            .iter()
            .any(|n| n.key == "tm.jff_alphabets_merged")
    );

    // <block> accepted as state when element named by <tag> is empty
    let empty_block = r#"<?xml version="1.0"?>
<structure>
  <type>turing</type>
  <automaton>
    <block id="0" name="q0"><tag>Machine0</tag><x>10.0</x><y>20.0</y><initial/></block>
    <block id="1" name="q1"><tag>Machine1</tag><x>80.0</x><y>20.0</y><final/></block>
    <transition><from>0</from><to>1</to><read>a</read><write>a</write><move>R</move></transition>
  </automaton>
  <Machine0/>
  <Machine1/>
</structure>"#;
    assert!(parse_tm_jff(empty_block).is_ok());

    // <block> refused when element named by <tag> is non-empty
    let nonempty_block = r#"<?xml version="1.0"?>
<structure>
  <type>turing</type>
  <automaton>
    <block id="0" name="q0"><tag>Machine0</tag><x>10.0</x><y>20.0</y><initial/></block>
  </automaton>
  <Machine0><state id="0" name="inner"/></Machine0>
</structure>"#;
    assert_eq!(
        parse_tm_jff(nonempty_block).unwrap_err().key,
        "tm.jff_blocks_unsupported"
    );

    // turingbb refused
    let bb = r#"<?xml version="1.0"?><structure><type>turingbb</type><automaton/></structure>"#;
    assert_eq!(
        parse_tm_jff(bb).unwrap_err().key,
        "tm.jff_blocks_unsupported"
    );

    // tapes > 1 refused
    let multi_tapes = r#"<?xml version="1.0"?><structure><type>turing</type><tapes>2</tapes><automaton/></structure>"#;
    assert_eq!(
        parse_tm_jff(multi_tapes).unwrap_err().key,
        "tm.jff_multitape_unsupported"
    );

    // tape="2" attribute refused
    let tape_attr = r#"<?xml version="1.0"?>
<structure><type>turing</type><automaton>
  <state id="0" name="q0"><initial/></state>
  <transition><from>0</from><to>0</to><read tape="2">a</read><write tape="2">a</write><move tape="2">R</move></transition>
</automaton></structure>"#;
    assert_eq!(
        parse_tm_jff(tape_attr).unwrap_err().key,
        "tm.jff_multitape_unsupported"
    );

    // multi-char read/write refused
    let multi_char = r#"<?xml version="1.0"?>
<structure><type>turing</type><automaton>
  <state id="0" name="q0"><initial/></state>
  <transition><from>0</from><to>0</to><read>ab</read><write>a</write><move>R</move></transition>
</automaton></structure>"#;
    let e = parse_tm_jff(multi_char).unwrap_err();
    assert_eq!(e.key, "tm.jff_symbol_not_single");
    assert_eq!(e.params.get("from"), Some(&Param::Int(0)));
    assert_eq!(e.params.get("to"), Some(&Param::Int(0)));

    // wildcard ~ refused
    let wildcard = r#"<?xml version="1.0"?>
<structure><type>turing</type><automaton>
  <state id="0" name="q0"><initial/></state>
  <transition><from>0</from><to>0</to><read>~</read><write>~</write><move>R</move></transition>
</automaton></structure>"#;
    assert_eq!(parse_tm_jff(wildcard).unwrap_err().key, "tm.jff_wildcard");
}

#[test]
fn export_notes_comment_free_and_blank_before_roundtrip() {
    let tm = Tm::from_json(MACHINE_A).unwrap();
    let layout = vec![
        JffState {
            id: StateId(0),
            name: "s0".into(),
            x: 100.0,
            y: 100.0,
        },
        JffState {
            id: StateId(1),
            name: "q1".into(),
            x: 250.0,
            y: 100.0,
        },
        JffState {
            id: StateId(2),
            name: "q2".into(),
            x: 400.0,
            y: 100.0,
        },
        JffState {
            id: StateId(3),
            name: "h".into(),
            x: 550.0,
            y: 100.0,
        },
    ];
    let exported = to_tm_jff(&tm, &layout).expect("export");
    assert!(!exported.xml.contains("<!--"));
    assert!(exported.notes.iter().any(|n| n.key == "tm.jff_added_start"));
    assert!(exported.xml.contains(r#"<state id="4" name="start">"#));

    // Re-imported blankBefore machine matches outcome and tape on ALL inputs up to length 4!
    let reimported = parse_tm_jff(&exported.xml).expect("reimport").machine;
    assert_eq!(reimported.head_start, HeadStart::FirstSymbol);

    let alpha = ["a", "b"];
    let mut words = vec![String::new()];
    for len in 1..=4 {
        let mut next = Vec::new();
        for w in &words {
            if w.len() == len - 1 {
                for c in alpha {
                    next.push(format!("{w}{c}"));
                }
            }
        }
        words.extend(next);
    }
    for w in words {
        let orig_syms = tm.input.tokenize(&w).unwrap();
        let imp_syms = reimported.input.tokenize(&w).unwrap();
        let orig_res = simulate_tm(&tm, &orig_syms, TmBudget::default()).unwrap();
        let imp_res = simulate_tm(&reimported, &imp_syms, TmBudget::default()).unwrap();
        assert_eq!(orig_res.outcome, imp_res.outcome, "word={w}");
        assert_eq!(orig_res.tapes, imp_res.tapes, "word={w}");
        assert_eq!(orig_res.output, imp_res.output, "word={w}");
        assert_eq!(orig_res.clean, imp_res.clean, "word={w}");
    }

    // Multi-char symbol refused on export
    let multi = Tm::from_json(r#"{"schemaVersion":1,"kind":"tm","tapes":1,"headStart":"firstSymbol","inputAlphabet":["ab"],"tapeAlphabet":["ab"],"states":[0],"start":0,"halting":[0],"rejecting":[],"transitions":[]}"#).unwrap();
    assert_eq!(
        to_tm_jff(&multi, &[]).unwrap_err().key,
        "jff.symbol_not_single_character"
    );

    // Wildcard symbol "~" refused on export
    let tilde = Tm::from_json(r#"{"schemaVersion":1,"kind":"tm","tapes":1,"headStart":"firstSymbol","inputAlphabet":["~"],"tapeAlphabet":["~"],"states":[0],"start":0,"halting":[0],"rejecting":[],"transitions":[]}"#).unwrap();
    assert_eq!(to_tm_jff(&tilde, &[]).unwrap_err().key, "tm.jff_wildcard");

    // Rejecting states written as ordinary states + note tm.jff_reject_states
    let with_rej = Tm::from_json(r#"{"schemaVersion":1,"kind":"tm","tapes":1,"headStart":"firstSymbol","inputAlphabet":[],"tapeAlphabet":[],"states":[0,1,2],"start":0,"halting":[1,2],"rejecting":[2],"transitions":[]}"#).unwrap();
    let exp = to_tm_jff(&with_rej, &[]).unwrap();
    let note = exp
        .notes
        .iter()
        .find(|n| n.key == "tm.jff_reject_states")
        .unwrap();
    assert_eq!(note.params.get("count"), Some(&Param::Int(1)));
    assert_eq!(exp.xml.matches("<final/>").count(), 1);
    assert!(!exp.notes.iter().any(|n| n.key == "tm.jff_added_start"));

    // blankBefore with no start state adds NO start state and NO tm.jff_added_start note
    let no_start = Tm::from_json(r#"{"schemaVersion":1,"kind":"tm","tapes":1,"headStart":"blankBefore","inputAlphabet":[],"tapeAlphabet":[],"states":[1,2],"start":null,"halting":[2],"rejecting":[],"transitions":[]}"#).unwrap();
    let exp_ns = to_tm_jff(&no_start, &[]).unwrap();
    assert!(!exp_ns.notes.iter().any(|n| n.key == "tm.jff_added_start"));
    assert!(!exp_ns.xml.contains(r#"name="start""#));

    // blankBefore with sparse state ids [1, 2] picks smallest unused id = 0
    let sparse = Tm::from_json(r#"{"schemaVersion":1,"kind":"tm","tapes":1,"headStart":"blankBefore","inputAlphabet":["a"],"tapeAlphabet":["a"],"states":[1,2],"start":1,"halting":[2],"rejecting":[],"transitions":[]}"#).unwrap();
    let exp_sp = to_tm_jff(&sparse, &[]).unwrap();
    assert!(exp_sp.xml.contains(r#"<state id="0" name="start">"#));
    assert!(exp_sp.notes.iter().any(|n| n.key == "tm.jff_added_start"));
}

proptest! {
    #[test]
    fn arbitrary_xml_never_panics(s in ".*") {
        let _ = parse_tm_jff(&s);
    }
}

#[test]
fn a_machine_with_two_tapes_is_not_exported() {
    let json = r#"{"schemaVersion":1,"kind":"tm","tapes":2,"headStart":"blankBefore","inputAlphabet":[],"tapeAlphabet":[],"states":[],"start":null,"halting":[],"rejecting":[],"transitions":[]}"#;
    let tm = engine_core::tm::Tm::from_json(json).unwrap();
    let error = engine_core::tm_jff::to_tm_jff(&tm, &[]).unwrap_err();
    assert_eq!(error.key, "tm.jff_multitape_unsupported");
}

//! The TypeScript types of the engine API, made from the Rust types with `ts-rs`, and golden
//! samples: real answers of the API, written as constants that must fit their types. If a
//! Rust type changes in a way that the web app does not follow, `pnpm check` fails on the
//! samples. Only built with the feature `ts` (`pnpm build:types`); the WASM build does not
//! include it.

use crate::api::{
    self, EnumerateReport, EquivalenceReport, PdaSimulationReport, PdaStringOutcome, RegexOutcome,
    SimulationReport,
};
use crate::cfg_pda::{CfgPdaStep, CfgToPda, StateName};
use crate::grammar::{
    CnfStepResult, CnfTransformationTrace, CykResult, Grammar, Production, Symbol,
};
use crate::json::{Wire, WireTransition};
use crate::pda::{Competition, PdaKind, PdaWire, PdaWireTransition};
use crate::pda_cfg::{CfgVariable, PdaCfgStep, PdaToCfg};
use crate::pda_rnf::{RnfResult, RnfStep};
use crate::pda_simulate::{PdaBudget, PdaSimulation, PdaStep};
use crate::tm::{HeadStart, TmKind, TmMove, TmWire, TmWireAction, TmWireTransition};
use crate::tm_api::{self, TmStringOutcome};
use crate::tm_jff::{TmJff, TmJffExport};
use crate::tm_simulate::{
    TmBudget, TmOutcome, TmSimulationReport, TmStep, TmStopReason, TmTapeSnapshot, TmTapeStep,
};
use crate::{
    Budget, Change, Compiled, Conversion, ConversionBudget, ConversionStep, Counterexample,
    Equivalence, EquivalenceBudget, FsmKind, FsmToRegexBudget, Intersection, Issue, Jff, JffState,
    Label, Message, Minimization, MinimizeBudget, Nondeterminism, Operation, Param, PdaJff,
    RegexBudget, Severity, SimplifyBudget, Simulation, StateId, Step, StopReason, SymbolId,
    Transition, ViaMachineBudget, Witness, Xor,
};
use ts_rs::{Config, TS};

// Machines for the samples (Rich's examples, as in the tests).
const EVEN: &str = r#"{"schemaVersion":1,"kind":"dfsm","alphabet":["a","b"],"states":[0,1],"start":0,"accepting":[0],"transitions":[{"from":0,"on":"a","to":1},{"from":0,"on":"b","to":1},{"from":1,"on":"a","to":0},{"from":1,"on":"b","to":0}]}"#;
const ENDS_10: &str = r#"{"schemaVersion":1,"kind":"ndfsm","alphabet":["0","1"],"states":[0,1,2],"start":0,"accepting":[2],"transitions":[{"from":0,"on":"0","to":0},{"from":0,"on":"1","to":0},{"from":0,"on":"1","to":1},{"from":1,"on":"0","to":2}]}"#;
const PARTIAL: &str = r#"{"schemaVersion":1,"kind":"dfsm","alphabet":["a","b"],"states":[0,1],"start":0,"accepting":[1],"transitions":[{"from":0,"on":"a","to":1}]}"#;
const A_STAR: &str = r#"{"schemaVersion":1,"kind":"dfsm","alphabet":["a","b"],"states":[0,1],"start":0,"accepting":[0],"transitions":[{"from":0,"on":"a","to":0},{"from":0,"on":"b","to":1},{"from":1,"on":"a","to":1},{"from":1,"on":"b","to":1}]}"#;
const EVEN_MOD_4: &str = r#"{"schemaVersion":1,"kind":"dfsm","alphabet":["a","b"],"states":[0,1,2,3],"start":0,"accepting":[0,2],"transitions":[{"from":0,"on":"a","to":1},{"from":0,"on":"b","to":1},{"from":1,"on":"a","to":2},{"from":1,"on":"b","to":2},{"from":2,"on":"a","to":3},{"from":2,"on":"b","to":3},{"from":3,"on":"a","to":0},{"from":3,"on":"b","to":0}]}"#;
const AB: &str = r#"["a","b"]"#;
const JFF: &str = r#"<?xml version="1.0"?><structure><type>fa</type><automaton><state id="0" name="q0"><x>10.0</x><y>20.0</y><initial/></state><state id="1" name="q1"><x>30.0</x><y>20.0</y><final/></state><transition><from>0</from><to>1</to><read>ab</read></transition></automaton></structure>"#;
const TM_A: &str = r#"{"schemaVersion":1,"kind":"tm","tapes":1,"headStart":"blankBefore","inputAlphabet":["a","b"],"tapeAlphabet":["a","b"],"states":[0,1,2,3],"start":0,"halting":[3],"rejecting":[],"transitions":[{"from":0,"to":1,"actions":[{"read":null,"write":null,"move":"R"}]},{"from":1,"to":1,"actions":[{"read":"a","write":"b","move":"R"}]},{"from":1,"to":1,"actions":[{"read":"b","write":"b","move":"R"}]},{"from":1,"to":2,"actions":[{"read":null,"write":null,"move":"L"}]},{"from":2,"to":2,"actions":[{"read":"b","write":"b","move":"L"}]},{"from":2,"to":3,"actions":[{"read":null,"write":null,"move":"S"}]}]}"#;
const TM_JFF: &str = r#"<?xml version="1.0"?><structure><type>turing</type><automaton><state id="0" name="q0"><x>10.0</x><y>20.0</y><initial/></state><state id="1" name="q1"><x>30.0</x><y>20.0</y><final/></state><transition><from>0</from><to>1</to><read>a</read><write>b</write><move>R</move></transition></automaton></structure>"#;

/// The answer of every API function, once as a success and, for some, as a stopped run or an
/// error. Each sample is `(constant name, TypeScript type of the value, answer text)`.
fn samples() -> Vec<(&'static str, &'static str, String)> {
    let tiny = Some(r#"{"maxSteps": 1}"#);
    let imported = api::import_jff(JFF);
    let layout = serde_json::from_str::<serde_json::Value>(&imported)
        .map(|v| v["value"]["states"].to_string())
        .unwrap_or_default();
    vec![
        ("sampleLoadMachine", "Machine", api::load_machine(EVEN)),
        ("sampleLoadMachineError", "Machine", api::load_machine("{")),
        ("sampleValidate", "Array<Issue>", api::validate(PARTIAL)),
        (
            "sampleNondeterministicStates",
            "Array<Nondeterminism>",
            api::nondeterministic_states(ENDS_10),
        ),
        (
            "sampleAddTrapState",
            "Operation",
            api::add_trap_state(PARTIAL),
        ),
        (
            "sampleSimulate",
            "SimulationReport",
            api::simulate(EVEN, "ab", None),
        ),
        (
            "sampleSimulateStopped",
            "SimulationReport",
            api::simulate(EVEN, "abab", tiny),
        ),
        (
            "sampleDeterminize",
            "Conversion",
            api::determinize(ENDS_10, None),
        ),
        (
            "sampleDeterminizeStopped",
            "Conversion",
            api::determinize(ENDS_10, tiny),
        ),
        (
            "sampleMinimize",
            "Minimization",
            api::minimize(EVEN_MOD_4, None),
        ),
        (
            "sampleEquivalent",
            "EquivalenceReport",
            api::equivalent(EVEN, EVEN, None),
        ),
        (
            "sampleEquivalentDifferent",
            "EquivalenceReport",
            api::equivalent(EVEN, A_STAR, None),
        ),
        (
            "sampleRegexToFsm",
            "Compiled",
            api::regex_to_fsm("a*b", AB, None),
        ),
        (
            "sampleFsmToRegex",
            "RegexOutcome",
            api::fsm_to_regex(EVEN_MOD_4, None),
        ),
        (
            "sampleFsmToRegexStopped",
            "RegexOutcome",
            api::fsm_to_regex(EVEN_MOD_4, tiny),
        ),
        (
            "sampleSimplify",
            "RegexOutcome",
            api::simplify("a*∪aa", AB, None),
        ),
        ("sampleComplement", "Operation", api::complement(A_STAR)),
        ("sampleUnion", "Operation", api::union(EVEN, A_STAR)),
        (
            "sampleIntersection",
            "Intersection",
            api::intersection(EVEN, A_STAR, None),
        ),
        ("sampleXor", "Xor", api::xor(EVEN, A_STAR, None)),
        ("sampleImportJff", "Jff", imported),
        ("sampleExportJff", "string", api::export_jff(EVEN, &layout)),
        (
            "sampleEnumerateLanguage",
            "EnumerateReport",
            api::enumerate_language("{a,b}", 0, 5, None),
        ),
        (
            "sampleParseGrammar",
            "Grammar",
            api::parse_grammar("S -> a S b | ε"),
        ),
        (
            "sampleTransformToCnf",
            "CnfTransformationTrace",
            api::transform_to_cnf("S -> a S b | a b", false),
        ),
        (
            "sampleCykParse",
            "CykResult",
            api::cyk_parse("S -> A B\nA -> a\nB -> b", "ab"),
        ),
        (
            "sampleLoadPda",
            "Pda",
            api::load_pda(
                r#"{"schemaVersion":1,"kind":"dpda","inputAlphabet":["a","b"],"stackAlphabet":["a"],"states":[0,1],"start":0,"accepting":[0,1],"transitions":[{"from":0,"read":"a","pop":[],"push":["a"],"to":0},{"from":0,"read":"b","pop":["a"],"push":[],"to":1},{"from":1,"read":"b","pop":["a"],"push":[],"to":1}]}"#,
            ),
        ),
        (
            "sampleValidatePda",
            "Array<Issue>",
            api::validate_pda(
                r#"{"schemaVersion":1,"kind":"dpda","inputAlphabet":["a","b"],"stackAlphabet":["a"],"states":[0,1],"start":0,"accepting":[0,1],"transitions":[{"from":0,"read":"a","pop":[],"push":["a"],"to":0},{"from":0,"read":"b","pop":["a"],"push":[],"to":1},{"from":1,"read":"b","pop":["a"],"push":[],"to":1}]}"#,
            ),
        ),
        (
            "samplePdaDeterminism",
            "Array<Competition>",
            api::pda_determinism(
                r#"{"schemaVersion":1,"kind":"dpda","inputAlphabet":["a","b"],"stackAlphabet":["a"],"states":[0,1],"start":0,"accepting":[0,1],"transitions":[{"from":0,"read":"a","pop":[],"push":["a"],"to":0},{"from":0,"read":"b","pop":["a"],"push":[],"to":1},{"from":1,"read":"b","pop":["a"],"push":[],"to":1}]}"#,
            ),
        ),
        (
            "sampleSimulatePda",
            "PdaSimulationReport",
            api::simulate_pda(
                r#"{"schemaVersion":1,"kind":"dpda","inputAlphabet":["a","b"],"stackAlphabet":["a"],"states":[0,1],"start":0,"accepting":[0,1],"transitions":[{"from":0,"read":"a","pop":[],"push":["a"],"to":0},{"from":0,"read":"b","pop":["a"],"push":[],"to":1},{"from":1,"read":"b","pop":["a"],"push":[],"to":1}]}"#,
                "ab",
                None,
            ),
        ),
        (
            "sampleSimulatePdaMany",
            "Array<PdaStringOutcome>",
            api::simulate_pda_many(
                r#"{"schemaVersion":1,"kind":"dpda","inputAlphabet":["a","b"],"stackAlphabet":["a"],"states":[0,1],"start":0,"accepting":[1],"transitions":[{"from":0,"read":"a","pop":[],"push":["a"],"to":0},{"from":0,"read":"b","pop":["a"],"push":[],"to":1},{"from":1,"read":"b","pop":["a"],"push":[],"to":1}]}"#,
                r#"["ab","a","c"]"#,
                None,
            ),
        ),
        (
            "sampleImportPdaJff",
            "PdaJff",
            api::import_pda_jff(
                r#"<?xml version="1.0"?><structure><type>pda</type><automaton><state id="0" name="q0"><x>10.0</x><y>20.0</y><initial/></state><state id="1" name="q1"><x>30.0</x><y>20.0</y><final/></state><transition><from>0</from><to>1</to><read>a</read><pop/><push>a</push></transition></automaton></structure>"#,
            ),
        ),
        (
            "sampleExportPdaJff",
            "string",
            api::export_pda_jff(
                r#"{"schemaVersion":1,"kind":"ndpda","inputAlphabet":["a","b"],"stackAlphabet":["a"],"states":[0,1],"start":0,"accepting":[1],"transitions":[{"from":0,"read":"a","pop":[],"push":["a"],"to":1}]}"#,
                &layout,
            ),
        ),
        (
            "sampleCfgToPdaTopdown",
            "CfgToPda",
            api::cfg_to_pda_topdown("S -> a S b | a b"),
        ),
        (
            "samplePdaToRnf",
            "RnfResult",
            api::pda_to_rnf(
                r#"{"schemaVersion":1,"kind":"ndpda","inputAlphabet":["a","b"],"stackAlphabet":["a"],"states":[0,1],"start":0,"accepting":[1],"transitions":[{"from":0,"read":"a","pop":[],"push":["a"],"to":1}]}"#,
            ),
        ),
        (
            "samplePdaToCfg",
            "PdaToCfg",
            api::pda_to_cfg(
                r##"{"schemaVersion":1,"kind":"ndpda","inputAlphabet":["a"],"stackAlphabet":["#"],"states":[0,1,2],"start":0,"accepting":[2],"transitions":[{"from":0,"read":null,"pop":[],"push":["#"],"to":1},{"from":1,"read":null,"pop":["#"],"push":[],"to":2}]}"##,
            ),
        ),
        ("sampleLoadTm", "Tm", tm_api::load_tm(TM_A)),
        (
            "sampleValidateTm",
            "Array<Issue>",
            tm_api::validate_tm(TM_A),
        ),
        (
            "sampleSimulateTm",
            "TmSimulationReport",
            tm_api::simulate_tm(TM_A, "ab", None),
        ),
        (
            "sampleSimulateTmStopped",
            "TmSimulationReport",
            tm_api::simulate_tm(TM_A, "ab", tiny),
        ),
        (
            "sampleSimulateTmMany",
            "Array<TmStringOutcome>",
            tm_api::simulate_tm_many(TM_A, r#"["ab","","c"]"#, None),
        ),
        ("sampleImportTmJff", "TmJff", tm_api::import_tm_jff(TM_JFF)),
        (
            "sampleExportTmJff",
            "TmJffExport",
            tm_api::export_tm_jff(TM_A, &layout),
        ),
    ]
}

/// All declarations, in one text, in a fixed order.
pub fn declarations() -> String {
    // Numbers that are `i64` in Rust (message parameters) stay `number`: they are small.
    let cfg = Config::new().with_large_int("number");
    let mut out = String::from(
        "// Generated from the Rust types by `pnpm build:types`. Do not edit and do not commit.\n",
    );
    macro_rules! declare {
        ($($t:ty),* $(,)?) => {
            $( out.push_str("\nexport ");
               out.push_str(&<$t as TS>::decl(&cfg));
               out.push('\n'); )*
        };
    }
    declare!(
        Wire,
        WireTransition,
        FsmKind,
        StateId,
        SymbolId,
        Transition,
        Message,
        Param,
        StopReason,
        Witness,
        Label,
        Change,
        ConversionStep,
        Severity,
        Issue,
        Budget,
        ConversionBudget,
        MinimizeBudget,
        EquivalenceBudget,
        FsmToRegexBudget,
        RegexBudget,
        SimplifyBudget,
        ViaMachineBudget,
        Step,
        Simulation,
        Conversion,
        Minimization,
        Counterexample,
        Equivalence,
        Compiled,
        Operation,
        Intersection,
        Xor,
        JffState,
        Jff,
        Nondeterminism,
        SimulationReport,
        EquivalenceReport,
        RegexOutcome,
        EnumerateReport,
        Symbol,
        Production,
        Grammar,
        CnfStepResult,
        CnfTransformationTrace,
        CykResult,
        PdaWire,
        PdaWireTransition,
        PdaKind,
        Competition,
        PdaBudget,
        PdaStep,
        PdaSimulation,
        PdaSimulationReport,
        PdaStringOutcome,
        PdaJff,
        StateName,
        CfgPdaStep,
        CfgToPda,
        RnfStep,
        RnfResult,
        CfgVariable,
        PdaCfgStep,
        PdaToCfg,
        TmKind,
        HeadStart,
        TmMove,
        TmWireAction,
        TmWireTransition,
        TmWire,
        TmStopReason,
        TmBudget,
        TmOutcome,
        TmTapeStep,
        TmStep,
        TmTapeSnapshot,
        TmSimulationReport,
        TmStringOutcome,
        TmJff,
        TmJffExport,
    );

    // The envelope of every API function (see `api`).
    out.push_str(
        "\nexport type EngineResult<T> = { ok: true, value: T, } | { ok: false, error: Message, };\n",
    );

    out.push_str("\n// Real answers of the engine. A type that drifts from the JSON fails here.\n");
    for (name, ty, text) in samples() {
        out.push_str(&format!(
            "export const {name} = {text} satisfies EngineResult<{ty}>;\n"
        ));
    }
    out
}

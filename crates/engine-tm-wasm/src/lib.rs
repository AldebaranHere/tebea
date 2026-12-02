//! Thin browser layer over `engine_core::tm_api` for Turing machines (ADR 0073).
//! Built as a second WASM module so `engine-wasm` stays unchanged.

use engine_core::tm_api;
use wasm_bindgen::prelude::*;

/// Engine version, for checking that the Turing worker loaded the module.
#[wasm_bindgen]
pub fn version() -> String {
    engine_core::version().to_owned()
}

#[wasm_bindgen(js_name = loadTm)]
pub fn load_tm(json: &str) -> String {
    tm_api::load_tm(json)
}

#[wasm_bindgen(js_name = validateTm)]
pub fn validate_tm(tm_json: &str) -> String {
    tm_api::validate_tm(tm_json)
}

#[wasm_bindgen(js_name = simulateTm)]
pub fn simulate_tm(tm_json: &str, input: &str, budget_json: Option<String>) -> String {
    tm_api::simulate_tm(tm_json, input, budget_json.as_deref())
}

#[wasm_bindgen(js_name = simulateTmMany)]
pub fn simulate_tm_many(tm_json: &str, inputs_json: &str, budget_json: Option<String>) -> String {
    tm_api::simulate_tm_many(tm_json, inputs_json, budget_json.as_deref())
}

#[wasm_bindgen(js_name = importTmJff)]
pub fn import_tm_jff(xml: &str) -> String {
    tm_api::import_tm_jff(xml)
}

#[wasm_bindgen(js_name = exportTmJff)]
pub fn export_tm_jff(tm_json: &str, layout_json: &str) -> String {
    tm_api::export_tm_jff(tm_json, layout_json)
}

#[cfg(test)]
mod tests {
    use super::*;
    use wasm_bindgen_test::wasm_bindgen_test;

    const MACHINE_A: &str = r#"{"schemaVersion":1,"kind":"tm","tapes":1,"headStart":"blankBefore","inputAlphabet":["a","b"],"tapeAlphabet":["a","b"],"states":[0,1,2,3],"start":0,"halting":[3],"rejecting":[],"transitions":[{"from":0,"to":1,"actions":[{"read":null,"write":null,"move":"R"}]},{"from":1,"to":1,"actions":[{"read":"a","write":"b","move":"R"}]},{"from":1,"to":1,"actions":[{"read":"b","write":"b","move":"R"}]},{"from":1,"to":2,"actions":[{"read":null,"write":null,"move":"L"}]},{"from":2,"to":2,"actions":[{"read":"b","write":"b","move":"L"}]},{"from":2,"to":3,"actions":[{"read":null,"write":null,"move":"S"}]}]}"#;

    #[wasm_bindgen_test]
    #[test]
    fn version_matches_crate_version() {
        assert_eq!(version(), env!("CARGO_PKG_VERSION"));
    }

    #[wasm_bindgen_test]
    #[test]
    fn load_validate_and_simulate_tm_in_wasm() {
        assert!(load_tm(MACHINE_A).contains(r#""ok":true"#));
        assert!(validate_tm(MACHINE_A).contains(r#""value":[]"#));
        let sim = simulate_tm(MACHINE_A, "ab", None);
        assert!(sim.contains(r#""outcome":"accepted""#), "{sim}");
        assert!(sim.contains(r#""output":["b","b"]"#), "{sim}");
        assert!(sim.contains(r#""clean":true"#), "{sim}");
    }

    #[wasm_bindgen_test]
    #[test]
    fn simulate_tm_many_and_jff_roundtrip_in_wasm() {
        let many = simulate_tm_many(MACHINE_A, r#"["ab","","c"]"#, None);
        assert!(many.contains(r#""result":"accepted""#), "{many}");
        assert!(many.contains(r#""result":"refused""#), "{many}");

        let exp = export_tm_jff(MACHINE_A, "[]");
        assert!(exp.contains(r#""ok":true"#), "{exp}");
        assert!(exp.contains("tm.jff_added_start"), "{exp}");

        let bad = import_tm_jff("<structure><type>turingbb</type><automaton/></structure>");
        assert!(bad.contains("tm.jff_blocks_unsupported"), "{bad}");
    }
}

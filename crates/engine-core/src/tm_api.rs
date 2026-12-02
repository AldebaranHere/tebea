//! The Turing machine engine API for the second WASM module (`crates/engine-tm-wasm`).
//! Uses the exact same JSON envelope as `api.rs`.

use crate::api::{MAX_INPUT_BYTES, budget, finish, too_long};
use crate::fsm::limit_exceeded;
use crate::jff::JffState;
use crate::json::MAX_JSON_BYTES;
use crate::message::Message;
use crate::tm::{Tm, validate_tm as tm_validate};
use crate::tm_jff::{parse_tm_jff, to_tm_jff};
use crate::tm_simulate::{
    MAX_TM_MANY, MAX_TM_MANY_TOTAL_STEPS, TmBudget, TmOutcome, TmSimulationReport, TmStopReason,
    first_validation_error, run_tm_internal, simulate_tm as tm_simulate,
};
use serde::Serialize;

/// Outcome for one input string in `simulate_tm_many`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(
    tag = "result",
    rename_all = "snake_case",
    rename_all_fields = "camelCase"
)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum TmStringOutcome {
    Accepted {
        input: String,
        output: Vec<String>,
    },
    Rejected {
        input: String,
        output: Vec<String>,
    },
    Crashed {
        input: String,
        output: Vec<String>,
    },
    Stopped {
        input: String,
        reason: TmStopReason,
        output: Vec<String>,
    },
    Refused {
        input: String,
        error: Message,
        output: Vec<String>,
    },
}

fn tm_model(text: &str) -> Result<Tm, Message> {
    Tm::from_json(text)
}

/// Reads a TM JSON file and returns it in canonical form.
pub fn load_tm(json: &str) -> String {
    finish(tm_model(json))
}

/// Returns all structural issues (errors and warnings) of a TM.
pub fn validate_tm(tm_json: &str) -> String {
    finish(tm_model(tm_json).map(|tm| tm_validate(&tm)))
}

/// Simulates a TM on one input string with optional budget JSON.
pub fn simulate_tm(tm_json: &str, input: &str, budget_json: Option<&str>) -> String {
    let run = || -> Result<TmSimulationReport, Message> {
        let tm = tm_model(tm_json)?;
        let b = budget::<TmBudget>(budget_json)?;
        too_long(input, "input bytes", MAX_INPUT_BYTES)?;
        let symbols = tm.input.tokenize(input)?;
        tm_simulate(&tm, &symbols, b)
    };
    finish(run())
}

/// Runs up to 100 strings on one TM without traces, sharing a 100,000-step total budget.
pub fn simulate_tm_many(tm_json: &str, inputs_json: &str, budget_json: Option<&str>) -> String {
    let run = || -> Result<Vec<TmStringOutcome>, Message> {
        let tm = tm_model(tm_json)?;
        let b = budget::<TmBudget>(budget_json)?.clamped();
        too_long(inputs_json, "inputs bytes", MAX_JSON_BYTES)?;
        let inputs: Vec<String> =
            serde_json::from_str(inputs_json).map_err(|_| Message::new("api.invalid_inputs"))?;
        if inputs.len() > MAX_TM_MANY {
            return Err(limit_exceeded("inputs", MAX_TM_MANY));
        }

        let validation_err = first_validation_error(&tm);
        let mut remaining_steps = MAX_TM_MANY_TOTAL_STEPS;
        let mut outcomes = Vec::with_capacity(inputs.len());

        for input in inputs {
            if input.len() > MAX_INPUT_BYTES {
                outcomes.push(TmStringOutcome::Refused {
                    input,
                    error: limit_exceeded("input bytes", MAX_INPUT_BYTES),
                    output: Vec::new(),
                });
                continue;
            }
            let symbols = match tm.input.tokenize(&input) {
                Ok(s) => s,
                Err(error) => {
                    outcomes.push(TmStringOutcome::Refused {
                        input,
                        error,
                        output: Vec::new(),
                    });
                    continue;
                }
            };
            if let Some(ref error) = validation_err {
                outcomes.push(TmStringOutcome::Refused {
                    input,
                    error: error.clone(),
                    output: Vec::new(),
                });
                continue;
            }
            if symbols.len() > b.max_cells {
                outcomes.push(TmStringOutcome::Refused {
                    input,
                    error: limit_exceeded("cells", b.max_cells),
                    output: Vec::new(),
                });
                continue;
            }
            if remaining_steps == 0 {
                outcomes.push(TmStringOutcome::Stopped {
                    input,
                    reason: TmStopReason::MaxSteps,
                    output: Vec::new(),
                });
                continue;
            }

            let per_budget = TmBudget {
                max_steps: b.max_steps.min(remaining_steps),
                max_cells: b.max_cells,
            };
            match run_tm_internal(&tm, &symbols, per_budget, false, true) {
                Ok(res) => {
                    remaining_steps = remaining_steps.saturating_sub(res.steps_taken);
                    let output = res.report.output;
                    match res.report.outcome {
                        TmOutcome::Accepted => {
                            outcomes.push(TmStringOutcome::Accepted { input, output });
                        }
                        TmOutcome::Rejected => {
                            outcomes.push(TmStringOutcome::Rejected { input, output });
                        }
                        TmOutcome::Crashed => {
                            outcomes.push(TmStringOutcome::Crashed { input, output });
                        }
                        TmOutcome::Stopped => {
                            outcomes.push(TmStringOutcome::Stopped {
                                input,
                                reason: res.report.reason.unwrap_or(TmStopReason::MaxSteps),
                                output,
                            });
                        }
                    }
                }
                Err(error) => {
                    outcomes.push(TmStringOutcome::Refused {
                        input,
                        error,
                        output: Vec::new(),
                    });
                }
            }
        }

        Ok(outcomes)
    };
    finish(run())
}

/// Imports a JFLAP `.jff` Turing machine file.
pub fn import_tm_jff(xml: &str) -> String {
    finish(parse_tm_jff(xml))
}

/// Exports a TM and its state layout to comment-free JFLAP `.jff` XML with notes.
pub fn export_tm_jff(tm_json: &str, layout_json: &str) -> String {
    let run = || {
        let tm = tm_model(tm_json)?;
        too_long(layout_json, "layout bytes", MAX_JSON_BYTES)?;
        let layout: Vec<JffState> =
            serde_json::from_str(layout_json).map_err(|_| Message::new("api.invalid_layout"))?;
        to_tm_jff(&tm, &layout)
    };
    finish(run())
}

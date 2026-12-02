//! Deterministic Turing machine simulation with step and cell budgets.
//!
//! Follows ADR 0073:
//! - Input is placed on tape 1 from cell 0; head starts at -1 (`blankBefore`) or 0 (`firstSymbol`).
//! - Other tapes start blank with head at 0.
//! - A machine with any validation error is refused with that error before simulating.
//! - Budgets clamp to 20,000 steps and 10,000 cells per tape; input length > `maxCells` is refused
//!   before building the tape. `maxCells` bounds the width of each tape's visited span, stopping
//!   before the move that would exceed it.

use crate::fsm::{StateId, SymbolId, limit_exceeded};
use crate::message::Message;
use crate::tm::{HeadStart, Tm, TmMove, validate_tm};
use crate::validate::Severity;
use serde::{Deserialize, Serialize};

pub(crate) const DEFAULT_TM_STEPS: usize = 5_000;
pub const MAX_TM_STEPS: usize = 20_000;
pub(crate) const DEFAULT_TM_CELLS: usize = 10_000;
pub const MAX_TM_CELLS: usize = 10_000;
pub const MAX_TM_MANY: usize = 100;
pub(crate) const MAX_TM_MANY_TOTAL_STEPS: usize = 100_000;

/// Why a Turing machine run stopped early. Separate from `StopReason` so `engine-wasm` is unchanged.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum TmStopReason {
    MaxSteps,
    MaxCells,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase", deny_unknown_fields)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct TmBudget {
    pub max_steps: usize,
    pub max_cells: usize,
}

impl Default for TmBudget {
    fn default() -> Self {
        Self {
            max_steps: DEFAULT_TM_STEPS,
            max_cells: DEFAULT_TM_CELLS,
        }
    }
}

impl TmBudget {
    pub fn clamped(self) -> Self {
        Self {
            max_steps: self.max_steps.min(MAX_TM_STEPS),
            max_cells: self.max_cells.min(MAX_TM_CELLS),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum TmOutcome {
    Accepted,
    Rejected,
    Crashed,
    Stopped,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct TmTapeStep {
    pub written: Option<String>,
    pub head: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct TmStep {
    pub transition: usize,
    pub state: StateId,
    pub tapes: Vec<TmTapeStep>,
    pub message: Message,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct TmTapeSnapshot {
    pub start: i64,
    pub cells: Vec<Option<String>>,
    pub head: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct TmSimulationReport {
    pub input: Vec<String>,
    pub outcome: TmOutcome,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub reason: Option<TmStopReason>,
    pub state: StateId,
    pub trace: Vec<TmStep>,
    pub tapes: Vec<TmTapeSnapshot>,
    pub output: Vec<String>,
    pub clean: bool,
    pub message: Message,
}

struct Tape {
    /// Cells at indices 0, 1, 2, ...
    pos: Vec<Option<SymbolId>>,
    /// Cells at indices -1, -2, ... stored at index `(-i - 1)`.
    neg: Vec<Option<SymbolId>>,
    head: i64,
    min_visited: i64,
    max_visited: i64,
}

impl Tape {
    fn new(initial: Vec<Option<SymbolId>>, head: i64) -> Self {
        Self {
            pos: initial,
            neg: Vec::new(),
            head,
            min_visited: head,
            max_visited: head,
        }
    }

    fn read(&self, index: i64) -> Option<SymbolId> {
        if index >= 0 {
            let i = usize::try_from(index).ok()?;
            self.pos.get(i).copied().flatten()
        } else {
            let neg_idx = index.checked_add(1).and_then(|v| v.checked_neg())?;
            let i = usize::try_from(neg_idx).ok()?;
            self.neg.get(i).copied().flatten()
        }
    }

    fn write(&mut self, index: i64, symbol: Option<SymbolId>) {
        if index >= 0 {
            let Ok(i) = usize::try_from(index) else {
                return;
            };
            if i >= self.pos.len() {
                if symbol.is_none() {
                    return;
                }
                self.pos.resize(i + 1, None);
            }
            self.pos[i] = symbol;
        } else {
            let Some(neg_idx) = index.checked_add(1).and_then(|v| v.checked_neg()) else {
                return;
            };
            let Ok(i) = usize::try_from(neg_idx) else {
                return;
            };
            if i >= self.neg.len() {
                if symbol.is_none() {
                    return;
                }
                self.neg.resize(i + 1, None);
            }
            self.neg[i] = symbol;
        }
    }

    fn next_head(&self, dir: TmMove) -> Option<i64> {
        match dir {
            TmMove::L => self.head.checked_sub(1),
            TmMove::R => self.head.checked_add(1),
            TmMove::S => Some(self.head),
        }
    }

    fn span_after(&self, next_head: i64) -> Option<usize> {
        let min_v = self.min_visited.min(next_head);
        let max_v = self.max_visited.max(next_head);
        let diff = max_v.checked_sub(min_v)?;
        let width = diff.checked_add(1)?;
        usize::try_from(width).ok()
    }

    fn move_to(&mut self, next_head: i64) {
        self.head = next_head;
        self.min_visited = self.min_visited.min(next_head);
        self.max_visited = self.max_visited.max(next_head);
    }

    fn non_blank_bounds(&self) -> Option<(i64, i64)> {
        let mut min_nb: Option<i64> = None;
        let mut max_nb: Option<i64> = None;
        for (i, cell) in self.neg.iter().enumerate() {
            if cell.is_some() {
                let idx = -(i as i64) - 1;
                min_nb = Some(min_nb.map_or(idx, |m| m.min(idx)));
                max_nb = Some(max_nb.map_or(idx, |m| m.max(idx)));
            }
        }
        for (i, cell) in self.pos.iter().enumerate() {
            if cell.is_some() {
                let idx = i as i64;
                min_nb = Some(min_nb.map_or(idx, |m| m.min(idx)));
                max_nb = Some(max_nb.map_or(idx, |m| m.max(idx)));
            }
        }
        min_nb.zip(max_nb)
    }

    fn count_non_blank(&self) -> usize {
        self.pos.iter().filter(|c| c.is_some()).count()
            + self.neg.iter().filter(|c| c.is_some()).count()
    }

    fn snapshot(&self, tm: &Tm) -> TmTapeSnapshot {
        let (start, end) = match self.non_blank_bounds() {
            Some((lo, hi)) => (lo.min(self.head), hi.max(self.head)),
            None => (self.head, self.head),
        };
        let len = usize::try_from(end - start + 1).unwrap_or(1);
        let mut cells = Vec::with_capacity(len);
        let mut i = start;
        while i <= end {
            let sym = self
                .read(i)
                .and_then(|s| tm.tape.name(s))
                .map(str::to_owned);
            cells.push(sym);
            match i.checked_add(1) {
                Some(next) => i = next,
                None => break,
            }
        }
        TmTapeSnapshot {
            start,
            cells,
            head: self.head,
        }
    }
}

fn extract_output_and_clean(tm: &Tm, tapes: &[Tape]) -> (Vec<String>, bool) {
    let tape0 = &tapes[0];
    let out_start = if tape0.read(tape0.head).is_some() {
        tape0.head
    } else {
        match tape0.head.checked_add(1) {
            Some(next) => next,
            None => return (Vec::new(), tapes.iter().all(|t| t.count_non_blank() == 0)),
        }
    };

    let mut output = Vec::new();
    let mut cursor = out_start;
    while let Some(sym) = tape0.read(cursor) {
        output.push(tm.tape.name(sym).unwrap_or_default().to_owned());
        match cursor.checked_add(1) {
            Some(next) => cursor = next,
            None => break,
        }
    }

    let tape0_clean = tape0.count_non_blank() == output.len();
    let others_clean = tapes[1..].iter().all(|t| t.count_non_blank() == 0);
    (output, tape0_clean && others_clean)
}

pub(crate) struct RunOutcome {
    pub report: TmSimulationReport,
    pub steps_taken: usize,
}

/// Checks if a machine has any validation error and returns the first one.
pub(crate) fn first_validation_error(tm: &Tm) -> Option<Message> {
    validate_tm(tm)
        .into_iter()
        .find(|issue| issue.severity == Severity::Error)
        .map(|issue| issue.message)
}

pub(crate) fn run_tm_internal(
    tm: &Tm,
    input: &[SymbolId],
    budget: TmBudget,
    record_trace: bool,
    skip_validation: bool,
) -> Result<RunOutcome, Message> {
    if !skip_validation && let Some(err) = first_validation_error(tm) {
        return Err(err);
    }

    let budget = budget.clamped();
    if input.len() > budget.max_cells {
        return Err(limit_exceeded("cells", budget.max_cells));
    }

    let mut input_names = Vec::with_capacity(input.len());
    let mut tape0_initial = Vec::with_capacity(input.len());
    for &sym in input {
        let Some(name) = tm.input.name(sym) else {
            return Err(Message::new("tm.unknown_tape_symbol").with("symbol", u32::from(sym.0)));
        };
        let Some(tape_sym) = tm.tape.id(name) else {
            return Err(Message::new("tm.unknown_tape_symbol").with("symbol", name));
        };
        input_names.push(name.to_owned());
        tape0_initial.push(Some(tape_sym));
    }

    let start_state = tm.start.ok_or_else(|| Message::new("tm.no_start_state"))?;

    let head0 = match tm.head_start {
        HeadStart::BlankBefore => -1,
        HeadStart::FirstSymbol => 0,
    };

    let mut tapes = Vec::with_capacity(tm.tapes);
    tapes.push(Tape::new(tape0_initial, head0));
    for _ in 1..tm.tapes {
        tapes.push(Tape::new(Vec::new(), 0));
    }

    let mut state = start_state;
    let mut trace = Vec::new();
    let mut steps_taken = 0usize;

    let (outcome, reason, message) = if tm.halting.binary_search(&state).is_ok() {
        if tm.rejecting.binary_search(&state).is_ok() {
            (TmOutcome::Rejected, None, Message::new("tm.sim.rejected"))
        } else {
            (TmOutcome::Accepted, None, Message::new("tm.sim.accepted"))
        }
    } else if budget.max_cells == 0 {
        (
            TmOutcome::Stopped,
            Some(TmStopReason::MaxCells),
            Message::new("tm.sim.max_cells").with("limit", budget.max_cells),
        )
    } else {
        loop {
            // Find matching deterministic transition for `(state, reads)`.
            let begin = tm.transitions.partition_point(|t| t.from < state);
            let mut matched = None;
            for (offset, t) in tm.transitions[begin..].iter().enumerate() {
                if t.from != state {
                    break;
                }
                let ok = t
                    .actions
                    .iter()
                    .enumerate()
                    .all(|(i, a)| tapes[i].read(tapes[i].head) == a.read);
                if ok {
                    matched = Some(begin + offset);
                    break;
                }
            }

            let Some(t_idx) = matched else {
                break (
                    TmOutcome::Crashed,
                    None,
                    Message::new("tm.sim.crashed").with("state", state.0),
                );
            };

            if steps_taken >= budget.max_steps {
                break (
                    TmOutcome::Stopped,
                    Some(TmStopReason::MaxSteps),
                    Message::new("tm.sim.max_steps").with("limit", budget.max_steps),
                );
            }

            let t = &tm.transitions[t_idx];
            // Check cell span BEFORE applying writes or moves.
            let mut next_heads = Vec::with_capacity(tm.tapes);
            let mut exceeded_cells = false;
            for (i, a) in t.actions.iter().enumerate() {
                let Some(next_head) = tapes[i].next_head(a.dir) else {
                    exceeded_cells = true;
                    break;
                };
                match tapes[i].span_after(next_head) {
                    Some(width) if width <= budget.max_cells => next_heads.push(next_head),
                    _ => {
                        exceeded_cells = true;
                        break;
                    }
                }
            }
            if exceeded_cells {
                break (
                    TmOutcome::Stopped,
                    Some(TmStopReason::MaxCells),
                    Message::new("tm.sim.max_cells").with("limit", budget.max_cells),
                );
            }

            // Apply transition
            let mut tape_steps = if record_trace {
                Vec::with_capacity(tm.tapes)
            } else {
                Vec::new()
            };
            for (i, a) in t.actions.iter().enumerate() {
                let old_head = tapes[i].head;
                tapes[i].write(old_head, a.write);
                let next_head = next_heads[i];
                tapes[i].move_to(next_head);
                if record_trace {
                    tape_steps.push(TmTapeStep {
                        written: a.write.and_then(|s| tm.tape.name(s)).map(str::to_owned),
                        head: next_head,
                    });
                }
            }

            state = t.to;
            steps_taken += 1;

            if record_trace {
                trace.push(TmStep {
                    transition: t_idx,
                    state,
                    tapes: tape_steps,
                    message: Message::new("tm.sim.step").with("state", state.0),
                });
            }

            if tm.halting.binary_search(&state).is_ok() {
                if tm.rejecting.binary_search(&state).is_ok() {
                    break (TmOutcome::Rejected, None, Message::new("tm.sim.rejected"));
                } else {
                    break (TmOutcome::Accepted, None, Message::new("tm.sim.accepted"));
                }
            }
        }
    };

    let (output, clean) = extract_output_and_clean(tm, &tapes);
    let snapshots = if record_trace {
        tapes.iter().map(|tape| tape.snapshot(tm)).collect()
    } else {
        Vec::new()
    };

    Ok(RunOutcome {
        report: TmSimulationReport {
            input: input_names,
            outcome,
            reason,
            state,
            trace,
            tapes: snapshots,
            output,
            clean,
            message,
        },
        steps_taken,
    })
}

/// Runs `tm` on `input` (symbol IDs in `tm.input`) up to `budget`.
pub fn simulate_tm(
    tm: &Tm,
    input: &[SymbolId],
    budget: TmBudget,
) -> Result<TmSimulationReport, Message> {
    run_tm_internal(tm, input, budget, true, false).map(|r| r.report)
}

//! Turing machine (TM) data model, canonical JSON, and structural validation.
//!
//! Follows ADR 0073 and Elaine Rich's definitions:
//! `M = (K, Σ, Γ, δ, s, H)` with deterministic transitions on two-way unbounded tapes.
//! `null` in JSON represents the blank symbol (`❑` is reserved and disallowed as a symbol name).

use crate::fsm::{
    Alphabet, MAX_STATES, MAX_SYMBOLS, MAX_TRANSITIONS, StateId, SymbolId, limit_exceeded,
};
use crate::json::MAX_JSON_BYTES;
use crate::message::Message;
use crate::validate::{Issue, MAX_ISSUES, Severity};
use serde::{Deserialize, Serialize};
use std::cmp::Ordering;
use std::collections::{HashSet, VecDeque};

const SCHEMA_VERSION: u32 = 1;
pub(crate) const BLANK_SYMBOL: &str = "❑";
pub(crate) const MAX_TM_TAPES: usize = 1;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum TmKind {
    Tm,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum HeadStart {
    BlankBefore,
    FirstSymbol,
}

/// Tape head move direction. Variant order gives `L < R < S` for canonical transition sorting.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum TmMove {
    L,
    R,
    S,
}

/// One tape's action in a transition (`None` = blank).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct TmAction {
    pub read: Option<SymbolId>,
    pub write: Option<SymbolId>,
    #[serde(rename = "move")]
    pub dir: TmMove,
}

/// A deterministic transition between states with one action per tape.
/// Canonical ordering is `(from, reads, writes, moves, to)` with blank (`None`) before symbols,
/// symbols ordered by `tapeAlphabet` index, and `L < R < S`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct TmTransition {
    pub from: StateId,
    pub to: StateId,
    pub actions: Vec<TmAction>,
}

impl Ord for TmTransition {
    fn cmp(&self, other: &Self) -> Ordering {
        self.from
            .cmp(&other.from)
            .then_with(|| {
                self.actions
                    .iter()
                    .map(|a| a.read)
                    .cmp(other.actions.iter().map(|a| a.read))
            })
            .then_with(|| {
                self.actions
                    .iter()
                    .map(|a| a.write)
                    .cmp(other.actions.iter().map(|a| a.write))
            })
            .then_with(|| {
                self.actions
                    .iter()
                    .map(|a| a.dir)
                    .cmp(other.actions.iter().map(|a| a.dir))
            })
            .then_with(|| self.to.cmp(&other.to))
    }
}

impl PartialOrd for TmTransition {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Tm {
    pub tapes: usize,
    pub head_start: HeadStart,
    pub input: Alphabet,
    pub tape: Alphabet,
    pub states: Vec<StateId>,
    pub start: Option<StateId>,
    pub halting: Vec<StateId>,
    pub rejecting: Vec<StateId>,
    pub transitions: Vec<TmTransition>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts", ts(rename = "Tm"))]
pub(crate) struct TmWire {
    pub schema_version: u32,
    pub kind: TmKind,
    pub tapes: usize,
    pub head_start: HeadStart,
    pub input_alphabet: Vec<String>,
    pub tape_alphabet: Vec<String>,
    pub states: Vec<u32>,
    #[serde(deserialize_with = "Option::deserialize")]
    pub start: Option<u32>,
    pub halting: Vec<u32>,
    pub rejecting: Vec<u32>,
    pub transitions: Vec<TmWireTransition>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts", ts(rename = "TmTransition"))]
pub(crate) struct TmWireTransition {
    pub from: u32,
    pub to: u32,
    pub actions: Vec<TmWireAction>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "ts", ts(rename = "TmAction"))]
pub(crate) struct TmWireAction {
    #[serde(deserialize_with = "Option::deserialize")]
    pub read: Option<String>,
    #[serde(deserialize_with = "Option::deserialize")]
    pub write: Option<String>,
    #[serde(rename = "move")]
    pub dir: TmMove,
}

fn parse_error(e: serde_json::Error) -> Message {
    let key = if e.is_data() {
        "machine.invalid_structure"
    } else {
        "machine.json_invalid"
    };
    Message::new(key)
        .with("line", e.line())
        .with("column", e.column())
}

fn check_unique_states(sorted: &[StateId]) -> Result<(), Message> {
    match sorted.windows(2).find(|w| w[0] == w[1]) {
        Some(w) => Err(Message::new("machine.duplicate_state").with("state", w[0].0)),
        None => Ok(()),
    }
}

fn check_no_blank_glyph(names: &[String]) -> Result<(), Message> {
    if names.iter().any(|s| s == BLANK_SYMBOL) {
        return Err(Message::new("tm.reserved_symbol").with("symbol", BLANK_SYMBOL));
    }
    Ok(())
}

impl Tm {
    #[allow(clippy::too_many_arguments)]
    pub fn new(
        tapes: usize,
        head_start: HeadStart,
        input: Alphabet,
        tape: Alphabet,
        mut states: Vec<StateId>,
        start: Option<StateId>,
        mut halting: Vec<StateId>,
        mut rejecting: Vec<StateId>,
        mut transitions: Vec<TmTransition>,
    ) -> Result<Self, Message> {
        if tapes == 0 || tapes > MAX_TM_TAPES {
            return Err(Message::new("tm.unsupported_tapes").with("tapes", tapes));
        }
        if states.len() > MAX_STATES {
            return Err(limit_exceeded("states", MAX_STATES));
        }
        if transitions.len() > MAX_TRANSITIONS {
            return Err(limit_exceeded("transitions", MAX_TRANSITIONS));
        }
        check_no_blank_glyph(tape.names())?;
        check_no_blank_glyph(input.names())?;

        for name in input.names() {
            if tape.id(name).is_none() {
                return Err(
                    Message::new("tm.input_symbol_not_in_tape").with("symbol", name.as_str())
                );
            }
        }

        states.sort_unstable();
        halting.sort_unstable();
        rejecting.sort_unstable();
        check_unique_states(&states)?;
        check_unique_states(&halting)?;
        check_unique_states(&rejecting)?;

        let known = |s: StateId| states.binary_search(&s).is_ok();
        let unknown_state = |s: StateId| Message::new("machine.unknown_state").with("state", s.0);

        if let Some(s) = start.filter(|&s| !known(s)) {
            return Err(unknown_state(s));
        }
        for &s in &halting {
            if !known(s) {
                return Err(unknown_state(s));
            }
        }
        for &s in &rejecting {
            if !known(s) {
                return Err(unknown_state(s));
            }
            if halting.binary_search(&s).is_err() {
                return Err(Message::new("tm.rejecting_not_halting").with("state", s.0));
            }
        }

        for t in &transitions {
            if !known(t.from) {
                return Err(unknown_state(t.from));
            }
            if !known(t.to) {
                return Err(unknown_state(t.to));
            }
            if t.actions.len() != tapes {
                return Err(Message::new("tm.wrong_action_count")
                    .with("from", t.from.0)
                    .with("to", t.to.0));
            }
            for action in &t.actions {
                if let Some(sym) = action.read.filter(|sym| usize::from(sym.0) >= tape.len()) {
                    return Err(
                        Message::new("tm.unknown_tape_symbol").with("symbol", u32::from(sym.0))
                    );
                }
                if let Some(sym) = action.write.filter(|sym| usize::from(sym.0) >= tape.len()) {
                    return Err(
                        Message::new("tm.unknown_tape_symbol").with("symbol", u32::from(sym.0))
                    );
                }
            }
        }

        transitions.sort_unstable();

        Ok(Tm {
            tapes,
            head_start,
            input,
            tape,
            states,
            start,
            halting,
            rejecting,
            transitions,
        })
    }

    pub fn from_json(input_text: &str) -> Result<Self, Message> {
        if input_text.len() > MAX_JSON_BYTES {
            return Err(limit_exceeded("bytes", MAX_JSON_BYTES));
        }

        let value: serde_json::Value = serde_json::from_str(input_text).map_err(parse_error)?;
        match value
            .get("schemaVersion")
            .and_then(serde_json::Value::as_i64)
        {
            Some(1) => {}
            Some(found) => {
                return Err(Message::new("machine.unsupported_schema_version").with("found", found));
            }
            None => return Err(Message::new("machine.invalid_structure")),
        }

        let wire: TmWire = serde_json::from_str(input_text).map_err(parse_error)?;

        if wire.tapes == 0 || wire.tapes > MAX_TM_TAPES {
            return Err(Message::new("tm.unsupported_tapes").with("tapes", wire.tapes));
        }
        if wire.states.len() > MAX_STATES {
            return Err(limit_exceeded("states", MAX_STATES));
        }
        if wire.transitions.len() > MAX_TRANSITIONS {
            return Err(limit_exceeded("transitions", MAX_TRANSITIONS));
        }
        if wire.input_alphabet.len() > MAX_SYMBOLS || wire.tape_alphabet.len() > MAX_SYMBOLS {
            return Err(limit_exceeded("symbols", MAX_SYMBOLS));
        }

        let tape = Alphabet::new(wire.tape_alphabet)?;
        let input = Alphabet::new(wire.input_alphabet)?;

        let mut transitions = Vec::with_capacity(wire.transitions.len());
        for t in wire.transitions {
            if t.actions.len() != wire.tapes {
                return Err(Message::new("tm.wrong_action_count")
                    .with("from", t.from)
                    .with("to", t.to));
            }
            let mut actions = Vec::with_capacity(t.actions.len());
            for a in t.actions {
                let read = match a.read {
                    None => None,
                    Some(ref name) => match tape.id(name) {
                        Some(id) => Some(id),
                        None => {
                            return Err(Message::new("tm.unknown_tape_symbol")
                                .with("symbol", name.as_str()));
                        }
                    },
                };
                let write = match a.write {
                    None => None,
                    Some(ref name) => match tape.id(name) {
                        Some(id) => Some(id),
                        None => {
                            return Err(Message::new("tm.unknown_tape_symbol")
                                .with("symbol", name.as_str()));
                        }
                    },
                };
                actions.push(TmAction {
                    read,
                    write,
                    dir: a.dir,
                });
            }
            transitions.push(TmTransition {
                from: StateId(t.from),
                to: StateId(t.to),
                actions,
            });
        }

        Tm::new(
            wire.tapes,
            wire.head_start,
            input,
            tape,
            wire.states.into_iter().map(StateId).collect(),
            wire.start.map(StateId),
            wire.halting.into_iter().map(StateId).collect(),
            wire.rejecting.into_iter().map(StateId).collect(),
            transitions,
        )
    }

    pub(crate) fn to_wire(&self) -> TmWire {
        TmWire {
            schema_version: SCHEMA_VERSION,
            kind: TmKind::Tm,
            tapes: self.tapes,
            head_start: self.head_start,
            input_alphabet: self.input.names().to_vec(),
            tape_alphabet: self.tape.names().to_vec(),
            states: self.states.iter().map(|s| s.0).collect(),
            start: self.start.map(|s| s.0),
            halting: self.halting.iter().map(|s| s.0).collect(),
            rejecting: self.rejecting.iter().map(|s| s.0).collect(),
            transitions: self
                .transitions
                .iter()
                .map(|t| TmWireTransition {
                    from: t.from.0,
                    to: t.to.0,
                    actions: t
                        .actions
                        .iter()
                        .map(|a| TmWireAction {
                            read: a
                                .read
                                .and_then(|sym| self.tape.name(sym))
                                .map(str::to_owned),
                            write: a
                                .write
                                .and_then(|sym| self.tape.name(sym))
                                .map(str::to_owned),
                            dir: a.dir,
                        })
                        .collect(),
                })
                .collect(),
        }
    }

    pub fn to_json(&self) -> String {
        serde_json::to_string(&self.to_wire()).expect("plain data always serializes")
    }
}

impl Serialize for Tm {
    fn serialize<S: serde::Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        self.to_wire().serialize(serializer)
    }
}

struct Issues {
    list: Vec<Issue>,
    truncated: bool,
}

impl Issues {
    fn is_full(&self) -> bool {
        self.truncated
    }

    fn push(&mut self, severity: Severity, message: Message) {
        if self.list.len() >= MAX_ISSUES {
            self.truncated = true;
        } else {
            self.list.push(Issue { severity, message });
        }
    }

    fn finish(mut self) -> Vec<Issue> {
        if self.truncated {
            let message = Message::new("fsm.too_many_issues").with("limit", MAX_ISSUES);
            self.list.push(Issue {
                severity: Severity::Warning,
                message,
            });
        }
        self.list
    }
}

fn same_reads(a: &TmTransition, b: &TmTransition) -> bool {
    a.from == b.from
        && a.actions.len() == b.actions.len()
        && a.actions
            .iter()
            .zip(b.actions.iter())
            .all(|(x, y)| x.read == y.read)
}

/// Validates a Turing machine and returns all issues in a deterministic order.
pub fn validate_tm(tm: &Tm) -> Vec<Issue> {
    let mut issues = Issues {
        list: Vec::new(),
        truncated: false,
    };

    // 1. Error: no start state
    if tm.start.is_none() {
        issues.push(Severity::Error, Message::new("tm.no_start_state"));
    }

    // 2. Error: transition from a halting state
    let mut reported_halting = HashSet::new();
    for t in &tm.transitions {
        if issues.is_full() {
            break;
        }
        if tm.halting.binary_search(&t.from).is_ok() && reported_halting.insert(t.from) {
            issues.push(
                Severity::Error,
                Message::new("tm.transition_from_halting_state").with("state", t.from.0),
            );
        }
    }

    // 3. Error: competing transitions (same state and same read tuple; duplicates included).
    // Transitions are sorted by `(from, reads, ...)`, so competing groups are contiguous.
    let n = tm.transitions.len();
    let mut i = 0;
    'groups: while i < n {
        if issues.is_full() {
            break;
        }
        let mut end = i + 1;
        while end < n && same_reads(&tm.transitions[i], &tm.transitions[end]) {
            end += 1;
        }
        let from = tm.transitions[i].from.0;
        for first in i..end {
            for second in (first + 1)..end {
                if issues.is_full() {
                    break 'groups;
                }
                issues.push(
                    Severity::Error,
                    Message::new("tm.competing_transitions")
                        .with("from", from)
                        .with("first", first as i64)
                        .with("second", second as i64),
                );
            }
        }
        i = end;
    }

    // 4. Warning: no halting state
    if tm.halting.is_empty() {
        issues.push(Severity::Warning, Message::new("tm.no_halting_state"));
    }

    // 5. Warning: unreachable states
    if let Some(start) = tm.start {
        let mut visited = HashSet::new();
        let mut queue = VecDeque::new();
        visited.insert(start);
        queue.push_back(start);

        while let Some(current) = queue.pop_front() {
            let begin = tm.transitions.partition_point(|t| t.from < current);
            for t in &tm.transitions[begin..] {
                if t.from != current {
                    break;
                }
                if visited.insert(t.to) {
                    queue.push_back(t.to);
                }
            }
        }

        for &s in &tm.states {
            if issues.is_full() {
                break;
            }
            if !visited.contains(&s) {
                issues.push(
                    Severity::Warning,
                    Message::new("tm.unreachable_state").with("state", s.0),
                );
            }
        }
    }

    issues.finish()
}

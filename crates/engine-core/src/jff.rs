//! Reading and writing JFLAP `.jff` files for finite automata (XML). Files are untrusted input:
//! the size is limited, DTDs are refused, and every problem comes back as a message.
//!
//! A file holds `<state id name>` elements (with `<x>`, `<y>`, `<initial/>`, `<final/>`) and
//! `<transition>` elements (`<from>`, `<to>`, `<read>`). An empty `<read/>` is an ε-transition.
//! There is no alphabet in the file: it is the set of characters that the transitions read.
//! JFLAP reads a label of several characters one character after the other, so on import such a
//! transition becomes a chain of transitions through new states, and a note says so. A symbol
//! with several characters cannot be written back, because JFLAP has no such thing.

use crate::fsm::{Alphabet, Fsm, FsmKind, MAX_STATES, StateId, Transition};
use crate::message::Message;
use crate::pda::{MAX_PDA_STRING, Pda, PdaKind, PdaTransition};
use roxmltree::{Document, Node, ParsingOptions};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeSet, HashMap, HashSet};
use std::fmt::Write;
use std::str::FromStr;

pub const MAX_JFF_BYTES: usize = 1024 * 1024;
const MAX_JFF_NODES: u32 = 200_000;

/// A state as the file describes it. Names and positions belong to the UI, not to the machine.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct JffState {
    pub id: StateId,
    pub name: String,
    pub x: f64,
    pub y: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct Jff {
    #[cfg_attr(feature = "ts", ts(as = "crate::json::Wire"))]
    pub fsm: Fsm,
    /// Every state of the machine, by id. This includes the states that were added for labels with
    /// several characters.
    pub states: Vec<JffState>,
    /// What was changed on import, for example `jff.label_expanded { label, from, to }`.
    pub notes: Vec<Message>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct PdaJff {
    #[cfg_attr(feature = "ts", ts(as = "crate::pda::PdaWire"))]
    pub pda: Pda,
    pub states: Vec<JffState>,
}

pub(crate) fn limit_exceeded(what: &str, limit: usize) -> Message {
    Message::new("machine.limit_exceeded")
        .with("what", what)
        .with("limit", limit)
}

pub(crate) fn parse_document(xml: &str) -> Result<Document<'_>, Message> {
    if xml.len() > MAX_JFF_BYTES {
        return Err(limit_exceeded("bytes", MAX_JFF_BYTES));
    }
    let options = ParsingOptions {
        allow_dtd: false,
        nodes_limit: MAX_JFF_NODES,
        entity_resolver: None,
    };
    Document::parse_with_options(xml, options).map_err(|e| {
        let at = e.pos();
        Message::new("jff.xml_invalid")
            .with("line", at.row)
            .with("column", at.col)
    })
}

pub(crate) fn invalid_structure(doc: &Document, element: &str, node: Node) -> Message {
    Message::new("jff.invalid_structure")
        .with("element", element)
        .with("line", doc.text_pos_at(node.range().start).row)
}

fn check_structure_and_type<'a, 'i>(
    doc: &'a Document<'i>,
    expected_type: &str,
) -> Result<Node<'a, 'i>, Message> {
    let root = doc.root_element();
    if root.tag_name().name() != "structure" {
        return Err(invalid_structure(doc, "structure", root));
    }
    let kind = child(root, "type").ok_or_else(|| invalid_structure(doc, "type", root))?;
    let kind = kind.text().unwrap_or("").trim();
    if kind != expected_type {
        let shown: String = kind.chars().take(32).collect();
        return Err(Message::new("jff.unsupported_type").with("type", shown));
    }
    child(root, "automaton").ok_or_else(|| invalid_structure(doc, "automaton", root))
}

pub(crate) fn child<'a, 'i>(node: Node<'a, 'i>, name: &str) -> Option<Node<'a, 'i>> {
    node.children()
        .find(|c| c.is_element() && c.tag_name().name() == name)
}

pub(crate) fn children<'a, 'i>(
    node: Node<'a, 'i>,
    name: &'a str,
) -> impl Iterator<Item = Node<'a, 'i>> + 'a {
    node.children()
        .filter(move |c| c.is_element() && c.tag_name().name() == name)
}

/// Reads a text element as `T`, or says which element is wrong.
pub(crate) fn number<T: FromStr>(
    parent: Node,
    name: &str,
    bad: &dyn Fn(&str, Node) -> Message,
) -> Result<T, Message> {
    let node = child(parent, name).ok_or_else(|| bad(name, parent))?;
    node.text()
        .unwrap_or("")
        .trim()
        .parse()
        .map_err(|_| bad(name, node))
}

pub(crate) fn coordinate(
    node: Node,
    name: &str,
    bad: &dyn Fn(&str, Node) -> Message,
) -> Result<f64, Message> {
    match child(node, name) {
        None => Ok(0.0),
        Some(c) => match c.text().unwrap_or("").trim().parse::<f64>() {
            Ok(v) if v.is_finite() => Ok(v),
            _ => Err(bad(name, c)),
        },
    }
}

struct ParsedStates {
    states: Vec<JffState>,
    starts: Vec<StateId>,
    accepting: Vec<StateId>,
}

fn read_states<'a, 'i>(
    automaton: Node<'a, 'i>,
    bad: &dyn Fn(&str, Node) -> Message,
) -> Result<ParsedStates, Message> {
    let mut states: Vec<JffState> = Vec::new();
    let mut starts = Vec::new();
    let mut accepting = Vec::new();
    for node in children(automaton, "state") {
        let id = node
            .attribute("id")
            .and_then(|v| v.trim().parse::<u32>().ok())
            .map(StateId)
            .ok_or_else(|| bad("state", node))?;
        if states.len() >= MAX_STATES {
            return Err(limit_exceeded("states", MAX_STATES));
        }
        let name = node
            .attribute("name")
            .map_or_else(|| format!("q{}", id.0), str::to_owned);
        states.push(JffState {
            id,
            name,
            x: coordinate(node, "x", bad)?,
            y: coordinate(node, "y", bad)?,
        });
        if child(node, "initial").is_some() {
            starts.push(id);
        }
        if child(node, "final").is_some() {
            accepting.push(id);
        }
    }
    if starts.len() > 1 {
        return Err(Message::new("jff.multiple_initial_states"));
    }
    Ok(ParsedStates {
        states,
        starts,
        accepting,
    })
}

/// Reads a `.jff` file of type `fa`.
pub fn parse_jff(xml: &str) -> Result<Jff, Message> {
    let doc = parse_document(xml)?;
    let bad = |element: &str, node: Node| invalid_structure(&doc, element, node);
    let automaton = check_structure_and_type(&doc, "fa")?;

    // States.
    let ParsedStates {
        mut states,
        starts,
        accepting,
    } = read_states(automaton, &bad)?;

    // Transitions. A label of several characters becomes a chain through new states.
    let mut next_id = states
        .iter()
        .map(|s| s.id.0)
        .max()
        .map_or(Some(0), |m| m.checked_add(1))
        .ok_or_else(|| limit_exceeded("states", MAX_STATES))?;
    let position: HashMap<StateId, (f64, f64)> =
        states.iter().rev().map(|s| (s.id, (s.x, s.y))).collect();
    let mut notes = Vec::new();
    let mut edges: Vec<(StateId, Option<char>, StateId)> = Vec::new();
    for node in children(automaton, "transition") {
        let from = StateId(number(node, "from", &bad)?);
        let to = StateId(number(node, "to", &bad)?);
        let read = child(node, "read").ok_or_else(|| bad("read", node))?;
        let label: Vec<char> = read.text().unwrap_or("").chars().collect();
        match label.as_slice() {
            [] => edges.push((from, None, to)),
            [c] => edges.push((from, Some(*c), to)),
            _ => {
                let extra = label.len() - 1;
                if states.len() + extra > MAX_STATES {
                    return Err(limit_exceeded("states", MAX_STATES));
                }
                notes.push(
                    Message::new("jff.label_expanded")
                        .with("label", label.iter().collect::<String>())
                        .with("from", from.0)
                        .with("to", to.0),
                );
                let (x1, y1) = position.get(&from).copied().unwrap_or((0.0, 0.0));
                let (x2, y2) = position.get(&to).copied().unwrap_or((0.0, 0.0));
                let mut before = from;
                for (i, c) in label.iter().enumerate() {
                    let after = if i == extra {
                        to
                    } else {
                        let id = StateId(next_id);
                        next_id = next_id
                            .checked_add(1)
                            .ok_or_else(|| limit_exceeded("states", MAX_STATES))?;
                        let t = (i + 1) as f64 / label.len() as f64;
                        states.push(JffState {
                            id,
                            name: format!("m{}", id.0),
                            x: x1 + (x2 - x1) * t,
                            y: y1 + (y2 - y1) * t,
                        });
                        id
                    };
                    edges.push((before, Some(*c), after));
                    before = after;
                }
            }
        }
    }

    // The alphabet is the sorted set of characters that are read.
    let chars: Vec<char> = edges
        .iter()
        .filter_map(|e| e.1)
        .collect::<BTreeSet<char>>()
        .into_iter()
        .collect();
    let alphabet = Alphabet::new(chars.iter().map(char::to_string).collect())?;
    let transitions: Vec<Transition> = edges
        .iter()
        .map(|&(from, on, to)| Transition {
            from,
            on: on.and_then(|c| alphabet.id(&c.to_string())),
            to,
        })
        .collect();
    let mut seen = HashSet::new();
    let deterministic = edges
        .iter()
        .all(|&(from, on, _)| on.is_some_and(|c| seen.insert((from, c))));

    states.sort_by_key(|s| s.id);
    let fsm = Fsm::new(
        if deterministic {
            FsmKind::Dfsm
        } else {
            FsmKind::Ndfsm
        },
        alphabet,
        states.iter().map(|s| s.id).collect(),
        starts.first().copied(),
        accepting,
        transitions,
    )?;
    Ok(Jff { fsm, states, notes })
}

/// A character that XML 1.0 can hold.
fn xml_char(c: char) -> bool {
    matches!(c, '\t' | '\n' | '\r' | '\u{20}'..='\u{D7FF}' | '\u{E000}'..='\u{FFFD}' | '\u{10000}'..='\u{10FFFF}')
}

/// Escapes text for an element or an attribute. Characters that XML cannot hold become `?`, and
/// tabs and line breaks in names become spaces.
pub(crate) fn escape(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for c in text.chars() {
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&apos;"),
            '\t' | '\n' | '\r' => out.push(' '),
            c if xml_char(c) => out.push(c),
            _ => out.push('?'),
        }
    }
    out
}

pub(crate) fn write_states(
    out: &mut String,
    states: &[StateId],
    start: Option<StateId>,
    accepting: &[StateId],
    layout: &[JffState],
) {
    let given: HashMap<StateId, &JffState> = layout.iter().map(|s| (s.id, s)).collect();
    for (i, &id) in states.iter().enumerate() {
        let (name, x, y) = match given.get(&id) {
            Some(s) if s.x.is_finite() && s.y.is_finite() => (s.name.clone(), s.x, s.y),
            other => (
                other.map_or_else(|| format!("q{}", id.0), |s| s.name.clone()),
                100.0 + 130.0 * (i % 6) as f64,
                100.0 + 130.0 * (i / 6) as f64,
            ),
        };
        let _ = write!(
            out,
            "\t\t<state id=\"{}\" name=\"{}\">\n\t\t\t<x>{x:.1}</x>\n\t\t\t<y>{y:.1}</y>\n",
            id.0,
            escape(&name)
        );
        if start == Some(id) {
            out.push_str("\t\t\t<initial/>\n");
        }
        if accepting.binary_search(&id).is_ok() {
            out.push_str("\t\t\t<final/>\n");
        }
        out.push_str("\t\t</state>\n");
    }
}

/// Writes a `.jff` file. `layout` gives names and positions; a state with no entry gets the
/// name `q<id>` and a place on a grid. Returns an error message if a symbol has more than one
/// character, because JFLAP cannot hold it. Symbols that no transition reads are not written.
pub fn to_jff(fsm: &Fsm, layout: &[JffState]) -> Result<String, Message> {
    if let Some(symbol) = fsm.alphabet.names().iter().find(|n| n.chars().count() != 1) {
        return Err(Message::new("jff.symbol_not_single_character").with("symbol", symbol.as_str()));
    }
    let mut out = String::from(
        "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"no\"?>\n<structure>\n\t<type>fa</type>\n\t<automaton>\n",
    );
    write_states(&mut out, &fsm.states, fsm.start, &fsm.accepting, layout);
    for t in &fsm.transitions {
        let _ = write!(
            out,
            "\t\t<transition>\n\t\t\t<from>{}</from>\n\t\t\t<to>{}</to>\n",
            t.from.0, t.to.0
        );
        match t.on.and_then(|s| fsm.alphabet.name(s)) {
            Some(symbol) => {
                let _ = writeln!(out, "\t\t\t<read>{}</read>", escape(symbol));
            }
            None => out.push_str("\t\t\t<read/>\n"),
        }
        out.push_str("\t\t</transition>\n");
    }
    out.push_str("\t</automaton>\n</structure>\n");
    Ok(out)
}

/// Reads a `.jff` file of type `pda`.
pub fn parse_pda_jff(xml: &str) -> Result<PdaJff, Message> {
    let doc = parse_document(xml)?;
    let bad = |element: &str, node: Node| invalid_structure(&doc, element, node);
    let automaton = check_structure_and_type(&doc, "pda")?;

    let ParsedStates {
        mut states,
        starts,
        accepting,
    } = read_states(automaton, &bad)?;

    struct RawTransition {
        from: StateId,
        to: StateId,
        read: Option<char>,
        pop: Vec<char>,
        push: Vec<char>,
    }

    let mut raw_transitions = Vec::new();
    let mut input_chars = BTreeSet::new();
    let mut stack_chars = BTreeSet::new();

    for node in children(automaton, "transition") {
        let from = StateId(number(node, "from", &bad)?);
        let to = StateId(number(node, "to", &bad)?);
        let read_node = child(node, "read").ok_or_else(|| bad("read", node))?;
        let read_chars: Vec<char> = read_node.text().unwrap_or("").chars().collect();
        let read = match read_chars.as_slice() {
            [] => None,
            [c] => {
                input_chars.insert(*c);
                Some(*c)
            }
            _ => {
                let label: String = read_chars.into_iter().collect();
                return Err(Message::new("jff.pda_read_not_single")
                    .with("label", label)
                    .with("from", from.0)
                    .with("to", to.0));
            }
        };

        let pop_node = child(node, "pop").ok_or_else(|| bad("pop", node))?;
        let pop_chars: Vec<char> = pop_node.text().unwrap_or("").chars().collect();
        if pop_chars.len() > MAX_PDA_STRING {
            return Err(limit_exceeded("pda_string", MAX_PDA_STRING));
        }
        for &c in &pop_chars {
            stack_chars.insert(c);
        }

        let push_node = child(node, "push").ok_or_else(|| bad("push", node))?;
        let push_chars: Vec<char> = push_node.text().unwrap_or("").chars().collect();
        if push_chars.len() > MAX_PDA_STRING {
            return Err(limit_exceeded("pda_string", MAX_PDA_STRING));
        }
        for &c in &push_chars {
            stack_chars.insert(c);
        }

        raw_transitions.push(RawTransition {
            from,
            to,
            read,
            pop: pop_chars,
            push: push_chars,
        });
    }

    let input_alphabet = Alphabet::new(input_chars.into_iter().map(|c| c.to_string()).collect())?;
    let stack_alphabet = Alphabet::new(stack_chars.into_iter().map(|c| c.to_string()).collect())?;

    let mut transitions = Vec::with_capacity(raw_transitions.len());
    for t in raw_transitions {
        let mut pop = Vec::with_capacity(t.pop.len());
        for c in t.pop {
            let id = stack_alphabet.id(&c.to_string()).ok_or_else(|| {
                Message::new("machine.unknown_symbol").with("symbol", c.to_string())
            })?;
            pop.push(id);
        }
        let mut push = Vec::with_capacity(t.push.len());
        for c in t.push {
            let id = stack_alphabet.id(&c.to_string()).ok_or_else(|| {
                Message::new("machine.unknown_symbol").with("symbol", c.to_string())
            })?;
            push.push(id);
        }
        transitions.push(PdaTransition {
            from: t.from,
            to: t.to,
            read: t.read.and_then(|c| input_alphabet.id(&c.to_string())),
            pop,
            push,
        });
    }

    states.sort_by_key(|s| s.id);
    let state_ids = states.iter().map(|s| s.id).collect();

    let pda = Pda::new(
        PdaKind::Ndpda,
        input_alphabet,
        stack_alphabet,
        state_ids,
        starts.first().copied(),
        accepting,
        transitions,
    )?;

    Ok(PdaJff { pda, states })
}

/// Writes a PDA `.jff` file. `layout` gives names and positions; a state with no entry gets the
/// name `q<id>` and a place on a grid. Returns an error message if an input symbol or a stack symbol
/// has more than one character, because JFLAP cannot hold it.
pub fn to_pda_jff(pda: &Pda, layout: &[JffState]) -> Result<String, Message> {
    if let Some(symbol) = pda.input.names().iter().find(|n| n.chars().count() != 1) {
        return Err(Message::new("jff.symbol_not_single_character").with("symbol", symbol.as_str()));
    }
    if let Some(symbol) = pda.stack.names().iter().find(|n| n.chars().count() != 1) {
        return Err(Message::new("jff.symbol_not_single_character").with("symbol", symbol.as_str()));
    }
    let mut out = String::from(
        "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"no\"?>\n<structure>\n\t<type>pda</type>\n\t<automaton>\n",
    );
    write_states(&mut out, &pda.states, pda.start, &pda.accepting, layout);
    for t in &pda.transitions {
        let _ = write!(
            out,
            "\t\t<transition>\n\t\t\t<from>{}</from>\n\t\t\t<to>{}</to>\n",
            t.from.0, t.to.0
        );
        match t.read.and_then(|s| pda.input.name(s)) {
            Some(symbol) => {
                let _ = writeln!(out, "\t\t\t<read>{}</read>", escape(symbol));
            }
            None => out.push_str("\t\t\t<read/>\n"),
        }
        if t.pop.is_empty() {
            out.push_str("\t\t\t<pop/>\n");
        } else {
            out.push_str("\t\t\t<pop>");
            for &sym in &t.pop {
                let name = pda.stack.name(sym).ok_or_else(|| {
                    Message::new("machine.unknown_symbol").with("symbol", u32::from(sym.0))
                })?;
                out.push_str(&escape(name));
            }
            out.push_str("</pop>\n");
        }
        if t.push.is_empty() {
            out.push_str("\t\t\t<push/>\n");
        } else {
            out.push_str("\t\t\t<push>");
            for &sym in &t.push {
                let name = pda.stack.name(sym).ok_or_else(|| {
                    Message::new("machine.unknown_symbol").with("symbol", u32::from(sym.0))
                })?;
                out.push_str(&escape(name));
            }
            out.push_str("</push>\n");
        }
        out.push_str("\t\t</transition>\n");
    }
    out.push_str("\t</automaton>\n</structure>\n");
    Ok(out)
}

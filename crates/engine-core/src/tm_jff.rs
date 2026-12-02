//! Reading and writing JFLAP `.jff` files for single-tape Turing machines (ADR 0073).

use crate::fsm::{Alphabet, MAX_STATES, MAX_TRANSITIONS, StateId};
use crate::jff::{
    JffState, child, children, coordinate, escape, invalid_structure, limit_exceeded, number,
    parse_document, write_states,
};
use crate::message::Message;
use crate::tm::{BLANK_SYMBOL, HeadStart, Tm, TmAction, TmMove, TmTransition};
use roxmltree::Node;
use serde::Serialize;
use std::collections::{BTreeSet, HashMap};
use std::fmt::Write;

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct TmJff {
    #[cfg_attr(feature = "ts", ts(as = "crate::tm::TmWire"))]
    pub machine: Tm,
    pub states: Vec<JffState>,
    pub notes: Vec<Message>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct TmJffExport {
    pub xml: String,
    pub notes: Vec<Message>,
}

fn check_tape_attr(node: Node, bad: &dyn Fn(&str, Node) -> Message) -> Result<(), Message> {
    if let Some(raw) = node.attribute("tape") {
        let n: usize = raw.trim().parse().map_err(|_| bad("tape", node))?;
        if n != 1 {
            return Err(Message::new("tm.unsupported_tapes").with("tapes", n));
        }
    }
    Ok(())
}

fn parse_jff_symbol(
    node: Node,
    from: StateId,
    to: StateId,
    symbols: &mut BTreeSet<char>,
) -> Result<Option<char>, Message> {
    let text = node.text().unwrap_or("");
    let chars: Vec<char> = text.chars().collect();
    match chars.as_slice() {
        [] => Ok(None),
        ['~'] => Err(Message::new("tm.jff_wildcard")),
        [c] => {
            symbols.insert(*c);
            Ok(Some(*c))
        }
        _ => Err(Message::new("tm.jff_symbol_not_single")
            .with("from", from.0)
            .with("to", to.0)),
    }
}

fn element_is_empty(node: Node) -> bool {
    node.children()
        .all(|c| !c.is_element() && c.text().is_none_or(|t| t.trim().is_empty()))
}

/// Reads a `.jff` file of type `turing` (one tape only).
pub fn parse_tm_jff(xml: &str) -> Result<TmJff, Message> {
    let doc = parse_document(xml)?;
    let bad = |element: &str, node: Node| invalid_structure(&doc, element, node);
    let root = doc.root_element();
    if root.tag_name().name() != "structure" {
        return Err(bad("structure", root));
    }

    let kind_node = child(root, "type").ok_or_else(|| bad("type", root))?;
    let kind = kind_node.text().unwrap_or("").trim();
    if kind == "turingbb" {
        return Err(Message::new("tm.jff_blocks_unsupported"));
    }
    if kind != "turing" {
        let shown: String = kind.chars().take(32).collect();
        return Err(Message::new("jff.unsupported_type").with("type", shown));
    }

    if let Some(tapes_node) = child(root, "tapes") {
        let n: usize = tapes_node
            .text()
            .unwrap_or("")
            .trim()
            .parse()
            .map_err(|_| bad("tapes", tapes_node))?;
        if n != 1 {
            return Err(Message::new("tm.unsupported_tapes").with("tapes", n));
        }
    }

    let automaton = child(root, "automaton").ok_or_else(|| bad("automaton", root))?;
    if let Some(tapes_node) = child(automaton, "tapes") {
        let n: usize = tapes_node
            .text()
            .unwrap_or("")
            .trim()
            .parse()
            .map_err(|_| bad("tapes", tapes_node))?;
        if n != 1 {
            return Err(Message::new("tm.unsupported_tapes").with("tapes", n));
        }
    }

    let mut states: Vec<JffState> = Vec::new();
    let mut starts: Vec<StateId> = Vec::new();
    let mut halting: Vec<StateId> = Vec::new();

    for node in automaton.children().filter(|c| c.is_element()) {
        let tag_name = node.tag_name().name();
        if tag_name != "state" && tag_name != "block" {
            continue;
        }
        if tag_name == "block" {
            if child(node, "automaton").is_some() {
                return Err(Message::new("tm.jff_blocks_unsupported"));
            }
            if let Some(tag_el) = child(node, "tag") {
                let target_name = tag_el.text().unwrap_or("").trim();
                if !target_name.is_empty()
                    && let Some(def) = child(root, target_name)
                    && !element_is_empty(def)
                {
                    return Err(Message::new("tm.jff_blocks_unsupported"));
                }
            }
        }

        let id = node
            .attribute("id")
            .and_then(|v| v.trim().parse::<u32>().ok())
            .map(StateId)
            .ok_or_else(|| bad(tag_name, node))?;
        if states.len() >= MAX_STATES {
            return Err(limit_exceeded("states", MAX_STATES));
        }
        let name = node
            .attribute("name")
            .map_or_else(|| format!("q{}", id.0), str::to_owned);
        states.push(JffState {
            id,
            name,
            x: coordinate(node, "x", &bad)?,
            y: coordinate(node, "y", &bad)?,
        });
        if child(node, "initial").is_some() {
            starts.push(id);
        }
        if child(node, "final").is_some() {
            halting.push(id);
        }
    }

    if starts.len() > 1 {
        return Err(Message::new("jff.multiple_initial_states"));
    }

    struct RawEdge {
        from: StateId,
        to: StateId,
        read: Option<char>,
        write: Option<char>,
        dir: TmMove,
    }

    let mut raw_edges = Vec::new();
    let mut symbol_chars = BTreeSet::new();

    for node in children(automaton, "transition") {
        if raw_edges.len() >= MAX_TRANSITIONS {
            return Err(limit_exceeded("transitions", MAX_TRANSITIONS));
        }
        let from = StateId(number(node, "from", &bad)?);
        let to = StateId(number(node, "to", &bad)?);

        let reads: Vec<Node> = children(node, "read").collect();
        let writes: Vec<Node> = children(node, "write").collect();
        let moves: Vec<Node> = children(node, "move").collect();

        if reads.len() > 1 || writes.len() > 1 || moves.len() > 1 {
            let tapes = reads.len().max(writes.len()).max(moves.len());
            return Err(Message::new("tm.unsupported_tapes").with("tapes", tapes));
        }

        let read_node = reads.first().copied().ok_or_else(|| bad("read", node))?;
        let write_node = writes.first().copied().ok_or_else(|| bad("write", node))?;
        let move_node = moves.first().copied().ok_or_else(|| bad("move", node))?;

        check_tape_attr(read_node, &bad)?;
        check_tape_attr(write_node, &bad)?;
        check_tape_attr(move_node, &bad)?;

        let read = parse_jff_symbol(read_node, from, to, &mut symbol_chars)?;
        let write = parse_jff_symbol(write_node, from, to, &mut symbol_chars)?;
        let dir = match move_node.text().unwrap_or("").trim() {
            "L" => TmMove::L,
            "R" => TmMove::R,
            "S" => TmMove::S,
            _ => return Err(bad("move", move_node)),
        };

        raw_edges.push(RawEdge {
            from,
            to,
            read,
            write,
            dir,
        });
    }

    let names: Vec<String> = symbol_chars.into_iter().map(|c| c.to_string()).collect();
    if names.iter().any(|s| s == BLANK_SYMBOL) {
        return Err(Message::new("tm.reserved_symbol").with("symbol", BLANK_SYMBOL));
    }
    let tape_alphabet = Alphabet::new(names.clone())?;
    let input_alphabet = Alphabet::new(names)?;

    let mut transitions = Vec::with_capacity(raw_edges.len());
    for e in raw_edges {
        let read = match e.read {
            None => None,
            Some(c) => tape_alphabet.id(&c.to_string()),
        };
        let write = match e.write {
            None => None,
            Some(c) => tape_alphabet.id(&c.to_string()),
        };
        transitions.push(TmTransition {
            from: e.from,
            to: e.to,
            actions: vec![TmAction {
                read,
                write,
                dir: e.dir,
            }],
        });
    }

    states.sort_by_key(|s| s.id);
    let state_ids = states.iter().map(|s| s.id).collect();
    let machine = Tm::new(
        1,
        HeadStart::FirstSymbol,
        input_alphabet,
        tape_alphabet,
        state_ids,
        starts.first().copied(),
        halting,
        Vec::new(),
        transitions,
    )?;

    let notes = vec![Message::new("tm.jff_alphabets_merged")];
    Ok(TmJff {
        machine,
        states,
        notes,
    })
}

fn smallest_unused_id(sorted_states: &[StateId]) -> Result<StateId, Message> {
    let mut candidate = 0u32;
    for &s in sorted_states {
        if s.0 == candidate {
            candidate = candidate
                .checked_add(1)
                .ok_or_else(|| limit_exceeded("states", MAX_STATES))?;
        } else if s.0 > candidate {
            break;
        }
    }
    Ok(StateId(candidate))
}

fn write_transition(
    out: &mut String,
    from: StateId,
    to: StateId,
    read: Option<&str>,
    write: Option<&str>,
    dir: TmMove,
) {
    let _ = write!(
        out,
        "\t\t<transition>\n\t\t\t<from>{}</from>\n\t\t\t<to>{}</to>\n",
        from.0, to.0
    );
    match read {
        Some(symbol) => {
            let _ = writeln!(out, "\t\t\t<read>{}</read>", escape(symbol));
        }
        None => out.push_str("\t\t\t<read/>\n"),
    }
    match write {
        Some(symbol) => {
            let _ = writeln!(out, "\t\t\t<write>{}</write>", escape(symbol));
        }
        None => out.push_str("\t\t\t<write/>\n"),
    }
    let dir_str = match dir {
        TmMove::L => "L",
        TmMove::R => "R",
        TmMove::S => "S",
    };
    let _ = writeln!(out, "\t\t\t<move>{dir_str}</move>\n\t\t</transition>");
}

/// Writes a single-tape Turing machine as comment-free JFLAP `.jff` XML.
pub fn to_tm_jff(tm: &Tm, layout: &[JffState]) -> Result<TmJffExport, Message> {
    if tm.tapes != 1 {
        return Err(Message::new("tm.unsupported_tapes").with("tapes", tm.tapes));
    }
    if let Some(symbol) = tm.tape.names().iter().find(|n| n.chars().count() != 1) {
        return Err(Message::new("jff.symbol_not_single_character").with("symbol", symbol.as_str()));
    }
    if tm.tape.names().iter().any(|n| n == "~") {
        return Err(Message::new("tm.jff_wildcard"));
    }

    let mut notes = Vec::new();
    let mut states = tm.states.clone();
    let mut full_layout: Vec<JffState> = layout.to_vec();
    let mut start = tm.start;

    // Halting states that are NOT rejecting get `<final/>`; rejecting states are ordinary states.
    let accepting_halting: Vec<StateId> = tm
        .halting
        .iter()
        .copied()
        .filter(|s| tm.rejecting.binary_search(s).is_err())
        .collect();

    if !tm.rejecting.is_empty() {
        notes.push(Message::new("tm.jff_reject_states").with("count", tm.rejecting.len()));
    }

    let mut added_start: Option<(StateId, StateId)> = None;
    if tm.head_start == HeadStart::BlankBefore
        && let Some(old_start) = tm.start
    {
        if states.len() >= MAX_STATES {
            return Err(limit_exceeded("states", MAX_STATES));
        }
        let extra_transitions = tm
            .tape
            .len()
            .checked_add(1)
            .ok_or_else(|| limit_exceeded("transitions", MAX_TRANSITIONS))?;
        let total_transitions = tm
            .transitions
            .len()
            .checked_add(extra_transitions)
            .ok_or_else(|| limit_exceeded("transitions", MAX_TRANSITIONS))?;
        if total_transitions > MAX_TRANSITIONS {
            return Err(limit_exceeded("transitions", MAX_TRANSITIONS));
        }

        let new_id = smallest_unused_id(&states)?;
        states.push(new_id);
        states.sort_unstable();

        let given: HashMap<StateId, &JffState> = layout.iter().map(|s| (s.id, s)).collect();
        let (x, y) = match given.get(&old_start) {
            Some(s) if s.x.is_finite() && s.y.is_finite() => (s.x - 130.0, s.y),
            _ => (0.0, 100.0),
        };
        full_layout.push(JffState {
            id: new_id,
            name: String::from("start"),
            x,
            y,
        });
        start = Some(new_id);
        added_start = Some((new_id, old_start));
        notes.push(Message::new("tm.jff_added_start"));
    }

    let mut out = String::from(
        "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"no\"?>\n<structure>\n\t<type>turing</type>\n\t<automaton>\n",
    );
    write_states(&mut out, &states, start, &accepting_halting, &full_layout);

    if let Some((new_start, old_start)) = added_start {
        write_transition(&mut out, new_start, old_start, None, None, TmMove::L);
        for name in tm.tape.names() {
            write_transition(
                &mut out,
                new_start,
                old_start,
                Some(name.as_str()),
                Some(name.as_str()),
                TmMove::L,
            );
        }
    }

    for t in &tm.transitions {
        if tm.rejecting.binary_search(&t.from).is_ok() {
            continue;
        }
        let a = &t.actions[0];
        let read = a.read.and_then(|s| tm.tape.name(s));
        let write = a.write.and_then(|s| tm.tape.name(s));
        write_transition(&mut out, t.from, t.to, read, write, a.dir);
    }

    out.push_str("\t</automaton>\n</structure>\n");
    Ok(TmJffExport { xml: out, notes })
}

# 0074. Turing macro notation without variables, and its expansion

Status: accepted when the owner merges the pull request that adds it (2026-12-02).

## Format (one tape)

```json
{"schemaVersion":1,"kind":"tm-macro","headStart":"blankBefore",
 "inputAlphabet":["a","b"],"tapeAlphabet":["a","b"],"start":0,
 "nodes":[{"id":0,"machine":{"type":"right"}}],
 "arrows":[{"from":0,"to":0,"on":{"symbols":["a","b"],"negate":false}}]}
```

- `machine` is `{"type":"write","symbol":null|"x"}`, `{"type":"left"}`, `{"type":"right"}`, `{"type":"halt","kind":"h"|"y"|"n"}` or `{"type":"find","direction":"L"|"R","symbols":[...],"negate":false}`.
- `on` is `null` (any symbol) or a set of symbols (`null` is the blank), possibly negated.
- No variables and no nesting in this version. At most 500 nodes and 2,000 arrows. Unknown fields refused; 1 MiB.

## Meaning

The start node runs. When a basic machine finishes, the symbol under the head picks the one arrow from that node whose condition matches; if none matches, the whole machine halts (`h`). A `halt` node ends the whole machine with its kind and has no arrows out. `find` moves at least once and stops on the first matching cell.

Errors: `tm_macro.no_start`, `tm_macro.overlapping_arrows {node}`, `tm_macro.arrow_from_halt {node}`, `tm_macro.empty_condition {node}`.

## Expansion to a standard machine

For each reachable node, a state `do`; for a node that is not a halt, a state `after` that dispatches; for `find`, also a state `scan`. All dispatch moves are `S`.

- `write x`: `do`, on every symbol, writes x, `S`, to `after`.
- `left`, `right`: `do`, on every symbol, rewrites it, moves, to `after`.
- `find`: `do` rewrites, moves, to `scan`; `scan` on a match rewrites, `S`, to `after`; otherwise rewrites, moves, stays in `scan`.
- `halt`: `do` is a halting state (`n` is also rejecting).
- `after`: on a symbol matched by an arrow to M, `S` to `do` of M; else `S` to one shared halting state.

Order is by node id, then by symbol with the blank first. The state and transition counts are computed and checked against the machine limits before anything is built. The trace has one step per node (`tm_macro.expanded_node {node, states}`).

Test: an interpreter of the macro written in the test file, independent of the expansion, agrees on verdict, final tape and head for every input up to length 5.

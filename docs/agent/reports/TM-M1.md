# Report: TM-M1 — One-tape engine, second WASM module, `.jff`

- **Task:** TM-M1
- **Branch:** `task/TM-M1-engine` (cut from `origin/staging` at `1ed1881`)
- **Design reference:** `docs/decisions/0073-turing-machine-engine.md`
- **Status:** `done`

## Summary of changes

Implemented the pure-Rust 1-tape Turing machine engine in `crates/engine-core`, exposed it through a dedicated second WASM crate (`crates/engine-tm-wasm`) built to `web/src/lib/engine/tm-wasm`, added the isolated Turing web worker/client (`web/src/lib/engine/tm-*.ts`), extended TypeScript type generation and golden samples (`crates/engine-core/src/ts.rs`, `tests/ts_export.rs`), added 50 differential DTM fixtures generated with pinned `automata-lib==9.2.0` (`tools/gen_fixtures.py`, `crates/engine-core/tests/fixtures/tm.json`, `tests/tm_differential.rs`), and documented the second WASM layer and Turing API in `docs/ARCHITECTURE.md`.

### Files touched

- **Rust engine (`crates/engine-core/`):**
  - Added: `src/tm.rs`, `src/tm_simulate.rs`, `src/tm_jff.rs`, `src/tm_api.rs`
  - Added tests & fixtures: `tests/tm.rs`, `tests/tm_simulate.rs`, `tests/tm_jff.rs`, `tests/tm_differential.rs`, `tests/fixtures/tm.json`
  - Modified: `Cargo.toml` (added `default = ["tm"]` and `tm = []`), `src/lib.rs`, `src/api.rs` (`pub(crate)` on `finish`, `too_long`, `budget`), `src/jff.rs` (`pub(crate)` on shared XML/JFF helpers), `src/ts.rs`, `tests/ts_export.rs`
- **WASM crates & workspace:**
  - Added: `crates/engine-tm-wasm/Cargo.toml`, `crates/engine-tm-wasm/src/lib.rs`
  - Modified: `crates/engine-wasm/Cargo.toml` (`default-features = false` on `engine-core` so `engine_wasm_bg.wasm` stays bit-for-bit identical to `staging`), `Cargo.toml`, `Cargo.lock`
- **Web client & build config:**
  - Added: `web/src/lib/engine/tm-protocol.ts`, `tm-handlers.ts`, `tm-worker.ts`, `tm-client.ts`, `tm-handlers.test.ts`, `tm-client.test.ts`
  - Modified: `package.json` (`build:wasm` and `test:wasm` cover both WASM crates), `.gitignore`, `web/.prettierignore`, `web/eslint.config.js` (restricting `**/engine/tm-wasm*` to `tm-worker.ts`, `tm-handlers.test.ts`, and `**/*.wasm.test.ts`), `web/tsconfig.json` (excluding generated `src/lib/engine/tm-wasm`, matching `src/lib/engine/wasm`)
- **Tools & docs:**
  - Modified: `tools/gen_fixtures.py`, `docs/ARCHITECTURE.md`, `docs/agent/PLAN.md`
  - Added: `docs/agent/reports/TM-M1.md`

Note: `web/tsconfig.json` was added beyond the short list in `PLAN.md` because `svelte-check` otherwise type-checked the generated `wasm-pack` JS glue in `web/src/lib/engine/tm-wasm/engine_tm_wasm.js` (mirroring the existing `src/lib/engine/wasm` entry in `web/tsconfig.json`).

## Acceptance criteria check

- **AC1:** Every refusal key (`tm.unsupported_tapes`, `tm.reserved_symbol`, `tm.input_symbol_not_in_tape`, `tm.rejecting_not_halting`, `tm.wrong_action_count`, `tm.unknown_tape_symbol`, plus `machine.unknown_state`, `machine.duplicate_state`, `machine.unsupported_schema_version`, `machine.invalid_structure`, `machine.limit_exceeded`) and every validation key (`tm.no_start_state`, `tm.transition_from_halting_state`, `tm.competing_transitions`, `tm.no_halting_state`, `tm.unreachable_state`, plus `MAX_ISSUES` marker) is tested in `tests/tm.rs`; `arbitrary_json_never_panics` passes with 2,560 cases; canonical JSON round-trips.
- **AC2:** "Ubah a menjadi b" (`blankBefore`) on `ab` returns `accepted`, 7 steps, head `-1`, output `["b", "b"]`, `clean: true`. On `""` returns `accepted`, 3 steps, output `[]`, `clean: true` (`tests/tm_simulate.rs` and `web/src/lib/engine/tm-handlers.test.ts`).
- **AC3:** `maxSteps` and `maxCells` tested at one below, at, and one above; clamping (`max_steps <= 20_000`, `max_cells <= 10_000`), `input.len() > max_cells` pre-check, `MAX_INPUT_BYTES`, `MAX_TM_MANY = 100` (at 99, 100, 101), and shared 100,000-step budget in `simulateTmMany` are tested in `tests/tm_simulate.rs`.
- **AC4:** Trace-replay property test (`replaying_trace_equals_final_tapes`) passes with 2,560 cases; 50-case differential test (`tests/tm_differential.rs`) matches pinned `automata-lib==9.2.0` on all 500 machine-input pairs.
- **AC5:** `.jff` import (`turing`, `<block>` with empty `<tag>`, refusal of `turingbb`, tapes != 1, multi-char read/write, `~`, `❑`) and comment-free export (`tm.jff_added_start`, `tm.jff_reject_states`) are tested in `tests/tm_jff.rs`; exported `blankBefore` machine re-imported as `firstSymbol` matches verdict and final tape on every input over `{a, b}` up to length 4 (31 strings).
- **AC6:** `engine_wasm_bg.wasm` has 0-byte delta vs `staging`; both `.wasm` binaries are under 250 KB gzip; 20,000-step WASM run finishes in `46.80 ms` and returns `2,300,239` bytes (`2.19 MiB`).
- **AC7:** Trap in the Turing worker terminates and restarts only the Turing worker while leaving an in-flight main-engine worker untouched (`web/src/lib/engine/tm-client.test.ts`); `web/build` contains zero references to `engine_tm_wasm` or `tm-worker`.

## WASM sizes and 20,000-step benchmark

| Artifact | Staging baseline (raw / gzip) | TM-M1 (raw / gzip) | Delta | Budget |
| --- | --- | --- | --- | --- |
| `web/src/lib/engine/wasm/engine_wasm_bg.wasm` | 592,483 B / 243,427 B | 592,483 B / 243,427 B | **0 B / 0 B** | 250 KB gzip |
| `web/src/lib/engine/tm-wasm/engine_tm_wasm_bg.wasm` | — | 253,055 B / 115,811 B (113.10 KiB) | new | 250 KB gzip |

**How 0-byte delta was preserved:** Initially, compiling `tm*.rs` inside `engine-core` while building `engine-wasm` shifted LLVM pre-LTO inlining on shared helpers (`jff.rs`/`api.rs`) by -436 bytes. Adding Cargo feature `default = ["tm"]` / `tm = []` in `crates/engine-core/Cargo.toml` and `default-features = false` in `crates/engine-wasm/Cargo.toml` keeps `engine-core` as one crate while keeping `engine_wasm_bg.wasm` bit-for-bit identical to `staging`.

**20,000-step WASM benchmark** (real `engine_tm_wasm_bg.wasm` in Node, 2-cell bouncing TM with `maxSteps: 20000, maxCells: 10000`):
- `outcome=stopped reason=max_steps trace_len=20000`
- `elapsed_ms=46.80` (budget: < 1,000 ms)
- `answer_bytes=2300239 (2.19 MiB)` (budget: < 5 MB)

## Differential fixtures (`automata-lib==9.2.0`)

Generated `crates/engine-core/tests/fixtures/tm.json` via `tools/gen_fixtures.py` using the pinned `tools/requirements.txt` (`automata-lib==9.2.0`, installed into git-ignored `.venv-fixtures`).

- **Supported natively by `automata-lib==9.2.0` (`automata.tm.dtm.DTM`):** `L`, `R`, `N` (stay, mapped to our `S`) and two-way unbounded tapes (`TMTape`) under `firstSymbol` start convention. All 50 generated machines × 10 strings = 500 cases verify accepted/crashed/stopped outcomes and exact final tape contents + head position.
- **Not natively representable in `automata-lib` DTM:** `blankBefore` head start and explicit `rejecting` halting states (non-halting dead ends raise `RejectionException`, matching our `crashed` outcome). Both are covered directly in `tests/tm_simulate.rs` and `tests/tm_jff.rs`.
- Existing 8 fixtures in `crates/engine-core/tests/fixtures/` were left untouched.

## Deepening pass

### Public exports and interface members

| Location | Public export / member | Can be private? / Duplicate? | Decision & rationale |
| --- | --- | --- | --- |
| `crates/engine-core/src/tm.rs` | `TmKind`, `HeadStart`, `TmMove`, `TmAction`, `TmTransition`, `Tm`, `Tm::new`, `Tm::from_json`, `Tm::to_json`, `validate_tm` | No — core model and ADR 0073 API used by `tm_api`, `tm_jff`, `tm_simulate`, `ts.rs`, and integration tests. | Kept public. Narrowed `BLANK_SYMBOL`, `MAX_TM_TAPES`, `TmWire`, `TmWireTransition`, `TmWireAction`, `Tm::to_wire` to `pub(crate)`. Removed 11 duplicated validation lines in `Tm::from_json` (`check_no_blank_glyph` and `input ⊆ tape` now live only in `Tm::new`). |
| `crates/engine-core/src/tm_simulate.rs` | `MAX_TM_STEPS`, `MAX_TM_CELLS`, `MAX_TM_MANY`, `TmStopReason`, `TmBudget`, `TmBudget::clamped`, `TmOutcome`, `TmTapeStep`, `TmStep`, `TmTapeSnapshot`, `TmSimulationReport`, `simulate_tm` | No — ADR 0073 types, limits, and simulation entry point. | Kept public. Narrowed `DEFAULT_TM_STEPS`, `DEFAULT_TM_CELLS`, `MAX_TM_MANY_TOTAL_STEPS`, `RunOutcome`, `first_validation_error`, `run_tm_internal` to `pub(crate)`. |
| `crates/engine-core/src/tm_jff.rs` | `TmJff`, `TmJffExport`, `parse_tm_jff`, `to_tm_jff` | No — ADR 0073 `.jff` import/export types and functions. | Kept public. Reuses shared XML/state helpers from `jff.rs` (`pub(crate)`). |
| `crates/engine-core/src/tm_api.rs` | `TmStringOutcome`, `load_tm`, `validate_tm`, `simulate_tm`, `simulate_tm_many`, `import_tm_jff`, `export_tm_jff` | No — JSON envelope entry points called by `engine-tm-wasm` and `ts_export`. | Kept public. Reuses `finish`, `too_long`, `budget` from `api.rs` (`pub(crate)`). Reverted unused `pub(crate)` on `api::names`. |
| `crates/engine-tm-wasm/src/lib.rs` | `version`, `loadTm`, `validateTm`, `simulateTm`, `simulateTmMany`, `importTmJff`, `exportTmJff` | No — exact 7 WASM exports of ADR 0073. | Kept public. Thin wrappers over `engine_core::tm_api`. |
| `web/src/lib/engine/tm-protocol.ts` | `CallMessage`, `ReplyMessage` (re-exported from `protocol.ts`), `TmEngineApi`, `TmEngineMethod`, `TM_METHODS` | `_allTmMethodsListed` did not need export. `TM_METHODS` is used by `tm-client.test.ts` and the exhaustiveness check (mirrors `protocol.ts`'s `METHODS`). | Unexported `_allTmMethodsListed`. Kept `TM_METHODS` as the single method list shared with tests. |
| `web/src/lib/engine/tm-handlers.ts` | `TmWasm`, `TmHandlers`, `createTmHandlers`, `runTm`, `createSyncTmEngine` | `createSyncTmEngine` is test-only (mirrors `createSyncEngine` in `handlers.ts`); needed by `tm-handlers.test.ts` and upcoming `*.wasm.test.ts` in M2a–M4. | Kept `createSyncTmEngine` with documented test-only seam; all other exports are used by `tm-worker.ts`. |
| `web/src/lib/engine/tm-client.ts` | `TmEngine`, `TM_WEB_BUDGETS`, `createTmEngine`, `tmEngine` | `AsyncTmEngine` did not need export (`TmEngine` already encompasses it). Worker lifecycle mirrors `client.ts` while reusing `EngineCancelled`, `EngineCrashed`, `EngineTimeout`, `WEB_TIMEOUTS`, `WorkerLike` from `client.ts`. | Unexported `AsyncTmEngine`. Kept worker lifecycle local to `tm-client.ts` so `client.ts` stayed untouched in TM-M1 (within scope). |

### Cast count

- **Rust:** `0` unsafe blocks; `0` type-bypassing casts (integer conversions use checked arithmetic on tape coordinates and spans).
- **TypeScript (production `tm-*.ts`):** **3 casts total** (removed a 4th inline cast on budget overrides during deepening pass), all isolated in 3 small named helpers with safety comments:
  1. `parseEnvelope<T>` in `web/src/lib/engine/tm-handlers.ts` (`JSON.parse(raw) as EngineResult<T>`)
  2. `lookupHandler` in `web/src/lib/engine/tm-handlers.ts` (`handlers[method as TmEngineMethod] as (...args: unknown[]) => string`, guarded by `Object.hasOwn`)
  3. `typedResult<T>` in `web/src/lib/engine/tm-client.ts` (`result as EngineResult<T>`)
- `0` uses of `any`, `@ts-ignore`, or `as unknown as`.

## Deliberate breaks (all run on final code, then restored)

1. **`tm.rs` (`check_no_blank_glyph`):** Commented out `check_no_blank_glyph(tape.names())?;` in `Tm::new`. *(Note: on the first attempt this stayed green and revealed 11 duplicated validation lines in `Tm::from_json`; removed the duplicate lines and re-ran all breaks on the final code.)*
   - Failing line: `thread 'refusal_keys_all_covered' panicked at crates/engine-core/tests/tm.rs:123:42: called Result::unwrap_err() on an Ok value: Tm { ... tape: Alphabet { symbols: ["❑"] } ... }`
2. **`tm.rs` (`rejecting ⊆ halting`):** Changed `if halting.binary_search(&s).is_err()` to `if false && halting.binary_search(&s).is_err()`.
   - Failing line: `thread 'refusal_keys_all_covered' panicked at crates/engine-core/tests/tm.rs:149:36: called Result::unwrap_err() on an Ok value: Tm { ... halting: [], rejecting: [StateId(1)] ... }`
3. **`tm.rs` (`MAX_TM_TAPES`):** Changed `MAX_TM_TAPES` from `1` to `2`.
   - Failing line: `thread 'refusal_keys_all_covered' panicked at crates/engine-core/tests/tm.rs:116:35: called Result::unwrap_err() on an Ok value: Tm { tapes: 2, ... }`
4. **`tm.rs` (`tm.competing_transitions`):** Disabled competing group scan (`while false && end < n && same_reads(...)`).
   - Failing line: `thread 'validation_keys_and_max_issues' panicked at crates/engine-core/tests/tm.rs:384:5: assertion left == right failed (left: 0, right: 2)`
5. **`tm_simulate.rs` (step budget off-by-one):** Changed `steps_taken >= budget.max_steps` to `steps_taken > budget.max_steps`.
   - Failing line: `thread 'budgets_boundaries_and_clamping' panicked at crates/engine-core/tests/tm_simulate.rs:220:5: assertion left == right failed (left: Accepted, right: Stopped)`
6. **`tm_simulate.rs` (pre-loop input cell limit):** Disabled `if input.len() > budget.max_cells`.
   - Failing line: `thread 'budgets_boundaries_and_clamping' panicked at crates/engine-core/tests/tm_simulate.rs:299:31: called Result::unwrap_err() on an Ok value: TmSimulationReport { ... reason: Some(MaxCells) ... }`
7. **`tm_simulate.rs` (cell span off-by-one):** Changed `width <= budget.max_cells` to `width <= budget.max_cells + 1`.
   - Failing lines: `thread 'budgets_boundaries_and_clamping' panicked at crates/engine-core/tests/tm_simulate.rs:261:5: assertion left == right failed (left: Accepted, right: Stopped)` and `thread 'max_cells_clamping_and_input_byte_limit' panicked at crates/engine-core/tests/tm_simulate.rs:503:5: assertion left == right failed (left: 10000, right: 9999)`
8. **`tm_api.rs` (`MAX_TM_MANY` off-by-one):** Changed `inputs.len() > MAX_TM_MANY` to `inputs.len() > MAX_TM_MANY + 1`.
   - Failing line: `thread 'simulate_tm_many_limits_and_shared_steps' panicked at crates/engine-core/tests/tm_simulate.rs:373:5: assertion left == right failed (left: Bool(true), right: false)`
9. **`tm_jff.rs` (`turingbb` refusal):** Disabled `if kind == "turingbb"`.
   - Failing line: `thread 'import_turing_and_refusals' panicked at crates/engine-core/tests/tm_jff.rs:88:5: assertion left == right failed (left: "jff.unsupported_type", right: "tm.jff_blocks_unsupported")`
10. **`tm_jff.rs` (`blankBefore` added start move):** Changed added start transition on blank from `TmMove::L` to `TmMove::R`.
    - Failing line: `thread 'export_notes_comment_free_and_blank_before_roundtrip' panicked at crates/engine-core/tests/tm_jff.rs:188:9: assertion left == right failed: word= (left: [TmTapeSnapshot { start: -1, cells: [None], head: -1 }], right: [TmTapeSnapshot { start: 1, cells: [None], head: 1 }])`
11. **`tm-client.ts` (terminate crashed worker):** Commented out `old?.terminate();` in `stop()` and `timeOut()`.
    - Failing lines: `tm-client.test.ts:119:36`, `139:34`, `166:35` (`AssertionError: expected false to be true`).

## Verification output (final run after all breaks restored)

```text
>>> cargo fmt --check
(exit 0, no output)

>>> cargo clippy --all-targets -- -D warnings
    Checking engine-core v0.0.0 (/home/Aldebaran64/tebea/crates/engine-core)
    Checking engine-tm-wasm v0.0.0 (/home/Aldebaran64/tebea/crates/engine-tm-wasm)
    Checking engine-wasm v0.0.0 (/home/Aldebaran64/tebea/crates/engine-wasm)
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 2.38s

>>> cargo test (TM suites + WASM crate unit tests; all workspace suites passed with 0 failures)
     Running tests/tm.rs
running 6 tests
test canonical_round_trip_and_sorting ... ok
test api_load_and_validate_envelope ... ok
test refusal_keys_all_covered ... ok
test validation_keys_and_max_issues ... ok
test arbitrary_json_never_panics ... ok
test limits_at_boundary_values ... ok
test result: ok. 6 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.12s

     Running tests/tm_differential.rs
running 1 test
test tm_simulation_matches_automata_lib ... ok
test result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.03s

     Running tests/tm_jff.rs
running 3 tests
test import_turing_and_refusals ... ok
test export_notes_comment_free_and_blank_before_roundtrip ... ok
test arbitrary_xml_never_panics ... ok
test result: ok. 3 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.01s

     Running tests/tm_simulate.rs
running 9 tests
test halting_start_state_halts_in_zero_steps_and_crash_reports_state ... ok
test output_and_clean_semantics ... ok
test machine_a_on_ab_and_empty ... ok
test validation_error_stops_simulation_with_that_error ... ok
test recognizer_and_unary_add_one ... ok
test max_cells_clamping_and_input_byte_limit ... ok
test replaying_trace_equals_final_tapes ... ok
test simulate_tm_many_limits_and_shared_steps ... ok
test budgets_boundaries_and_clamping ... ok
test result: ok. 9 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.04s

     Running unittests src/lib.rs (engine-tm-wasm)
running 3 tests
test tests::version_matches_crate_version ... ok
test tests::load_validate_and_simulate_tm_in_wasm ... ok
test tests::simulate_tm_many_and_jff_roundtrip_in_wasm ... ok
test result: ok. 3 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s

     Running unittests src/lib.rs (engine-wasm)
test result: ok. 14 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.01s

>>> pnpm test:wasm
$ wasm-pack test --node crates/engine-wasm && wasm-pack test --node crates/engine-tm-wasm
running 14 tests (engine-wasm)
test result: ok. 14 passed; 0 failed; 0 ignored; 0 filtered out; finished in 0.08s
running 3 tests (engine-tm-wasm)
test tests::version_matches_crate_version ... ok
test tests::simulate_tm_many_and_jff_roundtrip_in_wasm ... ok
test tests::load_validate_and_simulate_tm_in_wasm ... ok
test result: ok. 3 passed; 0 failed; 0 ignored; 0 filtered out; finished in 0.04s

>>> pnpm build:wasm
$ wasm-pack build crates/engine-wasm --target web --release --out-dir ../../web/src/lib/engine/wasm && wasm-pack build crates/engine-tm-wasm --target web --release --out-dir ../../web/src/lib/engine/tm-wasm && pnpm build:types
[INFO]: 📦   Your wasm pkg is ready to publish at web/src/lib/engine/wasm.
[INFO]: 📦   Your wasm pkg is ready to publish at web/src/lib/engine/tm-wasm.
$ cargo test -p engine-core --features ts --test ts_export
running 1 test
test the_types_match_the_json ... ok
test result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.01s

>>> pnpm lint
$ pnpm --filter web lint
$ eslint .

>>> pnpm format:check
$ pnpm --filter web format:check && cargo fmt --check
$ prettier --check .
Checking formatting...
All matched files use Prettier code style!

>>> pnpm check
$ pnpm --filter web check
$ svelte-kit sync && svelte-check --tsconfig ./tsconfig.json --fail-on-warnings
svelte-check found 0 errors and 0 warnings

>>> pnpm test:web
 ✓ src/lib/engine/tm-client.test.ts (5 tests) 23ms
 ✓ src/lib/engine/tm-handlers.test.ts (6 tests) 58ms
 Test Files  139 passed (139)
      Tests  1613 passed | 3 skipped (1616)
   Duration  11.97s

>>> pnpm test:tools
ℹ tests 156
ℹ suites 3
ℹ pass 156
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0

>>> pnpm check:strings
ok   82 components have no hard-coded text

>>> pnpm check:tokens
ok   84 files use no raw colors

>>> pnpm check:contrast
(all 32 contrast pairs ok)

>>> pnpm check:workflows
ok   6 workflows follow the guard rails

>>> pnpm build
✓ built in 1.78s
> Using @sveltejs/adapter-static
Wrote site to "build"
✔ done

>>> pnpm size
ok   initial JS index.html: 83.0 KB gzip (limit 170 KB)
ok   initial JS panduan/berakhiran-x.html: 88.6 KB gzip (limit 170 KB)
ok   initial JS panduan.html: 82.2 KB gzip (limit 170 KB)
ok   initial JS sandbox.html: 123.7 KB gzip (limit 170 KB)
ok   initial JS soal/berakhiran-10.html: 123.0 KB gzip (limit 170 KB)
ok   initial JS soal/jumlah-a-genap.html: 123.0 KB gzip (limit 170 KB)
ok   initial JS soal/mengandung-101.html: 123.0 KB gzip (limit 170 KB)
ok   initial JS soal.html: 83.7 KB gzip (limit 170 KB)
ok   initial JS tentang.html: 81.5 KB gzip (limit 170 KB)
ok   layout worker _app/immutable/workers/layout.worker-DvXNapDG.js: 15.6 KB gzip (limit 40 KB)
ok   wasm _app/immutable/workers/assets/engine_wasm_bg-D3A_FvKX.wasm: 238.4 KB gzip (limit 250 KB)

>>> pnpm smoke
ok   http://127.0.0.1:38157/ shows engine version 0.0.0

>>> WASM sizes and 20k benchmark
engine_wasm_bg.wasm: raw=592483 bytes, gzip=243427 bytes (staging baseline: 592483 raw, 243427 gzip)
engine_tm_wasm_bg.wasm: raw=253055 bytes, gzip=115811 bytes
outcome=stopped reason=max_steps trace_len=20000
elapsed_ms=46.80 answer_bytes=2300239 (2.19 MiB)

>>> check web/build has no engine_tm_wasm or tm-worker
(no references to engine_tm_wasm in web/build)

>>> PROPTEST_CASES=2560 cargo test -p engine-core --test tm --test tm_simulate --test tm_jff
test result: ok. 6 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.12s (tests/tm.rs)
test result: ok. 3 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.12s (tests/tm_jff.rs)
test result: ok. 9 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.16s (tests/tm_simulate.rs)
```

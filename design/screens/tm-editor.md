# Turing machine screens (wireframes)

Status: approved when the owner merges the pull request that adds it.

The Turing editor is the pushdown editor (`pda-editor.md`, `pda-simulation-conversion.md`) with a different document. Canvas, tools, gestures, undo, panel, draggable phone bar, autosave, "Mesin saya", file dialog, 44 px targets and tokens are unchanged. Only differences are drawn here. Nothing is visible to a visitor: the address is `/sandbox?mode=tm`, there is no link to it, and the "Mesin Turing (TM)" item stays disabled.

## A. Editor, laptop (milestone 2)

```
+ header ------------------------------------------------------------------------------+
+ Mode Kerja: Mesin Turing (TM) v                                                      |
+----+--------------------------------------------------+------------------------------+
| V  | Judul · 3 state   ✓ Tersimpan  Mesin saya ? Unduh| [Simulasi] Tabel  Definisi   |
| S  |                                                  | Kepala mulai: (•) ❑ di kiri  |
| T  |  |> (q0) --❑/❑/R--> (q1) --❑/❑/L--> ((h))        |   input ( ) simbol pertama   |
| X  |                      ^ a/b/R                     | Pemeriksaan: lengkap         |
| ↶  |                                                  | ...tab body...               |
| ↷  |                                          - 100% +|                              |
+----+--------------------------------------------------+------------------------------+
```

- A halting state has the double ring of an accepting state. A rejecting state is a halting state that the state list marks "tolak (n)"; its accessible name says so.
- Edge label: one line for each transition, `a/b/R`, blank `❑`. At most two lines and `+ n lagi` when there are more than three (the PDA rule).

## B. Editor and label sheet, 360 px

```
+--------------------------+      +--------------------------+
| Judul      ✓ [M][?][↶][↷]|      |        canvas            |
|        canvas      [Pas] |      +--------------------------+
+======== drag bar ========+      | Transisi q0 → q1         |
| Simulasi Tabel Definisi  |      | Baca[a ] Tulis[b ]       |
| ...                      |      | Gerak (L)(R)(S)  [Hapus] |
+--------------------------+      | [Ketik ❑][Batal][Simpan] |
| Pilih State Transisi Hapus|     | + Transisi lain          |
+--------------------------+      +--------------------------+
```

- Baca and Tulis hold one symbol; empty or `❑` is the blank. A new symbol joins Γ. The laptop popover holds the same form.

## C. Tabel and Definisi

```
Alfabet input Σ  [a][b][+]
Alfabet pita Γ   [a][b][X][+]            (❑ is always there)
State   nama  (•)mulai  [x]henti  [ ]tolak   [hapus]
Transisi (n)  Dari | Baca | Tulis | Gerak | Ke | x        (scrolls sideways, first column fixed)
Definisi (read only, mono):  M = (K, Σ, Γ, δ, s, H)  then the sets, then ((q0, ❑), (q1, ❑, R))
```

## D. Simulasi, laptop panel and 360 px

```
String masukan [ab            ]          [|◀][◀][ Jalankan ][▶]
Baca hasil sebagai: (•) pengenal ( ) penghitung fungsi
Pita    … ❑ | a | b | ❑ …                 cells 32 px wide, window follows the head
              ▲ kepala (q1)               no horizontal page scroll
Komputasi (Langkah 2 dari 7)
  (q0, ❑ab)   the cell under the head is underlined and named to screen readers
  (q1, ❑ab)
[verdict box]  Diterima / Ditolak / Macet / Dihentikan   (pengenal)
               Keluaran: bb  + a note if the tape is not clean or the head is elsewhere (fungsi)
Uji banyak string:  [Tambah string][Tambah]    string | hasil | keluaran
```

- With the blank-before convention the note shows when the head ends on a symbol; with the first-symbol convention, when it ends on a blank although the output is not empty.
- First run card: "Coba contoh" (three examples), "Mulai dari kanvas kosong".

## E. Multi-tape (milestone 3)

```
Jumlah pita [2 v]  (1 to 5)
Pita 1  … ❑ | a | b | ❑ …
              ▲
Pita 2  … ❑ | ❑ | ❑ …
              ▲
Form: one block for each tape: Pita n  Baca[ ] Tulis[ ] Gerak (L)(R)(S)
```

- Diagram label, 2 tapes: `a,❑ / a,a / S,L` (reads / writes / moves). 3 tapes or more: `a,❑,❑ / …`; the table has the full row.
- Table columns repeat Baca, Tulis, Gerak for each tape. Rows of tapes stack vertically at 360 px.

## F. Macro editor (milestone 4), `/sandbox?mode=tm-macro`; a list, not a canvas

```
Laptop (two columns)                            360 px (one column, same order)
Mesin dasar                    | Panah
 0 (•)mulai  [Gerak kanan v] x |  dari[0] ke[0] bila [a, b] [ ]bukan  x
 + Mesin                       |  + Panah
Pemeriksaan | Kepala mulai | Σ and Γ chips
Notasi:  >R  R —a,b→ R   (read only text)
[ Ubah ke mesin Turing ]   opens the expansion as a new saved machine
```

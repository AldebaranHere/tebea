---
schemaVersion: 1
id: eliminasi-state
order: 16
topic: regex
readingMinutes: 9
cardTitle:
  id: Eliminasi state
  en: State elimination
title:
  id: Mengubah mesin menjadi regex dengan eliminasi state
  en: Turning a machine into a regex with state elimination
summary:
  id: Label transisi menjadi regex. Buang state satu per satu (rip state) dan pindahkan jalan yang melewatinya ke label yang baru.
  en: Transition labels become regexes. Remove states one at a time (rip state) and move the paths through them onto new labels.
references:
  rich: ['6.2']
  sipser: ['1.3']
---

Arah kedua teorema Kleene: setiap mesin berhingga punya regex untuk bahasanya. Caranya adalah memperkecil mesin sampai hanya tersisa satu transisi, yang labelnya adalah jawabannya.

## Persiapan {#persiapan}

1. Buang dead state dan state unreachable. Keduanya tidak menyumbang string yang diterima.
2. Tambahkan start state baru dengan transisi ε ke start state lama.
3. Tambahkan satu accepting state baru. Dari setiap accepting state lama, transisi ε ke state itu; accepting state lama tidak lagi accepting.
4. Jika ada beberapa transisi antara dua state yang sama, gabungkan labelnya dengan union.

## Membuang satu state {#rip}

Pilih rip state `r`. Untuk setiap pasangan `p → r → q`, dengan label `α` dari `p` ke `r`, `β` self-loop di `r` (atau `ε` jika tidak ada), dan `γ` dari `r` ke `q`, tambahkan label `αβ*γ` pada transisi `p → q`. Jika `p → q` sudah punya label `δ`, labelnya menjadi `δ ∪ αβ*γ`. Setelah semua pasangan selesai, hapus `r`.

## Contoh: diawali a, diakhiri b {#contoh}

```machine
title: Diawali a, diakhiri b
kind: dfsm
alphabet: [a, b]
states:
  - { name: s, x: 60, y: 140 }
  - { name: A, x: 240, y: 60 }
  - { name: B, x: 440, y: 60 }
  - { name: d, x: 240, y: 230 }
start: s
accepting: [B]
transitions:
  - { from: s, on: a, to: A }
  - { from: s, on: b, to: d }
  - { from: A, on: a, to: A }
  - { from: A, on: b, to: B }
  - { from: B, on: a, to: A }
  - { from: B, on: b, to: B }
  - { from: d, on: a, to: d }
  - { from: d, on: b, to: d }
caption: "`A`: diawali `a`, simbol terakhir `a`. `B`: diawali `a`, simbol terakhir `b`. `d`: dead state."
```

1. Buang `d`. Tambahkan start state baru `S` dengan `ε` ke `s`, dan accepting state baru `F` dengan `ε` dari `B`.
2. Rip `s`: jalan `S → s → A` menjadi `S → A` berlabel `a`.
3. Rip `A` (self-loop `a`): `S → A → B` menjadi `aa*b`, dan `B → A → B` menjadi self-loop `B` berlabel `b ∪ aa*b`.
4. Rip `B`: `S → B → F` menjadi `aa*b(b ∪ aa*b)*`.

Regex itu benar, dan bisa disederhanakan menjadi `a(a ∪ b)*b`. Hasil eliminasi biasanya panjang; urutan rip yang berbeda memberi regex yang berbeda tetapi ekuivalen.

## Memilih urutan {#urutan}

- Rip dulu state yang paling sedikit punya transisi masuk dan keluar; labelnya tumbuh paling sedikit.
- Tab Konversi di Sandbox (Mesin → regex) memperlihatkan label setiap langkah, dan tab Sederhanakan membantu merapikan hasilnya.

## Kesalahan umum {#salah}

- Lupa self-loop rip state di tengah: `αβ*γ`, bukan `αγ`.
- Lupa label lama `δ` sehingga jalan langsung `p → q` hilang.
- Tidak menambahkan accepting state baru, padahal ada lebih dari satu accepting state.

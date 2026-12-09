---
schemaVersion: 1
id: kleene-star
order: 25
topic: operasi
readingMinutes: 5
cardTitle:
  id: Kleene star
  en: Kleene star
title:
  id: NDFSM untuk Kleene star sebuah bahasa reguler
  en: An NDFSM for the Kleene star of a regular language
summary:
  id: Tambahkan start state baru yang accepting, lalu sambung setiap accepting state kembali ke start state lama dengan transisi ε.
  en: Add a new accepting start state, then join every accepting state back to the old start state with ε-transitions.
references:
  rich: ['8.3']
  sipser: ['1.2']
---

`L*` memuat string yang bisa dipotong menjadi nol atau lebih potongan, dan setiap potongan ada di `L`. Mesinnya menebak kapan sebuah potongan selesai dan potongan berikutnya mulai.

## Konstruksi {#konstruksi}

1. Tambahkan start state baru `n` yang accepting, dengan transisi ε ke start state lama.
2. Dari setiap accepting state lama, tambahkan transisi ε ke start state lama.
3. Accepting state lama tetap accepting.

State `n` menerima `ε` (nol potongan) tanpa membuat start state lama ikut accepting.

## Contoh: (ba*)* {#contoh}

`L = L(ba*)`: sebuah `b` diikuti nol atau lebih `a`.

```machine
title: Kleene star dari ba*
kind: ndfsm
alphabet: [a, b]
states:
  - { name: n, x: 60, y: 120 }
  - { name: u, x: 220, y: 120 }
  - { name: v, x: 380, y: 120 }
start: n
accepting: [n, v]
transitions:
  - { from: n, on: null, to: u }
  - { from: u, on: b, to: v }
  - { from: v, on: a, to: v }
  - { from: v, on: null, to: u }
caption: "`u`, `v`: mesin `ba*`. `n`: start state baru untuk nol potongan. `v → u` dengan ε memulai potongan berikutnya."
```

Bahasanya adalah `ε` ditambah semua string yang diawali `b`.

## Kenapa perlu start state baru {#kenapa}

Jika start state lama dijadikan accepting, string yang berakhir di sana setelah membaca beberapa simbol ikut diterima, padahal mungkin bukan gabungan potongan. Pada contoh ini tidak terjadi karena tidak ada transisi yang masuk ke `u` selain ε, tetapi pada mesin lain bisa terjadi. Start state baru selalu aman.

## Kesalahan umum {#salah}

- Menjadikan start state lama accepting alih-alih menambah state baru.
- Lupa bahwa `L*` selalu memuat `ε`.
- Menambah transisi dari accepting state lama ke start state baru dengan simbol, bukan ε. Potongan berikutnya harus mulai tanpa membaca apa pun.

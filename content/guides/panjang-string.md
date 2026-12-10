---
schemaVersion: 1
id: panjang-string
order: 3
topic: dfsm
readingMinutes: 5
cardTitle:
  id: Panjang string
  en: String length
title:
  id: DFSM untuk syarat panjang string
  en: A DFSM for a condition on the length of a string
summary:
  id: Hitung panjang sampai batas yang penting, atau putar dalam sebuah siklus untuk syarat kelipatan.
  en: Count the length up to the limit that matters, or loop in a cycle for a condition on multiples.
references:
  rich: ['5.4']
  sipser: ['1.1']
---

Syarat panjang tidak peduli simbol apa yang dibaca, hanya berapa banyak. Karena itu setiap simbol berpindah ke state yang sama.

## Dua bentuk soal {#bentuk}

- Batas: "panjang paling banyak `k`", "panjang tepat `k`", "panjang paling sedikit `k`". State menghitung `0, 1, …, k`, lalu satu state lagi untuk "sudah lewat batas".
- Kelipatan: "panjang kelipatan `k`", "panjang ganjil". State menyimpan `|w| mod k`, dan transisinya membentuk siklus `k` state.

## Contoh: panjang tepat 2 {#contoh}

Alfabet `Σ = {a, b}`. Mesin menghitung 0, 1, 2, lalu "lebih dari 2".

```machine
title: Panjang tepat 2
kind: dfsm
alphabet: [a, b]
states:
  - { name: p0, x: 60, y: 120 }
  - { name: p1, x: 220, y: 120 }
  - { name: p2, x: 380, y: 120 }
  - { name: lebih, x: 540, y: 120 }
start: p0
accepting: [p2]
transitions:
  - { from: p0, on: a, to: p1 }
  - { from: p0, on: b, to: p1 }
  - { from: p1, on: a, to: p2 }
  - { from: p1, on: b, to: p2 }
  - { from: p2, on: a, to: lebih }
  - { from: p2, on: b, to: lebih }
  - { from: lebih, on: a, to: lebih }
  - { from: lebih, on: b, to: lebih }
caption: "`p0`, `p1`, `p2`: sudah membaca 0, 1, atau 2 simbol. `lebih`: lebih dari 2 simbol, dead state."
```

## Siklus untuk kelipatan {#siklus}

Untuk "panjang ganjil", cukup dua state: `genap` (start) dan `ganjil` (accepting). Setiap simbol memindahkan mesin ke state yang lain. Untuk kelipatan `k`, buat `k` state yang disusun melingkar; start state adalah sisa 0, dan accepting state adalah sisa yang diminta soal.

## Kesalahan umum {#salah}

- Menambah transisi yang berbeda untuk `a` dan `b`. Pada syarat panjang, semua simbol bergerak bersama.
- Lupa state "lebih dari batas" pada soal batas atas. Tanpa state itu mesin tidak lengkap.
- Menjadikan start state accepting padahal `|ε| = 0` tidak memenuhi syarat.

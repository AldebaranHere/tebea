---
schemaVersion: 1
id: syarat-setelah-x
order: 9
topic: dfsm
readingMinutes: 7
cardTitle:
  id: Syarat setelah substring
  en: A condition after a substring
title:
  id: DFSM untuk syarat yang berlaku setelah sebuah substring muncul
  en: A DFSM for a condition that holds after a substring appears
summary:
  id: Bagi mesin menjadi dua tahap. Tahap pertama mencari pemicu, tahap kedua memeriksa syarat pada sisa string.
  en: Split the machine into two stages. The first looks for the trigger, the second checks the condition on the rest of the string.
references:
  rich: ['5.4']
  sipser: ['1.1']
---

Soal berbentuk "jika `w` memuat `x`, maka sesudah kemunculan pertama `x` berlaku syarat `S`" terlihat rumit, tetapi strukturnya selalu sama: dua mesin kecil yang disambung.

## Dua tahap {#tahap}

- Tahap 1, mencari `x`. Ini mesin dari panduan Memuat substring x tanpa state terakhirnya. Semua state tahap ini accepting, karena string yang tidak memuat `x` memenuhi syarat "jika … maka …" dengan sendirinya.
- Tahap 2, memeriksa `S` pada sisa string. Transisi yang menyelesaikan `x` masuk ke start state tahap 2. Accepting state tahap 2 adalah state yang memenuhi `S`.

Karena yang dipakai adalah kemunculan pertama `x`, mesin tidak pernah kembali dari tahap 2 ke tahap 1.

## Contoh: jika aa, maka tepat satu b sesudahnya {#contoh}

Alfabet `Σ = {a, b}`. Jika `w` memuat `aa`, maka sesudah `aa` pertama harus ada tepat satu `b`.

```machine
title: Jika aa, tepat satu b sesudahnya
kind: dfsm
alphabet: [a, b]
states:
  - { name: c0, x: 60, y: 140 }
  - { name: c1, x: 220, y: 140 }
  - { name: t0, x: 380, y: 140 }
  - { name: t1, x: 540, y: 140 }
  - { name: t2, x: 700, y: 140 }
start: c0
accepting: [c0, c1, t1]
transitions:
  - { from: c0, on: a, to: c1 }
  - { from: c0, on: b, to: c0 }
  - { from: c1, on: a, to: t0 }
  - { from: c1, on: b, to: c0 }
  - { from: t0, on: a, to: t0 }
  - { from: t0, on: b, to: t1 }
  - { from: t1, on: a, to: t1 }
  - { from: t1, on: b, to: t2 }
  - { from: t2, on: a, to: t2 }
  - { from: t2, on: b, to: t2 }
caption: "Tahap 1: `c0`, `c1` mencari `aa` dan keduanya accepting. Tahap 2: `t0`, `t1`, `t2` menghitung `b` sesudah `aa` (0, 1, lebih dari 1). Hanya `t1` yang accepting di tahap 2."
```

## Jika syaratnya tentang substring {#substring}

Jika `S` berbunyi "tepat satu kemunculan `y`", tahap 2 menggabungkan pencari `y` dengan penghitung 0, 1, lebih dari 1, seperti pada panduan Paritas kemunculan tetapi dengan hitungan sampai 2. Perhatikan apakah kemunculan `y` boleh overlap dengan `x`. Jika tidak boleh, tahap 2 mulai dengan kemajuan 0.

## Kesalahan umum {#salah}

- Menjadikan tahap 1 tidak accepting. String yang tidak pernah memuat `x` harus diterima.
- Mengizinkan mesin kembali ke tahap 1. Syaratnya dihitung dari kemunculan pertama.
- Memakai sisa simbol `x` sebagai awal `y` padahal soal melarang overlap.

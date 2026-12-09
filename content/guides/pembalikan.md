---
schemaVersion: 1
id: pembalikan
order: 26
topic: operasi
readingMinutes: 5
cardTitle:
  id: Pembalikan string
  en: String reversal
title:
  id: NDFSM untuk pembalikan bahasa reguler
  en: An NDFSM for the reversal of a regular language
summary:
  id: Balik arah setiap transisi. Start state lama menjadi accepting, dan start state baru menuju setiap accepting state lama dengan ε.
  en: Reverse every transition. The old start state becomes accepting, and a new start state goes to every old accepting state with ε.
references:
  rich: ['8.3']
---

`L^R = {w^R : w ∈ L}`. Jika mesin `M` membaca `w` dari depan, mesin untuk `L^R` membaca jalan yang sama dari belakang.

## Konstruksi {#konstruksi}

1. Balik setiap transisi: `p` ke `q` dengan `c` menjadi `q` ke `p` dengan `c`.
2. Start state lama menjadi satu-satunya accepting state.
3. Tambahkan start state baru dengan transisi ε ke setiap accepting state lama.

Hasilnya biasanya NDFSM, karena satu state bisa punya beberapa transisi masuk dengan simbol yang sama, dan setelah dibalik itu menjadi beberapa transisi keluar.

## Contoh: pembalikan dari "diawali ab" {#contoh}

`L`: string atas `{a, b}` yang diawali `ab`. Mesin aslinya `0 → 1 → 2` dengan `a` lalu `b`, `2` accepting dengan self-loop. Dead state tidak perlu dibawa, karena setelah dibalik ia tidak dapat dicapai.

```machine
title: Pembalikan dari diawali ab
kind: ndfsm
alphabet: [a, b]
states:
  - { name: S, x: 60, y: 120 }
  - { name: t2, x: 220, y: 120 }
  - { name: t1, x: 380, y: 120 }
  - { name: t0, x: 540, y: 120 }
start: S
accepting: [t0]
transitions:
  - { from: S, on: null, to: t2 }
  - { from: t2, on: a, to: t2 }
  - { from: t2, on: b, to: t2 }
  - { from: t2, on: b, to: t1 }
  - { from: t1, on: a, to: t0 }
caption: "`S`: start state baru. `t2`, `t1`, `t0`: state lama dengan transisi dibalik. Mesin ini menerima string yang berakhiran `ba`."
```

## Lewat regex {#regex}

Pembalikan juga bisa dikerjakan pada regex: balik urutan setiap konkatenasi, biarkan union dan bintang. `(ab(a ∪ b)*)^R = (a ∪ b)*ba`.

## Kesalahan umum {#salah}

- Hanya membalik transisi tanpa menukar start state dan accepting state.
- Membalik mesin lalu mengharapkan DFSM. Jika soal meminta DFSM, lanjutkan dengan konversi NDFSM ke DFSM.
- Pada soal "simbol ke-`k` dari kiri", pembalikannya adalah "simbol ke-`k` dari kanan", bukan dari kiri.

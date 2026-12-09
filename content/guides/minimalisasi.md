---
schemaVersion: 1
id: minimalisasi
order: 13
topic: dfsm
readingMinutes: 8
cardTitle:
  id: Minimalisasi DFSM
  en: Minimizing a DFSM
title:
  id: Minimalisasi DFSM dengan memecah kelas ekuivalen
  en: Minimizing a DFSM by splitting equivalence classes
summary:
  id: Mulai dari dua kelas, accepting dan bukan. Pecah sebuah kelas jika anggotanya pergi ke kelas yang berbeda dengan simbol yang sama. Ulangi sampai stabil.
  en: Start from two classes, accepting and not. Split a class when its members go to different classes on the same symbol. Repeat until nothing changes.
references:
  rich: ['5.8']
---

Dua DFSM bisa menerima bahasa yang sama dengan jumlah state yang berbeda. DFSM minimal untuk sebuah bahasa reguler hanya ada satu (sampai nama state), dan bisa dihitung.

## Sebelum mulai {#persiapan}

1. Mesin harus DFSM lengkap. Jika ada transisi yang hilang, tambahkan dead state dulu.
2. Buang state yang tidak dapat dicapai dari start state. State itu tidak memengaruhi bahasa.

## Memecah kelas {#pecah}

Dua state ekuivalen jika, untuk setiap string `z`, keduanya sama-sama menerima atau sama-sama menolak `z`. Kelas-kelas ini dihitung dengan memecah:

1. Kelas awal: `{accepting state}` dan `{state lainnya}`.
2. Untuk setiap kelas dan setiap simbol, lihat ke kelas mana setiap anggota pergi. Jika anggota-anggotanya pergi ke kelas yang berbeda, pecah kelas itu menurut tujuannya.
3. Ulangi langkah 2 sampai tidak ada kelas yang pecah lagi.
4. Setiap kelas menjadi satu state di mesin minimal.

## Contoh: berakhiran ba {#contoh}

DFSM ini menerima string atas `{a, b}` yang berakhiran `ba`, tetapi punya 5 state.

```machine
title: Berakhiran ba, belum minimal
kind: dfsm
alphabet: [a, b]
states:
  - { name: s0, x: 60, y: 140 }
  - { name: s1, x: 220, y: 60 }
  - { name: s2, x: 400, y: 140 }
  - { name: s3, x: 220, y: 230 }
  - { name: s4, x: 560, y: 140 }
start: s0
accepting: [s2]
transitions:
  - { from: s0, on: a, to: s0 }
  - { from: s0, on: b, to: s1 }
  - { from: s1, on: a, to: s2 }
  - { from: s1, on: b, to: s3 }
  - { from: s2, on: a, to: s4 }
  - { from: s2, on: b, to: s3 }
  - { from: s3, on: a, to: s2 }
  - { from: s3, on: b, to: s3 }
  - { from: s4, on: a, to: s0 }
  - { from: s4, on: b, to: s1 }
caption: "Buka di Sandbox, lalu di tab Konversi pilih Minimalkan DFSM untuk melihat kelas-kelasnya dipecah langkah demi langkah."
```

- Kelas awal: `{s2}` dan `{s0, s1, s3, s4}`.
- Dengan `a`, `s1` dan `s3` pergi ke `{s2}`, sedangkan `s0` dan `s4` pergi ke kelas bukan accepting. Kelas itu pecah menjadi `{s0, s4}` dan `{s1, s3}`.
- Periksa lagi: `{s0, s4}` dengan `a` sama-sama ke `{s0, s4}`, dengan `b` sama-sama ke `{s1, s3}`. `{s1, s3}` dengan `a` sama-sama ke `{s2}`, dengan `b` sama-sama ke `{s1, s3}`. Tidak ada yang pecah.

Hasilnya 3 state: "belum ada kemajuan", "simbol terakhir `b`", dan "berakhiran `ba`".

## Kesalahan umum {#salah}

- Menggabungkan state yang hanya terlihat mirip. Satu simbol yang menuju kelas berbeda sudah cukup untuk memisahkan mereka.
- Berhenti setelah satu putaran. Setelah sebuah kelas pecah, kelas lain mungkin ikut pecah.
- Lupa melengkapi mesin dengan dead state sebelum mulai.

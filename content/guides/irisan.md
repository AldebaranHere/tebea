---
schemaVersion: 1
id: irisan
order: 21
topic: operasi
readingMinutes: 5
cardTitle:
  id: Irisan
  en: Intersection
title:
  id: Irisan dua bahasa reguler
  en: The intersection of two regular languages
summary:
  id: Irisan memakai mesin produk dengan accepting state yang accepting di kedua mesin. Cara lain adalah lewat komplemen dan union.
  en: Intersection uses the product machine with the pairs that accept in both machines. Another route goes through complement and union.
references:
  rich: ['8.3']
  sipser: ['1.1']
---

Irisan `L1 ∩ L2` memuat string yang memenuhi kedua syarat sekaligus. Soal yang memakai kata "dan" hampir selalu soal irisan.

## Lewat mesin produk {#produk}

Jalankan kedua mesin bersamaan (lihat panduan Mesin produk). Sebuah pasangan `(p, q)` accepting jika `p` accepting di mesin pertama dan `q` accepting di mesin kedua.

## Contoh: jumlah b genap dan tidak memuat a {#contoh}

`M1`: `E` dan `O` untuk paritas `b`. `M2`: `Y` (belum ada `a`) dan `N` (sudah ada `a`, tidak bisa kembali).

```machine
title: Jumlah b genap, tanpa a
kind: dfsm
alphabet: [a, b]
states:
  - { name: EY, x: 80, y: 60 }
  - { name: OY, x: 300, y: 60 }
  - { name: EN, x: 80, y: 230 }
  - { name: ON, x: 300, y: 230 }
start: EY
accepting: [EY]
transitions:
  - { from: EY, on: b, to: OY }
  - { from: EY, on: a, to: EN }
  - { from: OY, on: b, to: EY }
  - { from: OY, on: a, to: ON }
  - { from: EN, on: b, to: ON }
  - { from: EN, on: a, to: EN }
  - { from: ON, on: b, to: EN }
  - { from: ON, on: a, to: ON }
caption: "Hanya `EY` yang accepting di kedua mesin. `EN` dan `ON` tidak pernah menerima lagi; mesin minimalnya hanya punya 3 state."
```

Bahasa ini sama dengan `(bb)*`. Mesin produk tidak selalu menemukan bentuk terpendek, tetapi selalu benar.

## Lewat hukum De Morgan {#de-morgan}

`L1 ∩ L2 = ¬(¬L1 ∪ ¬L2)`. Komplemen dan union keduanya menghasilkan bahasa reguler, jadi irisan juga. Cara ini berguna dalam bukti, tetapi untuk mengerjakan soal, mesin produk lebih singkat.

## Kesalahan umum {#salah}

- Menyambung dua mesin dengan transisi ε seperti pada union. Itu menghasilkan "atau", bukan "dan".
- Lupa bahwa kedua mesin harus memakai alfabet yang sama. Jika satu mesin tidak mengenal sebuah simbol, tambahkan simbol itu dengan transisi ke dead state.

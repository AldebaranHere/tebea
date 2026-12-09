---
schemaVersion: 1
id: hitung-mod-k
order: 4
topic: dfsm
readingMinutes: 5
cardTitle:
  id: Menghitung modulo k
  en: Counting modulo k
title:
  id: DFSM yang menghitung simbol modulo k
  en: A DFSM that counts a symbol modulo k
summary:
  id: Mesin tidak bisa menghitung sampai tak hingga, tetapi cukup mengingat sisa pembagian dengan k.
  en: A machine cannot count to infinity, but it only needs to remember the remainder modulo k.
references:
  rich: ['5.4']
  sipser: ['1.1']
---

Soal seperti "jumlah `a` habis dibagi 3" atau "jumlah `a` mod 4 sama dengan 1" terlihat butuh penghitung yang terus naik. Ternyata tidak: yang menentukan hasil hanyalah sisanya.

## Ide dasarnya {#ide}

Jika `#x(w) mod k = r`, maka setelah membaca satu `x` lagi sisanya menjadi `(r + 1) mod k`, dan setelah membaca simbol lain sisanya tetap `r`. Jadi `k` state cukup, satu untuk setiap sisa `0, 1, …, k − 1`.

## Contoh: jumlah 1 mod 3 sama dengan 2 {#contoh}

Alfabet `Σ = {0, 1}`. State `r0`, `r1`, `r2` menyimpan `#1(w) mod 3`.

```machine
title: Jumlah 1 mod 3 = 2
kind: dfsm
alphabet: ['0', '1']
states:
  - { name: r0, x: 80, y: 200 }
  - { name: r1, x: 260, y: 60 }
  - { name: r2, x: 440, y: 200 }
start: r0
accepting: [r2]
transitions:
  - { from: r0, on: '0', to: r0 }
  - { from: r0, on: '1', to: r1 }
  - { from: r1, on: '0', to: r1 }
  - { from: r1, on: '1', to: r2 }
  - { from: r2, on: '0', to: r2 }
  - { from: r2, on: '1', to: r0 }
caption: "Simbol `1` memutar mesin satu langkah di siklus. Simbol `0` membuatnya diam di tempat (self-loop)."
```

## Langkah merancang {#langkah}

1. Buat `k` state, beri nama sesuai sisanya.
2. Start state adalah sisa 0, karena `ε` belum memuat simbol apa pun.
3. Simbol yang dihitung memindahkan `ri` ke `r((i+1) mod k)`. Simbol lain menjadi self-loop.
4. Accepting state adalah sisa yang diminta soal.

## Variasi {#variasi}

- Dua penghitung sekaligus, misalnya jumlah `a` mod 2 dan jumlah `b` mod 3: buat state untuk setiap pasangan sisa (`2 × 3 = 6` state). Panduan Mesin produk membahas cara ini.
- Syarat "habis dibagi" berarti sisa 0, jadi start state ikut accepting dan `ε` diterima.

## Kesalahan umum {#salah}

- Membuat state untuk 0, 1, 2, 3, … tanpa kembali ke awal. Mesin seperti itu tidak berhingga.
- Lupa self-loop untuk simbol yang tidak dihitung.

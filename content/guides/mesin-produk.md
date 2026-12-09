---
schemaVersion: 1
id: mesin-produk
order: 20
topic: operasi
readingMinutes: 8
cardTitle:
  id: Mesin produk
  en: The product machine
title:
  id: Mesin produk, menjalankan dua DFSM sekaligus
  en: The product machine, running two DFSMs at once
summary:
  id: State mesin produk adalah pasangan state dari dua mesin. Pilihan accepting state menentukan operasinya, yaitu irisan, union, selisih, atau beda simetris.
  en: A state of the product machine is a pair of states of two machines. The choice of accepting states decides the operation, intersection, union, difference or symmetric difference.
references:
  rich: ['8.3']
  sipser: ['1.1']
---

Banyak soal menggabungkan dua syarat sederhana: "jumlah `a` genap dan berakhiran `b`", "kelipatan 3 tetapi bukan kelipatan 2". Daripada merancang dari nol, jalankan dua mesin bersamaan.

## Konstruksi {#konstruksi}

Diberikan DFSM lengkap `M1` dengan state `K1` dan `M2` dengan state `K2` atas alfabet yang sama:

1. State mesin produk adalah pasangan `(p, q)`, dengan `p` di `K1` dan `q` di `K2`.
2. Start state adalah pasangan kedua start state.
3. Dari `(p, q)` dengan simbol `c`, pergi ke `(δ1(p, c), δ2(q, c))`.
4. Cukup buat pasangan yang tercapai dari start state.

## Memilih accepting state {#accepting}

- Irisan `L1 ∩ L2`: `p` accepting dan `q` accepting.
- Union `L1 ∪ L2`: `p` accepting atau `q` accepting.
- Selisih `L1 − L2`: `p` accepting dan `q` tidak.
- Beda simetris `L1 ⊖ L2`: tepat satu dari keduanya accepting.

Transisinya sama untuk keempat operasi; hanya accepting state-nya yang berbeda.

## Contoh: panjang ganjil dan diawali b {#contoh}

`M1` menghitung paritas panjang (`e`, `o`). `M2` memeriksa simbol pertama (`s` awal, `B` diawali `b`, `d` dead state).

```machine
title: Panjang ganjil dan diawali b
kind: dfsm
alphabet: [a, b]
states:
  - { name: es, x: 60, y: 140 }
  - { name: oB, x: 240, y: 60 }
  - { name: eB, x: 440, y: 60 }
  - { name: od, x: 240, y: 230 }
  - { name: ed, x: 440, y: 230 }
start: es
accepting: [oB]
transitions:
  - { from: es, on: a, to: od }
  - { from: es, on: b, to: oB }
  - { from: oB, on: a, to: eB }
  - { from: oB, on: b, to: eB }
  - { from: eB, on: a, to: oB }
  - { from: eB, on: b, to: oB }
  - { from: od, on: a, to: ed }
  - { from: od, on: b, to: ed }
  - { from: ed, on: a, to: od }
  - { from: ed, on: b, to: od }
caption: "Nama state adalah pasangannya: `oB` berarti panjang ganjil dan diawali `b`. Hanya 5 dari 6 pasangan yang tercapai: `(o, s)` tidak pernah terjadi."
```

Pasangan `od` dan `ed` sama-sama tidak pernah menerima lagi; minimalisasi akan menggabungkan keduanya menjadi satu dead state.

## Kesalahan umum {#salah}

- Memakai mesin yang tidak lengkap. Pasangan dengan state yang macet hilang, padahal untuk union atau selisih pasangan itu bisa saja accepting.
- Membuat semua `|K1| × |K2|` pasangan, termasuk yang tidak tercapai. Tidak salah, tetapi membuat mesin tidak perlu besar.
- Menukar urutan pada selisih: `L1 − L2` tidak sama dengan `L2 − L1`.

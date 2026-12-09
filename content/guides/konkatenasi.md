---
schemaVersion: 1
id: konkatenasi
order: 24
topic: operasi
readingMinutes: 5
cardTitle:
  id: Konkatenasi
  en: Concatenation
title:
  id: NDFSM untuk konkatenasi dua bahasa reguler
  en: An NDFSM for the concatenation of two regular languages
summary:
  id: Sambung accepting state mesin pertama ke start state mesin kedua dengan transisi ε. NDFSM menebak di mana string pertama berakhir.
  en: Join the accepting states of the first machine to the start state of the second with ε-transitions. The NDFSM guesses where the first string ends.
references:
  rich: ['8.3']
  sipser: ['1.2']
---

Untuk menerima `L1L2`, mesin harus memecah string menjadi `x` dari `L1` dan `y` dari `L2`. Ia tidak tahu di mana batasnya, jadi biarkan ia menebak.

## Konstruksi {#konstruksi}

1. Taruh `M1` dan `M2` berdampingan, dengan nama state yang berbeda.
2. Start state adalah start state `M1`.
3. Dari setiap accepting state `M1`, tambahkan transisi ε ke start state `M2`.
4. Accepting state hanya accepting state `M2`.

## Contoh: berakhiran a, lalu b* {#contoh}

`L1`: string atas `{a, b}` yang berakhiran `a`. `L2 = L(b*)`.

```machine
title: Berakhiran a, lalu b*
kind: ndfsm
alphabet: [a, b]
states:
  - { name: p, x: 60, y: 120 }
  - { name: q, x: 220, y: 120 }
  - { name: r, x: 380, y: 120 }
start: p
accepting: [r]
transitions:
  - { from: p, on: a, to: p }
  - { from: p, on: b, to: p }
  - { from: p, on: a, to: q }
  - { from: q, on: null, to: r }
  - { from: r, on: b, to: r }
caption: "`p` dan `q` adalah mesin `L1`; `q` dulunya accepting. `r` adalah mesin `b*`. Transisi ε `q → r` adalah sambungannya."
```

Hasilnya adalah string yang memuat `a` dan setelah `a` terakhir hanya ada `b`, yaitu `(a ∪ b)*ab*`.

## Kapan perlu hati-hati {#hati-hati}

Jika `ε` ada di `L1`, start state `M1` accepting, jadi mesin bisa langsung melompat ke `M2`. Itu benar: `εy = y`. Jika `ε` ada di `L2`, start state `M2` accepting, jadi string dari `L1` saja juga diterima. Itu juga benar.

## Kesalahan umum {#salah}

- Membiarkan accepting state `M1` tetap accepting. Mesin menerima `L1` meskipun `L2` tidak memuat `ε`.
- Menyambung dengan simbol, bukan ε, sehingga satu simbol hilang dari string.
- Mencoba membuat DFSM langsung untuk konkatenasi. Bisa, tetapi biasanya lebih mudah lewat NDFSM lalu konversi.

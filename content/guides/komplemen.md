---
schemaVersion: 1
id: komplemen
order: 19
topic: operasi
readingMinutes: 5
cardTitle:
  id: Komplemen
  en: Complement
title:
  id: Komplemen bahasa reguler dengan membalik accepting state
  en: The complement of a regular language by flipping the accepting states
summary:
  id: Pada DFSM lengkap, tukar accepting state dan state lainnya. Pada NDFSM, ubah dulu ke DFSM.
  en: In a complete DFSM, swap the accepting states and the others. With an NDFSM, convert it to a DFSM first.
references:
  rich: ['8.3']
  sipser: ['1.1']
---

Komplemen bahasa `L` atas `Σ` adalah `¬L = Σ* − L`: semua string yang tidak ada di `L`. Soal yang berbunyi "tidak memuat", "tidak berakhiran", atau "bukan" biasanya paling mudah dikerjakan lewat komplemen.

## Ide dasarnya {#ide}

DFSM lengkap selesai membaca setiap string di tepat satu state. String itu ada di `L` jika state itu accepting. Jadi, jika accepting dan bukan accepting ditukar, mesin menerima tepat string yang tadinya ditolak.

## Contoh: tidak diawali a {#contoh}

Ambil mesin "diawali a" dari panduan Mengenal DFSM, lalu tukar accepting state-nya.

```machine
title: Komplemen dari diawali a
kind: dfsm
alphabet: [a, b]
states:
  - { name: q0, x: 80, y: 140 }
  - { name: q1, x: 260, y: 60 }
  - { name: d, x: 260, y: 220 }
start: q0
accepting: [q0, d]
transitions:
  - { from: q0, on: a, to: q1 }
  - { from: q0, on: b, to: d }
  - { from: q1, on: a, to: q1 }
  - { from: q1, on: b, to: q1 }
  - { from: d, on: a, to: d }
  - { from: d, on: b, to: d }
caption: "`q0` sekarang accepting, jadi `ε` diterima: string kosong tidak diawali `a`. State yang tadinya dead state menjadi accepting."
```

## Dua syarat {#syarat}

1. Mesin harus lengkap. Jika sebuah transisi hilang, string yang macet ditolak oleh mesin asli dan juga oleh mesin hasil tukar. Tambahkan dead state dulu.
2. Mesin harus deterministik. Pada NDFSM, sebuah string bisa berakhir di state accepting dan bukan accepting sekaligus; menukar keduanya tetap menerimanya. Ubah ke DFSM dulu.

Di Sandbox, tab Konversi punya Komplemen yang mengerjakan kedua syarat itu untukmu.

## Kesalahan umum {#salah}

- Membalik accepting state pada NDFSM.
- Lupa bahwa `ε` ikut berpindah: jika `ε` tidak ada di `L`, ia ada di komplemennya.
- Memakai alfabet yang berbeda. Komplemen selalu dihitung terhadap `Σ*` soal.

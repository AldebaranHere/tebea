---
schemaVersion: 1
id: regex-ke-ndfsm
order: 15
topic: regex
readingMinutes: 8
cardTitle:
  id: Regex ke NDFSM
  en: Regex to NDFSM
title:
  id: Mengubah regex menjadi NDFSM, satu operator demi satu operator
  en: Turning a regex into an NDFSM, one operator at a time
summary:
  id: Buat mesin kecil untuk setiap simbol, lalu sambung dengan transisi ε mengikuti struktur regex. Hasilnya selalu benar meskipun tidak selalu kecil.
  en: Build a small machine for each symbol, then join them with ε-transitions following the structure of the regex. The result is always correct, though not always small.
references:
  rich: ['6.2']
  sipser: ['1.3']
---

Arah pertama teorema Kleene berkata: setiap regex punya NDFSM yang menerima bahasa yang sama. Buktinya sekaligus resep yang bisa dikerjakan dengan tangan.

## Mesin untuk bahan dasar {#dasar}

- Simbol `c`: dua state, start dan accepting, dengan satu transisi `c`.
- `ε`: satu state yang start sekaligus accepting.
- `∅`: satu start state yang tidak accepting.

## Menyambung mesin {#sambung}

Misalkan `M1` untuk `α` dan `M2` untuk `β` sudah jadi.

- Union `α ∪ β`: start state baru dengan transisi ε ke start state `M1` dan `M2`. Accepting state keduanya tetap.
- Konkatenasi `αβ`: dari setiap accepting state `M1`, transisi ε ke start state `M2`. Hanya accepting state `M2` yang tetap accepting.
- Kleene star `α*`: start state baru yang accepting, dengan transisi ε ke start state `M1`. Dari setiap accepting state `M1`, transisi ε kembali ke start state `M1` yang lama.

Start state baru pada Kleene star penting: tanpanya, mesin bisa menerima string yang salah jika start state lama punya transisi masuk.

## Contoh: a(ba)* {#contoh}

Bangun dari dalam ke luar: `ba` dulu, lalu `(ba)*`, lalu tempelkan `a` di depan.

```machine
title: a(ba)*
kind: ndfsm
alphabet: [a, b]
states:
  - { name: q0, x: 60, y: 120 }
  - { name: q1, x: 200, y: 120 }
  - { name: q2, x: 340, y: 120 }
  - { name: q3, x: 480, y: 50 }
  - { name: q4, x: 620, y: 120 }
start: q0
accepting: [q2]
transitions:
  - { from: q0, on: a, to: q1 }
  - { from: q1, on: null, to: q2 }
  - { from: q2, on: b, to: q3 }
  - { from: q3, on: a, to: q4 }
  - { from: q4, on: null, to: q2 }
caption: "`q0 → q1`: simbol `a`. `q2` adalah start state baru untuk bintang dan accepting. `q2 → q3 → q4`: blok `ba`, lalu ε kembali ke `q2` untuk mengulang. Transisi ε `q1 → q2` adalah konkatenasi."
```

Hasil ini sedikit lebih ringkas dari resep lengkap: mesin `ba` sudah dimulai dari `q2`. Di tab Konversi, pilih Regex → NDFSM untuk melihat resep lengkapnya.

## Langkah mengerjakan soal {#langkah}

1. Tulis pohon regex: operator mana yang paling luar, mana yang di dalam.
2. Bangun mesin dari daun (simbol) ke akar.
3. Beri nama state secara berurutan agar mudah dicek.
4. Uji dengan beberapa string, termasuk `ε` jika regexnya memuat bintang di luar.

## Kesalahan umum {#salah}

- Pada Kleene star, memakai start state lama sebagai accepting state. Jika ada jalan masuk ke start state lama, mesin bisa menerima string yang terlalu banyak.
- Pada konkatenasi, membiarkan accepting state `M1` tetap accepting.
- Lupa bahwa union yang berada di dalam bintang harus selesai dibangun sebelum bintangnya.

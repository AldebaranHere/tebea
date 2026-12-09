---
schemaVersion: 1
id: menebak
order: 11
topic: ndfsm
readingMinutes: 7
cardTitle:
  id: Menebak dengan NDFSM
  en: Guessing with an NDFSM
title:
  id: Menebak dengan NDFSM, untuk substring dan pasangan substring
  en: Guessing with an NDFSM, for substrings and pairs of substrings
summary:
  id: NDFSM menebak di mana substring dimulai. Untuk beberapa substring, tebak satu per satu, dan pakai cabang ε untuk urutan yang berbeda.
  en: An NDFSM guesses where a substring starts. For several substrings, guess them one by one, and use ε branches for different orders.
references:
  rich: ['5.5']
  sipser: ['1.2']
---

Pada DFSM, mencari substring butuh transisi gagal yang hati-hati. Pada NDFSM, kamu cukup berkata: "di suatu titik, substring itu dimulai di sini". Mesin mencoba semua titik sekaligus.

## Pola dasar: memuat x {#dasar}

1. State awal punya self-loop untuk semua simbol: "belum mulai".
2. Dari state awal, rantai state membaca `x` simbol demi simbol.
3. State terakhir rantai accepting dan punya self-loop untuk semua simbol: "sudah ditemukan".

Tidak ada transisi gagal. Jika tebakan salah, jalannya macet, dan jalan lain yang menebak dengan benar tetap hidup.

## Dua substring berurutan {#berurutan}

Untuk "memuat `x`, lalu sesudahnya memuat `y`", sambung dua rantai: state "sudah menemukan `x`" punya self-loop, lalu rantai `y` dimulai dari situ. Karena rantai `y` baru dimulai sesudah `x` selesai, kedua kemunculan tidak saling overlap.

## Contoh: memuat 00, lalu 11 {#contoh}

Alfabet `Σ = {0, 1}`.

```machine
title: Memuat 00 lalu 11
kind: ndfsm
alphabet: ['0', '1']
states:
  - { name: m0, x: 60, y: 120 }
  - { name: m1, x: 200, y: 120 }
  - { name: m2, x: 340, y: 120 }
  - { name: m3, x: 480, y: 120 }
  - { name: m4, x: 620, y: 120 }
start: m0
accepting: [m4]
transitions:
  - { from: m0, on: '0', to: m0 }
  - { from: m0, on: '1', to: m0 }
  - { from: m0, on: '0', to: m1 }
  - { from: m1, on: '0', to: m2 }
  - { from: m2, on: '0', to: m2 }
  - { from: m2, on: '1', to: m2 }
  - { from: m2, on: '1', to: m3 }
  - { from: m3, on: '1', to: m4 }
  - { from: m4, on: '0', to: m4 }
  - { from: m4, on: '1', to: m4 }
caption: "`m0` menunggu sambil menebak kapan `00` dimulai. `m2`: `00` sudah ditemukan, sekarang menebak kapan `11` dimulai. `m4`: keduanya ditemukan, berurutan dan tidak overlap."
```

## Urutan bebas, atau salah satu {#urutan}

- "Memuat `x` atau `y`": dua rantai yang terpisah, dari state awal yang sama.
- "Memuat `x` dan `y` dalam urutan apa pun, tidak overlap": dua mesin berurutan, satu untuk `x` lalu `y` dan satu untuk `y` lalu `x`, digabung dengan transisi ε dari start state baru.
- Jika soal mengizinkan overlap, rantai kedua tidak bisa menunggu sampai yang pertama selesai. Kasus ini lebih mudah dikerjakan dengan mesin produk.

## Kesalahan umum {#salah}

- Lupa self-loop di state terakhir, sehingga simbol sesudah substring membuat string ditolak.
- Menambahkan transisi kembali ke state awal seperti pada DFSM. Pada NDFSM ini tidak perlu dan sering membuat mesin menerima terlalu banyak.
- Untuk urutan bebas, hanya membuat satu urutan.

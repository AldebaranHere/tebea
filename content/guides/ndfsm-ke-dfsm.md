---
schemaVersion: 1
id: ndfsm-ke-dfsm
order: 12
topic: ndfsm
readingMinutes: 8
cardTitle:
  id: NDFSM ke DFSM
  en: NDFSM to DFSM
title:
  id: Mengubah NDFSM menjadi DFSM dengan konstruksi himpunan
  en: Turning an NDFSM into a DFSM with the subset construction
summary:
  id: Setiap state DFSM adalah himpunan state NDFSM yang aktif. Mulai dari ε-closure start state, lalu ikuti setiap simbol.
  en: Each DFSM state is a set of active NDFSM states. Start from the ε-closure of the start state, then follow every symbol.
references:
  rich: ['5.5']
  sipser: ['1.2']
---

NDFSM menyimpan banyak state aktif sekaligus. DFSM hanya boleh berada di satu state. Jalan keluarnya: jadikan setiap himpunan state aktif sebagai satu state DFSM.

## ε-closure {#closure}

ε-closure dari state `q` adalah semua state yang bisa dicapai dari `q` hanya dengan transisi ε, termasuk `q` sendiri. Setiap kali mesin masuk ke sebuah state, ia langsung berada di seluruh ε-closure-nya.

## Langkah konversi {#langkah}

1. Start state DFSM adalah ε-closure dari start state NDFSM.
2. Ambil sebuah state DFSM `S` yang belum diproses. Untuk setiap simbol `c`: kumpulkan semua state yang dicapai dari anggota `S` dengan `c`, lalu ambil ε-closure-nya. Itu state tujuan.
3. Jika himpunan tujuan belum ada, tambahkan sebagai state baru. Himpunan kosong `∅` adalah dead state.
4. Ulangi sampai tidak ada state baru.
5. Sebuah state DFSM accepting jika ia memuat setidaknya satu accepting state NDFSM.

Hanya himpunan yang benar-benar tercapai yang dibuat, jadi hasilnya sering jauh lebih kecil dari `2^n`.

## Contoh: berakhiran ab {#contoh}

NDFSM ini menebak kapan dua simbol terakhir dimulai.

```machine
title: NDFSM berakhiran ab
kind: ndfsm
alphabet: [a, b]
states:
  - { name: p, x: 80, y: 120 }
  - { name: q, x: 260, y: 120 }
  - { name: r, x: 440, y: 120 }
start: p
accepting: [r]
transitions:
  - { from: p, on: a, to: p }
  - { from: p, on: b, to: p }
  - { from: p, on: a, to: q }
  - { from: q, on: b, to: r }
caption: "`p` membaca apa saja dan menebak kapan `a` terakhir dibaca. Tidak ada transisi ε, jadi ε-closure setiap state adalah state itu sendiri."
```

Tabel konversinya:

- `{p}` dengan `a` menuju `{p, q}`, dengan `b` menuju `{p}`.
- `{p, q}` dengan `a` menuju `{p, q}`, dengan `b` menuju `{p, r}`.
- `{p, r}` dengan `a` menuju `{p, q}`, dengan `b` menuju `{p}`.

Hanya `{p, r}` yang memuat `r`, jadi hanya itu yang accepting.

```machine
title: DFSM berakhiran ab
kind: dfsm
alphabet: [a, b]
states:
  - { name: P, x: 80, y: 120 }
  - { name: PQ, x: 260, y: 120 }
  - { name: PR, x: 440, y: 120 }
start: P
accepting: [PR]
transitions:
  - { from: P, on: a, to: PQ }
  - { from: P, on: b, to: P }
  - { from: PQ, on: a, to: PQ }
  - { from: PQ, on: b, to: PR }
  - { from: PR, on: a, to: PQ }
  - { from: PR, on: b, to: P }
caption: "Nama state menunjukkan himpunannya. Di tab Konversi, pilih NDFSM → DFSM untuk melihat langkah yang sama dijalankan satu per satu."
```

## Kesalahan umum {#salah}

- Lupa mengambil ε-closure setelah membaca simbol, atau di start state.
- Menandai accepting hanya jika semua anggota himpunan accepting. Cukup satu.
- Membuang himpunan kosong padahal DFSM harus lengkap. `∅` adalah dead state.

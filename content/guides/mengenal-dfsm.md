---
schemaVersion: 1
id: mengenal-dfsm
order: 2
topic: dfsm
readingMinutes: 7
cardTitle:
  id: Mengenal DFSM
  en: Meet the DFSM
title:
  id: Mengenal DFSM, mesin berhingga deterministik
  en: Meet the DFSM, the deterministic finite state machine
summary:
  id: Lima bagian sebuah DFSM, cara ia membaca string, dan peran dead state.
  en: The five parts of a DFSM, how it reads a string, and the role of the dead state.
references:
  rich: ['5.2', '5.3']
  sipser: ['1.1']
---

DFSM adalah mesin dengan memori yang berhingga: ia hanya bisa mengingat di state mana ia berada. Seluruh keahlian merancang DFSM adalah memilih apa yang perlu diingat setiap state.

## Lima bagian sebuah DFSM {#definisi}

Sebuah DFSM ditulis `M = (K, Σ, δ, s, A)`:

- `K`: himpunan state yang berhingga.
- `Σ`: alfabet masukan.
- `δ`: fungsi transisi `K × Σ → K`. Untuk setiap state dan setiap simbol, ada tepat satu state tujuan.
- `s`: start state, satu anggota `K`.
- `A`: himpunan accepting state, himpunan bagian dari `K`.

Tab Definisi di Sandbox menuliskan kelima bagian ini untuk mesin yang sedang kamu gambar.

## Cara mesin membaca string {#membaca}

Mesin mulai di start state. Untuk setiap simbol, ia mengikuti satu transisi. Setelah simbol terakhir terbaca, mesin menerima string jika ia berada di accepting state, dan menolak jika tidak. Pasangan (state sekarang, sisa string) disebut konfigurasi, dan satu langkah dari satu konfigurasi ke berikutnya disebut yields-in-one-step.

## Contoh: diawali a {#contoh}

Bahasa: string atas `Σ = {a, b}` yang diawali `a`.

```machine
title: Diawali a
kind: dfsm
alphabet: [a, b]
states:
  - { name: q0, x: 80, y: 140 }
  - { name: q1, x: 260, y: 60 }
  - { name: d, x: 260, y: 220 }
start: q0
accepting: [q1]
transitions:
  - { from: q0, on: a, to: q1 }
  - { from: q0, on: b, to: d }
  - { from: q1, on: a, to: q1 }
  - { from: q1, on: b, to: q1 }
  - { from: d, on: a, to: d }
  - { from: d, on: b, to: d }
caption: "`q0`: belum membaca apa pun. `q1`: simbol pertama adalah `a`, dan apa pun yang datang sesudahnya tidak mengubah hasil. `d`: dead state, simbol pertama adalah `b`."
```

## Dead state {#dead-state}

Fungsi transisi DFSM harus lengkap: setiap state punya transisi untuk setiap simbol. Jika sebuah string pasti ditolak, apa pun lanjutannya, arahkan ke dead state, yaitu state yang tidak accepting dan semua transisinya kembali ke dirinya sendiri. Satu dead state cukup untuk seluruh mesin.

## Langkah merancang {#langkah}

1. Tanyakan: setelah membaca sebagian string, informasi apa yang cukup untuk memutuskan sisanya?
2. Buat satu state untuk setiap kemungkinan informasi itu.
3. Isi transisi: dari setiap state, untuk setiap simbol, informasi apa yang berlaku sekarang?
4. Tandai accepting state, lalu uji dengan `ε`, string pendek, dan string yang hampir benar.

## Kesalahan umum {#salah}

- Ada state yang tidak punya transisi untuk sebuah simbol. Soal yang meminta DFSM lengkap akan menolak mesin seperti itu.
- Ada dua transisi dengan simbol yang sama dari satu state. Itu sudah NDFSM, bukan DFSM.
- Lupa menguji string kosong: start state yang accepting berarti `ε` diterima.

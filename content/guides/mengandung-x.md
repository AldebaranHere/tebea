---
schemaVersion: 1
id: mengandung-x
order: 8
topic: dfsm
readingMinutes: 7
cardTitle:
  id: Memuat substring x
  en: Containing a substring x
title:
  id: DFSM untuk string yang memuat substring x
  en: A DFSM for strings that contain a substring x
summary:
  id: State menyimpan kemajuan menuju x. Saat gagal, kembali ke awalan x terpanjang yang masih cocok, bukan selalu ke awal.
  en: A state keeps the progress toward x. On a mismatch, fall back to the longest prefix of x that still fits, not always to the start.
references:
  rich: ['5.4']
  sipser: ['1.1']
---

Mesin untuk "memuat `x`" bekerja seperti mata yang menyusuri string sambil mencari `x`. Bagian yang sulit bukan saat cocok, tetapi saat gagal.

## Ide dasarnya {#ide}

Jika `x` punya `m` simbol, buat state `0, 1, …, m`. State `i` berarti: awalan `x` sepanjang `i` adalah akhiran dari string yang sudah dibaca, dan tidak ada yang lebih panjang. State `m` berarti `x` sudah ditemukan; state itu accepting dan menyerap semua simbol (self-loop), karena sekali memuat `x`, string tetap memuat `x`.

## Transisi saat gagal {#gagal}

Dari state `i`, simbol `c` yang bukan simbol berikutnya dari `x` tidak selalu kembali ke 0. Tulis awalan sepanjang `i` lalu tambahkan `c`. State tujuannya adalah panjang awalan `x` terpanjang yang menjadi akhiran string itu.

## Contoh: memuat abb {#contoh}

Alfabet `Σ = {a, b}`, `x = abb`. Awalannya adalah `ε`, `a`, `ab`, `abb`.

```machine
title: Memuat abb
kind: dfsm
alphabet: [a, b]
states:
  - { name: k0, x: 60, y: 120 }
  - { name: k1, x: 220, y: 120 }
  - { name: k2, x: 380, y: 120 }
  - { name: k3, x: 540, y: 120 }
start: k0
accepting: [k3]
transitions:
  - { from: k0, on: a, to: k1 }
  - { from: k0, on: b, to: k0 }
  - { from: k1, on: a, to: k1 }
  - { from: k1, on: b, to: k2 }
  - { from: k2, on: a, to: k1 }
  - { from: k2, on: b, to: k3 }
  - { from: k3, on: a, to: k3 }
  - { from: k3, on: b, to: k3 }
caption: "Dari `k2` (sudah ada `ab`), simbol `a` menghasilkan `aba`. Akhiran terpanjang yang juga awalan `abb` adalah `a`, jadi tujuannya `k1`, bukan `k0`."
```

## Langkah merancang {#langkah}

1. Tulis semua awalan `x`, dari `ε` sampai `x` sendiri. Satu state untuk masing-masing.
2. Transisi maju: dari awalan `i`, simbol ke-`(i+1)` dari `x` menuju `i + 1`.
3. Transisi gagal: untuk setiap simbol lain, hitung awalan terpanjang yang menjadi akhiran (seperti di atas).
4. State terakhir accepting dengan self-loop untuk semua simbol.
5. Uji dengan string yang "hampir" memuat `x`, misalnya `aab` dan `abab` untuk `x = abb`.

## Hubungan dengan pola lain {#pola-lain}

- "Tidak memuat `x`" adalah komplemen: mesin yang sama dengan accepting state dibalik. Lihat panduan Komplemen.
- "Berakhiran `x`" memakai state yang sama, tetapi state terakhir tidak menyerap. Lihat panduan String berakhiran x.

## Kesalahan umum {#salah}

- Selalu kembali ke state 0 saat gagal. Ini salah setiap kali `x` punya awalan yang sama dengan akhirannya.
- Lupa self-loop di state terakhir, sehingga string seperti `abba` ditolak.

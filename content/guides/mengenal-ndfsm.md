---
schemaVersion: 1
id: mengenal-ndfsm
order: 10
topic: ndfsm
readingMinutes: 7
cardTitle:
  id: Mengenal NDFSM
  en: Meet the NDFSM
title:
  id: Mengenal NDFSM, mesin berhingga nondeterministik
  en: Meet the NDFSM, the nondeterministic finite state machine
summary:
  id: Boleh lebih dari satu transisi untuk satu simbol, boleh tanpa transisi, dan boleh transisi ε. String diterima jika ada satu jalan yang berakhir di accepting state.
  en: More than one transition per symbol, none at all, and ε-transitions are allowed. A string is accepted if one path ends in an accepting state.
references:
  rich: ['5.5']
  sipser: ['1.2']
---

NDFSM membebaskanmu dari satu aturan DFSM yang paling merepotkan: kamu tidak perlu memutuskan semuanya sekarang. Mesin boleh "menebak", dan cukup satu tebakan yang benar.

## Apa yang berbeda dari DFSM {#beda}

Sebuah NDFSM ditulis `M = (K, Σ, Δ, s, A)`. Bedanya ada di `Δ`, relasi transisi (bukan fungsi):

- Dari satu state, satu simbol boleh menuju beberapa state, atau tidak ke mana pun.
- Transisi ε berpindah state tanpa membaca simbol.
- Mesin tidak harus lengkap. Jalan yang macet (tidak ada transisi untuk simbol berikutnya) cukup dianggap gagal.

## Kapan string diterima {#terima}

NDFSM menerima `w` jika ada setidaknya satu komputasi yang membaca seluruh `w` dan berakhir di accepting state. Jalan lain yang gagal tidak membatalkan penerimaan. Cara yang mudah untuk mensimulasikannya: simpan himpunan semua state aktif. Simulasi di Tebea menyorot semua state aktif itu sekaligus.

## Contoh: berakhiran aa atau diawali b {#contoh}

Alfabet `Σ = {a, b}`. Start state bercabang dengan dua transisi ε, satu cabang untuk setiap syarat.

```machine
title: Berakhiran aa atau diawali b
kind: ndfsm
alphabet: [a, b]
states:
  - { name: s, x: 60, y: 150 }
  - { name: p0, x: 220, y: 60 }
  - { name: p1, x: 380, y: 60 }
  - { name: p2, x: 540, y: 60 }
  - { name: r0, x: 220, y: 240 }
  - { name: r1, x: 380, y: 240 }
start: s
accepting: [p2, r1]
transitions:
  - { from: s, on: null, to: p0 }
  - { from: s, on: null, to: r0 }
  - { from: p0, on: a, to: p0 }
  - { from: p0, on: b, to: p0 }
  - { from: p0, on: a, to: p1 }
  - { from: p1, on: a, to: p2 }
  - { from: r0, on: b, to: r1 }
  - { from: r1, on: a, to: r1 }
  - { from: r1, on: b, to: r1 }
caption: "Cabang atas menebak kapan `aa` terakhir dimulai: `p0` membaca apa saja, lalu melompat ke `p1`. Cabang bawah memeriksa simbol pertama. Tidak ada dead state: jalan yang macet cukup berhenti."
```

## Kapan memakai NDFSM {#kapan}

- Syarat "atau": buat satu cabang per syarat, sambung dengan ε.
- Syarat tentang posisi dari belakang ("simbol ke-3 dari akhir"): tebak posisinya.
- Konstruksi operasi bahasa (union, konkatenasi, Kleene star): lebih sederhana dengan ε.

Setiap NDFSM bisa diubah menjadi DFSM yang menerima bahasa yang sama. Lihat panduan NDFSM ke DFSM.

## Kesalahan umum {#salah}

- Membalik accepting state NDFSM untuk mendapatkan komplemen. Itu tidak benar; ubah dulu ke DFSM lengkap.
- Mengira satu jalan yang gagal berarti string ditolak. Cukup satu jalan yang berhasil.
- Lupa bahwa transisi ε juga berlaku sebelum simbol pertama dan sesudah simbol terakhir.

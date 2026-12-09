---
schemaVersion: 1
id: uji-ekuivalensi
order: 27
topic: operasi
readingMinutes: 6
cardTitle:
  id: Uji ekuivalensi
  en: Testing equivalence
title:
  id: Menguji apakah dua mesin ekuivalen dan mencari string pembeda
  en: Testing whether two machines are equivalent and finding a witness string
summary:
  id: Jalankan kedua mesin bersamaan dan cari pasangan state yang hanya accepting di satu mesin. Jalan terpendek ke pasangan itu adalah string pembeda.
  en: Run both machines together and look for a pair of states that accepts in only one machine. The shortest path to that pair is the witness string.
references:
  rich: ['9.1']
---

Dua mesin ekuivalen jika keduanya menerima bahasa yang sama. Untuk mesin berhingga, pertanyaan ini selalu bisa dijawab dengan algoritma, dan jawaban "tidak" datang bersama bukti yang konkret: string pembeda.

## Algoritma {#algoritma}

1. Pastikan kedua mesin DFSM lengkap atas alfabet yang sama.
2. Mulai dari pasangan start state. Telusuri pasangan yang tercapai dengan pencarian melebar (BFS): dari `(p, q)` dengan simbol `c`, pergi ke `(δ1(p, c), δ2(q, c))`.
3. Jika sebuah pasangan accepting di tepat satu mesin, mesin tidak ekuivalen. Jalan BFS ke pasangan itu adalah string pembeda terpendek.
4. Jika semua pasangan tercapai sudah diperiksa tanpa menemukan pasangan seperti itu, kedua mesin ekuivalen.

Ini sama dengan memeriksa apakah mesin beda simetris punya accepting state yang tercapai.

## Contoh: berakhiran a dan memuat a {#contoh}

`M1` menerima string yang berakhiran `a` (state `x`: simbol terakhir bukan `a`, `y`: simbol terakhir `a`). `M2` menerima string yang memuat `a` (state `n`: belum ada `a`, `m`: sudah ada).

- `(x, n)`: keduanya menolak. Dengan `a` ke `(y, m)`, dengan `b` tetap `(x, n)`.
- `(y, m)`: keduanya menerima. Dengan `a` tetap, dengan `b` ke `(x, m)`.
- `(x, m)`: `M1` menolak, `M2` menerima. Ditemukan.

Jalan ke `(x, m)` adalah `a` lalu `b`, jadi string pembedanya `ab`: memuat `a` tetapi tidak berakhiran `a`.

## Cara lain {#cara-lain}

Minimalkan kedua mesin. Dua DFSM ekuivalen jika dan hanya jika mesin minimalnya sama, sampai nama state. Cara ini memberi jawaban ya atau tidak, tetapi tidak langsung memberi string pembeda.

Di Sandbox, Bandingkan mengerjakan uji ini dan menampilkan string pembeda; di halaman Soal, umpan balik memakai string pembeda yang sama.

## Kesalahan umum {#salah}

- Menguji beberapa string lalu menyimpulkan ekuivalen. Pengujian hanya bisa membuktikan bahwa mesin berbeda, tidak bisa membuktikan bahwa keduanya sama.
- Membandingkan jumlah state. Dua mesin dengan jumlah state berbeda bisa ekuivalen.

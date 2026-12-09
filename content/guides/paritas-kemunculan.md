---
schemaVersion: 1
id: paritas-kemunculan
order: 5
topic: dfsm
readingMinutes: 7
cardTitle:
  id: Paritas kemunculan
  en: Parity of occurrences
title:
  id: DFSM untuk jumlah kemunculan substring yang ganjil atau genap
  en: A DFSM for an odd or even number of occurrences of a substring
summary:
  id: Gabungkan dua ingatan dalam satu state, yaitu paritas kemunculan sejauh ini dan kemajuan menuju kemunculan berikutnya.
  en: Combine two memories in one state. The parity of the occurrences so far, and the progress toward the next one.
references:
  rich: ['5.4']
  sipser: ['1.1']
---

Soal seperti "jumlah kemunculan `x` yang tidak saling overlap ganjil" menggabungkan dua pola yang sudah kamu kenal: mencari substring dan menghitung modulo 2.

## Dua hal yang diingat {#ide}

Setiap state menyimpan pasangan (paritas, kemajuan):

- Paritas: sudah berapa kemunculan lengkap, ganjil atau genap.
- Kemajuan: awalan `x` terpanjang yang sedang terbentuk di akhir string, sama seperti pada panduan Memuat substring x.

Jika `x` punya `m` simbol, kemajuan bernilai `0, 1, …, m − 1`, jadi mesin punya `2m` state.

## Tidak saling overlap {#overlap}

Aturan "tidak saling overlap, dihitung dari kiri" berarti: begitu satu kemunculan lengkap, pencarian dimulai dari nol sesudahnya. Jadi saat kemunculan selesai, paritas dibalik dan kemajuan kembali ke 0. Simbol terakhir kemunculan itu tidak dipakai lagi untuk kemunculan berikutnya.

## Contoh: kemunculan aa ganjil {#contoh}

Alfabet `Σ = {a, b}`. Pada `aaa` hanya ada satu kemunculan `aa` yang tidak saling overlap: setelah `aa` pertama, sisa string adalah `a`.

```machine
title: Kemunculan aa ganjil
kind: dfsm
alphabet: [a, b]
states:
  - { name: g0, x: 80, y: 60 }
  - { name: g1, x: 280, y: 60 }
  - { name: j0, x: 80, y: 220 }
  - { name: j1, x: 280, y: 220 }
start: g0
accepting: [j0, j1]
transitions:
  - { from: g0, on: a, to: g1 }
  - { from: g0, on: b, to: g0 }
  - { from: g1, on: a, to: j0 }
  - { from: g1, on: b, to: g0 }
  - { from: j0, on: a, to: j1 }
  - { from: j0, on: b, to: j0 }
  - { from: j1, on: a, to: g0 }
  - { from: j1, on: b, to: j0 }
caption: "`g` berarti genap, `j` berarti ganjil. Angka di belakangnya adalah kemajuan (0 atau 1 simbol `a`). Kemunculan yang selesai membalik paritas dan mengembalikan kemajuan ke 0."
```

Uji: `aa` diterima, `aaa` diterima, `aaaa` ditolak (dua kemunculan), `aabaa` ditolak.

## Langkah merancang {#langkah}

1. Rancang dulu mesin pencari `x` tanpa paritas: state `0, 1, …, m − 1` dan transisi kegagalannya.
2. Salin mesin itu dua kali, satu untuk genap dan satu untuk ganjil.
3. Transisi yang menyelesaikan `x` menyeberang ke salinan lain, ke kemajuan 0.
4. Accepting state adalah semua state di salinan ganjil.

## Kesalahan umum {#salah}

- Menghitung kemunculan yang overlap, misalnya menghitung dua `aa` di `aaa`. Baca aturan soal dengan teliti.
- Setelah kemunculan selesai, kembali ke kemajuan yang salah. Untuk hitungan tanpa overlap, selalu ke 0.

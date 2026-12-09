---
schemaVersion: 1
id: beda-simetris
order: 22
topic: operasi
readingMinutes: 6
cardTitle:
  id: Beda simetris
  en: Symmetric difference
title:
  id: Beda simetris dua bahasa, string yang ada di tepat satu bahasa
  en: The symmetric difference of two languages, the strings in exactly one of them
summary:
  id: L1 ⊖ L2 berisi string yang diterima tepat satu mesin. Bahasa ini kosong jika dan hanya jika kedua bahasa sama.
  en: L1 ⊖ L2 holds the strings accepted by exactly one machine. It is empty exactly when the two languages are equal.
references:
  rich: ['8.3', '9.1']
---

Beda simetris `L1 ⊖ L2 = (L1 − L2) ∪ (L2 − L1)` adalah "XOR" untuk bahasa. Operasi ini penting karena menjawab pertanyaan: di mana dua bahasa berbeda?

## Dua cara membangunnya {#cara}

- Mesin produk: pasangan `(p, q)` accepting jika tepat satu dari `p` dan `q` accepting. Kedua mesin harus DFSM lengkap.
- Lewat NDFSM: bangun DFSM untuk `L1 − L2` dan `L2 − L1` (masing-masing mesin produk), lalu gabungkan dengan start state baru dan dua transisi ε.

Jika soal memberi dua regex, ubah dulu masing-masing menjadi mesin (Regex ke NDFSM, lalu NDFSM ke DFSM).

## Contoh: a* dan (aa)* {#contoh}

Atas `Σ = {a}`, `L1 = L(a*)` memuat semua string, dan `L2 = L((aa)*)` memuat string yang panjangnya genap. Mesin `a*` punya satu state accepting `x`; mesin `(aa)*` punya `0` (accepting) dan `1`.

```machine
title: a* beda simetris (aa)*
kind: dfsm
alphabet: [a]
states:
  - { name: x0, x: 100, y: 120 }
  - { name: x1, x: 320, y: 120 }
start: x0
accepting: [x1]
transitions:
  - { from: x0, on: a, to: x1 }
  - { from: x1, on: a, to: x0 }
caption: "`x0` accepting di kedua mesin, jadi tidak accepting di sini. `x1` hanya accepting di mesin `a*`. Hasilnya `a(aa)*`, string yang panjangnya ganjil."
```

## Hubungan dengan ekuivalensi {#ekuivalensi}

`L1 = L2` jika dan hanya jika `L1 ⊖ L2 = ∅`. Jadi untuk menguji apakah dua mesin ekuivalen, bangun mesin beda simetrisnya lalu periksa apakah ada accepting state yang tercapai. Jika ada, jalan menuju state itu adalah string pembeda. Lihat panduan Uji ekuivalensi.

## Kesalahan umum {#salah}

- Hanya membangun satu arah, `L1 − L2`, dan melupakan `L2 − L1`.
- Menandai pasangan yang accepting di kedua mesin. Itu irisan, bukan beda simetris.

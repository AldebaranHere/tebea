---
schemaVersion: 1
id: mengenal-regex
order: 14
topic: regex
readingMinutes: 6
cardTitle:
  id: Mengenal ekspresi reguler
  en: Meet regular expressions
title:
  id: Mengenal ekspresi reguler (regex) dan bahasanya
  en: Meet regular expressions (regex) and their languages
summary:
  id: Tiga operator, yaitu union, konkatenasi, dan Kleene star, cukup untuk menulis setiap bahasa reguler. Begini cara membaca dan menulisnya.
  en: Three operators, union, concatenation and Kleene star, are enough to write every regular language. Here is how to read and write them.
references:
  rich: ['6.1']
  sipser: ['1.3']
---

Mesin berhingga mendeskripsikan bahasa dengan cara kerja. Ekspresi reguler mendeskripsikan bahasa dengan bentuk. Keduanya sama kuat: setiap bahasa yang punya DFSM juga punya regex, dan sebaliknya.

## Bahan dasar {#dasar}

Regex atas alfabet `Σ` dibangun dari:

- `∅`, bahasa kosong.
- `ε`, bahasa `{ε}`.
- Setiap simbol `c` di `Σ`, bahasa `{c}`.

Lalu digabungkan dengan tiga operator, dari yang paling kuat mengikat:

1. Kleene star `α*`: nol kali atau lebih, misalnya `a*` = `{ε, a, aa, …}`.
2. Konkatenasi `αβ`: sebuah string dari `α` lalu sebuah string dari `β`.
3. Union `α ∪ β`: string dari `α` atau dari `β`.

Notasi Rich juga memakai `α+` untuk `αα*` (satu kali atau lebih). Jadi `ab* ∪ c` dibaca `(a(b*)) ∪ c`. Kurung dipakai jika urutan lain yang dimaksud.

## Membaca regex {#membaca}

- `(a ∪ b)*` adalah semua string atas `{a, b}`, termasuk `ε`.
- `(a ∪ b)*abb` adalah semua string yang berakhiran `abb`.
- `(a ∪ b)*aa(a ∪ b)*` adalah semua string yang memuat `aa`.
- `((a ∪ b)(a ∪ b))*` adalah semua string yang panjangnya genap.
- `b*(ab*ab*)*` adalah semua string yang jumlah `a`-nya genap.

Cara cepat memeriksa: tulis lima string terpendek yang cocok, lalu lima string pendek yang menurutmu tidak boleh cocok.

## Menulis regex {#menulis}

1. Pecah bahasanya menjadi bagian yang berurutan (konkatenasi) atau alternatif (union).
2. Untuk bagian yang boleh berulang, cari satu "blok" yang diulang, lalu beri bintang.
3. Periksa kasus tepi: `ε`, string satu simbol, dan string yang hampir cocok.

Jika bahasanya lebih mudah dibayangkan sebagai mesin, buat dulu mesinnya lalu ubah dengan eliminasi state.

## Kesalahan umum {#salah}

- Menyamakan `∅` dengan `ε`. `∅*` adalah `{ε}`, tetapi `a∅` adalah `∅`.
- Menulis `a* ∪ b*` untuk "semua string atas `{a, b}`". Itu hanya string yang seluruhnya `a` atau seluruhnya `b`; `ab` tidak termasuk.
- Lupa prioritas: `ab*` bukan `(ab)*`.

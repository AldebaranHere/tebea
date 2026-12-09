---
schemaVersion: 1
id: string-dan-bahasa
order: 1
topic: operasi
readingMinutes: 6
cardTitle:
  id: String dan bahasa
  en: Strings and languages
title:
  id: String, bahasa, dan operasi dasarnya
  en: Strings, languages and their basic operations
summary:
  id: Kosakata dasar teori komputasi. Alfabet, string, string kosong, dan bahasa sebagai himpunan string.
  en: The basic vocabulary of the theory of computation. Alphabets, strings, the empty string, and languages as sets of strings.
references:
  rich: ['2.1', '2.2']
  sipser: ['0.2']
---

Semua soal mesin berhingga berbicara dengan kosakata yang sama. Sebelum merancang mesin, pastikan setiap istilah di bawah ini terasa biasa.

## Alfabet dan string {#string}

Alfabet `Σ` adalah himpunan simbol yang berhingga dan tidak kosong, misalnya `Σ = {a, b}` atau `Σ = {0, 1}`. String adalah barisan simbol dari alfabet itu yang panjangnya berhingga.

- Panjang string `w` ditulis `|w|`. Contoh: `|abba| = 4`.
- String kosong `ε` adalah string dengan panjang 0. Ia bukan simbol, jadi `ε` tidak pernah ada di dalam `Σ`.
- `#a(w)` adalah banyaknya simbol `a` di `w`. Contoh: `#a(abba) = 2`.
- `Σ*` adalah himpunan semua string atas `Σ`, termasuk `ε`.

## Operasi pada string {#operasi-string}

- Konkatenasi: `xy` adalah `x` lalu `y`. Untuk setiap string `w`, `wε = εw = w`.
- Pangkat: `w^0 = ε` dan `w^(k+1) = w^k w`. Contoh: `(ab)^3 = ababab`.
- Pembalikan: `w^R` adalah `w` dibaca dari belakang. Contoh: `(aab)^R = baa`.
- Awalan, akhiran, dan substring: `x` adalah awalan `w` jika `w = xy` untuk suatu `y`. Akhiran dan substring didefinisikan dengan cara yang sama. `ε` adalah awalan, akhiran, dan substring dari setiap string.

## Bahasa {#bahasa}

Bahasa atas `Σ` adalah sembarang himpunan string atas `Σ`, yaitu himpunan bagian dari `Σ*`. Sebuah bahasa boleh berhingga atau tak hingga.

- `∅` adalah bahasa yang tidak memuat string apa pun.
- `{ε}` adalah bahasa yang memuat tepat satu string, yaitu string kosong. Bahasa ini tidak sama dengan `∅`.
- Bahasa sering ditulis dengan syarat: `{w ∈ {a, b}* : |w| genap}`.

## Kenapa ini penting untuk mesin {#mesin}

Sebuah mesin berhingga membaca string satu simbol demi satu simbol, lalu menerima atau menolak. Bahasa sebuah mesin adalah himpunan semua string yang diterimanya. Jadi "buat mesin untuk bahasa `L`" berarti: mesinmu menerima setiap string di `L`, dan menolak setiap string lainnya.

## Kesalahan umum {#salah}

- Menganggap `∅` dan `{ε}` sama. Mesin untuk `{ε}` menerima string kosong; mesin untuk `∅` tidak menerima apa pun.
- Lupa bahwa `ε` termasuk di `Σ*`. Saat menguji mesin, selalu coba string kosong.
- Menulis `ε` sebagai simbol alfabet.

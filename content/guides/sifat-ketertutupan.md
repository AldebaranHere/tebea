---
schemaVersion: 1
id: sifat-ketertutupan
order: 28
topic: operasi
readingMinutes: 6
cardTitle:
  id: Sifat ketertutupan
  en: Closure properties
title:
  id: Sifat ketertutupan bahasa reguler dan cara memakainya
  en: The closure properties of regular languages and how to use them
summary:
  id: Hasil operasi pada bahasa reguler selalu reguler. Sifat ini bisa membuktikan bahwa sebuah bahasa reguler, atau bahwa sebuah bahasa tidak reguler.
  en: An operation on regular languages always gives a regular language. This proves that a language is regular, or that a language is not.
references:
  rich: ['8.2', '8.3']
  sipser: ['1.1', '1.2']
---

Kelas bahasa reguler tertutup terhadap sebuah operasi jika operasi itu, diterapkan pada bahasa reguler, selalu menghasilkan bahasa reguler.

## Daftar operasinya {#daftar}

Bahasa reguler tertutup terhadap:

- union, konkatenasi, dan Kleene star (langsung dari definisi regex);
- komplemen (balik accepting state DFSM lengkap);
- irisan dan selisih (mesin produk);
- beda simetris (mesin produk, atau gabungan dua selisih);
- pembalikan (balik transisi).

Setiap panduan operasi di halaman ini menunjukkan konstruksi mesinnya. Konstruksi itulah buktinya.

## Membuktikan sebuah bahasa reguler {#reguler}

Ada beberapa cara, dan semuanya sah:

1. Tunjukkan DFSM atau NDFSM untuknya.
2. Tuliskan regex atau tata bahasa reguler untuknya.
3. Tunjukkan bahasa itu adalah hasil operasi tertutup pada bahasa yang sudah diketahui reguler. Contoh: "panjang genap dan tidak memuat `aa`" adalah irisan dua bahasa reguler.
4. Setiap bahasa berhingga reguler: regexnya adalah union semua stringnya.

## Membuktikan sebuah bahasa tidak reguler {#tidak-reguler}

Ketertutupan juga bekerja terbalik. Misalkan `L` reguler, lalu terapkan operasi tertutup untuk mendapatkan bahasa yang sudah diketahui tidak reguler. Itu kontradiksi, jadi `L` tidak reguler.

Contoh: misalkan `L` adalah string atas `{a, b}` yang jumlah `a` sama dengan jumlah `b`. Jika `L` reguler, maka `L ∩ L(a*b*)` juga reguler. Irisan itu adalah `{a^n b^n : n ≥ 0}`, yang tidak reguler (lihat panduan Bahasa yang tidak reguler). Jadi `L` tidak reguler.

## Kesalahan umum {#salah}

- Memakai ketertutupan ke arah yang salah: union dua bahasa yang tidak reguler bisa saja reguler. Contoh: `L ∪ ¬L = Σ*`.
- Menganggap subset bahasa reguler pasti reguler. `{a^n b^n}` adalah subset dari `L(a*b*)`, tetapi tidak reguler.

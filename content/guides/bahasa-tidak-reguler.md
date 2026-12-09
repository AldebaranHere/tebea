---
schemaVersion: 1
id: bahasa-tidak-reguler
order: 29
topic: operasi
readingMinutes: 9
cardTitle:
  id: Bahasa yang tidak reguler
  en: Languages that are not regular
title:
  id: Bahasa yang tidak reguler dan pumping theorem
  en: Languages that are not regular, and the pumping theorem
summary:
  id: Mesin berhingga hanya punya ingatan berhingga. Pumping theorem mengubah fakta itu menjadi permainan yang bisa dimenangkan untuk membuktikan sebuah bahasa tidak reguler.
  en: A finite state machine only has finite memory. The pumping theorem turns that fact into a game you can win to prove a language is not regular.
references:
  rich: ['8.1', '8.4']
  sipser: ['1.4']
---

Tidak semua bahasa punya mesin berhingga. Bahasa seperti `{a^n b^n : n ≥ 0}` menuntut mesin mengingat berapa banyak `a` yang sudah dibaca, dan jumlah itu tidak terbatas.

## Intuisi {#intuisi}

Sebuah DFSM dengan `k` state yang membaca string sepanjang `k` atau lebih pasti mengunjungi salah satu state dua kali. Bagian string di antara kedua kunjungan itu membentuk sebuah putaran. Putaran itu bisa diulang berapa kali pun, atau dilewati, dan mesin tidak bisa membedakannya: hasil akhirnya sama.

## Isi teorema {#teorema}

Jika `L` reguler, ada bilangan `k ≥ 1` sehingga setiap string `w` di `L` dengan `|w| ≥ k` bisa ditulis `w = xyz` dengan:

1. `|xy| ≤ k`,
2. `y ≠ ε`,
3. untuk setiap `q ≥ 0`, `xy^q z` ada di `L`.

## Membuktikan tidak reguler sebagai permainan {#permainan}

Teorema ini dipakai ke arah kontrapositif. Bayangkan permainan melawan lawan yang mengaku `L` reguler:

1. Lawan memilih `k`. Kamu tidak tahu nilainya, jadi argumenmu harus berlaku untuk semua `k`.
2. Kamu memilih string `w` di `L` dengan `|w| ≥ k`. Pilihan ini yang paling menentukan.
3. Lawan memilih pembagian `xyz` yang memenuhi syarat 1 dan 2. Kamu harus menang untuk setiap pembagian.
4. Kamu memilih `q` sehingga `xy^q z` tidak ada di `L`.

## Contoh: a^n b^n {#contoh}

1. Lawan memilih `k`.
2. Pilih `w = a^k b^k`.
3. Karena `|xy| ≤ k`, `y` seluruhnya terdiri dari `a`, dan `y ≠ ε`, jadi `y = a^p` dengan `p ≥ 1`.
4. Pilih `q = 2`: `xy^2 z = a^(k+p) b^k`. Jumlah `a` lebih banyak dari `b`, jadi string ini tidak ada di `L`.

Kontradiksi, jadi `{a^n b^n : n ≥ 0}` tidak reguler.

## Tips memilih w {#tips}

- Pilih `w` yang bagian awalnya (sepanjang `k`) hanya satu jenis simbol. Syarat `|xy| ≤ k` lalu memaksa `y` berada di bagian itu.
- Coba `q = 0` jika `q = 2` tidak berhasil. Membuang `y` kadang lebih mudah merusak string.
- Jika pumping terasa sulit, coba sifat ketertutupan: ubah bahasanya menjadi bahasa yang sudah diketahui tidak reguler.

## Kesalahan umum {#salah}

- Memilih `k` sendiri, misalnya `k = 3`. Lawan yang memilih `k`.
- Memilih satu pembagian `xyz` yang menguntungkan. Kamu harus menang untuk semua pembagian yang sah.
- Memakai teorema untuk membuktikan sebuah bahasa reguler. Teorema ini hanya syarat perlu: bahasa yang lolos pumping belum tentu reguler.

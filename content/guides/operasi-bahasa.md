---
schemaVersion: 1
id: operasi-bahasa
order: 23
topic: operasi
readingMinutes: 6
cardTitle:
  id: Operasi pada bahasa
  en: Operations on languages
title:
  id: Operasi pada bahasa, dari himpunan biasa sampai Kleene star
  en: Operations on languages, from plain set operations to Kleene star
summary:
  id: Bahasa adalah himpunan string, jadi union dan irisan berlaku. Konkatenasi, pangkat, dan Kleene star memakai struktur string.
  en: A language is a set of strings, so union and intersection apply. Concatenation, powers and Kleene star use the structure of strings.
references:
  rich: ['2.2']
  sipser: ['1.1']
---

Sebelum membangun mesin untuk sebuah operasi, pastikan kamu bisa menghitung hasilnya dengan tangan untuk bahasa yang kecil.

## Operasi himpunan {#himpunan}

Untuk `L1` dan `L2` atas `Σ`:

- Union `L1 ∪ L2`, irisan `L1 ∩ L2`, dan selisih `L1 − L2` sama seperti pada himpunan biasa.
- Komplemen `¬L = Σ* − L` bergantung pada alfabet: komplemen yang sama terhadap `Σ` yang berbeda memberi hasil yang berbeda.

## Konkatenasi dan pangkat {#konkatenasi}

`L1L2 = {xy : x ∈ L1, y ∈ L2}`. Contoh: `{a, ab}{ε, b} = {a, ab, abb}`. String `ab` muncul dua kali (`a` lalu `b`, atau `ab` lalu `ε`) tetapi dihitung sekali, karena hasilnya himpunan.

- `L∅ = ∅`, bukan `L`.
- `L{ε} = L`.
- Pangkat: `L^0 = {ε}` dan `L^(k+1) = L^k L`.

## Kleene star dan plus {#star}

`L* = L^0 ∪ L^1 ∪ L^2 ∪ …`: gabungan nol atau lebih string dari `L`. `L+ = LL*`.

- `ε` selalu ada di `L*`, bahkan jika `L = ∅`: `∅* = {ε}`.
- `L+` memuat `ε` hanya jika `L` memuat `ε`.

## Contoh: a*b*a* {#contoh}

`L(a*)L(b*)L(a*)` memuat string yang terdiri dari blok `a`, lalu blok `b`, lalu blok `a`, dengan setiap blok boleh kosong. Jadi `aba`, `bb`, dan `ε` termasuk, tetapi `abab` tidak: setelah blok `a` kedua, `b` tidak boleh muncul lagi. Mesinnya cukup tiga state yang hanya bisa maju, ditambah dead state.

## Kesalahan umum {#salah}

- Menulis `L1L2 = L2L1`. Konkatenasi tidak komutatif: `{a}{b} = {ab}`, sedangkan `{b}{a} = {ba}`.
- Mengira `L*` hanya memuat pengulangan string yang sama. `{a, b}*` memuat `ab`, bukan hanya `aa…` dan `bb…`.
- Lupa `ε` saat menuliskan anggota `L*`.

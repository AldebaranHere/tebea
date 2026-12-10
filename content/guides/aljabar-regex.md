---
schemaVersion: 1
id: aljabar-regex
order: 17
topic: regex
readingMinutes: 6
cardTitle:
  id: Menyederhanakan regex
  en: Simplifying a regex
title:
  id: Menyederhanakan regex dengan identitas aljabar
  en: Simplifying a regex with algebraic identities
summary:
  id: Regex hasil eliminasi state sering panjang. Sejumlah kecil identitas cukup untuk memendekkannya tanpa mengubah bahasanya.
  en: A regex from state elimination is often long. A small set of identities is enough to shorten it without changing its language.
references:
  rich: ['6.4']
---

Dua regex bisa sangat berbeda bentuknya tetapi menyatakan bahasa yang sama. Menyederhanakan berarti mengganti satu bagian dengan bagian lain yang bahasanya sama dan lebih pendek.

## Identitas union dan konkatenasi {#union}

- `α ∪ ∅ = α` dan `α ∪ α = α`.
- Union bersifat komutatif dan asosiatif: urutan alternatif bebas.
- `αε = εα = α`.
- `α∅ = ∅α = ∅`. Konkatenasi dengan bahasa kosong menghapus semuanya.
- Konkatenasi distributif terhadap union: `α(β ∪ γ) = αβ ∪ αγ`, dan `(β ∪ γ)α = βα ∪ γα`.

## Identitas Kleene star {#star}

- `∅* = ε` dan `ε* = ε`.
- `(α*)* = α*`.
- `α*α* = α*`.
- `(α ∪ ε)* = α*`.
- `αα* = α*α = α+`, dan `ε ∪ α+ = α*`.
- `(α ∪ β)* = (α*β*)*`.

## Contoh {#contoh}

Sederhanakan `aa*b(b ∪ aa*b)*`.

1. `aa*` adalah `a+`, jadi bentuknya `a+b(b ∪ a+b)*`.
2. `b ∪ a+b = (ε ∪ a+)b = a*b`, jadi `a+b(a*b)*`.
3. `(a*b)*` adalah semua string yang kosong atau berakhiran `b`. Ditempel setelah `a+b`, hasilnya semua string yang diawali `a` dan berakhiran `b`: `a(a ∪ b)*b`.

Langkah 3 tidak memakai satu identitas, melainkan memahami bahasanya. Itu sah, tetapi periksa dengan beberapa string atau dengan Bandingkan di Sandbox.

## Langkah kerja {#langkah}

1. Buang `∅` dan `ε` yang tidak berguna terlebih dahulu.
2. Cari pola `αα*` dan ganti dengan `α+`.
3. Faktorkan bagian yang sama dari alternatif union.
4. Setelah selesai, bandingkan regex lama dan baru. Tab Sederhanakan di Sandbox menunjukkan identitas yang dipakai di setiap langkah.

## Kesalahan umum {#salah}

- Menganggap `(αβ)* = α*β*`. Contoh: `(ab)*` tidak memuat `aab`, tetapi `a*b*` memuatnya.
- Menganggap `(α ∪ β)* = α* ∪ β*`. Ruas kanan tidak memuat `ab`.
- Menghapus `ε` dari union di luar bintang: `ε ∪ a` tidak sama dengan `a`.

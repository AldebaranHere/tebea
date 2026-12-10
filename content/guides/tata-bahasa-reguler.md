---
schemaVersion: 1
id: tata-bahasa-reguler
order: 18
topic: regex
readingMinutes: 6
cardTitle:
  id: Tata bahasa reguler
  en: Regular grammars
title:
  id: Tata bahasa reguler dan hubungannya dengan mesin berhingga
  en: Regular grammars and how they relate to finite state machines
summary:
  id: Setiap aturan menghasilkan satu simbol lalu berpindah ke satu variabel, sama seperti satu transisi. Variabel adalah state.
  en: Each rule produces one symbol and moves to one variable, just like a transition. Variables are states.
references:
  rich: ['7.1', '7.2']
  sipser: ['2.1']
---

Ada cara ketiga untuk menyatakan bahasa reguler, selain mesin dan regex: tata bahasa yang aturan produksinya sangat terbatas.

## Bentuk aturannya {#bentuk}

Tata bahasa reguler (bentuk kanan) hanya boleh punya aturan produksi:

- `A → cB`: hasilkan simbol terminal `c`, lalu lanjut dengan variabel `B`.
- `A → c`: hasilkan `c` dan berhenti.
- `A → ε`: berhenti tanpa menghasilkan apa pun.

Ruas kiri selalu satu variabel. Ruas kanan memuat paling banyak satu variabel, dan variabel itu selalu di ujung kanan.

## Dari mesin ke tata bahasa {#mesin-ke-grammar}

1. Setiap state menjadi satu variabel. Start state menjadi simbol awal.
2. Setiap transisi `p` ke `q` dengan simbol `c` menjadi aturan `P → cQ`.
3. Setiap accepting state `p` mendapat aturan `P → ε`.

## Contoh: jumlah a genap {#contoh}

Mesin dengan state `E` (genap, start, accepting) dan `O` (ganjil), atas `Σ = {a, b}`:

- `E → aO | bE | ε`
- `O → aE | bO`

Penurunan `abab`: `E ⇒ aO ⇒ abO ⇒ abaE ⇒ ababE ⇒ abab`. Setiap langkah penurunan sama dengan satu langkah komputasi mesin.

## Dari tata bahasa ke mesin {#grammar-ke-mesin}

Balikkan resepnya: setiap variabel menjadi state, `A → cB` menjadi transisi, `A → ε` menjadikan `A` accepting. Untuk aturan `A → c`, tambahkan satu accepting state baru `F` dan transisi `A` ke `F` dengan `c`. Hasilnya biasanya NDFSM.

## Kesalahan umum {#salah}

- Mencampur bentuk kanan dan kiri (`A → Bc`) dalam satu tata bahasa. Campuran itu bisa menghasilkan bahasa yang tidak reguler.
- Lupa aturan `→ ε` untuk accepting state, sehingga penurunan tidak pernah selesai di sana.

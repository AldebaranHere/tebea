---
schemaVersion: 1
id: awalan-akhiran
order: 6
topic: dfsm
readingMinutes: 5
cardTitle:
  id: Awalan dan akhiran
  en: Prefixes and suffixes
title:
  id: DFSM untuk syarat pada awal dan akhir string
  en: A DFSM for conditions on the start and the end of a string
summary:
  id: Simbol pertama dipilih sekali di start state dan memecah mesin menjadi cabang. Simbol terakhir diingat terus di dalam cabang.
  en: The first symbol is chosen once at the start state and splits the machine into branches. The last symbol is remembered all along inside a branch.
references:
  rich: ['5.4']
  sipser: ['1.1']
---

Syarat tentang awal string hanya dibaca sekali, di simbol pertama. Syarat tentang akhir string harus diperbarui setiap kali sebuah simbol dibaca, karena setiap simbol bisa saja yang terakhir.

## Awal: cabang yang tidak bisa kembali {#awal}

Dari start state, simbol pertama mengirim mesin ke cabang yang berbeda. Setelah itu mesin tidak pernah kembali ke start state, karena simbol pertama tidak akan berubah. Cabang yang pasti gagal cukup diarahkan ke dead state.

## Akhir: ingat simbol terakhir {#akhir}

Di dalam cabang, state menyimpan simbol terakhir yang dibaca (atau beberapa simbol terakhir, jika syaratnya tentang akhiran yang lebih panjang). Accepting state adalah state yang simbol terakhirnya cocok.

## Contoh: diawali 0, diakhiri 1 {#contoh}

Alfabet `Σ = {0, 1}`.

```machine
title: Diawali 0, diakhiri 1
kind: dfsm
alphabet: ['0', '1']
states:
  - { name: s, x: 60, y: 140 }
  - { name: n0, x: 240, y: 60 }
  - { name: n1, x: 440, y: 60 }
  - { name: d, x: 240, y: 230 }
start: s
accepting: [n1]
transitions:
  - { from: s, on: '0', to: n0 }
  - { from: s, on: '1', to: d }
  - { from: n0, on: '0', to: n0 }
  - { from: n0, on: '1', to: n1 }
  - { from: n1, on: '0', to: n0 }
  - { from: n1, on: '1', to: n1 }
  - { from: d, on: '0', to: d }
  - { from: d, on: '1', to: d }
caption: "`n0` dan `n1`: string diawali `0`, dan simbol terakhirnya `0` atau `1`. `d`: diawali `1`, dead state."
```

## Syarat di tengah string {#tengah}

Syarat seperti "tidak ada dua `0` berurutan" atau "setiap `0` langsung diikuti `1`" juga hanya butuh simbol terakhir. Tanyakan: setelah simbol ini, apakah sebuah pelanggaran sudah pasti terjadi? Jika ya, ke dead state. Jika belum, ingat apa yang masih ditunggu.

## Kesalahan umum {#salah}

- Kembali ke start state dari tengah string. Start state hanya untuk "belum membaca apa pun".
- Lupa bahwa string satu simbol adalah awal sekaligus akhir. Pada contoh di atas, `0` ditolak karena tidak diakhiri `1`.

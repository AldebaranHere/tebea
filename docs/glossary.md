# Glosarium / Glossary

Indonesian terms used in the UI and guides. Source: the ToC slides, quizzes and exams of Fasilkom UI (based on Rich). The owner confirmed the terms below on 2026-10-24. The lecturer will see this page in task C2.

**The rule.** The slides mix English and Indonesian, even for one idea. So the UI uses the English word where the slides use English for a technical noun (state, start state, accepting state, dead state, string, configuration). It uses Indonesian for sentences, verbs and words that have a settled Indonesian term (alfabet, simbol, bahasa, transisi, komplemen, irisan, ekuivalen). An entry marked `TODO(review)` is not shown in M1 and still needs a decision.

| English (Rich)               | Indonesian (UI)          | Notes                                                                                                                                                            |
| ---------------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| finite state machine (FSM)   | mesin berhingga (FSM)    | Slides say "mesin" and "FSM".                                                                                                                                    |
| deterministic FSM (DFSM)     | DFSM                     | Keep the abbreviation.                                                                                                                                           |
| nondeterministic FSM (NDFSM) | NDFSM                    | Slides write "nondeterminisme".                                                                                                                                  |
| state                        | state                    | Never "status" (the first wireframes used it; the slides use "state" more, and the exams do not use "status").                                                   |
| active state                 | state aktif              |                                                                                                                                                                  |
| start state                  | start state              | The arrow in the diagram is labelled "mulai".                                                                                                                    |
| accepting state              | accepting state          |                                                                                                                                                                  |
| dead state                   | dead state               | The same as a trap state. JFLAP says "trap state"; the course says "dead state". Use "dead state" only.                                                          |
| unreachable state            | state unreachable        |                                                                                                                                                                  |
| self-loop                    | self-loop                |                                                                                                                                                                  |
| alphabet                     | alfabet                  |                                                                                                                                                                  |
| symbol                       | simbol                   | Can be multi-character in this tool.                                                                                                                             |
| string                       | string                   | Not "untai".                                                                                                                                                     |
| empty string (ε)             | string kosong (ε)        |                                                                                                                                                                  |
| language                     | bahasa                   |                                                                                                                                                                  |
| transition                   | transisi                 |                                                                                                                                                                  |
| ε-transition                 | transisi ε               |                                                                                                                                                                  |
| transition function (δ)      | fungsi transisi          | DFSM.                                                                                                                                                            |
| transition relation (Δ)      | relasi transisi          | NDFSM.                                                                                                                                                           |
| configuration                | konfigurasi              | Element of K × Σ*.                                                                                                                                               |
| initial configuration        | konfigurasi awal         |                                                                                                                                                                  |
| yields-in-one-step           | yields-in-one-step       | Slides keep the English name.                                                                                                                                    |
| accept / reject              | menerima / menolak       | "diterima" for the passive form.                                                                                                                                 |
| computation                  | komputasi                | The sequence of configurations of a run. The UI says "komputasi" for a simulation run, not "jejak".                                                              |
| engine                       | engine                   | The part that does the calculations (the WASM module). Kept in English because "mesin" already means the machine that the student draws. TODO(review)            |
| step (of an algorithm)       | langkah                  | The UI says "langkah" for a step of a conversion.                                                                                                                |
| regular expression           | ekspresi reguler (regex) | "regex" is fine in short labels.                                                                                                                                 |
| regular language             | bahasa reguler           |                                                                                                                                                                  |
| union                        | union                    | Slides write "union" (not "gabungan").                                                                                                                           |
| intersection                 | irisan                   |                                                                                                                                                                  |
| complement                   | komplemen                |                                                                                                                                                                  |
| concatenation                | konkatenasi              |                                                                                                                                                                  |
| Kleene star                  | Kleene star              |                                                                                                                                                                  |
| ε-closure                    | ε-closure                |                                                                                                                                                                  |
| complete DFSM                | DFSM lengkap             | Every state has a transition on every symbol.                                                                                                                    |
| minimal DFSM                 | DFSM minimal             |                                                                                                                                                                  |
| minimization                 | minimalisasi             | Buttons use the verb: "Minimalkan DFSM". The slides spell the noun three ways (minimalisasi, minimisasi, "minimalization"). TODO(review): ask the lecturer (C2). |
| NDFSM → DFSM                 | Konversi NDFSM ke DFSM   | Do not use "determinisasi".                                                                                                                                      |
| rip state                    | rip state                | State elimination in FSM → regex.                                                                                                                                |
| equivalence class            | kelas ekuivalen          | "ekuivalen", not "ekivalen".                                                                                                                                     |
| equivalent machines          | mesin ekuivalen          |                                                                                                                                                                  |
| distinguishable strings      | distinguishable          | TODO(review): not shown before M2. Keep the English word, as in the slides.                                                                                      |
| witness string               | string pembeda           | Our own term: the shortest string that one machine accepts and the other rejects.                                                                                |
| start arrow label            | mulai                    |                                                                                                                                                                  |

## Words of the interface

No course source. These come from the wireframes and stay unless the owner or the lecturer asks for a change: Sandbox, Soal, Panduan, Pilih, Hapus, Urungkan, Ulangi, Tambah state, Tambah transisi, Tata letak otomatis, Simulasi, Tabel, Definisi, Konversi, Coba contoh, Tersimpan di perangkat ini.

Added in S4d-1, with no source yet (`TODO(review)`: the owner or the lecturer may change them): Pas (fit the machine in the view; from the wireframes), Perbesar and Perkecil (zoom in and out), Perbesaran (zoom), Atur ke 100% (reset the zoom).

Added in S6-2, with no source yet (`TODO(review)`: the owner or the lecturer may change them): Jalankan (run), Jeda (pause), Langkah berikutnya / Langkah sebelumnya (next / previous step), Kembali ke awal (back to the start), String masukan (input string), Diterima / Ditolak (accepted / rejected).

Added in S6-3, with no source yet (`TODO(review)`): Uji banyak string (test many strings), Tambah string (add a string), Tidak bisa dijalankan (cannot run), Dihentikan (stopped).

Added in X1, with no source yet (`TODO(review)`): Coba contoh (try an example), Mulai dari kanvas kosong (start from an empty canvas), Tur 1 menit (one-minute tour), Berikutnya / Kembali / Lewati / Selesai (next / back / skip / done), Buka Panduan (open the guides), Tanpa judul (untitled).

Added in S5-1, with no source yet (`TODO(review)`): Panel, Tab panel, Jenis mesin (machine type), Definisi formal (formal definition), himpunan state (the set of states), himpunan accepting state, fungsi transisi (the transition function), relasi transisi (the transition relation), Salin / Tersalin (copy / copied).

Added in S5-2, with no source yet (`TODO(review)`): Ubah lebar panel (resize the panel), Tabel transisi (transition table), Terima (the column of accepting states in the table; "accept" in English), belum ada (none yet), lebih dari satu tujuan (more than one target), + State, Tambah simbol (add a symbol), Simbol baru (new symbol), Tambah… (add…).

Added in S9, with no source yet (`TODO(review)`): Tata letak otomatis (auto layout; the name is from the wireframes).

Added in S7-1, with no source yet (`TODO(review)`): Konversi (conversion), Mulai (start), Tambah dead state (add a dead state; "dead state" follows the rule above, not "jebakan"), Langkah n dari N (step n of N), Ke awal / Mundur / Putar / Maju / Ke hasil (to the start / back / play / forward / to the result), Hasil / Sumber (result / source), Buka sebagai mesin baru (open as a new machine), Tutup (close), Kelas saat ini (the classes now).

Added in S7-2a, with no source yet (`TODO(review)`): Komplemen (complement; the glossary has "komplemen"), Gabungan (union), Gabungkan dengan (join with), Pilih mesin lain (choose another machine), alfabetnya beda (different alphabet).
Added in S7-2b, with no source yet (`TODO(review)`): Irisan (intersection; the glossary has "irisan"), Tahap n dari 7 (stage n of 7), dilewati (skipped), Irisan dengan (intersect with).

Added in S7-2c, with no source yet (`TODO(review)`): XOR (the symmetric difference; the row says "XOR" and the hint "Selisih simetris"; Rich says "symmetric difference"), mesin produk (the product machine; Rich: cross-product machine), pasangan state (a pair of states), kedua mesin ekuivalen (the two machines are equivalent).

Added in S7-3 (`TODO(review)`): "Mesin → regex" (FSM → regex; Rich: `fsmtoregex`), label (the expression on the path between two states), "Naikkan batas" (raise the limit), "Salin" (copy), "Notasi Rich" (Rich notation).

Also in S7-3b (`TODO(review)`): "Regex → NDFSM" (Rich: `regextofsm`), "Alfabet: ..." (the alphabet that the page reads from the expression), "Sisipkan" (insert, for the buttons of the operators), the sentences of the steps (they use the glossary terms union, konkatenasi and Kleene star), and the messages about a mistake in an expression ("tidak punya pasangan", "belum lengkap").

Also in S7-3c (`TODO(review)`): "Sederhanakan" (simplify; Rich section 6.4), "identitas" (identity), "Pakai di Sederhanakan" (use in Simplify), "Sekarang" (the expression now), and the sentences of the 17 rules (`simplify.*`). The sentences write each identity in Rich's notation and then say it in words.

Also in S7-4a (`TODO(review)`): the sentences of `concat_star_plus` and `union_plus_absorb` (they say "bintangnya digabung menjadi plus" and "plus menjadi bintang").

Also in S7-4b (`TODO(review)`): "Sederhanakan lewat mesin" (simplify through the machine), "mesin minimal" (the minimal DFSM), "bagian" (a part of an expression: a symbol or an operator, the unit of its size), and the four sentences `via_machine.*`.

Also in S7-5 (`TODO(review)`): "Salin LaTeX" (copy LaTeX) and "Pratinjau" (preview).

Added in S10b-1 (`TODO(review)`): "Bagikan" (share), "tautan" (link), "Salin tautan" (copy link), "dimampatkan" (compressed) and the sentences of `share.*`.

Also in S10b-2 (`TODO(review)`): "Unduh" (download), "simpan sebagai file" (save as a file), "alfabet" in the note about the `.jff`, and the sentences of `share.*` about files.

Also in S10b-3 (`TODO(review)`): "Buka file" (open a file), "rangkaian state" (a chain of states, in the note about a label of several symbols), "bertipe" (of the type) and the sentences of `import.*` and `jff.*`.

Also in S8 (`TODO(review)`): "Bandingkan" (compare), "ekuivalen" (equivalent), "Belum sama" (not the same yet) and the sentences of `compare.*`.

Also in S11 (`TODO(review)`): "gambar" (picture) in "simpan sebagai gambar" and the sentences of `image.*`.

Added in U4 (approved by the owner on 2026-10-29): the draft sentences of `docs/ux/feedback-copy.md`, in particular "Tepat.", "Belum tepat, tapi sudah dekat.", "Pemeriksaan dihentikan.", and "petunjuk" (hint).

Added in Q3a (approved by the owner on 2026-10-29): "Soal" list words "Jenis" (type), "Tingkat" (level), "Mudah", "Sedang", "Sulit", "Pola" (pattern), "Terapkan" (apply), "Hapus filter", and the sentences of `soal.*`. The three sample questions in `content/questions` are drafts for the owner to review.

Added in Q3b (`TODO(review)`): "Lihat soal" (show the question) and "Sembunyikan soal" (hide the question), "Harus DFSM", "Harus NDFSM", "Harus minimal", "Tanpa transisi ε", "Boleh tidak lengkap", "Maks. n state" and the sentences of `soal.*` for the page of a question.

Added in Q4a (follow the approved U4 guide): the sentences of `feedback.*`, in particular "Lihat dulu strukturnya.", "Struktur valid.", "Komputasi string terpendek yang salah" and the guiding question "Setelah {string}, mesinmu ada di {states}. Apakah itu yang perlu diingat mesin?" (the last is the one new sentence, a generic form of the guiding question of the guide).

Added in Q4b (follow the approved U4 guide): "Umpan balik" (feedback), "Periksa jawaban" (check my answer), "Periksa lagi", "Coba di Simulasi", "Petunjuk" (hint) and the sentences of `feedback.*` for the screen.

Added in Q5 (`TODO(review)`): "Progres" (progress), "Selesai" (solved), "Sudah dicoba" (tried), "Atur ulang progres" (reset progress) and the sentences of `soal.reset_*`. The owner approved the wording "Selesai", "Sudah dicoba" and "Atur ulang progres" in the plan.

Added in the grammar and language workstations (`TODO(review)`): Tata bahasa bebas konteks (context-free grammar / CFG), Bentuk Normal Chomsky (Chomsky Normal Form / CNF), aturan produksi (production rule), variabel / nonterminal (variable / nonterminal), simbol terminal (terminal symbol), simbol awal (start symbol), ruas kiri (left-hand side / LHS / head), ruas kanan (right-hand side / RHS / body), alternatif (alternative), aturan unit (unit production), pasangan unit (unit pair), variabel nullable (nullable variable), simbol tak berguna (useless symbol), tidak menghasilkan terminal (unproductive), tidak dapat dijangkau (unreachable), aturan campuran (mixed production), isolasi terminal (terminal isolation), binarisasi (binarization), variabel kaskade / variabel pembantu (cascade variable / helper variable), algoritma CYK (CYK algorithm), tabel dynamic programming (dynamic programming table), menurunkan / penurunan (derive / derivation), uji string (string testing), enumerasi kata (string enumeration), urutan leksikografis panjang / proper order (length-lexicographical proper order), beda simetris (symmetric difference / XOR), Kleene plus (Kleene plus), pembalikan string (string reversal), pangkat konkatenasi (concatenation power), awalan (prefix), akhiran (suffix), format string kosong (empty string format: caret / epsilon), formula bahasa (language formula), perpustakaan tata bahasa (grammar library), perpustakaan bahasa (language library), aturan tak terjangkau (unreachable rules), aturan tak produktif (non-productive rules), versi panjang (long version), versi ringkas (short version).

Added in the PDA model (`TODO(review)`): pushdown automaton / PDA (mesin pushdown automaton / PDA), deterministic PDA / DPDA (DPDA), nondeterministic PDA / NDPDA (NDPDA), stack (stack), push (push), pop (pop), simbol stack (stack symbol), alfabet stack (stack alphabet), transisi bersaing (competing transitions), penanda bawah stack (bottom marker).

Added in PDA simulation (`TODO(review)`): konfigurasi puncak (peak configurations), pencarian melebar (breadth-first search), batas kedalaman stack (maximum stack depth budget).

Added in PDA to restricted normal form (`TODO(review)`): restricted normal form / RNF (kept in English, the slides' own term; no Indonesian term is invented), marker dasar stack # (bottom-of-stack marker `#`; the glossary has "penanda bawah stack", the messages use "marker"), start state baru s' (new start state), accepting state baru a (new accepting state), memecah transisi (to split a transition into single-pop transitions), memperluas transisi (to expand a pop-nothing transition for every stack symbol), ber-pop satu (popping exactly one symbol).

Added in PDA in restricted normal form to CFG (`TODO(review)`): aturan awal (start rule, `S → <s, #, a>`), aturan ε (ε-rule, `<q, ε, q> → ε`), tupel state perantara (tuple of intermediate states, `(v1, …, vn)` in step S4 case B), tanpa push (pushing nothing, step S4 case A).

Added in PDA editor panel (`TODO(review)`): puncak stack (top of the stack), transisi bersaing (competing transitions), transisi baris (row transition).

Added in PDA determinism badge (`TODO(review)`): pasangan bersaing (competing pair), deterministik (deterministic), non-deterministik (non-deterministic), Bukan DPDA (not a DPDA; the badge of a DPDA that has competing pairs). The two sentences of the badge (`Keduanya membaca …` and `Salah satunya tidak membaca input …`, `pda_editor.compete_same_read` and `pda_editor.compete_epsilon_read`) are `TODO(review)` too: when the two pops are the same they are true but read strangely ("pop ε adalah awalan dari pop ε"), and the owner may want a shorter wording.

Added in the PDA first-run card (T-073, `TODO(review)`): palindrom (palindrome) and penanda tengah (centre marker; the card's line for `wcwᴿ` says "penanda c di tengah"). The sample titles of T-033 already use "palindrom" (`pda-samples.ts`); these entries make the words of the card explicit.


Added in the PDA Simulasi tab (T-038a, `TODO(review)`): puncak (top of the stack; the panel already said "puncak stack", and this task uses the short form in the stack's label and in the live region), konfigurasi bersamaan terbanyak (peak concurrent configurations: the number of computations alive at one BFS level). **Overlap for the owner to settle:** the T-031 entry calls the same number "konfigurasi puncak (peak configurations)". The two names stay in the glossary until the owner unifies them; the sheet and the panel use "konfigurasi bersamaan terbanyak". Also added: "Dihentikan" (stopped, when a budget ends the run: langkah / konfigurasi / kedalaman stack), "Dijelajahi" (explored configurations), "Yang ditunjukkan" (the one computation the panel shows: the accepting one, or the furthest), and the column heads "String", "Hasil", "Puncak". The rejection sentences are the engine's own `pda.sim.*` keys and are unchanged.

Added in the grammar "Ke PDA" tab (T-038c, `TODO(review)`): atas-bawah (top-down, `CFGtoPDAtopdown` from Slide13), bawah-atas (bottom-up, `CFGtoPDAbottomup` from Slide13), Buat PDA (build PDA), Sudah ditambahkan (transitions added in earlier steps).

Added in grammar error keys (T-028, `TODO(review)`): pemisah panah (arrow separator, `->` or `→`), and the generic grammar error fallback sentence (`grammar.error.generic`: "Tata bahasa tidak dapat diproses. Periksa kembali aturan produksinya.").

Added in language error keys (T-028b, `TODO(review)`): karakter (character), kurung buka / kurung tutup (opening / closing parenthesis), pangkat (power), koefisien (coefficient), operator relasi (relation operator), referensi siklik (cyclic reference), sintaks (syntax), ekspresi bahasa (language expression), data bahasa (the language data), and the generic language error sentence (`language.error.generic`: "Ekspresi bahasa tidak dapat diproses. Periksa kembali sintaksnya."). The new id text of `language.error.number_too_large` ("Angka terlalu besar untuk diproses") and of `api.invalid_environment` ("Data bahasa tidak valid") are `TODO(review)` too.

Added in language engine safety limits (T-090, `TODO(review)`): dicacah (to enumerate / list, in `language.error.length_too_large`: "Panjang string terlalu besar untuk dicacah (paling banyak {limit})."), and `language.error.expression_too_long` ("Ekspresi terlalu panjang (paling banyak {limit} karakter).").

Added for the Turing machines (2026-12-02, `TODO(review)`): mesin Turing (Turing machine), pita (tape), kepala baca-tulis (read-write head), simbol blank ❑ (blank; not "kosong", which already means the empty string and the empty stack), status henti (halting; the state itself stays "state henti"), macet (crash: no transition applies), mesin pengenal (recognizer), mesin penghitung fungsi (function computer), keluaran (output), notasi makro (macro notation).

Added in PR #9 (`/mulai`, landing page, 97-question bank, editor sidebar, 2026-12-08, `TODO(review)`): Mulai belajar (start learning), topik silabus (`topic.*`: String, bahasa, dan operasinya; Ekuivalensi FSM; Minimalisasi FSM; Teorema Kleene 1: regex ke FSM; Teorema Kleene 2: FSM ke regex; Aljabar regex, sifat, dan ketertutupan), nama pola soal (`pattern.*`: Akhiran string, Menghitung modulo k, Menebak dengan NDFSM, Memuat substring, Syarat setelah substring, Paritas kemunculan, Mesin produk, Regex ke NDFSM, Beda simetris, Panjang string, Awalan dan akhiran, Operasi pada bahasa, NDFSM ke DFSM, Uji ekuivalensi, Minimalisasi, Eliminasi state, Komplemen, Irisan, Konkatenasi, Pembalikan string, Kleene star), panel lapisan / daftar state & transisi di sidebar editor, dan daftar langkah berikutnya (`GoalSteps`).

Added for "Ekspor ke kode" (code export, 2026-12-08, `TODO(review)`): Ekspor ke kode (export to code), bentuk kode: mesin state / regex (form of the code), bahasa pemrograman (programming language), dependensi (dependency), tautan kembali ke diagram (link back to the diagram), sertakan tes (include tests), uji kode (try the code), jalur state (state path), cara pakai (how to use it), notasi buku (textbook notation, for Rich's regex notation beside the pattern). Abaikan event tanpa transisi (ignore events with no transition; "event" kept in English, as app developers say it), event diabaikan, state tetap (the event is ignored, the state stays). Contoh "Alur pembayaran" (payment flow) and "Lexer: literal angka" (lexer: number literal), with the state names awal, tanda, bulat, titik, desimal, and the symbol d for "one digit 0–9" (a character class, as compiler textbooks draw a lexer).

Added in Socratic tutor (`dev-aldebaran`, 2026-12-08, `TODO(review)`): Diskusikan kesalahan ini (discuss this mistake), Diskusi kesalahan (mistake discussion), Tutor AI (AI tutor), Mode offline (offline mode), panduan interaktif offline (offline interactive guide), giliran tersisa (turns left), Lihat langkah komputasi (walk through the trace), Minta petunjuk (ask for a hint).

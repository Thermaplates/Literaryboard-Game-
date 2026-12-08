# Master Prompt untuk Antigravity — Literary Board Online (1v1 Modular Card Game + Creator Studio)

Salin seluruh prompt di bawah ini dan tempelkan ke **Antigravity** setelah menaruh file `flow.md` dan `cards_and_rules.md` di root folder proyek (atau di folder `docs/`).

---

## PROMPT (Siap Copy-Paste)

Kamu adalah Senior Full-Stack Game Engineer dan UI/UX Architect. Bangun aplikasi web **game kartu papan taktis online 1v1** bergaya [GWENT: The Witcher Card Game](https://store.steampowered.com/app/1284410/GWENT_The_Witcher_Card_Game/?l=indonesian) dengan tema **Faksi Penulis** (setiap faksi mewakili seorang penulis, sang penulis menjadi *Leader*, dan karya/makhluk ciptaannya menjadi deck kartu).

Aplikasi harus memenuhi 4 pilar utama:
1. **Pemain Tanpa Akun**: Masuk cukup pakai Nickname + Kode Room (5 karakter) atau link undangan `?room=CODE`.
2. **Creator Studio Panel (`/admin`)**: Panel khusus pemilik/creator (dilindungi `ADMIN_PIN` dan opsi `ADMIN_LOCALHOST_ONLY` di `.env`) untuk menambah/mengedit Faksi Penulis, Pemimpin, Kartu, serta mengunggah **2 layer gambar kartu terpisah** (*Gambar Karakter* + *Border/Bingkai PNG transparan*) dengan *live preview* dan penyimpanan ke JSON lokal (`apps/server/data/factions.json`).
3. **Arsitektur Multi-Seat Ready**: Berjalan untuk 1v1 di MVP, tetapi state server memakai struktur `Map<seatId, PlayerState>` agar mudah dikembangkan ke 3–4 pemain tanpa merombak engine.
4. **Single-Port Local Tunnel**: Frontend, API, aset upload gambar (`/uploads`), dan WebSocket Colyseus semuanya berjalan pada **1 port tunggal (`PORT=3000`)** agar cukup dibagikan lewat 1 tautan *local tunnel* (`cloudflared` / `ngrok`).

### 1. Sumber Spesifikasi Wajib
Sebelum menulis kode apa pun, baca dan ikuti sepenuhnya dua dokumen berikut:
1. `flow.md` — Arsitektur monorepo, konfigurasi single-port local tunnel, keamanan `/admin` & upload gambar 2-layer, state machine giliran, keamanan server authoritative, dan standar UX anti-rancu.
2. `cards_and_rules.md` — Aturan inti 1v1, spesifikasi 5 mekanik eksperimen modular, urutan perhitungan skor deterministik, skema JSON faksi/kartu 2-layer, serta 2 faksi bawaan (*starter seed*): **H.P. Lovecraft (*Cthulhu Mythos*)** dan **C. M. Kösemen (*All Tomorrows*)**.

### 2. Tech Stack & Arsitektur
- **Monorepo TypeScript**: `packages/shared`, `apps/server`, `apps/client`.
- **Backend**: Node.js + Express + [Colyseus](https://github.com/colyseus/colyseus) + `multer` (untuk upload gambar karakter & border PNG lokal ke `apps/server/data/uploads/`).
- **Penyimpanan Ringan (Tanpa DB Berat)**:
  - Definisi faksi, pemimpin, dan kartu disimpan di `apps/server/data/factions.json` (otomatis ter-seed dari 2 faksi bawaan jika file belum ada).
  - Perubahan dari `/admin` langsung terbaca di Lobi secara real-time tanpa restart server.
  - State pertandingan aktif disimpan di memori server dan otomatis dibersihkan saat room selesai/kosong.
- **Frontend**: React + Vite + Tailwind CSS, dengan komponen `<CardView />` 3-lapis (*Artwork Karakter* → *Overlay Border PNG* → *HUD Poin & Nama*).

### 3. Prinsip UX Anti-Rancu (WAJIB DITERAPKAN)
1. **Preset Lobi Bertahap**: Sediakan 3 preset di Lobi Room: **Klasik** (0 mekanik eksperimen — default terpilih), **Taktis** (*Overload* + *Spatial Link*), dan **Kustom** (toggle manual ke-5 mekanik).
2. **Pemisahan Aksi Wajib vs Opsional**: Aksi utama (Pilih Kartu → Klik Baris, atau **Pass Ronde**) dipisah jelas dari aksi taktis (*Skill Pemimpin*, *Overclock*, *Taruh Tertutup*).
3. **Panduan Langkah Visual (*Step Indicator*)**: Tampilkan petunjuk tegas di tengah papan (`Langkah 1/2: Pilih kartu di tangan` → `Langkah 2/2: Klik baris yang menyala`).
4. **Fase Mulligan Terfokus**: Tampilkan tukar kartu awal Ronde 1 dalam modal bersih di atas papan redup.
5. **Jeda & Sorotan Langkah Lawan**: Tampilkan banner *Card Reveal* selama 1,2 detik saat lawan bermain, serta tooltip rincian perhitungan skor (`Dasar + Bonus + Arena + Cuaca + Link + Overload = Total`) saat hover/tap kartu di papan.

### 4. Rencana Eksekusi Bertahap
1. **Tahap 1 — Scaffold, Single-Port & Data Store**: Siapkan monorepo TypeScript, Express + Colyseus di port `3000`, loader/writer `data/factions.json` dengan seed **H.P. Lovecraft** & **C. M. Kösemen**, dan serving folder `/uploads`.
2. **Tahap 2 — Creator Studio Panel (`/admin`)**: Bangun halaman `/admin` dengan proteksi `.env` (`ADMIN_PIN` + `ADMIN_LOCALHOST_ONLY`), CRUD Faksi/Pemimpin/Kartu, upload **Gambar Karakter** & **Border PNG** (default per faksi + override per kartu), *Live Card Preview*, dan Export/Import JSON.
3. **Tahap 3 — Core Game Engine & 5 Mekanik Modular**: Implementasikan `packages/shared` scoring engine, `MatchRoom` (Guest Nickname, Room Code, Reconnect, Mulligan, Best of 3, Arena, Cuaca, Leader Skill, vs Bot AI lokal), serta ke-5 mekanik modular dengan *secret state filtering*.
4. **Tahap 4 — UX Polish & Verifikasi End-to-End**: Terapkan seluruh prinsip UX Anti-Rancu, efek suara Web Audio API + tombol Mute, layout responsif, lalu uji coba lengkap: tambah/edit kartu dengan gambar & border di `/admin`, buat room, join dari tab kedua, tes refresh/reconnect, dan selesaikan 1 match penuh.

### 5. Kriteria Selesai (*Acceptance Criteria*)
- Semua fitur (Game, `/admin`, `/uploads`, dan WebSocket) berjalan lancar lewat satu alamat `http://localhost:3000` (siap langsung dibuka lewat `cloudflared tunnel --url http://localhost:3000`).
- `/admin` menolak akses dari luar `localhost` saat `ADMIN_LOCALHOST_ONLY=true` dan selalu mewajibkan `ADMIN_PIN`.
- Gambar karakter dan gambar border PNG yang diunggah di `/admin` langsung tampil bertumpuk rapi di komponen kartu dalam pertandingan, dengan fallback gradient bersih jika gambar belum diisi.
- Kartu tangan lawan dan isi asli kartu tertutup (*Phantom*) tidak bocor di payload jaringan client lawan.

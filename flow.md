# Arsitektur Sistem, Creator Studio, UX Flow & State Machine (`flow.md`)

Dokumen ini menjadi acuan teknis dan alur interaksi untuk **Literary Board Online** — game kartu papan taktis online 1v1 bertema Faksi Penulis, lengkap dengan **Creator Studio Panel (`/admin`)** untuk mengelola faksi, pemimpin, deck, serta **2 layer gambar kartu (Karakter + Border)**, berjalan di 1 port lokal untuk *local tunnel*.

## 1. Arsitektur Single-Port & Local Tunnel

Seluruh layanan (Frontend, REST API, File Upload Gambar, dan WebSocket) disajikan melalui **1 port tunggal (`PORT=3000`)** agar cukup dibagikan memakai 1 URL *local tunnel* (`cloudflared tunnel --url http://localhost:3000` atau `ngrok http 3000`):

| Jalur / Protokol | Tujuan | Akses |
| :--- | :--- | :--- |
| `GET /` & aset SPA | `apps/client/dist` (halaman game & lobi) | Publik (semua pemain via tunnel) |
| `GET /uploads/*` | Gambar karakter (`art/`) & bingkai (`borders/`) | Publik (dipakai render kartu di browser lawan) |
| `GET /api/factions` | Daftar faksi, pemimpin, dan kartu aktif untuk Lobi | Publik (read-only) |
| `GET /admin` & `/api/admin/*` | Creator Studio Panel (CRUD Faksi/Kartu & Upload) | Terkunci (`ADMIN_PIN` + opsi `ADMIN_LOCALHOST_ONLY`) |
| `WS /colyseus` | Colyseus Game Server (Room, Turn, State Sync) | Publik (authoritative, *secret state* difilter) |

## 2. Keamanan Creator Studio Panel (`/admin`)

Konfigurasi disimpan pada `apps/server/.env`:

```env
PORT=3000
ADMIN_PIN=240899
ADMIN_LOCALHOST_ONLY=true
```

- **Lapisan 1 — Localhost Guard**: Jika `ADMIN_LOCALHOST_ONLY=true` (nilai default), middleware Express memeriksa IP asli request (`127.0.0.1` / `::1`) dan menolak request yang membawa header proxy tunnel (`x-forwarded-for`, `cf-connecting-ip`). Teman yang masuk lewat link tunnel tidak akan bisa membuka `/admin`. Jika suatu saat pemilik ingin mengedit dari HP lewat tunnel, cukup ubah ke `false`.
- **Lapisan 2 — PIN Authentication**: Seluruh endpoint `/api/admin/*` mewajibkan header `x-admin-pin` yang cocok dengan `ADMIN_PIN`.

## 3. Arsitektur Rendering Kartu 2-Layer (Karakter + Border)

Setiap kartu dirender oleh satu komponen reusable `<CardView />` dengan rasio kartu tetap (`aspect-[3/4]`) dan tumpukan 3 lapis bersih:

| Urutan Layer | Sumber Aset | Perilaku & Fallback |
| :--- | :--- | :--- |
| **Layer 1 (`z-0`) — Gambar Karakter** | `card.artImageUrl` (JPG/PNG/WebP hasil upload di `/uploads/art/`) | Di-render penuh dengan `object-cover`. Jika belum diunggah, tampilkan gradient warna tema faksi + ikon elemen besar. |
| **Layer 2 (`z-10`) — Gambar Border** | `card.borderImageUrl` (override per kartu) atau fallback ke `faction.defaultBorderImageUrl` (PNG transparan di `/uploads/borders/`) | Di-render dengan `absolute inset-0 w-full h-full object-fill pointer-events-none`. Jika keduanya kosong, tampilkan bingkai CSS rapi berwarna aksen faksi. |
| **Layer 3 (`z-20`) — HUD Kartu** | Data dinamis dari engine | Lencana poin efektif (kiri atas), ikon elemen (kanan atas), pita nama kartu (bawah), dan lencana status (`LINK`, `OVERLOAD`, `SCAR`). |

### Alur Kerja di Creator Studio (`/admin`)
1. Masuk ke `http://localhost:3000/admin` dan masukkan `ADMIN_PIN`.
2. **Tab Faksi & Pemimpin**: Buat/edit faksi penulis (nama, tema warna, upload **Default Border PNG Faksi**, atur nama Pemimpin + pilih efek Leader Skill dari dropdown bawaan engine).
3. **Tab Kartu & Deck**: Tambah/edit kartu di dalam faksi, pilih tipe/baris/poin/elemen/efek, lalu unggah **Gambar Karakter** dan (opsional) **Border Khusus Kartu**.
4. **Live Card Preview**: Di sisi kanan form, tampilkan pratinjau langsung komponen `<CardView />` agar pemilik langsung melihat posisi gambar karakter di balik border transparan sebelum klik **Simpan**.
5. **Simpan & Backup**: Data tersimpan ke `apps/server/data/factions.json`. Sediakan tombol **Export JSON** dan **Import JSON** untuk cadangan.

## 4. Struktur Monorepo & Desain Multi-Seat Ready

| Direktori | Tanggung Jawab Utama |
| :--- | :--- |
| `packages/shared` | Tipe TypeScript (`FactionDef`, `LeaderDef`, `CardDef`, `GameState`, `RoomConfig`) dan **pure function** perhitungan skor (`computeRowBreakdown`) |
| `apps/server` | Express + [Colyseus](https://github.com/colyseus/colyseus), `data/factions.json`, `data/uploads/`, middleware proteksi `/admin`, `MatchRoom`, *secret state filter*, dan Bot AI lokal |
| `apps/client` | React + Vite + Tailwind CSS, halaman Game (`/`), halaman Creator Studio (`/admin`), `<CardView />` 2-layer, `localStorage` reconnect, dan Web Audio API SFX |

Untuk mendukung ekspansi ke **3–4 pemain** di masa depan tanpa merombak engine:
- Gunakan `config.maxSeats` (MVP = `2`), `players: Map<seatId, PlayerState>`, `turnOrder: seatId[]` sirkular, dan `board: Record<seatId, { front, back }>` plus array `sharedZones[]` yang siap diisi zona rebutan tengah pada mode multiplayer >2 orang.

## 5. End-to-End Game Flow (UX Anti-Rancu)

1. **Guest Entry (`/`)**: Isi Nickname → **Buat Room** (atau **Latihan vs Bot AI**) / **Gabung Room** via kode 5 karakter atau link undangan `/?room=CODE`.
2. **Lobby Room**: Tampilkan Kode Room + tombol Salin Link Tunnel, pilih **Faksi Penulis** (dimuat real-time dari `/api/factions`), pilih **Preset Mekanik** (**Klasik** default 0 eksperimen / **Taktis** / **Kustom** 5 saklar), lalu klik **Siap (Ready)**.
3. **Fase Mulligan Terfokus**: Modal bersih di awal Ronde 1 untuk menukar maksimal 2 kartu tangan sebelum papan utama dibuka.
4. **State Machine Giliran Utama**:

| State UI | Perilaku Visual & Kontrol Aktif | Transisi |
| :--- | :--- | :--- |
| `OPPONENT_TURN` | Kartu tangan redup/terkunci; banner menunjukkan giliran lawan | Lawan bermain → `REVEAL_ANIMATION` (1,2 dtk) → `IDLE_SELECT` |
| `IDLE_SELECT` | Banner: `"Langkah 1/2: Pilih 1 kartu di tangan, atau Pass"`. Tombol **Pass** di bawah; **Skill Pemimpin** & **Overclock** terpisah di bilah taktis | Klik kartu → `CARD_SELECTED`; Klik Pass → `PASS` |
| `CARD_SELECTED` | Kartu terangkat; hanya baris legal yang menyala. Banner: `"Langkah 2/2: Klik baris yang menyala"`. Jika *Phantom* ON, tombol **Taruh Tertutup** muncul kontekstual di atas kartu terpilih | Klik baris legal → `PLAY_CARD`; Klik **Taruh Tertutup** → `PHANTOM_PICK_CLAIM`; Esc / klik ulang → `IDLE_SELECT` |
| `PHANTOM_PICK_CLAIM` | Popover pilihan klaim: `"Unit Kuat (≥6)"` atau `"Ringan/Taktik (≤5)"` | Pilih klaim → kembali ke `CARD_SELECTED` (mode tertutup) |
| `CHALLENGE_PROMPT` | Muncul saat mengklik kartu tertutup lawan di giliran sendiri | Konfirmasi `"Tuduh Bohong"` → `CHALLENGE_PHANTOM` (aksi bebas) |
| `ROUND_SUMMARY` | Overlay pembukaan sisa kartu tertutup, skor ronde, permata, & pratinjau *Board Scars* | Kedua pemain klik **Lanjut** → ronde berikutnya |
| `MATCH_OVER` | Ringkasan pemenang duel + tombol **Main Lagi** atau **Kembali ke Lobi** | Reset room tanpa ganti kode |

## 6. Keamanan Authoritative & Feedback Skor
- **Secret State**: Server menyembunyikan isi kartu tangan lawan (hanya mengirim `handCount`) dan menyamarkan atribut asli kartu tertutup (*Phantom*) hingga ditantang atau ronde selesai.
- **Reconnect**: `reconnectToken` disimpan di `localStorage` (grace period 60 detik di Colyseus).
- **Transparansi Skor**: Hover/tap kartu di papan menampilkan rincian eksplisit (`Dasar + Bonus + Arena + Cuaca + Link + Overload = Total`).
